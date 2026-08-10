"""Accounts, API keys, BYOK, quotas, and security primitives."""

from __future__ import annotations

import httpx
import pytest

from conftest import make_chat_response


@pytest.fixture
def mock_upstream(monkeypatch):
    from freewai import router

    client = httpx.AsyncClient(
        transport=httpx.MockTransport(lambda r: httpx.Response(200, json=make_chat_response()))
    )
    monkeypatch.setattr(router, "_client", client)
    monkeypatch.setattr(router, "get_client", lambda: client)
    return client


# --------------------------------------------------------------------------
# Security primitives
# --------------------------------------------------------------------------
def test_password_hash_roundtrip():
    from freewai.security import hash_password, verify_password

    stored = hash_password("correct horse battery staple")
    assert stored != "correct horse battery staple"
    assert verify_password("correct horse battery staple", stored) is True
    assert verify_password("wrong", stored) is False
    assert verify_password("x", None) is False


def test_byok_encryption_roundtrip():
    from freewai.security import decrypt_secret, encrypt_secret, secret_hint

    secret = "gsk_live_abcdef1234567890"
    blob = encrypt_secret(secret)
    assert secret not in blob
    assert decrypt_secret(blob) == secret
    assert decrypt_secret("not-a-valid-token") is None
    assert secret_hint(secret) == "…7890"


def test_jwt_roundtrip_and_tamper_detection():
    from freewai.security import create_jwt, verify_jwt

    token = create_jwt({"sub": "usr_1"})
    assert verify_jwt(token)["sub"] == "usr_1"
    assert verify_jwt(token[:-4] + "aaaa") is None
    assert verify_jwt("garbage") is None


def test_expired_jwt_rejected():
    from freewai.security import create_jwt, verify_jwt

    assert verify_jwt(create_jwt({"sub": "usr_1"}, ttl_seconds=-10)) is None


def test_api_keys_are_stored_hashed_only(user_token):
    from freewai import db

    raw = user_token["api_key"]
    rows = db.query("SELECT key_hash, key_prefix FROM api_keys")
    assert len(rows) == 1
    assert rows[0]["key_hash"] != raw
    assert raw.startswith(rows[0]["key_prefix"])


# --------------------------------------------------------------------------
# Signup / login
# --------------------------------------------------------------------------
def test_signup_returns_token_and_key(user_token):
    assert user_token["api_key"].startswith("fw-")
    assert user_token["token"]
    assert user_token["user"]["email"] == "dev@example.com"


def test_duplicate_signup_rejected(client, user_token):
    resp = client.post(
        "/api/auth/signup", json={"email": "dev@example.com", "password": "supersecret"}
    )
    assert resp.status_code == 409


def test_weak_password_rejected(client):
    resp = client.post("/api/auth/signup", json={"email": "a@b.co", "password": "short"})
    assert resp.status_code == 400
    assert "8 characters" in resp.json()["error"]["message"]


def test_invalid_email_rejected(client):
    resp = client.post("/api/auth/signup", json={"email": "notanemail", "password": "longenough"})
    assert resp.status_code == 400


def test_login_wrong_password(client, user_token):
    resp = client.post("/api/auth/login", json={"email": "dev@example.com", "password": "nope"})
    assert resp.status_code == 401


def test_login_success(client, user_token):
    resp = client.post(
        "/api/auth/login", json={"email": "dev@example.com", "password": "supersecret"}
    )
    assert resp.status_code == 200
    assert resp.json()["token"]


# --------------------------------------------------------------------------
# Dashboard API
# --------------------------------------------------------------------------
def auth(token: dict) -> dict:
    return {"Authorization": f"Bearer {token['token']}"}


def test_me_requires_auth(client):
    assert client.get("/api/me").status_code == 401


def test_me_returns_keys_and_limits(client, user_token):
    body = client.get("/api/me", headers=auth(user_token)).json()
    assert len(body["api_keys"]) == 1
    assert body["limits"]["daily"] == 100
    assert "groq" in body["configured_providers"]


def test_create_and_revoke_key(client, user_token):
    created = client.post(
        "/api/keys", json={"name": "second"}, headers=auth(user_token)
    ).json()
    assert created["key"].startswith("fw-")

    keys = client.get("/api/me", headers=auth(user_token)).json()["api_keys"]
    assert len(keys) == 2

    assert client.delete(f"/api/keys/{created['id']}", headers=auth(user_token)).status_code == 200
    after = client.get("/api/me", headers=auth(user_token)).json()["api_keys"]
    assert next(k for k in after if k["id"] == created["id"])["revoked"] == 1


def test_revoked_key_cannot_authenticate(client, user_token, mock_upstream):
    created = client.post("/api/keys", json={"name": "temp"}, headers=auth(user_token)).json()
    hdr = {"Authorization": f"Bearer {created['key']}"}
    body = {"model": "auto", "messages": [{"role": "user", "content": "hi"}]}

    assert client.post("/v1/chat/completions", json=body, headers=hdr).status_code == 200
    client.delete(f"/api/keys/{created['id']}", headers=auth(user_token))
    assert client.post("/v1/chat/completions", json=body, headers=hdr).status_code == 401


