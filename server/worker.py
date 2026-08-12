"""Cloudflare Workers entry point (Python Workers + FastAPI).

This file is the only Cloudflare-specific glue. It wraps the existing FastAPI app
from freewai.app and binds the D1 database to the async edge adapter (freewai.edge_db)
so the rest of the codebase (which calls db.query / db.execute) runs unchanged.

Local dev (no Cloudflare) does NOT use this file — it runs uvicorn freewai.app:app
via start.sh, using the synchronous sqlite3 backend in freewai.db.

Deploy:
    wrangler deploy
"""

from __future__ import annotations

from freewai import edge_db
from freewai.app import app


async def _apply_schema(d1) -> None:
    """Idempotently create the D1 tables (mirrors schema.sql)."""
    import pathlib

    schema = pathlib.Path(__file__).resolve().parent / "freewai" / "schema.sql"
    # D1 executes multiple statements when separated by semicolons via exec().
    await d1.exec(schema.read_text(encoding="utf-8"))


def on_fetch(request, env):
    """Cloudflare Workers entry: bind D1, then hand off to the ASGI app.

    `env.DB` is the D1 binding declared in wrangler.toml. The lifespan in
    freewai.app calls db.init_db(); on the edge we route every db.* call through
    the async edge_db adapter by aliasing the freewai.db namespace, so the rest of
    the codebase (which imports db.query / db.execute) runs unchanged. We apply the
    schema lazily on first request so `wrangler dev` and a cold production deploy
    both self-heal.
    """
    edge_db.bind_d1(env.DB)

    # Make `import freewai.db as db` resolve to the D1 adapter on the edge.
    import freewai.db as db

    for name in ("query", "query_one", "execute", "execute_many", "now", "json_loads", "row_to_dict"):
        if hasattr(edge_db, name):
            setattr(db, name, getattr(edge_db, name))
    # init_db on the edge = apply the D1 schema (idempotent).
    async def _init_d1():
        await _apply_schema(env.DB)

    db.init_db = _init_d1  # type: ignore[assignment]

    import asyncio

    asyncio.create_task(_init_d1())

    from asgi import ASGIApp

    return ASGIApp(app).fetch(request, env)
