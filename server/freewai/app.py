"""FastAPI application: OpenAI-compatible API + dashboard API + static UI."""

from __future__ import annotations

import asyncio
import json
import logging
import time
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Any

from fastapi import Depends, FastAPI, Header, HTTPException, Request, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from pydantic import BaseModel

from . import accounts, apps, db, health, usage
from .auth import (
    Principal,
    authenticate_request,
    current_user,
    enforce_quota,
    require_principal,
)
from .builder import generate as builder_generate, refine as builder_refine
from .config import get_settings
from .keypool import key_pool
from .registry import STATUS_HEALTHY, STATUS_UNCONFIGURED, registry
from .router import NoRouteError, close_client, route_chat, route_chat_stream
from . import router
from .schemas import (
    ChatCompletionRequest,
    ModelCard,
    ModelList,
    error_response,
    new_completion_id,
)
from .security import create_jwt

log = logging.getLogger("freewai")

_background: list[asyncio.Task] = []


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings = get_settings()
    logging.basicConfig(
        level=settings.log_level,
        format="%(asctime)s %(levelname)-7s %(name)s: %(message)s",
    )
    db.init_db()
    registry.load()
    log.info("FreewAI ready — %s", registry.stats())
    if not settings.has_shared_keys:
        log.warning(
            "No shared provider keys configured. Running in BYOK-only mode: "
            "users must add their own free keys in the dashboard."
        )
    if settings.health_interval > 0:
        _background.append(asyncio.create_task(health.health_loop()))
    if settings.discovery_interval > 0:
        _background.append(asyncio.create_task(health.discovery_loop()))
    try:
        yield
    finally:
        for task in _background:
            task.cancel()
        await asyncio.gather(*_background, return_exceptions=True)
        _background.clear()
        await close_client()


