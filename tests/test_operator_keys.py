"""Operator-key store + admin analytics tests.

The key behavior to prove: a provider key set at runtime becomes routable
immediately, with no server restart and no .env change. That is the plug-and-
play gap the gateway was missing. Also: the JWT/encryption secret must persist
across restarts, or previously-saved keys become undecryptable.
"""

import pytest

from freewai.config import get_settings
from freewai.keypool import key_pool
from freewai.operator_keys import operator_store


def test_secret_persists_across_restarts(tmp_path, monkeypatch):
    """A generated secret is written to .secret and reused on the next boot."""
    db = tmp_path / "freewai.db"
    secret_file = tmp_path / ".secret"
    monkeypatch.setenv("FREEWAI_DB_PATH", str(db))
    monkeypatch.setenv("FREEWAI_SECRET", "change-me-to-a-long-random-string")
    get_settings.cache_clear()

    s1 = get_settings()
    assert secret_file.is_file(), "secret should be persisted to .secret"
    assert len(s1.secret) >= 32

    # Simulate a restart: fresh process reading the same files.
    get_settings.cache_clear()
    s2 = get_settings()
    assert s2.secret == s1.secret, "secret must be stable across restarts"


def test_explicit_secret_is_used(tmp_path, monkeypatch):
    monkeypatch.setenv("FREEWAI_DB_PATH", str(tmp_path / "freewai.db"))
    monkeypatch.setenv("FREEWAI_SECRET", "my-fixed-deploy-secret")
    get_settings.cache_clear()
    assert get_settings().secret == "my-fixed-deploy-secret"


@pytest.fixture(autouse=True)
def _scrub_operator_keys():
    """Tests must not leak operator keys between each other or the live DB."""
    yield
    operator_store._load_from_db()


def test_set_key_makes_provider_routable_without_restart():
    operator_store.set_key("groq", "gsk-test-1234567890")
    assert "groq" in operator_store.configured_providers()
    assert operator_store.keys_for("groq") == ["gsk-test-1234567890"]
    creds = key_pool.shared_credentials("groq")
    assert any(c.source == "shared" and c.api_key == "gsk-test-1234567890" for c in creds)
    assert "groq" in key_pool.configured_providers(None)


def test_set_key_rejects_unknown_provider():
    with pytest.raises(ValueError):
        operator_store.set_key("not_a_provider", "whatever-12345678")


def test_set_key_rejects_too_short_key():
    with pytest.raises(ValueError):
        operator_store.set_key("groq", "short")


def test_delete_key_removes_provider():
    operator_store.set_key("groq", "gsk-test-1234567890")
    operator_store.delete_key("groq")
    assert "groq" not in operator_store.configured_providers()
    # The runtime store no longer returns the key; a .env FREEWAI_KEY_GROQ
    # backstop (if configured) is still honored — that's intended.
    assert operator_store.keys_for("groq") == []
    assert all(c.api_key != "gsk-test-1234567890" for c in key_pool.shared_credentials("groq"))


def test_set_key_replaces_existing_for_same_provider():
    operator_store.set_key("groq", "gsk-first-123456789")
    operator_store.set_key("groq", "gsk-second-12345678")
    assert operator_store.keys_for("groq") == ["gsk-second-12345678"]


def test_admin_stats_reports_signups_and_traffic(client, user_token, mock_upstream):
    """/api/admin/stats aggregates users + 24h traffic for the operator."""
    token = user_token["token"]
    # The API expects an `fw-…` API key (not the session JWT) on /v1/chat/completions.
    key = client.post(
        "/api/keys", headers={"Authorization": f"Bearer {token}"}, json={}
    ).json()["key"]
    client.post(
        "/v1/chat/completions",
        headers={"Authorization": f"Bearer {key}"},
        json={"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
    )
    stats = client.get("/api/admin/stats", headers={"Authorization": f"Bearer {token}"}).json()
    assert stats["users"]["total"] >= 1
    assert stats["traffic_24h"]["requests"] >= 1


def test_runtime_added_key_is_routable_end_to_end():
    """Regression: a key added at runtime must actually route, not be blocked
    by the registry's stale `unconfigured` status. Reproduces the bug where the
    gateway returned 'cooling down' for a provider that key_pool said was live.
    """
    from freewai.router import select_endpoints
    from freewai.schemas import ChatCompletionRequest

    operator_store.set_key("cerebras", "csk-routable-test-1234567890")
    try:
        req = ChatCompletionRequest.model_validate(
            {"model": "auto", "messages": [{"role": "user", "content": "hi"}]}
        )
        endpoints = select_endpoints(req, user_id=None)
        assert any(ep.provider == "cerebras" for ep in endpoints), (
            "cerebras endpoint should be routable after a runtime key add"
        )
    finally:
        operator_store.delete_key("cerebras")