def test_invalid_api_key_rejected(client):
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
        headers={"Authorization": "Bearer fw-totally-fake-key"},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "invalid_api_key"


# --------------------------------------------------------------------------
# BYOK
# --------------------------------------------------------------------------
def test_byok_add_list_delete(client, user_token):
    added = client.post(
        "/api/byok",
        json={"provider": "mistral", "api_key": "my-secret-mistral-key", "label": "personal"},
        headers=auth(user_token),
    )
    assert added.status_code == 200, added.text
    assert added.json()["hint"] == "…-key"

    listed = client.get("/api/me", headers=auth(user_token)).json()["byok_keys"]
    assert len(listed) == 1
    # The plaintext key must never come back over the API.
    assert "my-secret-mistral-key" not in listed[0].values()

    assert client.delete(
        f"/api/byok/{added.json()['id']}", headers=auth(user_token)
    ).status_code == 200
    assert client.get("/api/me", headers=auth(user_token)).json()["byok_keys"] == []


def test_byok_unknown_provider_rejected(client, user_token):
    resp = client.post(
        "/api/byok",
        json={"provider": "not-a-provider", "api_key": "abcdefgh"},
        headers=auth(user_token),
    )
    assert resp.status_code == 400


def test_byok_missing_required_field_rejected(client, user_token):
    """Cloudflare needs account_id alongside the token."""
    resp = client.post(
        "/api/byok",
        json={"provider": "cloudflare", "api_key": "cf-token-value"},
        headers=auth(user_token),
    )
    assert resp.status_code == 400
    assert "account_id" in resp.json()["error"]["message"]


def test_byok_unlocks_routing_to_that_provider(client, user_token, mock_upstream):
    """Mistral is not configured server-side; a BYOK key should enable it."""
    body = {"model": "mistral-small", "messages": [{"role": "user", "content": "hi"}]}
    hdr = {"Authorization": f"Bearer {user_token['api_key']}"}

    assert client.post("/v1/chat/completions", json=body, headers=hdr).status_code == 503

    client.post(
        "/api/byok",
        json={"provider": "mistral", "api_key": "my-mistral-key"},
        headers=auth(user_token),
    )
    ok = client.post("/v1/chat/completions", json=body, headers=hdr)
    assert ok.status_code == 200, ok.text
    assert ok.headers["x-freewai-provider"] == "mistral"
    assert ok.headers["x-freewai-key-source"] == "byok"


# --------------------------------------------------------------------------
# Quotas
# --------------------------------------------------------------------------
def test_anonymous_quota_enforced(client, mock_upstream):
    """conftest sets the anonymous daily limit to 5."""
    body = {"model": "auto", "messages": [{"role": "user", "content": "hi"}]}
    for i in range(5):
        assert client.post("/v1/chat/completions", json=body).status_code == 200, f"call {i}"

    blocked = client.post("/v1/chat/completions", json=body)
    assert blocked.status_code == 429
    assert blocked.json()["error"]["code"] == "quota_exceeded"
    assert "Retry-After" in blocked.headers


def test_registered_key_has_higher_quota_than_anon(client, user_token, mock_upstream):
    body = {"model": "auto", "messages": [{"role": "user", "content": "hi"}]}
    hdr = {"Authorization": f"Bearer {user_token['api_key']}"}
    for _ in range(8):  # well past the anonymous limit of 5
        assert client.post("/v1/chat/completions", json=body, headers=hdr).status_code == 200
    assert int(
        client.post("/v1/chat/completions", json=body, headers=hdr).headers[
            "x-freewai-quota-remaining"
        ]
    ) < 100


def test_anonymous_access_can_be_disabled(client, monkeypatch):
    from freewai.config import get_settings

    monkeypatch.setenv("FREEWAI_ALLOW_ANONYMOUS", "false")
    get_settings.cache_clear()
    resp = client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    assert resp.status_code == 401
    assert resp.json()["error"]["code"] == "missing_api_key"


def test_usage_is_logged_without_prompt_content(client, user_token, mock_upstream):
    from freewai import db

    client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "SECRET-PROMPT-TEXT"}]},
        headers={"Authorization": f"Bearer {user_token['api_key']}"},
    )
    rows = db.query("SELECT * FROM usage_log")
    assert len(rows) == 1
    assert rows[0]["status"] == 200
    assert rows[0]["prompt_tokens"] == 9
    assert "SECRET-PROMPT-TEXT" not in str(dict(rows[0]))


def test_ip_is_hashed_never_stored_raw(client, mock_upstream):
    from freewai import db

    client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
        headers={"x-forwarded-for": "203.0.113.45"},
    )
    row = db.query_one("SELECT anon_hash FROM usage_log")
    assert row["anon_hash"]
    assert "203.0.113.45" not in row["anon_hash"]


def test_usage_endpoint_returns_history(client, user_token, mock_upstream):
    client.post(
        "/v1/chat/completions",
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
        headers={"Authorization": f"Bearer {user_token['api_key']}"},
    )
    data = client.get("/api/usage", headers=auth(user_token)).json()["data"]
    assert len(data) == 1
    assert data[0]["served_model"]