app = FastAPI(
    title="FreewAI",
    version="0.1.0",
    description="A free, OpenAI-compatible gateway that routes across every free-tier LLM provider.",
    lifespan=lifespan,
    docs_url="/api-docs",
    redoc_url=None,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail
    if isinstance(detail, str):
        detail = error_response(detail, "api_error", code=str(exc.status_code))
    return JSONResponse(status_code=exc.status_code, content=detail, headers=exc.headers)


# ==========================================================================
# OpenAI-compatible API
# ==========================================================================
def _model_cards(user_id: str | None) -> list[ModelCard]:
    configured = key_pool.configured_providers(user_id)
    cards: list[ModelCard] = []

    for name, spec in registry.aliases.items():
        cards.append(
            ModelCard(
                id=name,
                owned_by="freewai",
                freewai={
                    "type": "alias",
                    "description": spec.get("description", ""),
                    "requires": spec.get("require", []),
                },
            )
        )

    for ep in sorted(registry.all_endpoints(), key=lambda e: (e.provider, e.model_id)):
        meta = ep.to_public_dict()
        meta["available_to_you"] = ep.provider in configured and ep.is_available()
        provider = registry.providers.get(ep.provider)
        if provider:
            meta["provider_label"] = provider.label
            meta["signup_url"] = provider.signup_url
        cards.append(ModelCard(id=ep.id, owned_by=ep.provider, freewai=meta))
    return cards


@app.get("/v1/models", response_model=None)
async def list_models(
    request: Request, authorization: str | None = Header(default=None)
) -> dict[str, Any]:
    """List every model FreewAI can route to, with live status metadata."""
    user_id = None
    try:
        # /v1/models stays readable without a key so people can browse first;
        # supplying one just personalizes `available_to_you` with BYOK keys.
        user_id = authenticate_request(request, authorization).user_id
    except HTTPException:
        pass
    return ModelList(data=_model_cards(user_id)).model_dump()


@app.get("/v1/models/{model_id:path}", response_model=None)
async def get_model(model_id: str) -> dict[str, Any]:
    ep = registry.get(model_id)
    if ep:
        return ModelCard(id=ep.id, owned_by=ep.provider, freewai=ep.to_public_dict()).model_dump()
    if model_id in registry.aliases:
        spec = registry.aliases[model_id]
        return ModelCard(
            id=model_id, freewai={"type": "alias", **spec}
        ).model_dump()
    raise HTTPException(404, error_response(f"Model '{model_id}' not found.", code="model_not_found"))


def _usage_from(data: dict[str, Any]) -> tuple[int, int]:
    u = data.get("usage") or {}
    return int(u.get("prompt_tokens") or 0), int(u.get("completion_tokens") or 0)


@app.post("/v1/chat/completions", response_model=None)
async def chat_completions(
    request: Request, principal: Principal = Depends(require_principal)
) -> Response:
    try:
        body = await request.json()
    except Exception:
        raise HTTPException(400, error_response("Request body must be valid JSON."))

    try:
        req = ChatCompletionRequest.model_validate(body)
    except Exception as exc:
        raise HTTPException(400, error_response(f"Invalid request: {exc}"))

    if not req.messages:
        raise HTTPException(400, error_response("`messages` must contain at least one message."))

    quota = enforce_quota(principal)
    usage.increment(principal.subject)
    started = time.perf_counter()

    if req.stream:
        return StreamingResponse(
            _stream_response(req, principal, started),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "X-Accel-Buffering": "no",
                "X-FreewAI-Quota-Remaining": str(quota.remaining),
            },
        )

    try:
        result = await route_chat(req, principal.user_id)
    except NoRouteError as exc:
        latency = int((time.perf_counter() - started) * 1000)
        usage.log_request(
            api_key_id=principal.api_key_id,
            user_id=principal.user_id,
            anon_hash=principal.anon_hash,
            requested_model=req.model,
            served_model=None,
            provider=None,
            status=exc.status,
            latency_ms=latency,
            attempts=len(exc.attempts) or 1,
            error=exc.message,
        )
        payload = error_response(exc.message, "upstream_error", "no_route")
        payload["error"]["attempts"] = [a.__dict__ for a in exc.attempts]
        return JSONResponse(status_code=exc.status, content=payload)

    prompt_tokens, completion_tokens = _usage_from(result.response)
    usage.log_request(
        api_key_id=principal.api_key_id,
        user_id=principal.user_id,
        anon_hash=principal.anon_hash,
        requested_model=req.model,
        served_model=result.endpoint.id,
        provider=result.endpoint.provider,
        status=200,
        latency_ms=result.latency_ms,
        prompt_tokens=prompt_tokens,
        completion_tokens=completion_tokens,
        attempts=len(result.attempts) + 1,
    )
    return JSONResponse(
        content=result.response,
        headers={
            "X-FreewAI-Model": result.endpoint.id,
            "X-FreewAI-Provider": result.endpoint.provider,
            "X-FreewAI-Attempts": str(len(result.attempts) + 1),
            "X-FreewAI-Latency-Ms": str(result.latency_ms),
            "X-FreewAI-Key-Source": result.credential.source,
            "X-FreewAI-Quota-Remaining": str(quota.remaining),
        },
    )


