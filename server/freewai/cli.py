"""Command line entry point: `freewai` or `python -m freewai.cli`."""

from __future__ import annotations

import argparse
import asyncio
import json
import sys

from .config import get_settings


def _serve(args: argparse.Namespace) -> int:
    import uvicorn

    settings = get_settings()
    uvicorn.run(
        "freewai.app:app",
        host=args.host or settings.host,
        port=args.port or settings.port,
        reload=args.reload,
        log_level=settings.log_level.lower(),
    )
    return 0


def _bootstrap() -> None:
    from . import db
    from .registry import registry

    db.init_db()
    registry.load()


def _cmd_models(args: argparse.Namespace) -> int:
    _bootstrap()
    from .registry import registry

    rows = sorted(registry.all_endpoints(), key=lambda e: (e.provider, e.model_id))
    if args.json:
        print(json.dumps([e.to_public_dict() for e in rows], indent=2))
        return 0
    print(f"{'ENDPOINT':<58} {'CTX':>9}  {'STATUS':<13} CAPS")
    for ep in rows:
        print(f"{ep.id:<58} {ep.ctx:>9,}  {ep.status:<13} {','.join(ep.caps)}")
    print(f"\n{len(rows)} endpoints — {registry.stats()}")
    return 0


def _cmd_health(args: argparse.Namespace) -> int:
    _bootstrap()
    from .health import run_health_sweep

    print(json.dumps(asyncio.run(run_health_sweep()), indent=2))
    return 0


def _cmd_discover(args: argparse.Namespace) -> int:
    _bootstrap()
    from .health import run_discovery

    print(json.dumps(asyncio.run(run_discovery()), indent=2))
    return 0


def _cmd_key(args: argparse.Namespace) -> int:
    _bootstrap()
    from . import accounts

    try:
        user = accounts.create_user(args.email, args.password)
    except accounts.AccountError:
        user = accounts.authenticate(args.email, args.password)
    key = accounts.create_api_key(user["id"], args.name)
    print(f"user:    {user['email']}")
    print(f"api key: {key['key']}")
    print("\nStore it now — it is not recoverable.")
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="freewai", description="FreewAI free LLM gateway")
    sub = parser.add_subparsers(dest="command")

    p_serve = sub.add_parser("serve", help="run the API server (default)")
    p_serve.add_argument("--host")
    p_serve.add_argument("--port", type=int)
    p_serve.add_argument("--reload", action="store_true")
    p_serve.set_defaults(func=_serve)

    p_models = sub.add_parser("models", help="list catalog endpoints")
    p_models.add_argument("--json", action="store_true")
    p_models.set_defaults(func=_cmd_models)

    sub.add_parser("health", help="run one health sweep").set_defaults(func=_cmd_health)
    sub.add_parser("discover", help="run one discovery pass").set_defaults(func=_cmd_discover)

    p_key = sub.add_parser("key", help="create a user + API key locally")
    p_key.add_argument("email")
    p_key.add_argument("password")
    p_key.add_argument("--name", default="cli")
    p_key.set_defaults(func=_cmd_key)

    args = parser.parse_args(argv)
    if not getattr(args, "func", None):
        args = parser.parse_args(["serve", *(argv or [])])
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
