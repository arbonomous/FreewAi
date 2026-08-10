"""Discovery parsers and health-probe behaviour (mocked upstream)."""

from __future__ import annotations

import httpx
import pytest

from freewai.health import (
    _caps_from_id,
    discover_gemini_models,
    discover_github_catalog,
    discover_openai_models,
    discover_openrouter_free,
    probe_endpoint,
)
from freewai.registry import registry


def mock_client(payload: dict, status: int = 200) -> httpx.AsyncClient:
    return httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(status, json=payload))
    )


# --------------------------------------------------------------------------
# Capability inference
# --------------------------------------------------------------------------
def test_caps_inference_from_model_id():
    assert "vision" in _caps_from_id("meta-llama/llama-4-scout-17b")
    assert "vision" in _caps_from_id("qwen/qwen2.5-vl-7b")
    assert "code" in _caps_from_id("qwen/qwen3-coder:free")
    assert "reasoning" in _caps_from_id("deepseek/deepseek-r1:free")
    assert "chat" in _caps_from_id("some-random-model")


def test_caps_inference_uses_provider_metadata():
    caps = _caps_from_id(
        "some/model",
        {"architecture": {"input_modalities": ["text", "image"]}, "supported_parameters": ["tools"]},
    )
    assert "vision" in caps and "tools" in caps


# --------------------------------------------------------------------------
# Parsers
# --------------------------------------------------------------------------
async def test_openrouter_free_filter_excludes_paid():
    payload = {
        "data": [
            {
                "id": "meta-llama/llama-3.3-70b-instruct:free",
                "name": "Llama 3.3 70B",
                "context_length": 65536,
                "pricing": {"prompt": "0", "completion": "0"},
            },
            {
                "id": "openai/gpt-4o",
                "name": "GPT-4o",
                "context_length": 128000,
                "pricing": {"prompt": "0.0000025", "completion": "0.00001"},
            },
            {
                "id": "sneaky/not-actually-free:free",
                "name": "Sneaky",
                "context_length": 8192,
                "pricing": {"prompt": "0.001", "completion": "0.001"},
            },
        ]
    }
    models = await discover_openrouter_free(mock_client(payload))
    ids = [m["id"] for m in models]
    assert ids == ["meta-llama/llama-3.3-70b-instruct:free"]
    assert models[0]["ctx"] == 65536
    assert models[0]["provider"] == "openrouter"


async def test_openai_models_parser():
    payload = {
        "data": [
            {"id": "llama-3.3-70b-versatile", "context_window": 131072},
            {"id": "whisper-large-v3", "context_window": 448},
        ]
    }
    models = await discover_openai_models(mock_client(payload), "groq")
    assert len(models) == 2
    first = next(m for m in models if m["id"] == "llama-3.3-70b-versatile")
    assert first["ctx"] == 131072
    assert first["family"] == "llama-3.3-70b-versatile"


async def test_gemini_parser_skips_non_chat_models(monkeypatch):
    # Gemini discovery authenticates with a key, so provide one for this test
    # only — adding it globally would change which providers routing tests see.
    from freewai.config import get_settings

    monkeypatch.setenv("FREEWAI_KEY_GEMINI", "test-gemini-key")
    get_settings.cache_clear()

    payload = {
        "models": [
            {
                "name": "models/gemini-2.0-flash",
                "displayName": "Gemini 2.0 Flash",
                "inputTokenLimit": 1048576,
                "outputTokenLimit": 8192,
                "supportedGenerationMethods": ["generateContent"],
            },
            {
                "name": "models/text-embedding-004",
                "displayName": "Embeddings",
                "supportedGenerationMethods": ["embedContent"],
            },
            {
                "name": "models/imagen-3.0",
                "displayName": "Imagen",
                "supportedGenerationMethods": ["generateContent"],
            },
        ]
    }
    models = await discover_gemini_models(mock_client(payload))
    assert [m["id"] for m in models] == ["gemini-2.0-flash"]
    assert models[0]["ctx"] == 1048576
    assert "vision" in models[0]["caps"]


async def test_github_catalog_parser():
    payload = [
        {
            "id": "openai/gpt-4o-mini",
            "name": "GPT-4o mini",
            "limits": {"max_input_tokens": 128000, "max_output_tokens": 16384},
            "supported_input_modalities": ["text", "image"],
        }
    ]
    models = await discover_github_catalog(mock_client(payload))
    assert models[0]["id"] == "openai/gpt-4o-mini"
    assert models[0]["ctx"] == 128000
    assert "vision" in models[0]["caps"]


async def test_discovery_handles_upstream_error_gracefully():
    client = httpx.AsyncClient(transport=httpx.MockTransport(lambda r: httpx.Response(500)))
    assert await discover_openrouter_free(client) == []


async def test_discovery_handles_garbage_payload():
    client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(200, text="not json"))
    )
    assert await discover_openai_models(client, "groq") == []


# --------------------------------------------------------------------------
# Merging into the registry
# --------------------------------------------------------------------------
def test_upsert_discovered_adds_and_persists():
    before = len(registry.all_endpoints())
    added = registry.upsert_discovered(
        [
            {
                "provider": "groq",
                "id": "brand-new-model-v9",
                "family": "brand-new",
                "ctx": 32768,
                "caps": ["chat", "json"],
            }
        ]
    )
    assert added == 1
    assert len(registry.all_endpoints()) == before + 1

    ep = registry.get("groq/brand-new-model-v9")
    assert ep is not None and ep.source == "discovery"

    from freewai import db

    assert db.query_one(
        "SELECT 1 FROM discovered_models WHERE endpoint_id = ?", ("groq/brand-new-model-v9",)
    )


def test_upsert_ignores_unknown_providers():
    added = registry.upsert_discovered([{"provider": "fictional-co", "id": "x", "ctx": 100}])
    assert added == 0


def test_upsert_is_idempotent():
    record = [{"provider": "groq", "id": "dupe-model", "ctx": 8192}]
    assert registry.upsert_discovered(record) == 1
    assert registry.upsert_discovered(record) == 0


# --------------------------------------------------------------------------
# Health probing
# --------------------------------------------------------------------------
async def test_probe_marks_endpoint_healthy():
    ep = registry.get("groq/llama-3.3-70b-versatile")
    client = mock_client({"choices": [{"message": {"content": "pong"}}]})
    assert await probe_endpoint(client, ep) is True
    assert registry.get(ep.id).status == "healthy"


async def test_probe_treats_429_as_alive_but_cools_down():
    ep = registry.get("groq/llama-3.1-8b-instant")
    client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(429, text="slow down"))
    )
    assert await probe_endpoint(client, ep) is True
    refreshed = registry.get(ep.id)
    assert refreshed.cooldown_until > 0
    assert refreshed.is_available() is False


async def test_probe_marks_endpoint_failed_on_500():
    ep = registry.get("cerebras/llama-3.3-70b")
    client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(500, text="dead"))
    )
    assert await probe_endpoint(client, ep) is False
    assert registry.get(ep.id).status in {"degraded", "down"}


async def test_probe_skips_unconfigured_provider():
    ep = registry.get("mistral/mistral-small-latest")  # no key in test env
    assert await probe_endpoint(mock_client({}), ep) is False
