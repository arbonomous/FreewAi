"""Background jobs: health checking and model discovery.

Both are best-effort and fully optional — the gateway routes fine without them,
it just makes less informed choices.
"""

from __future__ import annotations

import asyncio
import logging
from typing import Any

import httpx

from .config import get_settings
from .keypool import key_pool
from .providers import ProviderError, call_upstream, get_adapter
from .registry import STATUS_UNCONFIGURED, Endpoint, registry

log = logging.getLogger("freewai.health")

# Endpoints are probed a few at a time so a sweep never looks like an attack.
PROBE_CONCURRENCY = 4
PROBE_TIMEOUT = 20.0


async def probe_endpoint(client: httpx.AsyncClient, ep: Endpoint) -> bool:
    provider = registry.providers.get(ep.provider)
    if provider is None:
        return False
    creds = key_pool.candidates(ep.provider, user_id=None)
    if not creds:
        return False
    adapter = get_adapter(provider)
    payload = adapter.probe_payload(ep)
    try:
        _, latency_ms = await call_upstream(
            client, adapter, ep, payload, creds[0], PROBE_TIMEOUT
        )
    except ProviderError as err:
        if err.status == 429:
            # Rate limited means alive; just busy.
            registry.mark_rate_limited(ep.id, err.retry_after or 120)
            return True
        registry.record_result(ep.id, ok=False, latency_ms=None, error=err.message)
        return False
    except Exception as exc:  # pragma: no cover - defensive
        registry.record_result(ep.id, ok=False, latency_ms=None, error=str(exc)[:200])
        return False
    registry.record_result(ep.id, ok=True, latency_ms=latency_ms)
    return True


async def run_health_sweep() -> dict[str, Any]:
    """Probe every configured endpoint once. Returns a summary."""
    registry.refresh_configured_status()
    targets = [e for e in registry.all_endpoints() if e.status != STATUS_UNCONFIGURED]
    # Keyless public endpoints have a tiny shared per-IP allowance. Probing them
    # on a timer spends the same quota real users need, so trust live traffic to
    # report their health instead.
    targets = [e for e in targets if not registry.providers[e.provider].keyless]
    if not targets:
        log.info("health sweep skipped: no configured providers")
        return {"checked": 0, "healthy": 0, "skipped": "no configured providers"}

    semaphore = asyncio.Semaphore(PROBE_CONCURRENCY)
    healthy = 0

    async with httpx.AsyncClient(follow_redirects=True) as client:

        async def guarded(ep: Endpoint) -> bool:
            async with semaphore:
                return await probe_endpoint(client, ep)

        results = await asyncio.gather(*(guarded(e) for e in targets), return_exceptions=True)
        healthy = sum(1 for r in results if r is True)

    log.info("health sweep: %s/%s endpoints healthy", healthy, len(targets))
    return {"checked": len(targets), "healthy": healthy}


# --------------------------------------------------------------------------
# Discovery
# --------------------------------------------------------------------------
def _caps_from_id(model_id: str, extra: dict[str, Any] | None = None) -> list[str]:
    """Infer capabilities from the model id and any provider metadata."""
    caps = ["chat", "json"]
    lowered = model_id.lower()
    extra = extra or {}

    modalities = extra.get("architecture", {}).get("input_modalities", []) or []
    if "image" in modalities or any(
        k in lowered for k in ("vision", "-vl", "llava", "gemma-3", "llama-4", "pixtral")
    ):
        caps.append("vision")
    supported = extra.get("supported_parameters") or []
    if "tools" in supported or any(
        k in lowered for k in ("instruct", "gpt-oss", "qwen3", "mistral", "command")
    ):
        caps.append("tools")
    if any(k in lowered for k in ("coder", "codestral", "code")):
        caps.append("code")
    if any(k in lowered for k in ("r1", "reason", "thinking", "qwq", "gpt-oss")):
        caps.append("reasoning")
    return sorted(set(caps))


def _family_from_id(model_id: str) -> str:
    return model_id.split("/")[-1].replace(":free", "").strip()


async def _fetch_json(
    client: httpx.AsyncClient, url: str, headers: dict[str, str]
) -> dict[str, Any] | None:
    try:
        resp = await client.get(url, headers=headers, timeout=25.0)
        if resp.status_code >= 400:
            log.debug("discovery %s -> HTTP %s", url, resp.status_code)
            return None
        return resp.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.debug("discovery %s failed: %s", url, exc)
        return None


async def discover_openai_models(
    client: httpx.AsyncClient, provider_name: str
) -> list[dict[str, Any]]:
    """Standard GET /models on an OpenAI-compatible provider."""
    provider = registry.providers[provider_name]
    if not provider.models_url:
        return []
    creds = key_pool.candidates(provider_name, user_id=None)
    if not creds:
        return []
    headers = {"Authorization": f"Bearer {creds[0].api_key}", **provider.extra_headers}
    data = await _fetch_json(client, provider.models_url, headers)
    if not data:
        return []

    out: list[dict[str, Any]] = []
    for item in data.get("data", data.get("models", [])) or []:
        if not isinstance(item, dict):
            continue
        model_id = item.get("id") or item.get("name")
        if not model_id:
            continue
        ctx = int(
            item.get("context_window")
            or item.get("context_length")
            or item.get("max_context_length")
            or 8192
        )
        out.append(
            {
                "provider": provider_name,
                "id": model_id,
                "family": _family_from_id(model_id),
                "display_name": f"{_family_from_id(model_id)} ({provider.label})",
                "ctx": ctx,
                "max_output": min(ctx, int(item.get("max_completion_tokens") or 8192)),
                "caps": _caps_from_id(model_id, item),
                "quality": 0.6,
                "tier": "free",
            }
        )
    return out


