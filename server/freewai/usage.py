"""Quota enforcement and anonymized usage logging."""

from __future__ import annotations

import time
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Any

from . import db
from .config import get_settings


@dataclass
class QuotaStatus:
    allowed: bool
    reason: str = ""
    limit: int = 0
    used: int = 0
    window: str = "day"

    @property
    def remaining(self) -> int:
        return max(0, self.limit - self.used)


def _buckets(ts: int | None = None) -> dict[str, str]:
    dt = datetime.fromtimestamp(ts or time.time(), tz=timezone.utc)
    return {
        "minute": dt.strftime("%Y-%m-%dT%H:%M"),
        "day": dt.strftime("%Y-%m-%d"),
        "month": dt.strftime("%Y-%m"),
    }


def _count(subject: str, window: str, bucket: str) -> int:
    row = db.query_one(
        "SELECT count FROM quota_counters WHERE subject=? AND window=? AND bucket=?",
        (subject, window, bucket),
    )
    return int(row["count"]) if row else 0


def increment(subject: str, ts: int | None = None) -> None:
    buckets = _buckets(ts)
    db.execute_many(
        """
        INSERT INTO quota_counters (subject, window, bucket, count) VALUES (?, ?, ?, 1)
        ON CONFLICT(subject, window, bucket) DO UPDATE SET count = count + 1
        """,
        [(subject, w, b) for w, b in buckets.items()],
    )


def check(subject: str, daily_limit: int, monthly_limit: int, rpm_limit: int) -> QuotaStatus:
    buckets = _buckets()

    if rpm_limit > 0:
        used = _count(subject, "minute", buckets["minute"])
        if used >= rpm_limit:
            return QuotaStatus(
                False, f"Rate limit: {rpm_limit} requests/minute.", rpm_limit, used, "minute"
            )

    if daily_limit > 0:
        used = _count(subject, "day", buckets["day"])
        if used >= daily_limit:
            return QuotaStatus(
                False, f"Daily free quota reached ({daily_limit} requests).", daily_limit, used, "day"
            )

    if monthly_limit > 0:
        used_month = _count(subject, "month", buckets["month"])
        if used_month >= monthly_limit:
            return QuotaStatus(
                False,
                f"Monthly free quota reached ({monthly_limit} requests).",
                monthly_limit,
                used_month,
                "month",
            )

    return QuotaStatus(
        True, "", daily_limit, _count(subject, "day", buckets["day"]) if daily_limit else 0, "day"
    )


def usage_summary(subject: str) -> dict[str, int]:
    buckets = _buckets()
    return {
        "minute": _count(subject, "minute", buckets["minute"]),
        "day": _count(subject, "day", buckets["day"]),
        "month": _count(subject, "month", buckets["month"]),
    }


def anonymous_limits() -> tuple[int, int, int]:
    s = get_settings()
    return s.anon_daily_limit, s.anon_daily_limit * 5, max(5, s.rpm_limit // 4)


def log_request(
    *,
    api_key_id: str | None,
    user_id: str | None,
    anon_hash: str | None,
    requested_model: str,
    served_model: str | None,
    provider: str | None,
    status: int,
    latency_ms: int,
    prompt_tokens: int = 0,
    completion_tokens: int = 0,
    attempts: int = 1,
    error: str | None = None,
) -> None:
    """Record a request. Prompt and completion text are never stored."""
    try:
        db.execute(
            """
            INSERT INTO usage_log (ts, api_key_id, user_id, anon_hash, requested_model,
                served_model, provider, status, latency_ms, prompt_tokens, completion_tokens,
                attempts, error)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                db.now(),
                api_key_id,
                user_id,
                anon_hash,
                requested_model,
                served_model,
                provider,
                status,
                latency_ms,
                prompt_tokens,
                completion_tokens,
                attempts,
                (error or "")[:300] or None,
            ),
        )
    except Exception:
        pass  # telemetry must never break a request


def recent_usage(user_id: str, limit: int = 50) -> list[dict[str, Any]]:
    rows = db.query(
        """
        SELECT ts, requested_model, served_model, provider, status, latency_ms,
               prompt_tokens, completion_tokens, attempts, error
        FROM usage_log WHERE user_id = ? ORDER BY ts DESC LIMIT ?
        """,
        (user_id, limit),
    )
    return [dict(r) for r in rows]


def user_stats(user_id: str) -> dict[str, Any]:
    day_ago = db.now() - 86400
    row = db.query_one(
        """
        SELECT COUNT(*) AS requests,
               SUM(CASE WHEN status < 400 THEN 1 ELSE 0 END) AS ok,
               AVG(latency_ms) AS avg_latency,
               SUM(prompt_tokens + completion_tokens) AS tokens
        FROM usage_log WHERE user_id = ? AND ts >= ?
        """,
        (user_id, day_ago),
    )
    data = dict(row) if row else {}
    requests = int(data.get("requests") or 0)
    ok = int(data.get("ok") or 0)
    top = db.query(
        """
        SELECT served_model, COUNT(*) AS n FROM usage_log
        WHERE user_id = ? AND ts >= ? AND served_model IS NOT NULL
        GROUP BY served_model ORDER BY n DESC LIMIT 5
        """,
        (user_id, day_ago),
    )
    return {
        "requests_24h": requests,
        "success_rate": round(ok / requests, 3) if requests else None,
        "avg_latency_ms": int(data["avg_latency"]) if data.get("avg_latency") else None,
        "tokens_24h": int(data.get("tokens") or 0),
        "top_models": [{"model": r["served_model"], "requests": r["n"]} for r in top],
    }


def global_stats() -> dict[str, Any]:
    day_ago = db.now() - 86400
    row = db.query_one(
        """
        SELECT COUNT(*) AS requests,
               SUM(CASE WHEN status < 400 THEN 1 ELSE 0 END) AS ok,
               AVG(latency_ms) AS avg_latency
        FROM usage_log WHERE ts >= ?
        """,
        (day_ago,),
    )
    data = dict(row) if row else {}
    requests = int(data.get("requests") or 0)
    return {
        "requests_24h": requests,
        "success_rate": round(int(data.get("ok") or 0) / requests, 3) if requests else None,
        "avg_latency_ms": int(data["avg_latency"]) if data.get("avg_latency") else None,
    }
