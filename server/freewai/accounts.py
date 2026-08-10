"""User accounts, FreewAI API keys, and BYOK provider keys."""

from __future__ import annotations

import json
import re
import uuid
from typing import Any

from . import db
from .config import get_settings
from .security import (
    encrypt_secret,
    generate_api_key,
    hash_api_key,
    hash_password,
    key_prefix,
    secret_hint,
    verify_password,
)

EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class AccountError(Exception):
    def __init__(self, message: str, status: int = 400) -> None:
        super().__init__(message)
        self.message = message
        self.status = status


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:20]}"


# --------------------------------------------------------------------------
# Users
# --------------------------------------------------------------------------
def create_user(email: str, password: str) -> dict[str, Any]:
    email = (email or "").strip().lower()
    if not EMAIL_RE.match(email):
        raise AccountError("Enter a valid email address.")
    if len(password or "") < 8:
        raise AccountError("Password must be at least 8 characters.")
    if db.query_one("SELECT id FROM users WHERE email = ?", (email,)):
        raise AccountError("An account with that email already exists.", 409)

    user_id = _new_id("usr")
    db.execute(
        "INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)",
        (user_id, email, hash_password(password), db.now()),
    )
    return {"id": user_id, "email": email}


def authenticate(email: str, password: str) -> dict[str, Any]:
    row = db.query_one("SELECT * FROM users WHERE email = ?", ((email or "").strip().lower(),))
    if not row or not verify_password(password, row["password_hash"]):
        raise AccountError("Incorrect email or password.", 401)
    return {"id": row["id"], "email": row["email"]}


def upsert_github_user(login: str, email: str | None) -> dict[str, Any]:
    row = db.query_one("SELECT * FROM users WHERE github_login = ?", (login,))
    if row:
        return {"id": row["id"], "email": row["email"], "github_login": login}
    user_id = _new_id("usr")
    db.execute(
        "INSERT INTO users (id, email, github_login, created_at) VALUES (?, ?, ?, ?)",
        (user_id, email, login, db.now()),
    )
    return {"id": user_id, "email": email, "github_login": login}


def get_user(user_id: str) -> dict[str, Any] | None:
    row = db.query_one("SELECT id, email, github_login, created_at FROM users WHERE id = ?", (user_id,))
    return db.row_to_dict(row)


# --------------------------------------------------------------------------
# FreewAI API keys
# --------------------------------------------------------------------------
def create_api_key(user_id: str, name: str = "default") -> dict[str, Any]:
    existing = db.query_one(
        "SELECT COUNT(*) AS n FROM api_keys WHERE user_id = ? AND revoked = 0", (user_id,)
    )
    if existing and int(existing["n"]) >= 10:
        raise AccountError("You already have 10 active keys. Revoke one first.")

    settings = get_settings()
    raw_key = generate_api_key()
    key_id = _new_id("key")
    db.execute(
        """
        INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, daily_limit,
                              monthly_limit, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            key_id,
            user_id,
            (name or "default").strip()[:60],
            key_prefix(raw_key),
            hash_api_key(raw_key),
            settings.default_daily_limit,
            settings.default_monthly_limit,
            db.now(),
        ),
    )
    # The full key is shown exactly once — only its hash is stored.
    return {"id": key_id, "name": name, "key": raw_key, "prefix": key_prefix(raw_key)}


def list_api_keys(user_id: str) -> list[dict[str, Any]]:
    rows = db.query(
        """
        SELECT id, name, key_prefix, daily_limit, monthly_limit, revoked, created_at, last_used_at
        FROM api_keys WHERE user_id = ? ORDER BY created_at DESC
        """,
        (user_id,),
    )
    return [dict(r) for r in rows]


def revoke_api_key(user_id: str, key_id: str) -> None:
    cur = db.execute(
        "UPDATE api_keys SET revoked = 1 WHERE id = ? AND user_id = ?", (key_id, user_id)
    )
    if cur.rowcount == 0:
        raise AccountError("Key not found.", 404)


def lookup_api_key(raw_key: str) -> dict[str, Any] | None:
    row = db.query_one(
        """
        SELECT k.*, u.email FROM api_keys k
        JOIN users u ON u.id = k.user_id
        WHERE k.key_hash = ? AND k.revoked = 0
        """,
        (hash_api_key(raw_key),),
    )
    if not row:
        return None
    db.execute("UPDATE api_keys SET last_used_at = ? WHERE id = ?", (db.now(), row["id"]))
    return dict(row)


# --------------------------------------------------------------------------
# BYOK provider keys
# --------------------------------------------------------------------------
def add_byok_key(
    user_id: str, provider: str, api_key: str, label: str = "", extra: dict[str, Any] | None = None
) -> dict[str, Any]:
    from .registry import registry

    provider = (provider or "").strip().lower()
    if provider not in registry.providers:
        raise AccountError(f"Unknown provider '{provider}'.")
    api_key = (api_key or "").strip()
    if len(api_key) < 8:
        raise AccountError("That does not look like a valid API key.")

    extra = extra or {}
    for field in registry.providers[provider].requires:
        if not extra.get(field):
            raise AccountError(f"{provider} also requires '{field}'.")

    row_id = _new_id("byok")
    db.execute(
        """
        INSERT INTO byok_keys (id, user_id, provider, label, encrypted_key, hint, extra, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            row_id,
            user_id,
            provider,
            (label or provider).strip()[:60],
            encrypt_secret(api_key),
            secret_hint(api_key),
            json.dumps(extra),
            db.now(),
        ),
    )
    return {"id": row_id, "provider": provider, "hint": secret_hint(api_key)}


def list_byok_keys(user_id: str) -> list[dict[str, Any]]:
    rows = db.query(
        """
        SELECT id, provider, label, hint, extra, disabled, created_at
        FROM byok_keys WHERE user_id = ? ORDER BY created_at DESC
        """,
        (user_id,),
    )
    out = []
    for r in rows:
        item = dict(r)
        item["extra"] = db.json_loads(item.get("extra"), {})
        out.append(item)
    return out


def delete_byok_key(user_id: str, key_id: str) -> None:
    cur = db.execute("DELETE FROM byok_keys WHERE id = ? AND user_id = ?", (key_id, user_id))
    if cur.rowcount == 0:
        raise AccountError("Key not found.", 404)
