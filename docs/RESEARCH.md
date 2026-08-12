# Research Notes — Free LLM Gateways (2026)

Compiled from web research (Aug 2026) to guide FreewAI's build. Sources: provider
pricing docs, Cloudflare Workers docs, LiteLLM docs, and several 2026 comparator blogs.

## 1. Free-tier providers (no credit card) — the fuel

| Provider | Free limit (2026) | Notes |
|---|---|---|
| **Cerebras** | ~1,000,000 tokens/day, ~30 RPM | Most generous daily volume; extremely fast. `shared_ok` ✓ |
| **Google Gemini** (AI Studio) | Gemini 2.5 Flash ~10–15 RPM, ~1,500 req/day | No card. Free-tier data may be used for product improvement. |
| **Groq** | ~30 RPM, ~1,000 req/day | Fastest; signup can be flaky (GitHub OAuth `signup error`). `shared_ok` ✓ |
| **OpenRouter** (:free models) | ~20 RPM, ~200 req/day (→1,000 after $10 top-up) | One key, dozens of free models. `shared_ok` ✓ |
| **Mistral** | credit-based "Experiment" tier (phone verify) | `shared_ok` ✗ |
| **Hugging Face** | monthly free inference credits | `shared_ok` ✗ |
| **Cloudflare Workers AI** | 10,000 neurons/day | Needs `account_id`. `shared_ok` ✓ |
| **NVIDIA NIM** | per-model free credits, finite | Free chat endpoint frequently hangs / rate-limited. |
| **Scaleway** | beta, token-limited | Needs Scaleway project. |
| **Cohere** | trial keys, low limits | Trial keys may not be used in production. |

**Takeaway:** the aggregator's value is exactly this fragmentation — one key
serves many users across 8+ tiers, and failover hides the individual limits.

## 2. Architecture references

- **LiteLLM** is the category standard. Its production pattern: Redis for
  cross-instance cooldown + RPM/TPM tracking, exponential backoff failovers,
  health-check-driven routing. FreewAI is single-instance local today; the
  per-provider daily-cap tracker (`router._daily_usage`) is the local analog and
  can later move to D1/KV for the edge.
- **Cloudflare Python Workers** now run FastAPI natively (June 2026). Workers Free
  = 100K requests/day; D1 = serverless SQLite (5M reads / 100K writes/day). This is
  the $0 deploy target — FastAPI + D1, no rewrite. See `docs/DEPLOY_CLOUDFLARE.md`.

## 3. Reliability patterns we adopted

- **Short connect timeout** (`FREEWAI_CONNECT_TIMEOUT=8`) so a dead/hung upstream
  fails fast instead of hanging the user's request. A hung connection (connected,
  no data) is capped by `FREEWAI_REQUEST_TIMEOUT` (60s) and returns a clean 503.
- **Daily-cap-aware scoring**: providers near their free-tier daily ceiling are
  deprioritized so we don't pile 429s on an exhausted endpoint.
- **Failover** across `max_failover` endpoints; `429`/`402`/`5xx` classified
  retryable; circuit-breaker cooldown after repeated failures.

## 4. Security / compliance

- **BYOK at rest**: Fernet (AES-128-CBC + HMAC-SHA256) is the accepted practice;
  `FREEWAI_SECRET` must persist across restarts or stored keys become undecryptable
  (fixed in config.py — written to `data/.secret`).
- **Shared keys**: operator holds free-tier keys; end users never touch providers.
  Several free tiers (Cohere trial, some OpenRouter models) restrict production /
  third-party use — surfaced via `tos_note` + `shared_ok` in the catalog, and the
  README warns operators to read each provider's terms.
- **No sensitive data** to Gemini free tier; that's a documented constraint.

## 5. Competitive positioning

The open-source gateway space is crowded (LiteLLM, OBEY, LLM Gateway, etc.).
FreewAI's wedge: **free-tier-first aggregator + failover + zero-cost Cloudflare
deploy + no BYOK required to start.** It is infrastructure (reliability + key
management), not a model catalog.