async def _stream_response(req: ChatCompletionRequest, principal: Principal, started: float):
    """SSE generator that mirrors OpenAI's streaming format exactly."""
    served: str | None = None
    provider: str | None = None
    completion_tokens = 0
    status = 200
    error_msg: str | None = None

    try:
        async for endpoint, chunk in route_chat_stream(req, principal.user_id):
            if served is None:
                served = endpoint.id
                provider = endpoint.provider
            for choice in chunk.get("choices", []):
                if (choice.get("delta") or {}).get("content"):
                    completion_tokens += 1
            yield f"data: {json.dumps(chunk, separators=(',', ':'))}\n\n"
    except NoRouteError as exc:
        status = exc.status
        error_msg = exc.message
        payload = error_response(exc.message, "upstream_error", "no_route")
        payload["error"]["attempts"] = [a.__dict__ for a in exc.attempts]
        yield f"data: {json.dumps(payload, separators=(',', ':'))}\n\n"
    except Exception as exc:  # pragma: no cover - defensive
        status = 500
        error_msg = str(exc)
        yield f"data: {json.dumps(error_response(str(exc), 'api_error'))}\n\n"

    if served is None and status == 200:
        # Upstream produced nothing at all; emit a valid terminal chunk.
        yield (
            "data: "
            + json.dumps(
                {
                    "id": new_completion_id(),
                    "object": "chat.completion.chunk",
                    "created": int(time.time()),
                    "model": req.model,
                    "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}],
                }
            )
            + "\n\n"
        )

    yield "data: [DONE]\n\n"

    usage.log_request(
        api_key_id=principal.api_key_id,
        user_id=principal.user_id,
        anon_hash=principal.anon_hash,
        requested_model=req.model,
        served_model=served,
        provider=provider,
        status=status,
        latency_ms=int((time.perf_counter() - started) * 1000),
        completion_tokens=completion_tokens,
        error=error_msg,
    )


@app.post("/v1/completions", response_model=None)
async def legacy_completions(
    request: Request, principal: Principal = Depends(require_principal)
) -> Response:
    """Legacy text-completion shim mapped onto chat completions."""
    body = await request.json()
    prompt = body.pop("prompt", "")
    if isinstance(prompt, list):
        prompt = "\n".join(str(p) for p in prompt)
    body["messages"] = [{"role": "user", "content": str(prompt)}]
    req = ChatCompletionRequest.model_validate(body)
    if req.stream:
        raise HTTPException(400, error_response("Use /v1/chat/completions for streaming."))
    enforce_quota(principal)
    usage.increment(principal.subject)
    try:
        result = await route_chat(req, principal.user_id)
    except NoRouteError as exc:
        return JSONResponse(status_code=exc.status, content=error_response(exc.message, "upstream_error"))
    choices = [
        {
            "index": i,
            "text": (c.get("message") or {}).get("content", ""),
            "finish_reason": c.get("finish_reason"),
        }
        for i, c in enumerate(result.response.get("choices", []))
    ]
    return JSONResponse(
        {
            "id": result.response.get("id"),
            "object": "text_completion",
            "created": result.response.get("created"),
            "model": result.endpoint.id,
            "choices": choices,
            "usage": result.response.get("usage", {}),
        }
    )


# ==========================================================================
# Status & meta
# ==========================================================================
@app.get("/healthz")
async def healthz() -> dict[str, Any]:
    stats = registry.stats()
    return {"status": "ok" if stats["endpoints"] else "degraded", "registry": stats}


@app.get("/v1/status")
async def status() -> dict[str, Any]:
    endpoints = registry.all_endpoints()
    by_provider: dict[str, dict[str, Any]] = {}
    for ep in endpoints:
        entry = by_provider.setdefault(
            ep.provider,
            {
                "label": registry.providers[ep.provider].label,
                "configured": ep.status != STATUS_UNCONFIGURED,
                "models": 0,
                "healthy": 0,
                "avg_latency_ms": None,
                "signup_url": registry.providers[ep.provider].signup_url,
                "free_tier": registry.providers[ep.provider].free_tier,
            },
        )
        entry["models"] += 1
        if ep.status == STATUS_HEALTHY:
            entry["healthy"] += 1
        if ep.latency_ms:
            prev = entry["avg_latency_ms"]
            entry["avg_latency_ms"] = ep.latency_ms if prev is None else (prev + ep.latency_ms) // 2
    return {
        "registry": registry.stats(),
        "providers": by_provider,
        "traffic": usage.global_stats(),
        "anonymous_access": get_settings().allow_anonymous,
    }


