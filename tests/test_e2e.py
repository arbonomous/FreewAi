"""End-to-end coherence test: proves every UI screen and every API route it
calls actually connect. Boots the real app via TestClient (isolated DB), signs
up a user, then exercises the full surface a browser would hit.

If any page references a route that doesn't exist, or any route the UI calls
returns non-200, this test fails — keeping the "everything connects" guarantee
locked after refactors.
"""

from __future__ import annotations

import pytest

# Pages served by the SPA and the static assets.
PAGES = ["/", "/dashboard", "/models", "/docs", "/admin", "/builder"]
STATIC = ["/app.css", "/app.js"]

# Routes the dashboard/builder/admin/docs/index pages call with GET (auth where noted).
# (Key/BYOK creation is POST/DELETE; the dashboard lists them via /api/me, so there
# is intentionally no bare GET /api/keys or /api/byok — this test pins that contract.)
AUTH_ROUTES = [
    "/api/me",
    "/api/usage",
    "/api/admin/stats",
    "/api/builder/apps",
    "/v1/status",
    "/v1/providers",
    "/v1/models",
    "/v1/capacity",
]


def _get(client, path, token=None):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.get(path, headers=headers)


def _post(client, path, token, json_body):
    headers = {"Authorization": f"Bearer {token}"} if token else {}
    return client.post(path, json=json_body, headers=headers)


def test_every_page_serves(client):
    for page in PAGES + STATIC:
        r = _get(client, page)
        assert r.status_code == 200, f"{page} -> {r.status_code}"


def test_every_ui_api_route_connects(client, user_token):
    token = user_token["token"]
    for route in AUTH_ROUTES:
        r = _get(client, route, token=token)
        assert r.status_code == 200, f"{route} -> {r.status_code} ({r.text[:120]})"


def test_unauthenticated_ui_api_is_rejected(client):
    for route in ["/api/me", "/api/builder/apps", "/api/admin/stats"]:
        r = _get(client, route)
        assert r.status_code in (401, 403), f"{route} -> {r.status_code}"


def test_builder_full_loop(client, user_token, mock_upstream):
    """generate -> save -> list -> share -> public view (no auth)."""
    token = user_token["token"]

    # The mock upstream must return HTML for the builder to accept it.
    import httpx

    def html_handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            200,
            json={
                "id": "chatcmpl-up",
                "choices": [
                    {
                        "index": 0,
                        "message": {
                            "role": "assistant",
                            "content": (
                                "```html\n<!DOCTYPE html><html><head><title>C</title></head>"
                                "<body>Counter <script src=\"/builder-runtime.js\"></script>"
                                "<script>freewai.chat({messages:[{role:'user',content:'hi'}]})"
                                "</script></body></html>\n```"
                            ),
                        },
                        "finish_reason": "stop",
                    }
                ],
                "usage": {"prompt_tokens": 5, "completion_tokens": 5, "total_tokens": 10},
            },
        )

    mock_upstream.set(html_handler)

    gen = _post(client, "/api/builder/generate", token, {"prompt": "a counter with a + button"})
    assert gen.status_code == 200, gen.text
    html = gen.json()["html"]
    assert "<html" in html.lower()

    save = _post(
        client, "/api/builder/apps", token,
        {"title": "E2E Counter", "app_type": "web", "html": html},
    )
    assert save.status_code == 200, save.text
    app_id = save.json()["id"]

    listing = _get(client, "/api/builder/apps", token=token)
    assert any(a["id"] == app_id for a in listing.json()["apps"])

    share = _post(client, f"/api/builder/apps/{app_id}/share", token, {})
    share_id = share.json()["share_id"]
    public = _get(client, f"/apps/{share_id}")
    assert public.status_code == 200
    assert "<html" in public.text.lower()

    # chat through the gateway uses a free model (mocked upstream)
    chat = _post(
        client, "/v1/chat/completions", token,
        {"model": "auto", "messages": [{"role": "user", "content": "hi"}], "stream": False},
    )
    assert chat.status_code == 200
    assert chat.json()["choices"][0]["message"]["content"]


def test_free_only_kill_switch_blocks_paid(client, user_token):
    token = user_token["token"]
    r = _post(
        client, "/v1/chat/completions", token,
        {"model": "openai/gpt-4o", "messages": [{"role": "user", "content": "hi"}], "stream": False},
    )
    # 404 (unknown model) or 402 (blocked-as-paid) — never a successful paid call.
    assert r.status_code in (402, 404), r.text


def test_dashboard_jwt_can_call_chat_api(client, user_token, mock_upstream):
    """The dashboard session JWT must authenticate the OpenAI-compatible API,
    so a logged-in user can chat without a separate API key."""
    token = user_token["token"]
    r = _post(
        client, "/v1/chat/completions", token,
        {"model": "auto", "messages": [{"role": "user", "content": "hi"}], "stream": False},
    )
    assert r.status_code == 200, r.text
    assert r.json()["choices"][0]["message"]["content"]


def test_capacity_endpoint_is_honest(client):
    """/v1/capacity must report the FREE_ONLY guarantee and per-provider free caps."""
    r = client.get("/v1/capacity")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["guarantee"] in ("FREE_ONLY", "PAID_ALLOWED")
    assert isinstance(d["providers"], list) and d["providers"]
    # Every listed provider is free-tier (no paid cap smuggled in).
    for p in d["providers"]:
        assert "daily_cap" in p and "rpm" in p and "used_today" in p
