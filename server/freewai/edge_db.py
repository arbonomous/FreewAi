"""D1 (Cloudflare Workers SQLite) adapter — the edge-deployment swap for db.py.

The local server uses db.py (synchronous sqlite3 + threading.local). Cloudflare
Python Workers have no filesystem and no blocking sqlite3; instead you bind a D1
database and call it asynchronously:

    result = await env.DB.prepare("SELECT * FROM users WHERE id = ?").bind(uid).all()

This module mirrors db.py's interface (query / query_one / execute) so the rest of
the app can route to either backend through a single `get_db()` selector. It is only
imported on the Workers runtime (worker.py sets `freewai._db_backend = "d1"`).

NOTE: this adapter is exercised only on Cloudflare's runtime, which is not available
in local tests. The SQL in schema.sql is plain SQLite and runs unchanged on D1.
"""

from __future__ import annotations

import json
from typing import Any, Iterable

# The Worker injects its bindings via `env`. We stash the live D1 binding here at
# startup (see worker.py) because the app code can't see `env` directly.
_d1: Any = None


def bind_d1(d1) -> None:
    """Called once from worker.py with the request/execution env's DB binding."""
    global _d1
    _d1 = d1


class _Rows:
    """Tiny sqlite3.Row-like wrapper so callers can use dict(row) / row[key]."""

    def __init__(self, mapping: dict[str, Any]):
        self._m = mapping

    def __getitem__(self, key: str) -> Any:
        return self._m[key]

    def __contains__(self, key: str) -> bool:
        return key in self._m

    def get(self, key: str, default: Any = None) -> Any:
        return self._m.get(key, default)

    def keys(self):
        return self._m.keys()

    def __iter__(self):
        return iter(self._m)


def _wrap(row: dict | None) -> _Rows | None:
    return _Rows(row) if row is not None else None


async def query(sql: str, params: Iterable[Any] = ()) -> list[_Rows]:
    stmt = _d1.prepare(sql)
    res = await stmt.bind(*tuple(params)).all()
    return [_wrap(r) for r in (res.results or [])]


async def query_one(sql: str, params: Iterable[Any] = ()) -> _Rows | None:
    stmt = _d1.prepare(sql)
    res = await stmt.bind(*tuple(params)).all()
    rows = res.results or []
    return _wrap(rows[0]) if rows else None


async def execute(sql: str, params: Iterable[Any] = ()) -> None:
    stmt = _d1.prepare(sql)
    await stmt.bind(*tuple(params)).run()


async def execute_many(sql: str, seq: Iterable[Iterable[Any]]) -> None:
    # D1 has no executemany; batch the statements.
    for params in seq:
        await execute(sql, params)


def now() -> int:
    import time

    return int(time.time())


def json_loads(value: str | None, default: Any) -> Any:
    if not value:
        return default
    try:
        return json.loads(value)
    except (TypeError, ValueError):
        return default


def row_to_dict(row: Any) -> dict[str, Any] | None:
    """Mirror of freewai.db.row_to_dict so the D1 adapter is a drop-in for db."""
    if row is None:
        return None
    return {k: row[k] for k in row.keys()}
