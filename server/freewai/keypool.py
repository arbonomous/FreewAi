"""Credential resolution: shared service keys + per-user BYOK, load balanced.

For each (provider, user) the pool returns candidate credentials in priority
order — the user's own keys first (their quota, their rules), then any shared
keys the operator configured. Round-robin spreads load across keys of the same
provider and a short cooldown parks keys that just got rate limited.
"""

from __future__ import annotations

import itertools
import threading
import time
from dataclasses import dataclass, field
from typing import Any

from . import db
from .config import get_settings
from .security import decrypt_secret


@dataclass
class Credential:
    provider: str
    api_key: str
    source: str  # "byok" | "shared"
    ref: str  # byok row id, or "shared:<index>"
    extra: dict[str, Any] = field(default_factory=dict)

    @property
    def pool_id(self) -> str:
        return f"{self.provider}:{self.ref}"


class KeyPool:
    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._counters: dict[str, itertools.count] = {}
        self._cooldowns: dict[str, float] = {}

    # -- cooldowns --------------------------------------------------------
    def penalize(self, cred: Credential, seconds: int = 60) -> None:
        with self._lock:
            self._cooldowns[cred.pool_id] = time.time() + max(5, min(seconds, 3600))

    def _is_cool(self, cred: Credential) -> bool:
        return self._cooldowns.get(cred.pool_id, 0) <= time.time()

    def _rotate(self, provider: str, creds: list[Credential]) -> list[Credential]:
        """Round-robin so repeated requests don't hammer the first key."""
        if len(creds) < 2:
            return creds
        with self._lock:
            counter = self._counters.setdefault(provider, itertools.count())
            offset = next(counter) % len(creds)
        return creds[offset:] + creds[:offset]

    # -- lookups ----------------------------------------------------------
    def _is_keyless(self, provider: str) -> bool:
        """True for public endpoints that need no credential at all."""
        from .registry import registry

        p = registry.providers.get(provider)
        return bool(p and p.keyless)

    def shared_credentials(self, provider: str) -> list[Credential]:
        # A keyless provider is always usable — hand back a placeholder
        # credential so the rest of the pipeline needs no special casing.
        if self._is_keyless(provider):
            return [Credential(provider=provider, api_key="", source="keyless", ref="keyless")]
        # Runtime operator keys (set via the admin UI) take precedence over
        # the frozen startup .env values, so adding a key needs no restart.
        settings = get_settings()
        from .operator_keys import operator_store

        keys = operator_store.keys_for(provider)
        if not keys:
            keys = settings.keys_for(provider)  # fallback: .env FREEWAI_KEY_*
        extra: dict[str, Any] = {}
        if provider == "cloudflare" and settings.cloudflare_account_id:
            extra["account_id"] = settings.cloudflare_account_id
        keys = self._rotate(provider, keys)
        return [
            Credential(provider=provider, api_key=k, source="shared", ref=f"shared:{i}", extra=extra)
            for i, k in enumerate(keys)
        ]

    def byok_credentials(self, user_id: str | None, provider: str) -> list[Credential]:
        if not user_id:
            return []
        rows = db.query(
            """
            SELECT id, encrypted_key, extra FROM byok_keys
            WHERE user_id = ? AND provider = ? AND disabled = 0
            ORDER BY created_at ASC
            """,
            (user_id, provider),
        )
        out: list[Credential] = []
        for row in rows:
            plain = decrypt_secret(row["encrypted_key"])
            if not plain:
                continue
            out.append(
                Credential(
                    provider=provider,
                    api_key=plain,
                    source="byok",
                    ref=row["id"],
                    extra=db.json_loads(row["extra"], {}),
                )
            )
        return out

    def candidates(self, provider: str, user_id: str | None) -> list[Credential]:
        """BYOK first, then shared; cooled-down keys move to the back."""
        creds = self._rotate(provider, self.byok_credentials(user_id, provider))
        creds += self._rotate(provider, self.shared_credentials(provider))
        if not creds:
            return []
        ready = [c for c in creds if self._is_cool(c)]
        parked = [c for c in creds if not self._is_cool(c)]
        return ready + parked

    def has_any(self, provider: str, user_id: str | None) -> bool:
        return bool(self.candidates(provider, user_id))

    def configured_providers(self, user_id: str | None) -> set[str]:
        from .operator_keys import operator_store
        from .registry import registry

        settings = get_settings()
        out = {p for p in settings.shared_keys if settings.keys_for(p)}
        out |= operator_store.configured_providers()  # runtime-set operator keys
        out |= {name for name, p in registry.providers.items() if p.keyless}
        if user_id:
            rows = db.query(
                "SELECT DISTINCT provider FROM byok_keys WHERE user_id = ? AND disabled = 0",
                (user_id,),
            )
            out |= {r["provider"] for r in rows}
        return out


key_pool = KeyPool()
