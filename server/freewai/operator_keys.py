"""Operator (shared) provider keys, settable at runtime with no restart.

The original design only read shared keys from environment/.env at process
startup (frozen in Settings). That forced an .env edit + server reboot to add
the one provider key that lights up the whole gateway. This module fixes that:
the operator pastes a key in the admin UI, it is encrypted and persisted to the
database, and it becomes live immediately — no restart, no .env, no card.

BYOK (per-user keys) is a separate concern handled in accounts.py; this is the
service-managed key that every user (anonymous or signed-in) routes through.
"""

from __future__ import annotations

import itertools
import threading
import time
from dataclasses import dataclass

from . import db
from .registry import registry
from .security import decrypt_secret, decrypt_secret_legacy, encrypt_secret, secret_hint


@dataclass
class OperatorKey:
    provider: str
    hint: str
    added_at: int


class OperatorKeyStore:
    """In-memory mirror of shared keys, backed by the `operator_keys` table.

    The DB is loaded lazily on first access (not at import time) so importing
    this module never opens a database connection or caches settings.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._by_provider: dict[str, list[str]] = {}
        self._counters: dict[str, itertools.count] = {}
        self._loaded = False

    def _ensure_loaded(self) -> None:
        if not self._loaded:
            self._load_from_db()
            self._loaded = True

    def _load_from_db(self) -> None:
        rows = db.query(
            "SELECT provider, encrypted_key FROM operator_keys WHERE disabled = 0 "
            "ORDER BY added_at ASC"
        )
        with self._lock:
            self._by_provider = {}
            for row in rows:
                key = decrypt_secret(row["encrypted_key"])
                # Migrate keys written by the old Fernet (cryptography) scheme
                # to the pure-Python format in place, so a future read is clean.
                if key is None:
                    legacy = decrypt_secret_legacy(row["encrypted_key"])
                    if legacy:
                        encrypted = encrypt_secret(legacy)
                        db.execute(
                            "UPDATE operator_keys SET encrypted_key = ? WHERE provider = ? "
                            "AND encrypted_key = ?",
                            (encrypted, row["provider"], row["encrypted_key"]),
                        )
                        key = legacy
                if key:
                    self._by_provider.setdefault(row["provider"], []).append(key)

    def set_key(self, provider: str, api_key: str) -> None:
        provider = (provider or "").strip().lower()
        if provider not in registry.providers:
            raise ValueError(f"Unknown provider '{provider}'.")
        api_key = (api_key or "").strip()
        if len(api_key) < 8:
            raise ValueError("That does not look like a valid API key.")

        encrypted = encrypt_secret(api_key)
        with self._lock:
            # Replace this provider's keys wholesale — single operator key model.
            db.execute(
                "UPDATE operator_keys SET disabled = 1 WHERE provider = ?", (provider,)
            )
            db.execute(
                "INSERT INTO operator_keys (provider, encrypted_key, hint, added_at) "
                "VALUES (?, ?, ?, ?)",
                (provider, encrypted, secret_hint(api_key), int(time.time())),
            )
            self._by_provider[provider] = [api_key]

    def delete_key(self, provider: str) -> None:
        provider = (provider or "").strip().lower()
        with self._lock:
            db.execute(
                "UPDATE operator_keys SET disabled = 1 WHERE provider = ?", (provider,)
            )
            self._by_provider.pop(provider, None)

    def keys_for(self, provider: str) -> list[str]:
        self._ensure_loaded()
        with self._lock:
            return list(self._by_provider.get(provider, []))

    def configured_providers(self) -> set[str]:
        self._ensure_loaded()
        with self._lock:
            return {p for p, ks in self._by_provider.items() if ks}

    def rotate(self, provider: str, keys: list[str]) -> list[str]:
        """Round-robin so repeated requests don't hammer one key."""
        if len(keys) < 2:
            return keys
        with self._lock:
            counter = self._counters.setdefault(provider, itertools.count())
            offset = next(counter) % len(keys)
        return keys[offset:] + keys[:offset]

    def list_metadata(self) -> list[dict]:
        self._ensure_loaded()
        with self._lock:
            return [
                {"provider": p, "hint": secret_hint(ks[0]) if ks else "", "count": len(ks)}
                for p, ks in self._by_provider.items()
            ]


operator_store = OperatorKeyStore()
