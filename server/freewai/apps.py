"""Builder app persistence (Base44-style "My Apps" workspace).

Apps are stored as single-file HTML blobs per user. A non-null `share_id` makes
an app publicly viewable at /apps/<share_id> — that is FreewAI's free,
instant-deploy equivalent of Base44's managed hosting.
"""

from __future__ import annotations

import secrets
import uuid
from typing import Any

from . import db


def _new_id(prefix: str) -> str:
    return f"{prefix}_{uuid.uuid4().hex[:20]}"


def list_apps(user_id: str) -> list[dict[str, Any]]:
    rows = db.query(
        "SELECT id, title, app_type, share_id IS NOT NULL AS shared, "
        "created_at, updated_at FROM builder_apps WHERE user_id = ? "
        "ORDER BY updated_at DESC",
        (user_id,),
    )
    return [dict(r) for r in rows]


def get_app(app_id: str, user_id: str) -> dict[str, Any] | None:
    row = db.query_one(
        "SELECT id, user_id, title, app_type, html, share_id, created_at, updated_at "
        "FROM builder_apps WHERE id = ? AND user_id = ?",
        (app_id, user_id),
    )
    return dict(row) if row else None


def get_public_app(share_id: str) -> dict[str, Any] | None:
    row = db.query_one(
        "SELECT id, title, app_type, html, share_id, user_id FROM builder_apps WHERE share_id = ?",
        (share_id,),
    )
    return dict(row) if row else None


def get_any_app(app_id: str) -> dict[str, Any] | None:
    """Public lookup by app id (used for read-only data access on shared apps)."""
    row = db.query_one(
        "SELECT id, title, app_type, html, share_id, user_id FROM builder_apps WHERE id = ?",
        (app_id,),
    )
    return dict(row) if row else None


def save_app(
    user_id: str,
    title: str,
    html: str,
    app_type: str = "web",
    app_id: str | None = None,
) -> dict[str, Any]:
    """Create or update an app. Returns the persisted row (id, share_id, etc.)."""
    now = db.now()
    if app_id:
        existing = get_app(app_id, user_id)
        if not existing:
            raise KeyError("App not found")
        db.execute(
            "UPDATE builder_apps SET title = ?, html = ?, app_type = ?, updated_at = ? "
            "WHERE id = ? AND user_id = ?",
            (title, html, app_type, now, app_id, user_id),
        )
        return get_app(app_id, user_id)  # type: ignore[return-value]

    app_id = _new_id("app")
    db.execute(
        "INSERT INTO builder_apps (id, user_id, title, app_type, html, share_id, "
        "created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, ?, ?)",
        (app_id, user_id, title, app_type, html, now, now),
    )
    return get_app(app_id, user_id)  # type: ignore[return-value]


def set_shared(app_id: str, user_id: str, shared: bool) -> dict[str, Any] | None:
    app = get_app(app_id, user_id)
    if not app:
        return None
    share_id = secrets.token_urlsafe(12) if shared else None
    db.execute(
        "UPDATE builder_apps SET share_id = ?, updated_at = ? WHERE id = ? AND user_id = ?",
        (share_id, db.now(), app_id, user_id),
    )
    return get_app(app_id, user_id)


def rename_app(app_id: str, user_id: str, title: str) -> dict[str, Any] | None:
    if not get_app(app_id, user_id):
        return None
    db.execute(
        "UPDATE builder_apps SET title = ?, updated_at = ? WHERE id = ? AND user_id = ?",
        (title, db.now(), app_id, user_id),
    )
    return get_app(app_id, user_id)


def delete_app(app_id: str, user_id: str) -> bool:
    res = db.execute(
        "DELETE FROM builder_apps WHERE id = ? AND user_id = ?", (app_id, user_id)
    )
    return (res.rowcount or 0) > 0


# --------------------------------------------------------------------------
# Per-app key/value persistence (real backend storage, not localStorage)
# --------------------------------------------------------------------------
def app_put(app_id: str, k0: str, k1: str, k2: str, value: str) -> None:
    db.execute(
        "INSERT INTO builder_app_data (app_id, k0, k1, k2, value, updated_at) "
        "VALUES (?, ?, ?, ?, ?, ?) "
        "ON CONFLICT(app_id, k0, k1, k2) DO UPDATE SET value = excluded.value, "
        "updated_at = excluded.updated_at",
        (app_id, k0 or "", k1 or "", k2 or "", value, db.now()),
    )


def app_get(app_id: str, k0: str, k1: str, k2: str) -> str | None:
    row = db.query_one(
        "SELECT value FROM builder_app_data WHERE app_id = ? AND k0 = ? AND k1 = ? AND k2 = ?",
        (app_id, k0 or "", k1 or "", k2 or ""),
    )
    return row["value"] if row else None


def app_list(app_id: str, k0: str = "", k1: str = "") -> list[dict[str, Any]]:
    rows = db.query(
        "SELECT k0, k1, k2, value, updated_at FROM builder_app_data "
        "WHERE app_id = ? AND k0 LIKE ? AND k1 LIKE ? ORDER BY updated_at",
        (app_id, k0 or "", k1 or ""),
    )
    return [dict(r) for r in rows]
