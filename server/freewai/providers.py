"""Provider adapters.

Each adapter knows how to turn a normalized OpenAI-style request into an
upstream HTTP call and how to turn the response back into OpenAI shape.

Most free providers already speak OpenAI, so `OpenAIAdapter` covers them and
the special cases (Gemini native, Cloudflare account-scoped URL) subclass it.
"""

from __future__ import annotations

import json
import time
from dataclasses import dataclass
from typing import Any, AsyncIterator

import httpx

from .keypool import Credential
from .registry import Endpoint, Provider
from .schemas import new_completion_id


class ProviderError(Exception):
    """Upstream call failed. `retryable` drives failover to the next endpoint."""

    def __init__(
        self,
        message: str,
        status: int = 502,
        retryable: bool = True,
        retry_after: int | None = None,
    ) -> None:
        super().__init__(message)
        self.message = message
        self.status = status
        self.retryable = retryable
        self.retry_after = retry_after


@dataclass
class UpstreamRequest:
    url: str
    headers: dict[str, str]
    payload: dict[str, Any]


class BaseAdapter:
    name = "base"

    def __init__(self, provider: Provider) -> None:
        self.provider = provider

    # -- request building -------------------------------------------------
    def base_url(self, cred: Credential) -> str:
        url = self.provider.base_url
        if "{account_id}" in url:
            account = cred.extra.get("account_id", "")
            if not account:
                raise ProviderError(
                    f"{self.provider.name} requires an account_id", status=400, retryable=False
                )
            url = url.replace("{account_id}", account)
        return url.rstrip("/")

    def auth_headers(self, cred: Credential) -> dict[str, str]:
        headers = {"Content-Type": "application/json", **self.provider.extra_headers}
        if self.provider.auth == "none" or not cred.api_key:
            return headers
        if self.provider.auth == "bearer":
            headers["Authorization"] = f"Bearer {cred.api_key}"
        elif self.provider.auth == "x-api-key":
            headers["x-api-key"] = cred.api_key
        return headers

    def build_request(
        self, endpoint: Endpoint, payload: dict[str, Any], cred: Credential, stream: bool
    ) -> UpstreamRequest:
        raise NotImplementedError

    # -- response normalization -------------------------------------------
    def parse_response(self, endpoint: Endpoint, data: dict[str, Any]) -> dict[str, Any]:
        raise NotImplementedError

    def iter_stream_chunks(self, endpoint: Endpoint, line: str) -> list[dict[str, Any]]:
        raise NotImplementedError

    # -- health probe ------------------------------------------------------
    def probe_payload(self, endpoint: Endpoint) -> dict[str, Any]:
        return {
            "model": endpoint.model_id,
            "messages": [{"role": "user", "content": "ping"}],
            "max_tokens": 1,
            "stream": False,
        }


class OpenAIAdapter(BaseAdapter):
    """Works for Groq, Cerebras, Mistral, OpenRouter, GitHub Models, HF, etc."""

    name = "openai"

    def chat_url(self, cred: Credential) -> str:
        return f"{self.base_url(cred)}{self.provider.chat_path}"

    def build_request(
        self, endpoint: Endpoint, payload: dict[str, Any], cred: Credential, stream: bool
    ) -> UpstreamRequest:
        body = dict(payload)
        body["model"] = endpoint.model_id
        body["stream"] = stream
        # Never forward more output tokens than the endpoint supports.
        if body.get("max_tokens") and endpoint.max_output:
            body["max_tokens"] = min(int(body["max_tokens"]), endpoint.max_output)
        if not endpoint.has_cap("tools"):
            body.pop("tools", None)
            body.pop("tool_choice", None)
        if not endpoint.has_cap("json"):
            body.pop("response_format", None)
        return UpstreamRequest(self.chat_url(cred), self.auth_headers(cred), body)

    def parse_response(self, endpoint: Endpoint, data: dict[str, Any]) -> dict[str, Any]:
        data.setdefault("id", new_completion_id())
        data.setdefault("object", "chat.completion")
        data.setdefault("created", int(time.time()))
        data["model"] = endpoint.id
        data.setdefault("usage", {})
        return data

    def iter_stream_chunks(self, endpoint: Endpoint, line: str) -> list[dict[str, Any]]:
        """Turn one raw SSE `data:` payload into zero or more OpenAI chunks."""
        if not line or line == "[DONE]":
            return []
        try:
            chunk = json.loads(line)
        except json.JSONDecodeError:
            return []
        if "error" in chunk and "choices" not in chunk:
            raise ProviderError(str(chunk["error"])[:300], status=502)
        chunk.setdefault("object", "chat.completion.chunk")
        chunk.setdefault("created", int(time.time()))
        chunk["model"] = endpoint.id
        return [chunk]


class CloudflareAdapter(OpenAIAdapter):
    """Cloudflare Workers AI exposes an OpenAI-compatible path per account."""

    name = "cloudflare"


