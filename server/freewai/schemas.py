"""Pydantic models for the OpenAI-compatible surface.

Kept permissive on purpose: unknown fields are passed through to the upstream
provider rather than rejected, so new OpenAI params work without a release.
"""

from __future__ import annotations

import time
import uuid
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field


class ChatMessage(BaseModel):
    model_config = ConfigDict(extra="allow")

    role: str
    # str for plain text, list for multimodal (vision) content parts.
    content: str | list[dict[str, Any]] | None = None
    name: str | None = None
    tool_calls: list[dict[str, Any]] | None = None
    tool_call_id: str | None = None


class ChatCompletionRequest(BaseModel):
    model_config = ConfigDict(extra="allow")

    model: str = "auto"
    messages: list[ChatMessage]
    stream: bool = False
    temperature: float | None = None
    top_p: float | None = None
    max_tokens: int | None = None
    stop: str | list[str] | None = None
    n: int | None = None
    seed: int | None = None
    tools: list[dict[str, Any]] | None = None
    tool_choice: Any | None = None
    response_format: dict[str, Any] | None = None
    user: str | None = None

    # --- FreewAI extensions (stripped before the upstream call) -------------
    freewai_providers: list[str] | None = Field(default=None, alias="freewai_providers")
    freewai_exclude: list[str] | None = Field(default=None, alias="freewai_exclude")
    freewai_min_context: int | None = Field(default=None, alias="freewai_min_context")

    def upstream_payload(self) -> dict[str, Any]:
        """The request as it should be forwarded, minus FreewAI-only fields."""
        data = self.model_dump(exclude_none=True, by_alias=True)
        for key in ("freewai_providers", "freewai_exclude", "freewai_min_context"):
            data.pop(key, None)
        return data

    @property
    def needs_vision(self) -> bool:
        for msg in self.messages:
            if isinstance(msg.content, list):
                for part in msg.content:
                    if isinstance(part, dict) and part.get("type") in {
                        "image_url",
                        "input_image",
                        "image",
                    }:
                        return True
        return False

    @property
    def needs_tools(self) -> bool:
        return bool(self.tools)

    @property
    def needs_json(self) -> bool:
        fmt = self.response_format or {}
        return fmt.get("type") in {"json_object", "json_schema"}

    def approx_prompt_tokens(self) -> int:
        """Rough 4-chars-per-token estimate; only used for routing headroom."""
        total = 0
        for msg in self.messages:
            if isinstance(msg.content, str):
                total += len(msg.content)
            elif isinstance(msg.content, list):
                for part in msg.content:
                    if isinstance(part, dict):
                        total += len(str(part.get("text", ""))) + 800  # images cost more
        return total // 4 + 8


class ModelCard(BaseModel):
    id: str
    object: str = "model"
    created: int = Field(default_factory=lambda: int(time.time()))
    owned_by: str = "freewai"
    # Non-standard but extremely useful metadata; OpenAI clients ignore extras.
    freewai: dict[str, Any] = Field(default_factory=dict)


class ModelList(BaseModel):
    object: str = "list"
    data: list[ModelCard]


def error_response(
    message: str,
    err_type: str = "invalid_request_error",
    code: str | None = None,
    param: str | None = None,
) -> dict[str, Any]:
    return {
        "error": {"message": message, "type": err_type, "param": param, "code": code}
    }


def new_completion_id() -> str:
    return "chatcmpl-" + uuid.uuid4().hex[:24]


Role = Literal["system", "user", "assistant", "tool", "developer"]