async def discover_openrouter_free(
    client: httpx.AsyncClient, provider_name: str = "openrouter"
) -> list[dict[str, Any]]:
    """OpenRouter's catalog is public — no key needed — filter to `:free`."""
    provider = registry.providers[provider_name]
    data = await _fetch_json(client, provider.models_url or "", provider.extra_headers)
    if not data:
        return []

    out: list[dict[str, Any]] = []
    for item in data.get("data", []) or []:
        model_id = item.get("id", "")
        if not model_id.endswith(":free"):
            continue
        pricing = item.get("pricing") or {}
        # Belt and braces: `:free` should be $0, verify before trusting it.
        try:
            if float(pricing.get("prompt", 0)) > 0 or float(pricing.get("completion", 0)) > 0:
                continue
        except (TypeError, ValueError):
            pass
        ctx = int(item.get("context_length") or 8192)
        top = item.get("top_provider") or {}
        out.append(
            {
                "provider": provider_name,
                "id": model_id,
                "family": _family_from_id(model_id),
                "display_name": f"{item.get('name', model_id)} (OpenRouter free)",
                "ctx": ctx,
                "max_output": int(top.get("max_completion_tokens") or min(ctx, 8192)),
                "caps": _caps_from_id(model_id, item),
                "quality": 0.68,
                "tier": "free",
            }
        )
    return out


async def discover_gemini_models(
    client: httpx.AsyncClient, provider_name: str = "gemini"
) -> list[dict[str, Any]]:
    provider = registry.providers[provider_name]
    creds = key_pool.candidates(provider_name, user_id=None)
    if not creds or not provider.models_url:
        return []
    url = f"{provider.models_url}?key={creds[0].api_key}"
    data = await _fetch_json(client, url, {})
    if not data:
        return []

    out: list[dict[str, Any]] = []
    for item in data.get("models", []) or []:
        raw_name = item.get("name", "")
        model_id = raw_name.split("/")[-1]
        methods = item.get("supportedGenerationMethods", [])
        if not model_id or "generateContent" not in methods:
            continue
        if any(skip in model_id for skip in ("embedding", "aqa", "imagen", "veo")):
            continue
        ctx = int(item.get("inputTokenLimit") or 32768)
        out.append(
            {
                "provider": provider_name,
                "id": model_id,
                "family": model_id,
                "display_name": item.get("displayName") or model_id,
                "ctx": ctx,
                "max_output": int(item.get("outputTokenLimit") or 8192),
                "caps": sorted({*_caps_from_id(model_id), "vision", "tools"}),
                "quality": 0.75,
                "tier": "free",
            }
        )
    return out


async def discover_github_catalog(
    client: httpx.AsyncClient, provider_name: str = "github"
) -> list[dict[str, Any]]:
    provider = registry.providers[provider_name]
    creds = key_pool.candidates(provider_name, user_id=None)
    headers = {"Accept": "application/vnd.github+json"}
    if creds:
        headers["Authorization"] = f"Bearer {creds[0].api_key}"
    data = await _fetch_json(client, provider.models_url or "", headers)
    if not data:
        return []

    items = data if isinstance(data, list) else data.get("models", [])
    out: list[dict[str, Any]] = []
    for item in items or []:
        if not isinstance(item, dict):
            continue
        model_id = item.get("id") or item.get("name")
        if not model_id:
            continue
        ctx = int(item.get("limits", {}).get("max_input_tokens") or 32768)
        caps = _caps_from_id(model_id, item)
        if "image" in (item.get("supported_input_modalities") or []):
            caps.append("vision")
        out.append(
            {
                "provider": provider_name,
                "id": model_id,
                "family": _family_from_id(model_id),
                "display_name": f"{item.get('name', model_id)} (GitHub Models)",
                "ctx": ctx,
                "max_output": int(item.get("limits", {}).get("max_output_tokens") or 4096),
                "caps": sorted(set(caps)),
                "quality": 0.7,
                "tier": "free",
            }
        )
    return out


DISCOVERY_FUNCS = {
    "openai_models": discover_openai_models,
    "openrouter_free": discover_openrouter_free,
    "gemini_models": discover_gemini_models,
    "github_catalog": discover_github_catalog,
}


async def run_discovery() -> dict[str, Any]:
    """Refresh the catalog from every provider that exposes a model list."""
    found: dict[str, int] = {}
    records: list[dict[str, Any]] = []

    async with httpx.AsyncClient(follow_redirects=True) as client:
        for name, provider in registry.providers.items():
            func = DISCOVERY_FUNCS.get(provider.discovery or "")
            if func is None:
                continue
            try:
                models = await func(client, name)
            except Exception as exc:  # pragma: no cover - defensive
                log.warning("discovery failed for %s: %s", name, exc)
                continue
            if models:
                found[name] = len(models)
                records.extend(models)

    added = registry.upsert_discovered(records) if records else 0
    registry.refresh_configured_status()
    log.info("discovery: %s models seen, %s new", len(records), added)
    return {"seen": len(records), "new": added, "per_provider": found}


# --------------------------------------------------------------------------
# Schedulers
# --------------------------------------------------------------------------
async def health_loop() -> None:
    interval = get_settings().health_interval
    if interval <= 0:
        return
    await asyncio.sleep(5)  # let the app finish booting
    while True:
        try:
            await run_health_sweep()
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # pragma: no cover - defensive
            log.warning("health loop error: %s", exc)
        await asyncio.sleep(interval)


async def discovery_loop() -> None:
    interval = get_settings().discovery_interval
    if interval <= 0:
        return
    await asyncio.sleep(2)
    while True:
        try:
            await run_discovery()
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # pragma: no cover - defensive
            log.warning("discovery loop error: %s", exc)
        await asyncio.sleep(interval)
