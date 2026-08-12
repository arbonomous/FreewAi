# Deploying FreewAI to Cloudflare (Zero-Cost)

FreewAI is designed to run at **$0/month** on Cloudflare's free tier. This guide
walks through it. The app is a standard FastAPI service; Cloudflare now runs
FastAPI natively in **Python Workers**, so no rewrite is needed — only a D1
database binding (serverless SQLite) in place of the local file DB.

## What you get for free

| Resource | Free tier |
|---|---|
| Workers requests | 100,000 / day |
| D1 (SQLite) | 5M row reads + 100K writes / day, 5 GB storage |
| Workers AI (if you use the `cloudflare` provider) | 10,000 neurons / day |
| Cron Triggers | included — drives health + discovery sweeps |

## Prerequisites

```bash
npm install -g wrangler
wrangler login
```

## One-time setup

```bash
# 1. Create the D1 database (note the database_id it prints)
wrangler d1 create freewai

# 2. Paste that id into wrangler.toml:
#    [[d1_databases]]
#    binding = "DB"
#    database_name = "freewai"
#    database_id = "<the id from step 1>"

# 3. Apply the schema (D1_SCHEMA.sql is plain SQLite, runs unchanged on D1)
wrangler d1 execute freewai --local --file=D1_SCHEMA.sql
wrangler d1 execute freewai --remote --file=D1_SCHEMA.sql

# 4. Set secrets (encrypted at rest, never committed)
wrangler secret put FREEWAI_SECRET            # any long random string
wrangler secret put FREEWAI_ADMIN_PASSWORD     # dashboard password
# optional:
wrangler secret put FREEWAI_CLOUDFLARE_ACCOUNT_ID
wrangler secret put FREEWAI_GITHUB_CLIENT_ID
wrangler secret put FREEWAI_GITHUB_CLIENT_SECRET

# 5. Add operator free-tier keys (shared capacity) in wrangler.toml [vars],
#    or set them as secrets. No credit card is needed for Cerebras / Gemini.
#    FREEWAI_KEY_CEREBRAS = "csk-..."
#    FREEWAI_KEY_GEMINI   = "..."
```

## Deploy

```bash
wrangler deploy
```

Your gateway is live at `https://freewai.<your-subdomain>.workers.dev` (or your
custom domain). The OpenAI-compatible endpoint is `/v1/chat/completions`, the
dashboard at `/dashboard`, admin at `/admin`.

## How the edge swap works

- **Local:** `start.sh` runs `uvicorn freewai.app:app` using the synchronous
  `freewai.db` (sqlite3, file-based `data/freewai.db`).
- **Edge:** `worker.py` is the Cloudflare entry point. On each isolate start it
  - binds the D1 database (`env.DB`) into `freewai.edge_db`,
  - aliases the `freewai.db` namespace to the async D1 adapter, so every
    `db.query` / `db.execute` call in the app runs against D1 unchanged,
  - applies `schema.sql` idempotently, then serves the same FastAPI `app`.

No application logic was forked for the edge — the only Cloudflare-specific file
is `worker.py` plus `freewai.edge_db.py` (the async DB adapter).

## Caveats / not yet verified on Cloudflare

- The D1 adapter (`edge_db.py`) and `worker.py` are written to Cloudflare's
  documented Python-Workers + D1 + FastAPI pattern but have **not** been executed
  against a live Cloudflare account (no credentials in the dev environment). The
  SQL in `schema.sql` / `D1_SCHEMA.sql` is plain SQLite and is compatible with D1.
- `FREEWAI_REQUEST_TIMEOUT` / `FREEWAI_CONNECT_TIMEOUT` cap upstream waits; the
  Workers request ceiling is 30s on the free plan, so set provider timeouts well
  under that (the 60s default is fine for paid; on free, prefer ≤ 25s).
- WebSocket / SSE streaming works on Workers; the gateway's streaming path is
  unchanged.

## Local testing before you deploy

```bash
bash build.sh install
bash start.sh                 # http://127.0.0.1:8000
bash build.sh test            # 89 tests
```
