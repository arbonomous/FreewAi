"""Registry, scoring, and endpoint-selection behaviour."""

from __future__ import annotations

import pytest

from freewai.registry import STATUS_DEGRADED, STATUS_HEALTHY, registry
from freewai.router import (
    NoRouteError,
    _daily_load_factor,
    _record_daily_use,
    score_endpoint,
    select_endpoints,
)
from freewai.schemas import ChatCompletionRequest


def make_req(**kwargs) -> ChatCompletionRequest:
    kwargs.setdefault("messages", [{"role": "user", "content": "hi"}])
    return ChatCompletionRequest.model_validate(kwargs)


def test_catalog_loads():
    assert len(registry.all_endpoints()) >= 25
    assert "groq" in registry.providers
    assert registry.get("groq/llama-3.3-70b-versatile") is not None


def test_resolve_exact_family_and_substring():
    assert [e.id for e in registry.resolve("groq/llama-3.1-8b-instant")] == [
        "groq/llama-3.1-8b-instant"
    ]

    family = registry.resolve("llama-3.3-70b")
    assert len(family) > 1
    assert {e.provider for e in family} >= {"groq", "cerebras"}

    assert any("gpt-oss" in e.model_id for e in registry.resolve("gpt-oss"))


def test_selection_only_returns_configured_providers():
    # conftest configures groq + cerebras only.
    picked = select_endpoints(make_req(model="auto"), user_id=None, limit=20)
    assert picked
    assert {e.provider for e in picked} <= {"groq", "cerebras"}


def test_unknown_model_is_404():
    with pytest.raises(NoRouteError) as exc:
        select_endpoints(make_req(model="totally-made-up-model-xyz"), user_id=None)
    assert exc.value.status == 404


def test_vision_requests_filter_to_vision_models():
    req = make_req(
        model="auto",
        messages=[
            {
                "role": "user",
                "content": [
                    {"type": "text", "text": "what is this"},
                    {"type": "image_url", "image_url": {"url": "https://x/y.png"}},
                ],
            }
        ],
    )
    assert req.needs_vision is True
    for ep in select_endpoints(req, user_id=None, limit=10):
        assert ep.has_cap("vision")


def test_tool_requests_filter_to_tool_models():
    req = make_req(
        model="auto",
        tools=[{"type": "function", "function": {"name": "f", "parameters": {}}}],
    )
    assert req.needs_tools is True
    for ep in select_endpoints(req, user_id=None, limit=10):
        assert ep.has_cap("tools")


def test_alias_auto_vision_requires_vision_even_without_images():
    picked = select_endpoints(make_req(model="auto:vision"), user_id=None, limit=10)
    assert picked
    assert all(e.has_cap("vision") for e in picked)


def test_alias_auto_long_prefers_biggest_context():
    picked = select_endpoints(make_req(model="auto:long"), user_id=None, limit=5)
    assert picked[0].ctx >= picked[-1].ctx


def test_provider_allow_and_deny_lists():
    only_groq = select_endpoints(
        make_req(model="auto", freewai_providers=["groq"]), user_id=None, limit=20
    )
    assert {e.provider for e in only_groq} == {"groq"}

    no_groq = select_endpoints(
        make_req(model="auto", freewai_exclude=["groq"]), user_id=None, limit=20
    )
    assert "groq" not in {e.provider for e in no_groq}


def test_min_context_filter():
    picked = select_endpoints(
        make_req(model="auto", freewai_min_context=100000), user_id=None, limit=20
    )
    assert picked
    assert all(e.ctx >= 100000 for e in picked)


def test_cooldown_removes_endpoint_from_routing():
    target = "groq/llama-3.3-70b-versatile"
    before = {e.id for e in select_endpoints(make_req(model="llama-3.3-70b"), None, limit=20)}
    assert target in before

    registry.mark_rate_limited(target, retry_after=300)
    after = {e.id for e in select_endpoints(make_req(model="llama-3.3-70b"), None, limit=20)}
    assert target not in after


def test_three_failures_marks_endpoint_down_with_backoff():
    ep_id = "groq/llama-3.1-8b-instant"
    for _ in range(3):
        registry.record_result(ep_id, ok=False, latency_ms=None, error="boom")
    ep = registry.get(ep_id)
    assert ep.status == "down"
    assert ep.cooldown_until > 0
    assert ep.is_available() is False


def test_success_clears_failure_state():
    ep_id = "groq/qwen/qwen3-32b"
    registry.record_result(ep_id, ok=False, latency_ms=None, error="boom")
    registry.record_result(ep_id, ok=True, latency_ms=120)
    ep = registry.get(ep_id)
    assert ep.status == STATUS_HEALTHY
    assert ep.consecutive_failures == 0
    assert ep.latency_ms == 120


def test_latency_uses_ewma_not_last_value():
    ep_id = "cerebras/llama-3.3-70b"
    registry.record_result(ep_id, ok=True, latency_ms=100)
    registry.record_result(ep_id, ok=True, latency_ms=1100)
    ep = registry.get(ep_id)
    # 0.7*100 + 0.3*1100 = 400 — a single slow call does not dominate.
    assert ep.latency_ms == 400


def test_faster_endpoint_scores_higher_all_else_equal():
    fast = registry.get("groq/llama-3.3-70b-versatile")
    slow = registry.get("cerebras/llama-3.3-70b")
    fast.status = slow.status = STATUS_HEALTHY
    fast.quality = slow.quality = 0.8
    fast.latency_ms, slow.latency_ms = 200, 5000
    assert score_endpoint(fast) > score_endpoint(slow)


