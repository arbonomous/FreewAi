"""The routing engine.

Given a request, pick the best free endpoint that can actually serve it, then
execute with automatic failover across endpoints *and* across keys.

Scoring is deliberately simple and explainable — every request returns the
endpoint it used and how many attempts it took.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass, field
from typing import Any, AsyncIterator

import httpx

from .config import get_settings
from .keypool import Credential, key_pool
from .providers import ProviderError, call_upstream, get_adapter, stream_upstream
from .registry import (
    STATUS_DEGRADED,
    STATUS_DOWN,
    STATUS_HEALTHY,
    STATUS_UNKNOWN,
    Endpoint,
    registry,
)
from .schemas import ChatCompletionRequest

log = logging.getLogger("freewai.router")

# Scoring weights. Quality dominates, but a slow or flaky endpoint loses fast.
W_QUALITY = 0.40
W_SUCCESS = 0.30
W_SPEED = 0.20
W_FRESH = 0.10


@dataclass
class RouteAttempt:
    endpoint_id: str
    error: str
    status: int


@dataclass
class RouteResult:
    endpoint: Endpoint
    credential: Credential
    response: dict[str, Any]
    latency_ms: int
    attempts: list[RouteAttempt] = field(default_factory=list)


class NoRouteError(Exception):
    """No endpoint could serve the request. Carries per-attempt diagnostics."""

    def __init__(self, message: str, attempts: list[RouteAttempt] | None = None, status: int = 503):
        super().__init__(message)
        self.message = message
        self.attempts = attempts or []
        self.status = status


# --------------------------------------------------------------------------
# Selection
# --------------------------------------------------------------------------
def required_caps(req: ChatCompletionRequest) -> list[str]:
    caps: list[str] = []
    if req.needs_vision:
        caps.append("vision")
    if req.needs_tools:
        caps.append("tools")
    if req.needs_json:
        caps.append("json")
    return caps


def _alias_spec(model: str) -> dict[str, Any] | None:
    return registry.aliases.get((model or "").strip().lower())


def latency_score(ep: Endpoint) -> float:
    """1.0 at 0ms, ~0.5 at 2s, approaching 0 for very slow endpoints."""
    if ep.latency_ms is None:
        return 0.6  # unknown: neutral-optimistic
    return 1.0 / (1.0 + (ep.latency_ms / 2000.0))


def freshness_score(ep: Endpoint) -> float:
    if ep.last_checked is None:
        return 0.5
    age = time.time() - ep.last_checked
    if age < 300:
        return 1.0
    if age < 3600:
        return 0.8
    return 0.5


def score_endpoint(ep: Endpoint, prefer: str = "quality") -> float:
    provider = registry.providers.get(ep.provider)
    speed = latency_score(ep) * (provider.speed_score if provider else 0.7)
    base = (
        W_QUALITY * ep.quality
        + W_SUCCESS * ep.success_rate
        + W_SPEED * speed
        + W_FRESH * freshness_score(ep)
    )
    if prefer == "speed":
        base = 0.65 * speed + 0.25 * ep.success_rate + 0.10 * ep.quality
    elif prefer == "context":
        base = 0.55 * min(1.0, ep.ctx / 1_000_000) + 0.25 * ep.quality + 0.20 * ep.success_rate
    if ep.status == STATUS_DEGRADED:
        base *= 0.6
    elif ep.status == STATUS_UNKNOWN:
        base *= 0.92  # untested endpoints are slightly discounted, not excluded
    # Deprioritize providers near their free-tier daily cap so we don't pile 429s on
    # an already-exhausted endpoint.
    base *= _daily_load_factor(ep.provider)
    return base


def _find_blocked_paid(model: str) -> str | None:
    """If `model` matches a known endpoint that is non-free (and thus excluded in
    free-only mode), return its id for a clear error message; else None."""
    if get_settings().allow_paid:
        return None
    model = (model or "").strip().lower()
    if not model:
        return None
    with registry._lock:  # noqa: SLF001 - read-only introspection
        for ep in registry.endpoints.values():
            if ep.tier == "free":
                continue
            if (
                ep.id.lower() == model
                or ep.model_id.lower() == model
                or ep.family.lower() == model
                or model in ep.model_id.lower()
                or model in ep.family.lower()
            ):
                return ep.id
    return None


def select_endpoints(
    req: ChatCompletionRequest, user_id: str | None, limit: int = 6
) -> list[Endpoint]:
    """Return ranked, usable endpoints for this request."""
    model = (req.model or "auto").strip()
    alias = _alias_spec(model)
    prefer = "quality"
    caps = required_caps(req)

    if alias:
        candidates = registry.all_endpoints()
        caps = list({*caps, *alias.get("require", [])})
        prefer_list = alias.get("prefer") or ["quality"]
        prefer = prefer_list[0]
    else:
        candidates = registry.resolve(model)

    if not candidates:
        # Was this request asking for a model that exists but is blocked because
        # it isn't free? Give a clear, cost-safe message instead of "unknown".
        if not get_settings().allow_paid:
            blocked = _find_blocked_paid(model)
            if blocked:
                raise NoRouteError(
                    f"FreewAI is in free-only mode (FREEWAI_ALLOW_PAID=false). "
                    f"'{blocked}' is not a free-tier model and was not routed. "
                    f"Set FREEWAI_ALLOW_PAID=true to allow paid models (this can incur cost).",
                    status=402,
                )
        raise NoRouteError(

            f"Unknown model '{model}'. Call GET /v1/models for the live list.",
            status=404,
        )

    available_providers = key_pool.configured_providers(user_id)
    min_ctx = max(req.freewai_min_context or 0, req.approx_prompt_tokens() + 256)
    allow = {p.lower() for p in (req.freewai_providers or [])}
    deny = {p.lower() for p in (req.freewai_exclude or [])}
    now_ts = int(time.time())

    usable: list[Endpoint] = []
    for ep in candidates:
        if ep.provider not in available_providers:
            continue
        if allow and ep.provider.lower() not in allow:
            continue
        if ep.provider.lower() in deny:
            continue
        # Trust key_pool (the live source of truth for keys) over the registry's
        # cached `configured` status, which can desync after a runtime key add.
        # We still skip endpoints that are actively cooling down after failures.
        if ep.cooldown_until > now_ts:
            continue
        if ep.status == STATUS_DOWN:
            continue
        if any(not ep.has_cap(c) for c in caps):
            continue
        if ep.ctx < min_ctx:
            continue
        usable.append(ep)

    if not usable:
        raise NoRouteError(
            _explain_no_route(candidates, caps, available_providers, min_ctx, allow, deny)
        )

    usable.sort(key=lambda e: score_endpoint(e, prefer), reverse=True)
    return usable[:limit]


def _explain_no_route(
    candidates: list[Endpoint],
    caps: list[str],
    available: set[str],
    min_ctx: int,
    allow: set[str] | None = None,
    deny: set[str] | None = None,
) -> str:
    """A specific, actionable message beats a generic 503."""
    allow = allow or set()
    deny = deny or set()

    # Providers the caller's own filters left on the table.
    permitted = {
        p
        for p in available
        if (not allow or p.lower() in allow) and p.lower() not in deny
    }
    if not permitted:
        if deny or allow:
            return (
                "Every provider that could serve this request was excluded by "
                "freewai_providers/freewai_exclude. Relax the filter, or add a key "
                "for a provider you do allow."
            )
        return (
            "No provider credentials are configured. Add a free provider key in the "
            "dashboard (BYOK) or set FREEWAI_KEY_* on the server. "
            "See /docs for the list of free providers."
        )
    if not available:
        return (
            "No provider credentials are configured. Add a free provider key in the "
            "dashboard (BYOK) or set FREEWAI_KEY_* on the server. "
            "See /docs for the list of free providers."
        )
    unconfigured = {e.provider for e in candidates if e.provider not in available}
    if unconfigured and len(unconfigured) == len({e.provider for e in candidates}):
        return (
            f"The requested model is only served by {', '.join(sorted(unconfigured))}, "
            "and no key is configured for those providers. Add one in the dashboard."
        )
    if caps:
        return (
            f"No healthy free model currently supports {', '.join(caps)} "
            "with the configured providers. Try again shortly or add another provider key."
        )
    if any(e.ctx < min_ctx for e in candidates):
        return (
            f"Your prompt needs about {min_ctx} tokens of context, which exceeds every "
            "currently healthy free model. Shorten the prompt or add a long-context provider."
        )
    # Surface the real reason when a configured key was rejected, instead of a
    # generic "cooling down" that hides a bad key paste. Only consider providers
    # the caller can actually use, so a stale error on an unconfigured provider
    # (e.g. groq when only cerebras is configured) can't poison the message.
    bad_key = next(
        (
            e
            for e in candidates
            if e.provider in available
            and e.last_error
            and ("401" in e.last_error or "403" in e.last_error or "Invalid" in e.last_error)
        ),
        None,
    )
    if bad_key:
        return (
            f"A key for {bad_key.provider} was rejected by the provider (401/403). "
            "Check the key is correct and still active, then try again."
        )
    return "All matching free endpoints are rate limited or cooling down. Try again in a minute."


# --------------------------------------------------------------------------
# Execution
# --------------------------------------------------------------------------
_client: httpx.AsyncClient | None = None


def get_client() -> httpx.AsyncClient:
    global _client
    if _client is None or _client.is_closed:
        settings = get_settings()
        # Split into a short connect timeout (so a dead/hung upstream fails fast and
        # triggers failover) and the configured overall read timeout.
        connect = min(settings.connect_timeout, settings.request_timeout)
        _client = httpx.AsyncClient(
            timeout=httpx.Timeout(settings.request_timeout, connect=connect),
            limits=httpx.Limits(max_connections=100, max_keepalive_connections=20),
            follow_redirects=True,
        )
    return _client


async def close_client() -> None:
    global _client
    if _client is not None and not _client.is_closed:
        await _client.aclose()
    _client = None


# Per-provider daily request usage (in-memory, resets at local midnight). Used to
# steer traffic away from providers that are approaching their free-tier daily cap so
# we don't pile 429s onto an already-exhausted provider.
_daily_usage: dict[str, int] = {}
_daily_window_day: list[int] = [0]


def _record_daily_use(provider: str, n: int = 1) -> None:
    import datetime

    today = datetime.date.today().toordinal()
    if _daily_window_day[0] != today:
        _daily_usage.clear()
        _daily_window_day[0] = today
    _daily_usage[provider] = _daily_usage.get(provider, 0) + n


def _daily_load_factor(provider: str) -> float:
    """1.0 = no load, ->0 as the provider approaches its documented daily cap.

    Providers with daily_cap == 0 (credit/quota based) are not penalized here.
    """
    prov = registry.providers.get(provider)
    cap = prov.daily_cap if prov else 0
    if not cap:
        return 1.0
    used = _daily_usage.get(provider, 0)
    return max(0.2, 1.0 - (used / cap))


def daily_usage_snapshot() -> dict[str, int]:
    """Current in-memory per-provider daily request counts (for the capacity view)."""
    return dict(_daily_usage)


def _handle_failure(ep: Endpoint, cred: Credential, err: ProviderError) -> None:
    if err.status == 429:
        registry.mark_rate_limited(ep.id, err.retry_after or 60)
        key_pool.penalize(cred, err.retry_after or 60)
    elif err.status in (401, 403):
        # Bad key: park the key, not the model.
        key_pool.penalize(cred, 900)
        registry.record_result(ep.id, ok=False, latency_ms=None, error=err.message)
    else:
        registry.record_result(ep.id, ok=False, latency_ms=None, error=err.message)


async def route_chat(req: ChatCompletionRequest, user_id: str | None) -> RouteResult:
    """Non-streaming request with failover across endpoints and keys."""
    settings = get_settings()
    endpoints = select_endpoints(req, user_id, limit=max(settings.max_failover, 1))
    payload = req.upstream_payload()
    client = get_client()
    attempts: list[RouteAttempt] = []

    for ep in endpoints:
        provider = registry.providers.get(ep.provider)
        if provider is None:
            continue
        adapter = get_adapter(provider)
        creds = key_pool.candidates(ep.provider, user_id)
        if not creds:
            attempts.append(RouteAttempt(ep.id, "no credential available", 401))
            continue

        for cred in creds[:2]:  # at most two keys per endpoint before moving on
            try:
                data, latency_ms = await call_upstream(
                    client, adapter, ep, payload, cred, settings.request_timeout
                )
            except ProviderError as err:
                log.warning("upstream %s failed: %s", ep.id, err.message)
                attempts.append(RouteAttempt(ep.id, err.message, err.status))
                _handle_failure(ep, cred, err)
                if not err.retryable:
                    raise NoRouteError(err.message, attempts, status=err.status) from err
                continue
            registry.record_result(ep.id, ok=True, latency_ms=latency_ms)
            _record_daily_use(ep.provider)
            return RouteResult(ep, cred, data, latency_ms, attempts)

    raise NoRouteError(
        "Every free endpoint we tried failed. See `attempts` for details.", attempts
    )


async def route_chat_stream(
    req: ChatCompletionRequest, user_id: str | None
) -> AsyncIterator[tuple[Endpoint, dict[str, Any]]]:
    """Streaming request.

    Failover only happens before the first chunk; after that the stream is
    already committed to the client and we surface the error inline instead.
    """
    settings = get_settings()
    endpoints = select_endpoints(req, user_id, limit=max(settings.max_failover, 1))
    payload = req.upstream_payload()
    client = get_client()
    attempts: list[RouteAttempt] = []

    for ep in endpoints:
        provider = registry.providers.get(ep.provider)
        if provider is None:
            continue
        adapter = get_adapter(provider)
        creds = key_pool.candidates(ep.provider, user_id)
        if not creds:
            attempts.append(RouteAttempt(ep.id, "no credential available", 401))
            continue

        for cred in creds[:2]:
            started = time.perf_counter()
            first_chunk_sent = False
            try:
                async for chunk in stream_upstream(
                    client, adapter, ep, payload, cred, settings.request_timeout
                ):
                    if not first_chunk_sent:
                        first_chunk_sent = True
                        latency = int((time.perf_counter() - started) * 1000)
                        registry.record_result(ep.id, ok=True, latency_ms=latency)
                        _record_daily_use(ep.provider)
                    yield ep, chunk
            except ProviderError as err:
                if first_chunk_sent:
                    log.warning("stream %s died mid-flight: %s", ep.id, err.message)
                    registry.record_result(ep.id, ok=False, latency_ms=None, error=err.message)
                    return
                log.warning("stream %s failed to start: %s", ep.id, err.message)
                attempts.append(RouteAttempt(ep.id, err.message, err.status))
                _handle_failure(ep, cred, err)
                if not err.retryable:
                    raise NoRouteError(err.message, attempts, status=err.status) from err
                continue
            if first_chunk_sent:
                return

    raise NoRouteError(
        "Every free endpoint we tried failed to start a stream. See `attempts`.", attempts
    )
