<div align="center">

# FreewAI

**One API key. Every free LLM.**

A free, OpenAI-compatible LLM gateway that aggregates every free-tier endpoint it can find —
Groq, Google Gemini, Cerebras, Mistral, OpenRouter, Cloudflare Workers AI and
more — behind a single API with health checking, capability-aware routing, and automatic failover.

[Quickstart](#quickstart) · [Architecture](#architecture) · [Deploy free](#deploy-for-free) · [Add a provider](#adding-a-new-provider) · [Roadmap](#roadmap)

</div>

---

## What this is

FreewAI is for students, indie developers, and anyone building with LLMs on a budget of exactly
zero. It is a **router, not a model host** — we never run inference. We discover free endpoints,
watch their health, normalize them behind one OpenAI-compatible API, and route each request to
whichever free backend is most likely to answer it right now.

```diff
  from openai import OpenAI

  client = OpenAI(
-     base_url="https://api.openai.com/v1",
-     api_key="sk-...",
+     base_url="https://your-freewai.workers.dev/v1",
+     api_key="fw-...",
  )
```

That is the entire migration. Everything else — streaming, tool calling, vision, JSON mode —
works the way your SDK already expects.

### What you get

| | |
|---|---|
| 🔍 **Continuous discovery** | Provider catalogs are polled on a timer; new free models appear without a redeploy |
| 💓 **Health checking** | Every endpoint is probed; dead or rate-limited backends are parked with exponential backoff |
| 🎯 **Capability routing** | Ask for `auto` and get a model that can actually serve the request (vision/tools/context) |
| 🔁 **Automatic failover** | 429s and 5xx transparently retry the next backend, and the next key |
| 🔑 **BYOK** | Paste your own free provider keys, encrypted at rest, used only for your requests |
| 📊 **Honest status** | Live health, latency, and success rate for every model — no pretending |
| 🆓 **$0 by design** | Runs on Cloudflare's free tier; no paid dependency anywhere in the stack |

---

## Quickstart

```bash
git clone https://github.com/freewai/freewai
cd freewai
bash build.sh install      # create .venv and install
bash build.sh run          # http://localhost:8000
```

Open <http://localhost:8000/dashboard>, create an account, copy your `fw-...` key.

The gateway starts with **zero configuration** — but it can only route to providers it has
credentials for. Add at least one free key, either as an environment variable:

```bash
export FREEWAI_KEY_GROQ=gsk_...        # https://console.groq.com/keys
export FREEWAI_KEY_CEREBRAS=csk-...    # https://cloud.cerebras.ai
export FREEWAI_KEY_GEMINI=AIza...      # https://aistudio.google.com/apikey
```

…or by pasting it into the dashboard's **BYOK** section, which requires no restart.

### Call it

```bash
curl http://localhost:8000/v1/chat/completions \
  -H "Authorization: Bearer fw-YOUR-KEY" \
  -H "Content-Type: application/json" \
  -d '{"model": "auto", "messages": [{"role": "user", "content": "Hello!"}]}'
```

```python
from openai import OpenAI

client = OpenAI(base_url="http://localhost:8000/v1", api_key="fw-YOUR-KEY")

resp = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Explain routing in one sentence."}],
)
print(resp.choices[0].message.content)
print("served by:", resp.model)   # e.g. groq/llama-3.3-70b-versatile
```

More in [`examples/`](examples/): [Python](examples/python/quickstart.py) ·
[JavaScript](examples/javascript/quickstart.mjs) · [curl](examples/curl/examples.sh) ·
[LangChain](examples/langchain/agent.py)

---

## Choosing a model

Three levels of specificity:

| You pass | Example | Behaviour |
|---|---|---|
| An **alias** | `auto:fast` | FreewAI picks the best healthy model for that intent |
| A **family** | `llama-3.3-70b` | Any provider serving that model, healthiest first |
| An **exact endpoint** | `groq/llama-3.3-70b-versatile` | Exactly that provider and model |

Available aliases:

| Alias | Routes to |
|---|---|
| `auto` | Best available healthy free model |
| `auto:fast` | Lowest latency right now |
| `auto:smart` | Highest quality available |
| `auto:vision` | Best model that accepts images |
| `auto:tools` | Best model with tool calling |
| `auto:code` | Best code-tuned model |
| `auto:long` | Largest context window |

If your request contains images, tools, or `response_format: json_object`, FreewAI filters to
models that support it — you never get a confusing upstream 400 because the model couldn't
handle your payload.

### Routing extensions

Optional non-standard fields. OpenAI clients ignore them; FreewAI honours them.

```jsonc
{
  "model": "auto",
  "messages": [{"role": "user", "content": "hi"}],

  "freewai_providers": ["groq", "cerebras"],   // only route to these
  "freewai_exclude": ["openrouter"],           // never route to these
  "freewai_min_context": 100000                // require this much context
}
```

### Response headers

| Header | Meaning |
|---|---|
| `X-FreewAI-Model` | The endpoint that actually served you |
| `X-FreewAI-Provider` | Upstream provider name |
| `X-FreewAI-Attempts` | How many backends were tried (failover count) |
| `X-FreewAI-Latency-Ms` | Upstream latency |
| `X-FreewAI-Key-Source` | `byok` if your own key was used, else `shared` |
| `X-FreewAI-Quota-Remaining` | Requests left in your daily quota |

## Builder — build apps by chatting (Base44-style)

FreewAI ships an in-dashboard app builder at **`/builder`**. Describe an app in
plain language and a **free FreewAI model** generates a complete, self-contained
HTML file, shown live in a preview pane. Keep refining in plain language
("make the button green", "add a counter") — the current code is sent back and
the model patches it.

Features (copied from the Base44 experience, adapted to run free):

- **Builder chat** — describe or refine the app; powered by the gateway's own
  free-tier routing (`model=auto`), so it costs nothing.
- **Live preview** — renders instantly in a sandboxed `<iframe>`.
- **Code editor** — toggle to view/edit the generated HTML directly; edits
  re-render live.
- **Templates** — one-click starters (tip calculator, Pomodoro, to-do, notes,
  converter, quiz, weather UI, chatbot UI).
- **My Apps** — every app is saved to your account (`/api/builder/apps`).
- **Instant deploy/share** — share an app to get a public, unauthenticated URL
  at `/apps/<share_id>` (Base44-style hosting, on the free tier).
- **AI-agent mode** — pick "AI agent" to generate apps pre-wired to call the
  FreewAI API, so they chat with a free model out of the box.

> Free-tier note: generated apps are client-only (no backend/database/auth
> server, which Base44 provides via paid infrastructure). Apps can still use
> `localStorage` and call the FreewAI API from the browser. This keeps the
> zero-cost guarantee intact.

---

## Architecture

```
                        ┌──────────────────────────────────────────┐
   OpenAI SDK  ───────▶ │  /v1/chat/completions   /v1/models       │
   curl / LangChain     │  /v1/status             /v1/providers    │
                        └────────────────────┬─────────────────────┘
                                             │
                        ┌────────────────────▼─────────────────────┐
                        │  auth  →  quota  →  router  →  adapter   │
                        └────────────────────┬─────────────────────┘
                                             │
              ┌──────────────┬───────────────┼───────────────┬──────────────┐
              ▼              ▼               ▼               ▼              ▼
          registry        keypool        providers        usage         health
       catalog + health  BYOK/shared   request shaping   anon. log   probes+discovery
              │              │               │               │              │
              └──────────────┴───────────────┼───────────────┴──────────────┘
                                             ▼
        Groq · Cerebras · Gemini · Mistral · OpenRouter · Cloudflare · HF · …
```

**Request lifecycle**

1. **Auth** — resolve a `fw-` API key, a dashboard JWT, or anonymous access.
2. **Quota** — check per-minute / per-day / per-month counters; 429 with `Retry-After` if exceeded.
3. **Resolve** — turn the model string into candidate endpoints (alias → family → exact).
4. **Filter** — drop endpoints lacking required capabilities, context, or credentials, plus any in cooldown.
5. **Score** — rank by quality, success rate, latency (EWMA), and health freshness.
6. **Execute** — call the best endpoint. On 429/5xx/timeout, try the next key, then the next endpoint.
7. **Record** — update health state and write an anonymized usage row (never prompt content).

### Module map

| File | Responsibility |
|---|---|
| `server/freewai/app.py` | FastAPI app, OpenAI-compatible endpoints, dashboard API |
| `server/freewai/router.py` | Scoring, capability filtering, failover loop |
| `server/freewai/registry.py` | Model catalog, health state, discovery merge |
| `server/freewai/providers.py` | Per-provider request/response adapters |
| `server/freewai/keypool.py` | Shared + BYOK credential resolution, round-robin |
| `server/freewai/health.py` | Background probes and catalog discovery |
| `server/freewai/accounts.py` | Users, API keys, BYOK storage |
| `server/freewai/usage.py` | Quota enforcement, anonymized logging |
| `server/freewai/security.py` | JWT, key hashing, Fernet encryption |
| `server/freewai/catalog/*.json` | **Single source of truth** for providers and seed models |

### One codebase, one deploy

FreewAI is a single FastAPI application in `server/freewai/`. The same code runs
locally, on a VPS, and on Cloudflare's edge — the only difference is the storage
backend:

|  | Local / VPS | Cloudflare Workers |
|---|---|---|
| Entry | `uvicorn freewai.app:app` (via `start.sh`) | `worker.py` (Python Workers) |
| Storage | SQLite file (`db.py`) | D1 binding via `edge_db.py` |
| Deploy | `bash start.sh` / Docker / Render | `wrangler deploy` (root `wrangler.toml`) |

Because the deployed Worker wraps the *same* `freewai.app` module and swaps only
`db.py` → `edge_db.py` (the D1 adapter), there is no second implementation to
drift out of sync. The catalog in `catalog/*.json` is the single source of truth
for every runtime.

## Deploy for free

### Cloudflare Workers (recommended — $0, global)

```bash
cd edge
npm install
npx wrangler login

npx wrangler d1 create freewai          # paste database_id into wrangler.toml
npx wrangler kv namespace create FREEWAI_KV   # paste id into wrangler.toml

npx wrangler secret put FREEWAI_SECRET  # any long random string
npx wrangler secret put FREEWAI_KEY_GROQ

npm run deploy
```

`npm run deploy` syncs the catalog, applies the D1 schema, and publishes. The Worker serves the
API *and* the dashboard from one origin — no separate Pages project needed.

Free tier: 100k requests/day, 5GB D1, 100k KV reads/day. Comfortable for a small community.

### Render / Fly / Railway (FastAPI)

```bash
pip install -e .
uvicorn freewai.app:app --host 0.0.0.0 --port $PORT
```

Set `FREEWAI_SECRET` and any `FREEWAI_KEY_*` values. Point `FREEWAI_DB_PATH` at a mounted
volume — on ephemeral filesystems the SQLite file is wiped on redeploy.

### Docker

```bash
docker build -t freewai .
docker run -p 8000:8000 -e FREEWAI_SECRET=$(openssl rand -hex 32) freewai
```

---

## Configuration

Everything is optional except `FREEWAI_SECRET` in production. Copy `.env.example` to `.env`.

| Variable | Default | Purpose |
|---|---|---|
| `FREEWAI_SECRET` | dev fallback | **Required in production.** Signs JWTs, encrypts BYOK keys |
| `FREEWAI_DB_PATH` | `./freewai.db` | SQLite location |
| `FREEWAI_ALLOW_ANONYMOUS` | `true` | Allow keyless requests |
| `FREEWAI_ANON_DAILY_LIMIT` | `25` | Daily cap for anonymous users |
| `FREEWAI_DEFAULT_DAILY_LIMIT` | `500` | Daily cap per registered key |
| `FREEWAI_DEFAULT_MONTHLY_LIMIT` | `10000` | Monthly cap per registered key |
| `FREEWAI_RPM_LIMIT` | `20` | Per-minute cap |
| `FREEWAI_MAX_FAILOVER` | `4` | Max backends tried per request |
| `FREEWAI_HEALTH_INTERVAL` | `300` | Seconds between health sweeps (`0` disables) |
| `FREEWAI_DISCOVERY_INTERVAL` | `3600` | Seconds between discovery runs (`0` disables) |
| `FREEWAI_REQUEST_TIMEOUT` | `60` | Upstream read timeout, seconds |
| `FREEWAI_CONNECT_TIMEOUT` | `8` | Upstream *connect* timeout, seconds (fail-fast on dead/hung providers) |
| `FREEWAI_ALLOW_PAID` | `false` | **Cost safety switch.** When `false` (default), the gateway refuses to catalog or route any model whose tier is not `free` — it is impossible to incur provider charges. Set `true` only if you intend to permit paid providers. |
| `FREEWAI_KEY_<PROVIDER>` | — | Shared key(s), comma-separated for rotation |

Changing `FREEWAI_SECRET` invalidates all sessions and makes stored BYOK keys undecryptable.

### Provider keys

| Provider | Env var | Get one |
|---|---|---|
| Groq | `FREEWAI_KEY_GROQ` | <https://console.groq.com/keys> |
| Cerebras | `FREEWAI_KEY_CEREBRAS` | <https://cloud.cerebras.ai> |
| Google Gemini | `FREEWAI_KEY_GEMINI` | <https://aistudio.google.com/apikey> |
| Mistral | `FREEWAI_KEY_MISTRAL` | <https://console.mistral.ai/api-keys> |
| OpenRouter | `FREEWAI_KEY_OPENROUTER` | <https://openrouter.ai/keys> |
| Hugging Face | `FREEWAI_KEY_HUGGINGFACE` | <https://huggingface.co/settings/tokens> |
| Cloudflare | `FREEWAI_KEY_CLOUDFLARE` + `FREEWAI_CLOUDFLARE_ACCOUNT_ID` | <https://dash.cloudflare.com/profile/api-tokens> |
| NVIDIA NIM | `FREEWAI_KEY_NVIDIA` | <https://build.nvidia.com> |
| Cohere | `FREEWAI_KEY_COHERE` | <https://dashboard.cohere.com/api-keys> |
| Scaleway | `FREEWAI_KEY_SCALEWAY` | <https://console.scaleway.com> |

---

## Adding a new provider

The catalog is data, not code. Most providers need **no Python at all**.

**1. Add the provider** to `server/freewai/catalog/providers.json`:

```jsonc
"newprovider": {
  "label": "New Provider",
  "adapter": "openai",                                   // most free APIs are OpenAI-shaped
  "base_url": "https://api.newprovider.com/v1",
  "models_url": "https://api.newprovider.com/v1/models", // enables auto-discovery
  "signup_url": "https://newprovider.com/signup",
  "free_tier": "60 requests/minute, no card required.",
  "tos_note": "Free tier permits personal and commercial use.",
  "shared_ok": false,                                    // true only if ToS allows key sharing
  "speed_score": 0.8
}
```

**2. Add seed models** to `server/freewai/catalog/models.json`:

```jsonc
{
  "provider": "newprovider",
  "id": "their-model-name",
  "family": "their-model",
  "display_name": "Their Model 8B",
  "ctx": 32768,
  "max_output": 4096,
  "caps": ["chat", "tools", "json"],
  "quality": 0.7
}
```

**3. Verify:**

```bash
bash build.sh test
python -m freewai.cli models --provider newprovider
python -m freewai.cli discover        # confirm live discovery picks it up
cd edge && npm run sync && npm test   # keep the edge runtime in step
```

Only write an adapter in `providers.py` if the API is **not** OpenAI-compatible (Gemini's native
API is the one example in-tree). See [CONTRIBUTING.md](CONTRIBUTING.md).

---

## Development

```bash
bash build.sh install     # venv + dependencies
bash build.sh test        # pytest (88 tests)
bash build.sh run         # dev server with reload
bash build.sh verify      # live HTTP checks against a running server
bash build.sh check       # lint + format + test
```

**Run it as a background server (survives your terminal):**

```bash
bash start.sh              # start on http://127.0.0.1:8000
bash start.sh status       # is it up?
bash start.sh logs         # tail the server log
bash start.sh restart      # bounce it
bash start.sh stop         # stop it
```

**Talk to it from your terminal:**

```bash
./chat.sh fw-YOUR-KEY      # interactive chat loop (works in bash & zsh)
```

`start.sh` keeps the server running after you close the terminal and tracks the PID in
`data/freewai.pid`; `chat.sh` is a copy-paste-free way to hold a conversation through your
`fw-` key. Both require `bash build.sh install` first.

```bash
cd edge && npm test       # 21 edge-runtime tests
```

### Test coverage

| Suite | Tests | Covers |
|---|---|---|
| `tests/test_routing.py` | 18 | Resolution, scoring, capability filters, circuit breaker |
| `tests/test_api.py` | 19 | OpenAI shape, streaming, failover, key rotation |
| `tests/test_accounts.py` | 26 | Auth, keys, BYOK encryption, quotas, privacy |
| `tests/test_discovery.py` | 15 | Catalog parsers, health probes, registry merge |
| `tests/test_operator_keys.py` | 10 | Runtime operator keys, secret persistence, routing |
| `tests/test_builder.py` | 14 | HTML parsing, generate/refine, app persistence, sharing |
| `scripts/verify_live.py` | 45 | Real HTTP against a running server |

Upstream calls are mocked at the transport layer (`httpx.MockTransport`), so the full stack —
auth, quota, routing, adapters, SSE — runs for real in tests without touching a provider.

---

## ToS compliance & abuse prevention

**We take this seriously, because getting it wrong gets free tiers revoked for everyone.**

### How we stay compliant

- **BYOK is the default posture.** A provider is only used with shared keys when its terms
  clearly permit an operator to serve third parties. Everything else is `"shared_ok": false`
  and requires the user's own key.
- **No scraping, no unofficial endpoints.** Only documented public APIs with a published free tier.
- **No circumventing rate limits.** We back off on 429 and respect `Retry-After`. We do not
  rotate keys to evade a limit — rotation exists to spread load across keys you legitimately own.
- **Attribution preserved.** `X-FreewAI-Provider` always names the upstream that served you.
- **Per-provider notes.** Each entry carries a `tos_note` surfaced in the dashboard and
  `/v1/providers`. Read them before enabling shared capacity.

> **Operators:** you are responsible for the terms of any key you configure as shared capacity.
> Before setting `shared_ok: true`, read that provider's terms yourself. Several free tiers
> (Cohere trial, some OpenRouter free models) prohibit production or third-party use outright.

### Abuse prevention

| Layer | Mechanism |
|---|---|
| Anonymous | Tight per-IP daily cap; IPs are salted-hashed, never stored raw |
| Registered | Per-key daily/monthly/RPM quotas |
| Keys | Stored as SHA-256 hashes; only an `fw-xxxxxxx` prefix is ever displayed |
| BYOK | Fernet-encrypted at rest; never returned by the API, only a `…abcd` hint |
| Passwords | PBKDF2-HMAC-SHA256, 210k rounds, per-user salt |
| Logging | Metadata only — model, latency, status, token counts. **Never prompts or completions.** |
| Circuit breaker | 3 consecutive failures parks an endpoint with exponential backoff |

### Privacy

We log: timestamp, key id, requested/served model, provider, status, latency, token counts,
attempt count. We do **not** log prompts, completions, tool arguments, or images — a test
asserts this. Note that **upstream providers have their own policies**, and several use free-tier
traffic to improve their products. Don't send sensitive data through any free tier.

---

## Honest limitations

- Free tiers are **rate limited** and can disappear without notice. If every backend for a model
  is down, your request fails. Don't put a free tier on a critical path without a fallback.
- **Latency varies wildly** between providers. Use `auto:fast` when it matters.
- **Shared capacity is whatever the operator configured.** BYOK is always more reliable.
- **Quality is a heuristic.** The `quality` score is a hand-maintained estimate, not a benchmark.
- **This is an MVP.** It is tested and it works, but it has not been run at scale.

---

## Roadmap

**Now (MVP)** — OpenAI-compatible routing · discovery · health checks · failover · BYOK ·
accounts + quotas · dashboard · Workers deployment

**Next**
- `/v1/embeddings` and `/v1/audio/transcriptions` across free tiers
- Semantic response caching (identical prompt → cached answer, saves everyone's quota)
- Prometheus metrics + public status page
- GitHub OAuth login
- Per-key model allowlists
- Community-submitted provider PRs with automated validation

**Later**
- Optional donations (Open Collective / GitHub Sponsors) to fund shared capacity
- Non-intrusive sponsor slot in the docs — never in API responses
- Optional paid priority tier that **subsidises** the free tier rather than degrading it
- Self-host mode: run FreewAI as a personal proxy over your own keys
- Quality benchmarking to replace hand-tuned scores with measured ones

**Explicit non-goals** — we will never train on your prompts, sell usage data, inject ads into
API responses, or make the free tier worse to upsell a paid one.

---

## Contributing

The highest-value contribution is **a new free provider** — see
[Adding a new provider](#adding-a-new-provider) and [CONTRIBUTING.md](CONTRIBUTING.md).
Also welcome: correcting stale model metadata, capability fixes, and docs.

## License

MIT — see [LICENSE](LICENSE). Not affiliated with OpenAI, Groq, Google, or any provider listed.
