"""Shared pytest fixtures: isolated DB, clean settings, mock upstream provider."""

from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

SERVER_DIR = Path(__file__).resolve().parents[1] / "server"
if str(SERVER_DIR) not in sys.path:
    sys.path.insert(0, str(SERVER_DIR))


@pytest.fixture(autouse=True)
def isolated_env(tmp_path, monkeypatch):
    """Every test gets a throwaway database and a predictable configuration."""
    monkeypatch.setenv("FREEWAI_DB_PATH", str(tmp_path / "test.db"))
    monkeypatch.setenv("FREEWAI_SECRET", "test-secret-not-used-in-production")
    monkeypatch.setenv("FREEWAI_KEY_GROQ", "test-groq-key-1,test-groq-key-2")
    monkeypatch.setenv("FREEWAI_KEY_CEREBRAS", "test-cerebras-key")
    monkeypatch.setenv("FREEWAI_ALLOW_ANONYMOUS", "true")
    monkeypatch.setenv("FREEWAI_ANON_DAILY_LIMIT", "5")
    monkeypatch.setenv("FREEWAI_DEFAULT_DAILY_LIMIT", "100")
    monkeypatch.setenv("FREEWAI_RPM_LIMIT", "50")
    monkeypatch.setenv("FREEWAI_HEALTH_INTERVAL", "0")
    monkeypatch.setenv("FREEWAI_DISCOVERY_INTERVAL", "0")

    from freewai import db
    from freewai.config import get_settings
    from freewai.registry import registry

    get_settings.cache_clear()
    db.reset_for_tests(tmp_path / "test.db")
    registry.load()
    yield
    get_settings.cache_clear()


@pytest.fixture
def client():
    from fastapi.testclient import TestClient

    from freewai.app import app

    with TestClient(app) as c:
        yield c


@pytest.fixture
def user_token(client):
    resp = client.post(
        "/api/auth/signup", json={"email": "dev@example.com", "password": "supersecret"}
    )
    assert resp.status_code == 200, resp.text
    return resp.json()


def make_chat_response(content: str = "hello from upstream") -> dict:
    return {
        "id": "chatcmpl-upstream",
        "object": "chat.completion",
        "created": 1700000000,
        "model": "upstream-model",
        "choices": [
            {
                "index": 0,
                "message": {"role": "assistant", "content": content},
                "finish_reason": "stop",
            }
        ],
        "usage": {"prompt_tokens": 9, "completion_tokens": 4, "total_tokens": 13},
    }


@pytest.fixture
def mock_upstream(monkeypatch):
    """Install a fake upstream and record every call the router makes."""
    import httpx

    from freewai import router

    calls: list[httpx.Request] = []
    state = {"handler": None}

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return state["handler"](request)

    def always_ok(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=make_chat_response())

    state["handler"] = always_ok

    client = httpx.AsyncClient(transport=httpx.MockTransport(handler))
    monkeypatch.setattr(router, "_client", client)
    monkeypatch.setattr(router, "get_client", lambda: client)

    class Control:
        def __init__(self, calls_ref):
            self.calls = calls_ref

        @staticmethod
        def set(fn):
            state["handler"] = fn

    return Control(calls)


@pytest.fixture
def mock_gemini(monkeypatch):
    """Alias kept for parity; same fake-upstream mechanism as mock_upstream."""
    return mock_upstream(monkeypatch)
