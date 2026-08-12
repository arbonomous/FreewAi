"""Request authentication: FreewAI API keys, dashboard JWTs, anonymous access."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from fastapi import Header, HTTPException, Request

from . import accounts, usage
from .config import get_settings
from .schemas import error_response
from .security import anon_hash, verify_jwt


@dataclass
class Principal:
    """Whoever is making this request."""

    user_id: str | None
    api_key_id: str | None
    anon: bool
    subject: str  # quota bucket key
    daily_limit: int
    monthly_limit: int
    rpm_limit: int
    anon_hash: str | None = None
    email: str | None = None


def _bearer(authorization: str | None) -> str | None:
    if not authorization:
        return None
    parts = authorization.split(None, 1)
    if len(parts) == 2 and parts[0].lower() == "bearer":
        return parts[1].strip()
    return authorization.strip() or None


def client_ip(request: Request) -> str:
    forwarded = request.headers.get("cf-connecting-ip") or request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def authenticate_request(request: Request, authorization: str | None) -> Principal:
    """Resolve the caller. Accepts an `fw-` API key OR a dashboard session JWT.

    Both the OpenAI-compatible API and the dashboard share one identity system,
    so a user logged into the dashboard can also call the API with the same
    session token (and vice versa). Raises 401 if anonymous access is disabled
    and no valid credential is presented.
    """
    settings = get_settings()
    token = _bearer(authorization) or request.headers.get("x-api-key")

    if token:
        # 1) API key (the primary machine-to-machine credential).
        record = accounts.lookup_api_key(token)
        if record:
            return Principal(
                user_id=record["user_id"],
                api_key_id=record["id"],
                anon=False,
                subject=record["id"],
                daily_limit=record["daily_limit"],
                monthly_limit=record["monthly_limit"],
                rpm_limit=settings.rpm_limit,
                email=record.get("email"),
            )
        # 2) Dashboard session JWT (same user, same identity).
        payload = verify_jwt(token)
        if payload and payload.get("sub"):
            user = accounts.get_user(payload["sub"])
            if user:
                return Principal(
                    user_id=user["id"],
                    api_key_id=None,
                    anon=False,
                    subject=user["id"],
                    daily_limit=settings.default_daily_limit,
                    monthly_limit=settings.default_monthly_limit,
                    rpm_limit=settings.rpm_limit,
                    email=user.get("email"),
                )
        raise HTTPException(
            status_code=401,
            detail=error_response(
                "Invalid FreewAI API key or session. Create one at /dashboard.",
                "authentication_error",
                "invalid_api_key",
            ),
        )

    if not settings.allow_anonymous:
        raise HTTPException(
            status_code=401,
            detail=error_response(
                "Missing API key. Get a free one at /dashboard.",
                "authentication_error",
                "missing_api_key",
            ),
        )

    daily, monthly, rpm = usage.anonymous_limits()
    ahash = anon_hash(client_ip(request))
    return Principal(
        user_id=None,
        api_key_id=None,
        anon=True,
        subject=f"anon:{ahash}",
        daily_limit=daily,
        monthly_limit=monthly,
        rpm_limit=rpm,
        anon_hash=ahash,
    )


async def require_principal(
    request: Request, authorization: str | None = Header(default=None)
) -> Principal:
    return authenticate_request(request, authorization)


def enforce_quota(principal: Principal) -> usage.QuotaStatus:
    status = usage.check(
        principal.subject, principal.daily_limit, principal.monthly_limit, principal.rpm_limit
    )
    if not status.allowed:
        hint = (
            " Sign up for a free API key to get a much higher limit: /dashboard"
            if principal.anon
            else " Limits reset at 00:00 UTC."
        )
        raise HTTPException(
            status_code=429,
            detail=error_response(status.reason + hint, "rate_limit_error", "quota_exceeded"),
            headers={"Retry-After": "60" if status.window == "minute" else "3600"},
        )
    return status


# --------------------------------------------------------------------------
# Dashboard session auth
# --------------------------------------------------------------------------
def current_user(request: Request) -> dict[str, Any]:
    token = _bearer(request.headers.get("authorization"))
    if not token:
        token = request.cookies.get("freewai_session")
    payload = verify_jwt(token) if token else None
    if not payload or not payload.get("sub"):
        raise HTTPException(status_code=401, detail=error_response("Sign in required.", "authentication_error"))
    user = accounts.get_user(payload["sub"])
    if not user:
        raise HTTPException(status_code=401, detail=error_response("Session expired.", "authentication_error"))
    return user
