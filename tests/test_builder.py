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
