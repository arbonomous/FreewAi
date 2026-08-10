"""SQLite access layer.

Deliberately thin and dependency-free: one connection per thread, WAL mode, and
plain SQL that maps 1:1 onto Cloudflare D1 for the edge deployment path.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from pathlib import Path
from typing import Any, Iterable

from .config import get_settings

_local = threading.local()
_init_lock = threading.Lock()
_initialized = False

SCHEMA_PATH = Path(__file__).resolve().parent / "schema.sql"


def _connect() -> sqlite3.Connection:
    settings = get_settings()
    settings.db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(settings.db_path, timeout=30, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    conn.execute("PRAGMA foreign_keys=ON")
    # The schema is idempotent (CREATE TABLE IF NOT EXISTS), so applying it on
    # every new connection costs almost nothing and makes the pool self-healing:
    # each worker thread opens its own connection, and if the database file is
    # replaced or removed underneath a running server the next connection
    # rebuilds it instead of failing with "no such table".
    conn.executescript(SCHEMA_PATH.read_text(encoding="utf-8"))
    conn.commit()
    return conn


def get_conn() -> sqlite3.Connection:
    conn = getattr(_local, "conn", None)
    if conn is None:
        conn = _connect()
        _local.conn = conn
    return conn


def init_db() -> None:
    """Eagerly create the schema at startup (connections also self-initialize)."""
    global _initialized
    with _init_lock:
        get_conn()
        _initialized = True


def reset_for_tests(db_path: Path | None = None) -> None:
    """Drop the cached connection so a test can point at a fresh database."""
    global _initialized
    conn = getattr(_local, "conn", None)
    if conn is not None:
        conn.close()
        _local.conn = None
    _initialized = False
    if db_path is not None:
        import os

        os.environ["FREEWAI_DB_PATH"] = str(db_path)
        get_settings.cache_clear()
    init_db()


def query(sql: str, params: Iterable[Any] = ()) -> list[sqlite3.Row]:
    return list(get_conn().execute(sql, tuple(params)).fetchall())


def query_one(sql: str, params: Iterable[Any] = ()) -> sqlite3.Row | None:
    return get_conn().execute(sql, tuple(params)).fetchone()


def execute(sql: str, params: Iterable[Any] = ()) -> sqlite3.Cursor:
    conn = get_conn()
    cur = conn.execute(sql, tuple(params))
    conn.commit()
    return cur


def execute_many(sql: str, seq: Iterable[Iterable[Any]]) -> None:
    conn = get_conn()
    conn.executemany(sql, [tuple(p) for p in seq])
    conn.commit()


def now() -> int:
    return int(time.time())


def row_to_dict(row: sqlite3.Row | None) -> dict[str, Any] | None:
    return dict(row) if row is not None else None


def json_loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default
