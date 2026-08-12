"""FreewAI Builder — a Base44-style in-dashboard app generator.

The user describes an app in plain language; a free FreewAI model returns a
complete, self-contained HTML file (HTML+CSS+JS inline). The dashboard renders it
in a live <iframe> and lets the user refine it ("make the button blue", "add a
counter") by sending the current code back with the request. Everything is powered
by FreewAI's own free-tier routing — no extra cost, no external service.
"""

from __future__ import annotations

import json
import re
from typing import Any

from .router import NoRouteError, route_chat
from .schemas import ChatCompletionRequest

SYSTEM_GENERATE = (
    "You are FreewAI Builder, an expert front-end engineer. The user wants a small "
    "web app. Generate a SINGLE self-contained HTML file — all CSS and JS must be "
    "inline in <style> and <script> tags. No build step, no external dependencies, "
    "no CDNs, no backend. Make it look polished (modern, dark or light, rounded "
    "corners, good spacing). The app must actually work with vanilla JS.\n"
    "Respond with ONLY the HTML inside a single ```html fenced code block. "
    "Do not add explanations, greetings, or anything outside the code block."
)

SYSTEM_REFINE = (
    "You are FreewAI Builder. You are refining an existing single-file HTML app. "
    "Apply the user's requested change to the provided code and return the FULL "
    "updated HTML file inside a single ```html fenced code block. Keep everything "
    "else working. Do not add explanations outside the code block."
)

_FENCE_RE = re.compile(r"```(?:html)?\s*(.*?)```", re.DOTALL | re.IGNORECASE)


def _extract_html(text: str) -> str:
    """Pull a single HTML file out of a model reply.

    Free models are inconsistent: some wrap in ```html, some return raw HTML.
    We accept either, but always prefer a fenced block when present.
    """
    if not text:
        return ""
    m = _FENCE_RE.search(text)
    if m:
        return m.group(1).strip()
    # No fence: if it looks like HTML, trust it; otherwise bail.
    stripped = text.strip()
    if stripped.lower().startswith(("<!doctype", "<html")):
        return stripped
    return ""


async def _call_model(system: str, user_message: str) -> str:
    req = ChatCompletionRequest.model_validate(
        {
            "model": "auto",
            "messages": [
                {"role": "system", "content": system},
                {"role": "user", "content": user_message},
            ],
            "temperature": 0.6,
            "stream": False,
        }
    )
    try:
        result = await route_chat(req, user_id=None)
    except NoRouteError as exc:
        raise RuntimeError(exc.message) from exc
    return result.response["choices"][0]["message"]["content"]


async def generate(prompt: str) -> dict[str, Any]:
    """Generate a brand-new app from a text description."""
    if not prompt or not prompt.strip():
        raise ValueError("A description is required.")
    raw = await _call_model(SYSTEM_GENERATE, prompt.strip())
    html = _extract_html(raw)
    if not html:
        # Model ignored the format; return the raw text so the UI can show feedback.
        return {"html": "", "raw": raw, "ok": False,
                "error": "The model didn't return valid HTML. Try rephrasing."}
    return {"html": html, "raw": raw, "ok": True, "error": None}


async def refine(current_html: str, instruction: str) -> dict[str, Any]:
    """Apply a refinement instruction to an existing app."""
    if not instruction or not instruction.strip():
        raise ValueError("A change description is required.")
    if not current_html:
        raise ValueError("No current app to refine.")
    user_msg = (
        f"Current app code:\n\n```html\n{current_html}\n```\n\n"
        f"Requested change: {instruction.strip()}"
    )
    raw = await _call_model(SYSTEM_REFINE, user_msg)
    html = _extract_html(raw)
    if not html:
        return {"html": current_html, "raw": raw, "ok": False,
                "error": "The model didn't return updated HTML. Try rephrasing."}
    return {"html": html, "raw": raw, "ok": True, "error": None}
