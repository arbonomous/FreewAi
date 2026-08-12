"""The model registry: static catalog + runtime discovery + health state.

An "endpoint" is one (provider, model) pair — the unit the router picks from.
Endpoint ids look like `groq/llama-3.3-70b-versatile`.
"""

from __future__ import annotations

import json
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Iterable

from . import db
from .config import get_settings

REGISTRY_DIR = Path(__file__).resolve().parent / "catalog"
PROVIDERS_FILE = REGISTRY_DIR / "providers.json"
MODELS_FILE = REGISTRY_DIR / "models.json"

# Health status meanings:
#   healthy      - recent success, routable
#   degraded     - some failures, routable but deprioritized
#   down         - in cooldown after repeated failures, skipped
#   unconfigured - no API key available for this provider
STATUS_HEALTHY = "healthy"
STATUS_DEGRADED = "degraded"
STATUS_DOWN = "down"
STATUS_UNKNOWN = "unknown"
STATUS_UNCONFIGURED = "unconfigured"


@dataclass
class Provider:
    name: str
    label: str
    adapter: str
    base_url: str
    auth: str = "bearer"
    models_url: str | None = None
    openai_base_url: str | None = None
    signup_url: str = ""
    free_tier: str = ""
    tos_note: str = ""
    shared_ok: bool = False
    keyless: bool = False  # public endpoint that needs no credential at all
    chat_path: str = "/chat/completions"
    speed_score: float = 0.7
    rpm: int = 0
    daily_cap: int = 0
    cap_basis: str = ""  # how daily_cap was derived (honest provenance for the capacity view)
    requires: list[str] = field(default_factory=list)
    discovery: str | None = None
    extra_headers: dict[str, str] = field(default_factory=dict)

    @classmethod
    def from_json(cls, name: str, raw: dict[str, Any]) -> "Provider":
        return cls(
            name=name,
            label=raw.get("label", name.title()),
            adapter=raw.get("adapter", "openai"),
            base_url=raw["base_url"],
            auth=raw.get("auth", "bearer"),
            models_url=raw.get("models_url"),
            openai_base_url=raw.get("openai_base_url"),
            signup_url=raw.get("signup_url", ""),
            free_tier=raw.get("free_tier", ""),
            tos_note=raw.get("tos_note", ""),
            shared_ok=bool(raw.get("shared_ok", False)),
            keyless=bool(raw.get("keyless", False)),
            chat_path=raw.get("chat_path", "/chat/completions"),
            speed_score=float(raw.get("speed_score", 0.7)),
            rpm=int(raw.get("rpm", 0)),
            daily_cap=int(raw.get("daily_cap", 0)),
            cap_basis=raw.get("cap_basis", ""),
            requires=list(raw.get("requires", [])),
            discovery=raw.get("discovery"),
            extra_headers=dict(raw.get("extra_headers", {})),
        )


@dataclass
class Endpoint:
    """A concrete free model served by a concrete provider."""

    provider: str
    model_id: str
    family: str
    display_name: str
    ctx: int = 8192
    max_output: int = 4096
    caps: list[str] = field(default_factory=lambda: ["chat"])
    quality: float = 0.6
    tier: str = "free"
    source: str = "catalog"  # catalog | discovery

    # runtime health
    status: str = STATUS_UNKNOWN
    latency_ms: int | None = None
    success_count: int = 0
    failure_count: int = 0
    consecutive_failures: int = 0
    cooldown_until: int = 0
    last_checked: int | None = None
    last_error: str | None = None

    @property
    def id(self) -> str:
        return f"{self.provider}/{self.model_id}"

    def has_cap(self, cap: str) -> bool:
        return cap in self.caps

    @property
    def success_rate(self) -> float:
        total = self.success_count + self.failure_count
        if total < 3:
            return 0.85  # optimistic prior so new endpoints get a chance
        return self.success_count / total

    def is_available(self, now_ts: int | None = None) -> bool:
        now_ts = now_ts or int(time.time())
        if self.status in {STATUS_DOWN, STATUS_UNCONFIGURED}:
            return False
        return self.cooldown_until <= now_ts

    def to_public_dict(self) -> dict[str, Any]:
        return {
            "id": self.id,
            "provider": self.provider,
            "model": self.model_id,
            "family": self.family,
            "display_name": self.display_name,
            "context_length": self.ctx,
            "max_output_tokens": self.max_output,
            "capabilities": self.caps,
            "quality": round(self.quality, 3),
            "tier": self.tier,
            "source": self.source,
            "status": self.status,
            "latency_ms": self.latency_ms,
            "success_rate": round(self.success_rate, 3),
            "last_checked": self.last_checked,
            "last_error": self.last_error,
        }