class GeminiAdapter(OpenAIAdapter):
    """Google AI Studio.

    Gemini ships an OpenAI-compatible endpoint, which we prefer because it
    gives us tools/vision/JSON for free. We only need to swap the base URL and
    move the key into a Bearer header.
    """

    name = "gemini"

    def base_url(self, cred: Credential) -> str:
        return (self.provider.openai_base_url or self.provider.base_url).rstrip("/")

    def auth_headers(self, cred: Credential) -> dict[str, str]:
        return {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {cred.api_key}",
            **self.provider.extra_headers,
        }


ADAPTERS: dict[str, type[BaseAdapter]] = {
    "openai": OpenAIAdapter,
    "cloudflare": CloudflareAdapter,
    "gemini": GeminiAdapter,
}


def get_adapter(provider: Provider) -> BaseAdapter:
    cls = ADAPTERS.get(provider.adapter, OpenAIAdapter)
    return cls(provider)


# --------------------------------------------------------------------------
# HTTP execution
# --------------------------------------------------------------------------
def _classify(status: int, body: str) -> ProviderError:
    snippet = body[:300]
    if status == 429:
        return ProviderError(f"rate limited: {snippet}", status=429, retryable=True)
    if status == 402:
        # Some free endpoints (Pollinations' anonymous tier) return 402 for what
        # is really per-IP throttling, not a billing problem. Treat it as a rate
        # limit so the endpoint is parked briefly instead of marked broken.
        return ProviderError(
            f"free quota exhausted or throttled: {snippet}", status=429, retryable=True
        )
    if status in (401, 403):
        return ProviderError(f"auth rejected: {snippet}", status=status, retryable=True)
    if status == 404:
        return ProviderError(f"model not found: {snippet}", status=404, retryable=True)
    if status == 400:
        # A bad request is usually the caller's fault — do not burn failovers.
        return ProviderError(f"upstream rejected request: {snippet}", status=400, retryable=False)
    if status >= 500:
        return ProviderError(f"upstream error {status}: {snippet}", status=status, retryable=True)
    return ProviderError(f"unexpected status {status}: {snippet}", status=status, retryable=True)


def _retry_after(response: httpx.Response) -> int | None:
    raw = response.headers.get("retry-after")
    if not raw:
        return None
    try:
        return int(float(raw))
    except ValueError:
        return None


async def call_upstream(
    client: httpx.AsyncClient,
    adapter: BaseAdapter,
    endpoint: Endpoint,
    payload: dict[str, Any],
    cred: Credential,
    timeout: float,
) -> tuple[dict[str, Any], int]:
    """Non-streaming call. Returns (openai_response, latency_ms)."""
    req = adapter.build_request(endpoint, payload, cred, stream=False)
    started = time.perf_counter()
    try:
        response = await client.post(
            req.url, headers=req.headers, json=req.payload, timeout=timeout
        )
    except httpx.TimeoutException as exc:
        raise ProviderError(f"timeout after {timeout}s", status=504, retryable=True) from exc
    except httpx.HTTPError as exc:
        raise ProviderError(f"connection error: {exc}", status=502, retryable=True) from exc

    latency_ms = int((time.perf_counter() - started) * 1000)
    if response.status_code >= 400:
        err = _classify(response.status_code, response.text)
        err.retry_after = _retry_after(response)
        raise err
    try:
        data = response.json()
    except ValueError as exc:
        raise ProviderError("upstream returned non-JSON body", status=502) from exc
    return adapter.parse_response(endpoint, data), latency_ms


async def stream_upstream(
    client: httpx.AsyncClient,
    adapter: BaseAdapter,
    endpoint: Endpoint,
    payload: dict[str, Any],
    cred: Credential,
    timeout: float,
) -> AsyncIterator[dict[str, Any]]:
    """Streaming call. Yields OpenAI-shaped chunks.

    Errors raised before the first chunk are retryable by the router; once a
    chunk has been emitted the HTTP response is already committed to the client.
    """
    req = adapter.build_request(endpoint, payload, cred, stream=True)
    headers = {**req.headers, "Accept": "text/event-stream"}
    try:
        async with client.stream(
            "POST", req.url, headers=headers, json=req.payload, timeout=timeout
        ) as response:
            if response.status_code >= 400:
                body = (await response.aread()).decode("utf-8", "replace")
                err = _classify(response.status_code, body)
                err.retry_after = _retry_after(response)
                raise err
            async for raw_line in response.aiter_lines():
                if not raw_line:
                    continue
                line = raw_line.strip()
                if line.startswith("data:"):
                    line = line[5:].strip()
                elif line.startswith(":"):
                    continue  # SSE comment / keep-alive
                if line == "[DONE]":
                    return
                for chunk in adapter.iter_stream_chunks(endpoint, line):
                    yield chunk
    except httpx.TimeoutException as exc:
        raise ProviderError(f"stream timeout after {timeout}s", status=504) from exc
    except httpx.HTTPError as exc:
        raise ProviderError(f"stream connection error: {exc}", status=502) from exc
