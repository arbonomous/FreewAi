"""Builder (Base44-style app generator) tests — parser + routing against a mock."""

from __future__ import annotations

import pytest

from freewai import builder
from freewai.builder import _extract_html, generate, refine


def test_extract_html_from_fenced_block():
    text = "Sure! Here it is:\n```html\n<!DOCTYPE html><html><body>hi</body></html>\n```\nEnjoy."
    assert _extract_html(text) == "<!DOCTYPE html><html><body>hi</body></html>"


def test_extract_html_without_fence():
    assert _extract_html("<!DOCTYPE html><html></html>") == "<!DOCTYPE html><html></html>"


def test_extract_html_rejects_non_html():
    # No fence and doesn't look like HTML -> empty (UI shows the raw as feedback).
    assert _extract_html("I can't do that.") == ""


# _call_model is module-private; we patch route_chat to avoid real upstream calls.
async def test_generate_returns_html(monkeypatch):
    from freewai.schemas import ChatCompletionRequest

    class _Resp:
        response = {"choices": [{"message": {"content": "```html\n<!DOCTYPE html><html><body>APP</body></html>\n```"}}]}

    async def fake_route(req: ChatCompletionRequest, user_id=None):
        return _Resp()

    monkeypatch.setattr(builder, "route_chat", fake_route)
    out = await generate("a todo app")
    assert out["ok"] is True
    assert "<body>APP</body>" in out["html"]


async def test_generate_handles_non_html_reply(monkeypatch):
    from freewai.schemas import ChatCompletionRequest

    class _Resp:
        response = {"choices": [{"message": {"content": "sorry, no code"}}]}

    async def fake_route(req: ChatCompletionRequest, user_id=None):
        return _Resp()

    monkeypatch.setattr(builder, "route_chat", fake_route)
    out = await generate("a todo app")
    assert out["ok"] is False
    assert out["html"] == ""
    assert out["error"]


async def test_generate_requires_prompt(monkeypatch):
    with pytest.raises(ValueError):
        await generate("   ")


async def test_refine_returns_updated_html(monkeypatch):
    from freewai.schemas import ChatCompletionRequest

    class _Resp:
        response = {"choices": [{"message": {"content": "```html\n<!DOCTYPE html><html><body>V2</body></html>\n```"}}]}

    async def fake_route(req: ChatCompletionRequest, user_id=None):
        return _Resp()

    monkeypatch.setattr(builder, "route_chat", fake_route)
    out = await refine("<!DOCTYPE html><html><body>V1</body></html>", "make it blue")
    assert out["ok"] is True
    assert "<body>V2</body>" in out["html"]


async def test_refine_requires_current_html(monkeypatch):
    with pytest.raises(ValueError):
        await refine("", "change the color")


# --------------------------------------------------------------------------
# App persistence ("My Apps" workspace + share)
# --------------------------------------------------------------------------
def _make_user(uid: str):
    from freewai import db

    db.execute(
        "INSERT OR IGNORE INTO users (id, email, created_at) VALUES (?, ?, ?)",
        (uid, f"{uid}@test.dev", 1),
    )


def test_app_save_list_get_share_delete():
    from freewai import apps

    uid = "test_user_apps"
    _make_user(uid)
    created = apps.save_app(uid, "Todo App", "<!DOCTYPE html><html></html>", "web")
    assert created["id"].startswith("app_")
    assert created["share_id"] is None

    # list + get
    assert any(a["id"] == created["id"] for a in apps.list_apps(uid))
    assert apps.get_app(created["id"], uid)["title"] == "Todo App"

    # update
    apps.save_app(uid, "Todo App v2", "<!DOCTYPE html><html>v2</html>", "web", created["id"])
    assert apps.get_app(created["id"], uid)["html"] == "<!DOCTYPE html><html>v2</html>"

    # share -> public lookup
    shared = apps.set_shared(created["id"], uid, True)
    assert shared["share_id"]
    pub = apps.get_public_app(shared["share_id"])
    assert pub and pub["id"] == created["id"]

    # unshare -> no longer public
    apps.set_shared(created["id"], uid, False)
    assert apps.get_public_app(shared["share_id"]) is None

    # delete
    assert apps.delete_app(created["id"], uid) is True
    assert apps.get_app(created["id"], uid) is None


def test_app_isolation_between_users():
    from freewai import apps

    _make_user("userA"); _make_user("userB")
    a = apps.save_app("userA", "A's app", "<html></html>", "web")
    assert apps.get_app(a["id"], "userB") is None  # other user can't see it


def test_app_type_ai_agent_supported():
    from freewai import apps

    _make_user("u_ai")
    a = apps.save_app("u_ai", "My Agent", "<html></html>", "ai-agent")
    assert a["app_type"] == "ai-agent"
    apps.delete_app(a["id"], "u_ai")