@app.get("/v1/providers")
async def providers() -> dict[str, Any]:
    return {
        "data": [
            {
                "name": p.name,
                "label": p.label,
                "signup_url": p.signup_url,
                "free_tier": p.free_tier,
                "tos_note": p.tos_note,
                "shared_ok": p.shared_ok,
                "byok_fields": ["api_key", *p.requires],
                "models": sum(1 for e in registry.all_endpoints() if e.provider == p.name),
            }
            for p in registry.providers.values()
        ]
    }


@app.get("/v1/capacity")
async def capacity() -> dict[str, Any]:
    """Live free-tier capacity across every provider — the honest answer to
    'how do I know I'll never be charged?'. No paid tier is ever counted.

    daily_cap/rpm come from the catalog (documented free-tier limits); `used`
    is the in-memory daily request count from the router. `exhausted` flips when
    a provider has hit its documented daily cap (it's then deprioritized by routing).
    """
    settings = get_settings()
    from .operator_keys import operator_store
    used = router.daily_usage_snapshot()
    providers = []
    total_daily_cap = 0
    for p in registry.providers.values():
        cap = p.daily_cap
        prov_used = used.get(p.name, 0)
        remaining = max(0, cap - prov_used) if cap else None
        providers.append(
            {
                "name": p.name,
                "label": p.label,
                "daily_cap": cap,
                "rpm": p.rpm,
                "used_today": prov_used,
                "remaining_today": remaining,
                "exhausted": bool(cap and prov_used >= cap),
                "free_tier": p.free_tier,
                "cap_basis": p.cap_basis,
                "signup_url": p.signup_url,
            }
        )
        if cap:
            total_daily_cap += cap
    configured = sorted(operator_store.configured_providers())
    return {
        "allow_paid": settings.allow_paid,
        "guarantee": "FREE_ONLY" if not settings.allow_paid else "PAID_ALLOWED",
        "providers": providers,
        "configured_providers": configured,
        "configured_count": len(configured),
        "total_free_daily_cap": total_daily_cap,
        "exhausted_providers": [p["name"] for p in providers if p["exhausted"]],
    }


# ==========================================================================
# Dashboard API
# ==========================================================================
@app.post("/api/auth/signup")
async def signup(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        user = accounts.create_user(payload.get("email", ""), payload.get("password", ""))
        key = accounts.create_api_key(user["id"], "default")
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))
    return {
        "token": create_jwt({"sub": user["id"], "email": user["email"]}),
        "user": user,
        "api_key": key["key"],
    }


@app.post("/api/auth/login")
async def login(payload: dict[str, Any]) -> dict[str, Any]:
    try:
        user = accounts.authenticate(payload.get("email", ""), payload.get("password", ""))
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))
    return {"token": create_jwt({"sub": user["id"], "email": user["email"]}), "user": user}


@app.get("/api/me")
async def me(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    keys = accounts.list_api_keys(user["id"])
    subjects = [k["id"] for k in keys if not k["revoked"]]
    totals = {"minute": 0, "day": 0, "month": 0}
    for subject in subjects:
        for window, value in usage.usage_summary(subject).items():
            totals[window] += value
    settings = get_settings()
    return {
        "user": user,
        "api_keys": keys,
        "byok_keys": accounts.list_byok_keys(user["id"]),
        "usage": totals,
        "limits": {
            "daily": settings.default_daily_limit,
            "monthly": settings.default_monthly_limit,
            "rpm": settings.rpm_limit,
        },
        "stats": usage.user_stats(user["id"]),
        "configured_providers": sorted(key_pool.configured_providers(user["id"])),
    }


@app.post("/api/keys")
async def create_key(
    payload: dict[str, Any] | None = None, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    try:
        return accounts.create_api_key(user["id"], (payload or {}).get("name", "default"))
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))


@app.delete("/api/keys/{key_id}")
async def delete_key(key_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    try:
        accounts.revoke_api_key(user["id"], key_id)
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))
    return {"ok": True}


