"""End-to-end API tests with a mocked upstream provider.

`httpx.MockTransport` intercepts at the transport layer, so the whole real
stack — auth, quota, routing, adapters, failover, SSE — is exercised.
"""

from __future__ import annotations

import json

import httpx
import pytest

from conftest import make_chat_response


@pytest.fixture
def mock_upstream(monkeypatch):
    """Install a fake upstream and record every call the router makes."""
    calls: list[httpx.Request] = []
    state = {"handler": None}

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        return state["handler"](request)

    def always_ok(request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json=make_chat_response())

    state["handler"] = always_ok

    from freewai import router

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


# --------------------------------------------------------------------------
# Meta endpoints
# --------------------------------------------------------------------------
def test_healthz(client):
    body = client.get("/healthz").json()
    assert body["status"] == "ok"
    assert body["registry"]["endpoints"] > 0


def test_models_endpoint_is_openai_shaped(client):
    body = client.get("/v1/models").json()
    assert body["object"] == "list"
    ids = [m["id"] for m in body["data"]]
    assert "auto" in ids
    assert "groq/llama-3.3-70b-versatile" in ids
    card = next(m for m in body["data"] if m["id"] == "groq/llama-3.3-70b-versatile")
    assert card["freewai"]["context_length"] == 131072
    assert "tools" in card["freewai"]["capabilities"]


def test_single_model_lookup_and_404(client):
    assert client.get("/v1/models/groq/llama-3.1-8b-instant").status_code == 200
    assert client.get("/v1/models/nope-not-real").status_code == 404


def test_providers_endpoint_lists_signup_links(client):
    data = client.get("/v1/providers").json()["data"]
    groq = next(p for p in data if p["name"] == "groq")
    assert groq["signup_url"].startswith("https://")
    assert "api_key" in groq["byok_fields"]
    cloudflare = next(p for p in data if p["name"] == "cloudflare")
    assert "account_id" in cloudflare["byok_fields"]


def test_status_endpoint(client):
    body = client.get("/v1/status").json()
    assert body["providers"]["groq"]["configured"] is True
    assert body["providers"]["mistral"]["configured"] is False


# --------------------------------------------------------------------------
# Chat completions
# --------------------------------------------------------------------------
def test_chat_completion_returns_openai_shape(client, mock_upstream):
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["object"] == "chat.completion"
    assert body["choices"][0]["message"]["content"] == "hello from upstream"
    # The `model` field is rewritten to the FreewAI endpoint id.
    assert "/" in body["model"]
    assert resp.headers["x-freewai-provider"] in {"groq", "cerebras"}
    assert resp.headers["x-freewai-attempts"] == "1"


def test_upstream_receives_translated_model_id(client, mock_upstream):
    client.post(
        "/v1/chat/completions",
        json={
            "model": "groq/llama-3.3-70b-versatile",
            "messages": [{"role": "user", "content": "hi"}],
        },
    )
    sent = json.loads(mock_upstream.calls[-1].content)
    # Upstream must get its own bare model id, not the namespaced one.
    assert sent["model"] == "llama-3.3-70b-versatile"
    assert mock_upstream.calls[-1].url.host == "api.groq.com"
    assert mock_upstream.calls[-1].headers["authorization"].startswith("Bearer test-groq-key")


def test_max_tokens_is_clamped_to_endpoint_limit(client, mock_upstream):
    client.post(
        "/v1/chat/completions",
        json={
            "model": "groq/llama-3.1-8b-instant",  # max_output 8192
            "messages": [{"role": "user", "content": "hi"}],
            "max_tokens": 999999,
        },
    )
    assert json.loads(mock_upstream.calls[-1].content)["max_tokens"] == 8192


def test_freewai_extensions_are_not_forwarded(client, mock_upstream):
    client.post(
        "/v1/chat/completions",
        json={
            "model": "auto",
            "messages": [{"role": "user", "content": "hi"}],
            "freewai_providers": ["groq"],
            "freewai_min_context": 1000,
        },
    )
    sent = json.loads(mock_upstream.calls[-1].content)
    assert "freewai_providers" not in sent
    assert "freewai_min_context" not in sent


def test_empty_messages_rejected(client):
    resp = client.post("/v1/chat/completions", json={"model": "auto", "messages": []})
    assert resp.status_code == 400


# --------------------------------------------------------------------------
# Failover
# --------------------------------------------------------------------------
def test_429_fails_over_to_next_backend(client, mock_upstream):
    seen: list[str] = []

    def flaky(request: httpx.Request) -> httpx.Response:
        seen.append(request.url.host)
        if len(seen) == 1:
            return httpx.Response(429, json={"error": "slow down"}, headers={"retry-after": "30"})
        return httpx.Response(200, json=make_chat_response("second try worked"))

    mock_upstream.set(flaky)
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["choices"][0]["message"]["content"] == "second try worked"
    assert int(resp.headers["x-freewai-attempts"]) >= 2


