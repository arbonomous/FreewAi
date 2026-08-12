# Contributing to FreewAI

The most valuable thing you can contribute is **a new free provider** or **a correction to
stale model metadata**. Free tiers change constantly; keeping the catalog accurate is the
single highest-leverage form of help.

## Ground rules

1. **Only documented public APIs with a published free tier.** No scraping, no reverse-engineered
   endpoints, no undocumented internal APIs. If a provider has to be tricked into serving you,
   it does not belong here.
2. **Default to BYOK.** Set `"shared_ok": false` unless the provider's terms explicitly permit an
   operator to serve third parties with one key. When in doubt, false.
3. **Never work around a rate limit.** Backoff, yes. Evasion, no.
4. **Be accurate over optimistic.** A wrong context length or capability flag causes confusing
   upstream 400s for users. Verify against the provider's docs.

## Adding a provider

### 1. Describe the provider

`server/freewai/catalog/providers.json`:

```jsonc
"newprovider": {
  "label": "New Provider",
  "adapter": "openai",
  "base_url": "https://api.newprovider.com/v1",
  "models_url": "https://api.newprovider.com/v1/models",
  "auth": "bearer",
  "signup_url": "https://newprovider.com/signup",
  "free_tier": "60 requests/minute, no card required.",
  "tos_note": "Free tier permits personal and commercial use.",
  "shared_ok": false,
  "speed_score": 0.8,
  "requires": []
}
```

| Field | Notes |
|---|---|
| `adapter` | `openai` for OpenAI-compatible APIs (most of them), `gemini` for Google's native API |
| `models_url` | Optional. If the provider exposes a model list, discovery keeps the catalog fresh |
| `shared_ok` | `true` only with a clear ToS basis. Quote the relevant clause in your PR |
| `speed_score` | 0.0–1.0 rough throughput estimate; feeds the `auto:fast` alias |
| `requires` | Extra BYOK fields beyond the key, e.g. `["account_id"]` for Cloudflare |
| `extra_headers` | Static headers the provider needs (e.g. OpenRouter's referer) |

### 2. Add seed models

`server/freewai/catalog/models.json`:

```jsonc
{
  "provider": "newprovider",
  "id": "their-exact-model-id",
  "family": "their-model",
  "display_name": "Their Model 8B",
  "ctx": 32768,
  "max_output": 4096,
  "caps": ["chat", "tools", "json"],
  "quality": 0.7
}
```

- `id` must be **exactly** what the provider expects in the `model` field.
- `family` is the cross-provider grouping key. Two providers serving Llama 3.3 70B should share
  a family so `model: "llama-3.3-70b"` can fail over between them.
- `caps` — any of `chat`, `tools`, `json`, `vision`, `code`, `reasoning`, `long-context`.
  **Only claim what the model actually supports.**
- `quality` — 0.0–1.0 rough capability estimate. Be conservative.

### 3. Write an adapter (only if not OpenAI-compatible)

If the API speaks OpenAI's dialect, you are done — no code needed. Otherwise add an adapter in
`server/freewai/providers.py` implementing request translation, response translation, and SSE
chunk translation. `GeminiAdapter` is the worked example.

### 4. Verify

```bash
bash build.sh test
python -m freewai.cli models --provider newprovider
python -m freewai.cli discover
cd edge && npm run sync && npm test
```

If you have a key, run a real request end-to-end:

```bash
export FREEWAI_KEY_NEWPROVIDER=...
bash build.sh run
curl localhost:8000/v1/chat/completions \
  -H 'Content-Type: application/json' \
  -d '{"model":"newprovider/their-exact-model-id","messages":[{"role":"user","content":"hi"}]}'
```

### 5. Open a PR

Include:
- A link to the provider's free-tier documentation
- A link to the terms of service, and a quote of the clause justifying `shared_ok` if you set it true
- Confirmation you ran the test suites
- Whether you tested a live request

## Fixing model metadata

Small corrections are extremely welcome — wrong context length, a missing `vision` capability,
a model that no longer exists. Edit `catalog/models.json`, run `bash build.sh test`, open a PR
with a link to the provider's docs.

## Code style

Python is `ruff`-formatted (100 cols). JavaScript is plain ES2020 — no build step, no framework,
no bundler. Please keep it that way; the dashboard must stay editable by a beginner with a text
editor.

```bash
bash build.sh check    # lint + format + test
```

## Testing expectations

| Change | Required |
|---|---|
| New provider (catalog only) | Existing suites pass; `discover` works if `models_url` is set |
| New adapter | A test in `tests/test_discovery.py` covering the parser |
| Routing logic | A test in `tests/test_routing.py` |
| API surface | A test in `tests/test_api.py`, plus a check in `scripts/verify_live.py` |
| Builder feature | A test in `tests/test_builder.py` |

Upstream HTTP is mocked with `httpx.MockTransport` — never call a real provider from a test.

> **One codebase.** The same `server/freewai/` app runs locally and on Cloudflare
> Workers (via `worker.py` + `edge_db.py`). There is no separate edge runtime to
> test — the Python test suite covers both.

## Reporting a dead provider

Open an issue with the provider name, what you observe (status code, error body), and whether
it fails for everyone or only shared keys. Fastest fix is usually a PR removing the model or
flipping `shared_ok` to false.