def test_degraded_endpoints_are_penalized():
    ep = registry.get("groq/openai/gpt-oss-120b")
    ep.status = STATUS_HEALTHY
    ep.latency_ms = 300
    healthy_score = score_endpoint(ep)
    ep.status = STATUS_DEGRADED
    assert score_endpoint(ep) < healthy_score


def test_keyless_provider_needs_no_credentials(monkeypatch):
    """A provider marked `keyless` is usable with no key configured at all.

    The catalog ships no keyless provider today (every known free endpoint
    requires a signup), so this synthesises one to lock the behaviour in for
    whenever a genuinely open endpoint appears.
    """
    from freewai.config import get_settings
    from freewai.keypool import key_pool

    for provider in ("GROQ", "CEREBRAS"):
        monkeypatch.delenv(f"FREEWAI_KEY_{provider}", raising=False)
    get_settings.cache_clear()

    provider = registry.providers["groq"]
    monkeypatch.setattr(provider, "keyless", True)
    registry.refresh_configured_status()

    assert "groq" in key_pool.configured_providers(None)
    creds = key_pool.candidates("groq", None)
    assert creds and creds[0].source == "keyless"

    endpoints = select_endpoints(make_req(model="auto"), user_id=None)
    assert endpoints, "a keyless provider should be routable without credentials"
    assert all(e.provider == "groq" for e in endpoints)


def test_no_credentials_gives_actionable_message(monkeypatch):
    """Excluding the keyless provider too should produce a helpful error."""
    from freewai.config import get_settings

    for provider in ("GROQ", "CEREBRAS"):
        monkeypatch.delenv(f"FREEWAI_KEY_{provider}", raising=False)
    get_settings.cache_clear()
    registry.refresh_configured_status()

    with pytest.raises(NoRouteError) as exc:
        select_endpoints(make_req(model="auto"), user_id=None)
    assert "no provider credentials" in exc.value.message.lower()


def test_prompt_token_estimate_scales_with_length():
    short = make_req(messages=[{"role": "user", "content": "hi"}])
    long = make_req(messages=[{"role": "user", "content": "x" * 40000}])
    assert long.approx_prompt_tokens() > short.approx_prompt_tokens() * 100


def test_daily_load_factor_penalizes_near_cap_providers():
    # Reset the module-global daily tracker so this test is order-independent.
    from freewai.router import _daily_usage, _daily_window_day
    import datetime
    _daily_usage.clear()
    _daily_window_day[0] = datetime.date.today().toordinal()

    # gemini has a documented daily_cap (1500) — at 0 usage load factor is 1.0.
    assert _daily_load_factor("gemini") == 1.0
    _record_daily_use("gemini", 1500)  # fully exhausted
    # exhausted but floored at 0.2 so it's deprioritized, never excluded.
    assert _daily_load_factor("gemini") == 0.2
    # cerebras now has a daily_cap estimate (1000) but at 0 usage is unpenalized.
    assert _daily_load_factor("cerebras") == 1.0


def test_score_endpoint_deprioritizes_exhausted_provider():
    from freewai.router import _daily_usage, _daily_window_day
    import datetime

    # Reset the module-global daily tracker so this test is order-independent.
    _daily_usage.clear()
    _daily_window_day[0] = datetime.date.today().toordinal()

    gem = registry.get("gemini/gemini-2.5-flash")
    if gem is None:
        pytest.skip("catalog models not present")
    base_gem = score_endpoint(gem, "quality")
    _record_daily_use("gemini", 1500)  # exhaust gemini
    exhausted_gem = score_endpoint(gem, "quality")
    assert exhausted_gem < base_gem  # daily load pulled its score down


def test_free_only_mode_blocks_paid_endpoints(monkeypatch):
    from freewai.config import get_settings

    # Inject a paid endpoint into the registry's raw store.
    paid = {
        "id": "openai/gpt-4o",
        "provider": "openai",
        "family": "gpt-4o",
        "display_name": "GPT-4o (paid)",
        "tier": "paid",
    }
    registry.endpoints["openai/gpt-4o"] = registry._endpoint_from_raw(paid, source="catalog")

    monkeypatch.delenv("FREEWAI_ALLOW_PAID", raising=False)
    get_settings.cache_clear()
    assert get_settings().allow_paid is False  # default free-only
    try:
        # The paid endpoint must never surface through the read boundary.
        assert registry.get("openai/gpt-4o") is None
        assert "openai/gpt-4o" not in [e.id for e in registry.all_endpoints()]
        assert registry.resolve("openai/gpt-4o") == []
        # And routing must refuse it with a clear free-only error.
        with pytest.raises(NoRouteError) as exc:
            select_endpoints(make_req(model="openai/gpt-4o"), user_id=None)
        assert "free-only" in exc.value.message.lower()
        assert exc.value.status == 402
    finally:
        registry.endpoints.pop("openai/gpt-4o", None)


def test_allow_paid_can_route_when_explicitly_enabled(monkeypatch):
    from freewai.config import get_settings

    paid = {
        "id": "openai/gpt-4o",
        "provider": "openai",
        "family": "gpt-4o",
        "display_name": "GPT-4o (paid)",
        "tier": "paid",
    }
    registry.endpoints["openai/gpt-4o"] = registry._endpoint_from_raw(paid, source="catalog")

    monkeypatch.setenv("FREEWAI_ALLOW_PAID", "true")
    get_settings.cache_clear()
    assert get_settings().allow_paid is True
    try:
        assert registry.get("openai/gpt-4o") is not None
        assert registry.resolve("openai/gpt-4o") != []
    finally:
        registry.endpoints.pop("openai/gpt-4o", None)
        monkeypatch.delenv("FREEWAI_ALLOW_PAID", raising=False)
        get_settings.cache_clear()