class Registry:
    """Thread-safe in-memory catalog, persisted health, hot-reloadable."""

    @staticmethod
    def _is_allowed(ep: "Endpoint") -> bool:
        """Free-only enforcement. A model is routable only if its tier is "free",
        unless the operator has explicitly opted into paid providers.

        This is the kill-switch that guarantees the gateway can never incur cost:
        paid models are excluded both from the catalog (ingest) and from the
        candidate lists (read), so routing can never select them.
        """
        if get_settings().allow_paid:
            return True
        return ep.tier == "free"

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self.providers: dict[str, Provider] = {}
        self.endpoints: dict[str, Endpoint] = {}
        self.aliases: dict[str, dict[str, Any]] = {}
        self.loaded_at: int = 0

    # -- loading ----------------------------------------------------------
    def load(self) -> None:
        providers_raw = json.loads(PROVIDERS_FILE.read_text(encoding="utf-8"))["providers"]
        models_raw = json.loads(MODELS_FILE.read_text(encoding="utf-8"))

        with self._lock:
            self.providers = {
                name: Provider.from_json(name, raw) for name, raw in providers_raw.items()
            }
            self.aliases = models_raw.get("aliases", {})
            endpoints: dict[str, Endpoint] = {}
            for raw in models_raw.get("models", []):
                ep = self._endpoint_from_raw(raw, source="catalog")
                if ep.provider in self.providers:
                    endpoints[ep.id] = ep
            self.endpoints = endpoints
            self.loaded_at = int(time.time())

        self._load_discovered()
        self._load_health()
        self.refresh_configured_status()

    @staticmethod
    def _endpoint_from_raw(raw: dict[str, Any], source: str) -> Endpoint:
        model_id = raw["id"]
        return Endpoint(
            provider=raw["provider"],
            model_id=model_id,
            family=raw.get("family") or model_id.split("/")[-1].replace(":free", ""),
            display_name=raw.get("display_name") or model_id,
            ctx=int(raw.get("ctx", 8192)),
            max_output=int(raw.get("max_output", 4096)),
            caps=list(raw.get("caps", ["chat"])),
            quality=float(raw.get("quality", 0.6)),
            tier=raw.get("tier", "free"),
            source=source,
        )

    def _load_discovered(self) -> None:
        try:
            rows = db.query("SELECT endpoint_id, provider, payload FROM discovered_models")
        except Exception:
            return
        with self._lock:
            for row in rows:
                if row["endpoint_id"] in self.endpoints:
                    continue
                payload = db.json_loads(row["payload"], None)
                if not payload or payload.get("provider") not in self.providers:
                    continue
                ep = self._endpoint_from_raw(payload, source="discovery")
                self.endpoints[ep.id] = ep

    def _load_health(self) -> None:
        try:
            rows = db.query("SELECT * FROM endpoint_health")
        except Exception:
            return
        with self._lock:
            for row in rows:
                ep = self.endpoints.get(row["endpoint_id"])
                if not ep:
                    continue
                ep.status = row["status"]
                ep.latency_ms = row["latency_ms"]
                ep.success_count = row["success_count"]
                ep.failure_count = row["failure_count"]
                ep.consecutive_failures = row["consecutive_failures"]
                ep.cooldown_until = row["cooldown_until"]
                ep.last_checked = row["last_checked"]
                ep.last_error = row["last_error"]

    # -- mutation ---------------------------------------------------------
    def upsert_discovered(self, records: Iterable[dict[str, Any]]) -> int:
        """Merge freshly discovered models into the catalog. Returns new count."""
        added = 0
        ts = db.now()
        rows: list[tuple[Any, ...]] = []
        with self._lock:
            for raw in records:
                if raw.get("provider") not in self.providers:
                    continue
                ep = self._endpoint_from_raw(raw, source="discovery")
                # Free-only enforcement at ingest: never persist a paid model
                # into the catalog, so it can't be routed later.
                if not self._is_allowed(ep):
                    continue
                rows.append((ep.id, ep.provider, json.dumps(raw), ts, ts))
                if ep.id not in self.endpoints:
                    self.endpoints[ep.id] = ep
                    added += 1
        if rows:
            db.execute_many(
                """
                INSERT INTO discovered_models (endpoint_id, provider, payload, first_seen, last_seen)
                VALUES (?, ?, ?, ?, ?)
                ON CONFLICT(endpoint_id) DO UPDATE SET payload=excluded.payload,
                                                       last_seen=excluded.last_seen
                """,
                rows,
            )
        return added

    def record_result(
        self, endpoint_id: str, ok: bool, latency_ms: int | None, error: str | None = None
    ) -> None:
        """Update health after a real request (or a health probe)."""
        with self._lock:
            ep = self.endpoints.get(endpoint_id)
            if not ep:
                return
            ep.last_checked = int(time.time())
            if ok:
                ep.success_count += 1
                ep.consecutive_failures = 0
                ep.cooldown_until = 0
                ep.last_error = None
                ep.status = STATUS_HEALTHY
                if latency_ms is not None:
                    prev = ep.latency_ms
                    # EWMA keeps the score stable across a single slow response.
                    ep.latency_ms = latency_ms if prev is None else int(0.7 * prev + 0.3 * latency_ms)
            else:
                ep.failure_count += 1
                ep.consecutive_failures += 1
                ep.last_error = (error or "")[:300]
                if ep.consecutive_failures >= 3:
                    ep.status = STATUS_DOWN
                    # Exponential backoff capped at 30 minutes.
                    backoff = min(1800, 60 * (2 ** (ep.consecutive_failures - 3)))
                    ep.cooldown_until = int(time.time()) + backoff
                else:
                    ep.status = STATUS_DEGRADED
            snapshot = ep
        self._persist_health(snapshot)

    def mark_rate_limited(self, endpoint_id: str, retry_after: int = 60) -> None:
        with self._lock:
            ep = self.endpoints.get(endpoint_id)
            if not ep:
                return
            ep.cooldown_until = int(time.time()) + max(5, min(retry_after, 3600))
            ep.status = STATUS_DEGRADED
            ep.failure_count += 1
            ep.last_error = f"rate limited, cooling down {retry_after}s"
            ep.last_checked = int(time.time())
            snapshot = ep
        self._persist_health(snapshot)

    @staticmethod
    def _persist_health(ep: Endpoint) -> None:
        try:
            db.execute(
                """
                INSERT INTO endpoint_health (endpoint_id, provider, model_id, status, latency_ms,
                    success_count, failure_count, consecutive_failures, cooldown_until,
                    last_checked, last_error)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT(endpoint_id) DO UPDATE SET
                    status=excluded.status, latency_ms=excluded.latency_ms,
                    success_count=excluded.success_count, failure_count=excluded.failure_count,
                    consecutive_failures=excluded.consecutive_failures,
                    cooldown_until=excluded.cooldown_until,
                    last_checked=excluded.last_checked, last_error=excluded.last_error
                """,
                (
                    ep.id,
                    ep.provider,
                    ep.model_id,
                    ep.status,
                    ep.latency_ms,
                    ep.success_count,
                    ep.failure_count,
                    ep.consecutive_failures,
                    ep.cooldown_until,
                    ep.last_checked,
                    ep.last_error,
                ),
            )
        except Exception:
            # Health persistence must never break a live request.
            pass

    def refresh_configured_status(self, extra_providers: set[str] | None = None) -> None:
        """Mark endpoints without any usable key as `unconfigured`."""
        settings = get_settings()
        available = {p for p in settings.shared_keys if settings.keys_for(p)}
        # Keyless providers need no credential, so they are always available.
        available |= {name for name, p in self.providers.items() if p.keyless}
        if extra_providers:
            available |= extra_providers
        with self._lock:
            for ep in self.endpoints.values():
                configured = ep.provider in available
                if not configured:
                    ep.status = STATUS_UNCONFIGURED
                elif ep.status == STATUS_UNCONFIGURED:
                    ep.status = STATUS_UNKNOWN

    # -- reads ------------------------------------------------------------
    def get(self, endpoint_id: str) -> Endpoint | None:
        with self._lock:
            ep = self.endpoints.get(endpoint_id)
            if ep is None or not self._is_allowed(ep):
                return None
            return ep

    def all_endpoints(self) -> list[Endpoint]:
        with self._lock:
            return [e for e in self.endpoints.values() if self._is_allowed(e)]

    def by_family(self, family: str) -> list[Endpoint]:
        family = family.lower()
        with self._lock:
            return [
                e
                for e in self.endpoints.values()
                if e.family.lower() == family and self._is_allowed(e)
            ]

    def resolve(self, model: str) -> list[Endpoint]:
        """Turn a user-supplied model string into candidate endpoints.

        Accepts: exact endpoint id (`groq/llama-3.3-70b-versatile`), a family
        alias (`llama-3.3-70b`), a bare upstream model id, or "" for anything.
        Paid models are excluded unless FREEWAI_ALLOW_PAID is set.
        """
        model = (model or "").strip()
        if not model or model.lower() in {"auto", "any", "free"}:
            return self.all_endpoints()

        exact = self.get(model)
        if exact:
            return [exact]

        fam = [e for e in self.by_family(model) if self._is_allowed(e)]
        if fam:
            return fam

        lowered = model.lower()
        with self._lock:
            by_model_id = [
                e
                for e in self.endpoints.values()
                if e.model_id.lower() == lowered and self._is_allowed(e)
            ]
            if by_model_id:
                return by_model_id
            # last resort: substring match so `gpt-oss` finds `gpt-oss-120b`
            return [
                e
                for e in self.endpoints.values()
                if (lowered in e.model_id.lower() or lowered in e.family.lower())
                and self._is_allowed(e)
            ]

    def families(self) -> dict[str, list[Endpoint]]:
        out: dict[str, list[Endpoint]] = {}
        for ep in self.all_endpoints():
            out.setdefault(ep.family, []).append(ep)
        return out

    def stats(self) -> dict[str, Any]:
        eps = self.all_endpoints()
        return {
            "providers": len(self.providers),
            "endpoints": len(eps),
            "families": len(self.families()),
            "healthy": sum(1 for e in eps if e.status == STATUS_HEALTHY),
            "degraded": sum(1 for e in eps if e.status == STATUS_DEGRADED),
            "down": sum(1 for e in eps if e.status == STATUS_DOWN),
            "unconfigured": sum(1 for e in eps if e.status == STATUS_UNCONFIGURED),
            "loaded_at": self.loaded_at,
        }


registry = Registry()