@app.post("/api/byok")
async def add_byok(
    payload: dict[str, Any], user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    extra = {k: v for k, v in payload.items() if k not in {"provider", "api_key", "label"}}
    try:
        result = accounts.add_byok_key(
            user["id"],
            payload.get("provider", ""),
            payload.get("api_key", ""),
            payload.get("label", ""),
            extra,
        )
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))
    registry.refresh_configured_status(key_pool.configured_providers(user["id"]))
    return result


@app.delete("/api/byok/{key_id}")
async def delete_byok(key_id: str, user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    try:
        accounts.delete_byok_key(user["id"], key_id)
    except accounts.AccountError as exc:
        raise HTTPException(exc.status, error_response(exc.message))
    return {"ok": True}


@app.get("/api/usage")
async def usage_log(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    return {"data": usage.recent_usage(user["id"])}


@app.post("/api/admin/refresh")
async def admin_refresh(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    """Any signed-in user can trigger a refresh; it only reads public catalogs."""
    discovery = await health.run_discovery()
    sweep = await health.run_health_sweep()
    return {"discovery": discovery, "health": sweep}


# ==========================================================================
# Operator keys + admin analytics
# (One operator key lights up the whole gateway for every user — no restart.)
# ==========================================================================
@app.post("/api/admin/operator-key")
async def set_operator_key(
    payload: dict[str, Any], user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    from .operator_keys import operator_store

    provider = (payload.get("provider") or "").strip().lower()
    api_key = (payload.get("api_key") or "").strip()
    try:
        operator_store.set_key(provider, api_key)
    except ValueError as exc:
        raise HTTPException(400, error_response(str(exc)))
    registry.refresh_configured_status(operator_store.configured_providers())
    return {
        "ok": True,
        "provider": provider,
        "hint": operator_store.list_metadata() and operator_store.list_metadata()[-1].get("hint"),
        "configured_providers": sorted(operator_store.configured_providers()),
    }


@app.delete("/api/admin/operator-key/{provider}")
async def delete_operator_key(
    provider: str, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    from .operator_keys import operator_store

    operator_store.delete_key(provider)
    registry.refresh_configured_status(operator_store.configured_providers())
    return {"ok": True, "configured_providers": sorted(operator_store.configured_providers())}


@app.get("/api/admin/stats")
async def admin_stats(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    """Signups, request traffic, and per-model usage across the whole gateway."""
    from .operator_keys import operator_store

    day_ago = db.now() - 86400
    total_users = db.query_one("SELECT COUNT(*) AS n FROM users")["n"]
    new_24h = db.query_one(
        "SELECT COUNT(*) AS n FROM users WHERE created_at >= ?", (day_ago,)
    )["n"]
    total_keys = db.query_one("SELECT COUNT(*) AS n FROM api_keys WHERE revoked = 0")["n"]

    traffic = db.query_one(
        """
        SELECT COUNT(*) AS requests,
               SUM(CASE WHEN status < 400 THEN 1 ELSE 0 END) AS ok,
               AVG(latency_ms) AS avg_latency
        FROM usage_log WHERE ts >= ?
        """,
        (day_ago,),
    )
    by_provider = db.query(
        """
        SELECT provider, COUNT(*) AS n,
               SUM(CASE WHEN status < 400 THEN 1 ELSE 0 END) AS ok
        FROM usage_log WHERE ts >= ? AND provider IS NOT NULL
        GROUP BY provider ORDER BY n DESC
        """,
        (day_ago,),
    )
    by_model = db.query(
        """
        SELECT served_model, COUNT(*) AS n
        FROM usage_log WHERE ts >= ? AND served_model IS NOT NULL
        GROUP BY served_model ORDER BY n DESC LIMIT 10
        """,
        (day_ago,),
    )
    return {
        "users": {"total": int(total_users), "new_24h": int(new_24h), "active_keys": int(total_keys)},
        "traffic_24h": {
            "requests": int(traffic["requests"] or 0),
            "success_rate": (
                round(int(traffic["ok"] or 0) / int(traffic["requests"]), 3)
                if traffic["requests"]
                else None
            ),
            "avg_latency_ms": int(traffic["avg_latency"]) if traffic["avg_latency"] else None,
        },
        "by_provider": [dict(r) for r in by_provider],
        "by_model": [dict(r) for r in by_model],
        "operator_keys": [
            {"provider": k["provider"], "hint": k["hint"]}
            for k in operator_store.list_metadata()
        ],
        "configured_providers": sorted(operator_store.configured_providers()),
    }


# ==========================================================================
# Builder API (Base44-style in-dashboard app generator, powered by FreewAI)
# ==========================================================================
class BuilderRequest(BaseModel):
    prompt: str = ""
    html: str = ""  # current code, for refine


@app.post("/api/builder/generate")
async def api_builder_generate(
    body: BuilderRequest, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    settings = get_settings()
    enforce_quota(
        Principal(
            user_id=user["id"], api_key_id=None, anon=False, subject=user["id"],
            daily_limit=settings.default_daily_limit,
            monthly_limit=settings.default_monthly_limit,
            rpm_limit=settings.rpm_limit, email=user.get("email"),
        )
    )
    try:
        return await builder_generate(body.prompt)
    except ValueError as exc:
        raise HTTPException(400, error_response(str(exc)))
    except RuntimeError as exc:
        raise HTTPException(502, error_response(str(exc), "upstream_error"))


@app.post("/api/builder/refine")
async def api_builder_refine(
    body: BuilderRequest, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    settings = get_settings()
    enforce_quota(
        Principal(
            user_id=user["id"], api_key_id=None, anon=False, subject=user["id"],
            daily_limit=settings.default_daily_limit,
            monthly_limit=settings.default_monthly_limit,
            rpm_limit=settings.rpm_limit, email=user.get("email"),
        )
    )
    try:
        return await builder_refine(body.html, body.prompt)
    except ValueError as exc:
        raise HTTPException(400, error_response(str(exc)))
    except RuntimeError as exc:
        raise HTTPException(502, error_response(str(exc), "upstream_error"))


# ==========================================================================
# Builder apps — "My Apps" workspace + instant free deploy/share
# ==========================================================================
class AppMeta(BaseModel):
    title: str = "Untitled app"
    app_type: str = "web"  # 'web' | 'ai-agent'


class AppBody(AppMeta):
    html: str = ""
    app_id: str | None = None  # set to update an existing app


@app.get("/api/builder/apps")
async def api_builder_apps(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    return {"apps": apps.list_apps(user["id"])}


@app.get("/api/builder/apps/{app_id}")
async def api_builder_apps_get(
    app_id: str, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    app = apps.get_app(app_id, user["id"])
    if not app:
        raise HTTPException(404, error_response("App not found."))
    return app


@app.post("/api/builder/apps")
async def api_builder_apps_create(
    body: AppBody, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    try:
        return apps.save_app(
            user["id"], body.title, body.html, body.app_type, body.app_id
        )
    except KeyError:
        raise HTTPException(404, error_response("App not found."))


@app.patch("/api/builder/apps/{app_id}")
async def api_builder_apps_patch(
    app_id: str, body: AppMeta, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    updated = apps.rename_app(app_id, user["id"], body.title)
    if not updated:
        raise HTTPException(404, error_response("App not found."))
    return updated


@app.post("/api/builder/apps/{app_id}/share")
async def api_builder_apps_share(
    app_id: str, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    updated = apps.set_shared(app_id, user["id"], True)
    if not updated:
        raise HTTPException(404, error_response("App not found."))
    return {"share_id": updated["share_id"]}


@app.post("/api/builder/apps/{app_id}/unshare")
async def api_builder_apps_unshare(
    app_id: str, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    updated = apps.set_shared(app_id, user["id"], False)
    if not updated:
        raise HTTPException(404, error_response("App not found."))
    return {"share_id": None}


@app.delete("/api/builder/apps/{app_id}")
async def api_builder_apps_delete(
    app_id: str, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    if not apps.delete_app(app_id, user["id"]):
        raise HTTPException(404, error_response("App not found."))
    return {"ok": True}


# Public, unauthenticated view of a shared app (Base44-style instant deploy).
@app.get("/apps/{share_id}", include_in_schema=False)
async def shared_app(share_id: str) -> FileResponse:
    app = apps.get_public_app(share_id)
    if not app:
        raise HTTPException(404, error_response("Shared app not found."))
    # Mint a scoped token so the shared app can call the gateway (streaming chat,
    # store) under the owner's identity/quota — without exposing the owner's
    # session or a raw API key in the served HTML.
    scoped = create_jwt({"sub": app["user_id"], "app": app["id"], "scope": "app"})
    html = app["html"]
    token_script = f'<script>window.__FREEWAI_TOKEN__={json.dumps(scoped)!r};</script>'
    if "<head" in html:
        html = html.replace("<head>", "<head>" + token_script, 1)
    else:
        html = token_script + html
    # Serve the user's HTML from a temp file so we never trust it as a route.
    import tempfile

    path = Path(tempfile.gettempdir()) / f"freewai_app_{share_id}.html"
    path.write_text(html, encoding="utf-8")
    return FileResponse(path, media_type="text/html")


# Builder runtime (window.freewai: streaming chat + backend store) served to apps.
@app.get("/builder-runtime.js", include_in_schema=False)
async def builder_runtime() -> FileResponse:
    return _serve("builder-runtime.js")


class AppDataBody(BaseModel):
    value: Any


# Per-app persistence. GET is safe to expose for shared apps (public state);
# PUT requires the app owner so strangers can't overwrite shared app data.
@app.get("/api/builder/apps/{app_id}/data/{key:path}")
async def api_builder_data_get(app_id: str, key: str) -> dict[str, Any]:
    app = apps.get_any_app(app_id)
    if not app:
        raise HTTPException(404, error_response("App not found."))
    return {"value": apps.app_get(app_id, key, "", "")}


@app.put("/api/builder/apps/{app_id}/data/{key:path}")
async def api_builder_data_put(
    app_id: str, key: str, body: AppDataBody, user: dict[str, Any] = Depends(current_user)
) -> dict[str, Any]:
    app = apps.get_app(app_id, user["id"])
    if not app:
        raise HTTPException(404, error_response("App not found."))
    apps.app_put(app_id, key, "", "", json.dumps(body.value))
    return {"ok": True}


# ==========================================================================
# Static UI
# ==========================================================================
def _serve(filename: str) -> FileResponse:
    path = get_settings().web_dir / filename
    if not path.is_file():
        raise HTTPException(404, error_response("Page not found."))
    return FileResponse(path)


@app.get("/", include_in_schema=False)
async def index() -> FileResponse:
    return _serve("index.html")


@app.get("/dashboard", include_in_schema=False)
async def dashboard() -> FileResponse:
    return _serve("dashboard.html")


@app.get("/admin", include_in_schema=False)
async def admin_page() -> FileResponse:
    return _serve("admin.html")


@app.get("/docs", include_in_schema=False)
async def docs_page() -> FileResponse:
    return _serve("docs.html")


@app.get("/models", include_in_schema=False)
async def models_page() -> FileResponse:
    return _serve("models.html")


@app.get("/builder", include_in_schema=False)
async def builder_page() -> FileResponse:
    return _serve("builder.html")


@app.get("/capacity", include_in_schema=False)
async def capacity_page() -> FileResponse:
    return _serve("capacity.html")


@app.get("/app.css", include_in_schema=False)
async def app_css() -> FileResponse:
    return _serve("app.css")


@app.get("/app.js", include_in_schema=False)
async def app_js() -> FileResponse:
    return _serve("app.js")