def test_500_fails_over(client, mock_upstream):
    calls = {"n": 0}

    def flaky(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(500, text="upstream exploded")
        return httpx.Response(200, json=make_chat_response("recovered"))

    mock_upstream.set(flaky)
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 200
    assert resp.json()["choices"][0]["message"]["content"] == "recovered"


def test_all_backends_down_returns_503_with_attempts(client, mock_upstream):
    mock_upstream.set(lambda r: httpx.Response(500, text="dead"))
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 503
    err = resp.json()["error"]
    assert err["code"] == "no_route"
    assert len(err["attempts"]) >= 1


def test_400_from_upstream_is_not_retried(client, mock_upstream):
    mock_upstream.set(lambda r: httpx.Response(400, text="bad prompt"))
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 400
    # A caller error must not burn every backend.
    assert len(mock_upstream.calls) == 1


def test_bad_key_rotates_to_second_key_same_provider(client, mock_upstream):
    """groq has two configured keys; a 401 on the first should try the other.

    Key order is round-robin, so reject whichever key is seen first rather than
    hard-coding one — the behaviour under test is the rotation, not the order.
    """
    used: list[str] = []

    def by_key(request: httpx.Request) -> httpx.Response:
        key = request.headers["authorization"].removeprefix("Bearer ")
        if not used:
            used.append(key)
            return httpx.Response(401, text="invalid key")
        used.append(key)
        return httpx.Response(200, json=make_chat_response("used the good key"))

    mock_upstream.set(by_key)
    resp = client.post(
        "/v1/chat/completions",
        json={
            "model": "groq/llama-3.3-70b-versatile",
            "messages": [{"role": "user", "content": "hi"}],
        },
    )
    assert resp.status_code == 200, resp.text
    assert resp.json()["choices"][0]["message"]["content"] == "used the good key"
    assert len(set(used)) == 2, f"expected two distinct keys, saw {used}"


# --------------------------------------------------------------------------
# Streaming
# --------------------------------------------------------------------------
def _sse(chunks: list[dict]) -> bytes:
    body = "".join(f"data: {json.dumps(c)}\n\n" for c in chunks)
    return (body + "data: [DONE]\n\n").encode()


def test_streaming_emits_sse_and_done(client, mock_upstream):
    chunks = [
        {"id": "c1", "choices": [{"index": 0, "delta": {"role": "assistant"}}]},
        {"id": "c1", "choices": [{"index": 0, "delta": {"content": "Hel"}}]},
        {"id": "c1", "choices": [{"index": 0, "delta": {"content": "lo"}}]},
        {"id": "c1", "choices": [{"index": 0, "delta": {}, "finish_reason": "stop"}]},
    ]
    mock_upstream.set(
        lambda r: httpx.Response(
            200, content=_sse(chunks), headers={"content-type": "text/event-stream"}
        )
    )

    with client.stream(
        "POST",
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}], "stream": True},
    ) as resp:
        assert resp.status_code == 200
        assert resp.headers["content-type"].startswith("text/event-stream")
        text = "".join(resp.iter_text())

    assert text.rstrip().endswith("data: [DONE]")
    payloads = [
        json.loads(line[6:])
        for line in text.splitlines()
        if line.startswith("data: ") and not line.endswith("[DONE]")
    ]
    content = "".join(
        c["choices"][0]["delta"].get("content", "") for c in payloads if c.get("choices")
    )
    assert content == "Hello"
    assert all("/" in c["model"] for c in payloads)


def test_stream_upstream_request_sets_stream_true(client, mock_upstream):
    mock_upstream.set(
        lambda r: httpx.Response(200, content=_sse([]), headers={"content-type": "text/event-stream"})
    )
    with client.stream(
        "POST",
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}], "stream": True},
    ) as resp:
        list(resp.iter_text())
    assert json.loads(mock_upstream.calls[-1].content)["stream"] is True


def test_stream_failover_before_first_chunk(client, mock_upstream):
    calls = {"n": 0}

    def flaky(request: httpx.Request) -> httpx.Response:
        calls["n"] += 1
        if calls["n"] == 1:
            return httpx.Response(429, text="busy")
        return httpx.Response(
            200,
            content=_sse([{"id": "c", "choices": [{"index": 0, "delta": {"content": "ok"}}]}]),
            headers={"content-type": "text/event-stream"},
        )

    mock_upstream.set(flaky)
    with client.stream(
        "POST",
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}], "stream": True},
    ) as resp:
        text = "".join(resp.iter_text())
    assert '"ok"' in text or "ok" in text
    assert calls["n"] >= 2


# --------------------------------------------------------------------------
# Legacy completions
# --------------------------------------------------------------------------
def test_legacy_completions_shim(client, mock_upstream):
    resp = client.post("/v1/completions", json={"model": "auto", "prompt": "Say hi"})
    assert resp.status_code == 200
    body = resp.json()
    assert body["object"] == "text_completion"
    assert body["choices"][0]["text"] == "hello from upstream"
    assert json.loads(mock_upstream.calls[-1].content)["messages"][0]["content"] == "Say hi"
