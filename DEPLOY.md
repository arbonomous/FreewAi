# Deploy FreewAI (make it a real, reachable product)

FreewAI is a single FastAPI app (`server/freewai/app.py`) served by uvicorn.
It runs on your machine with `bash start.sh` (listens on `127.0.0.1:8000`).
To make it a product other people can actually use, it needs a public URL.

## Option A — instant public URL (no account, zero cost)

Use a Cloudflare quick tunnel to expose your local server:

```bash
bash start.sh                      # terminal 1: runs FreewAI on :8000
cloudflared tunnel --url http://localhost:8000   # terminal 2
```

Cloudflared prints a `https://….trycloudflare.com` URL. Share it. Anyone can
sign up, get a free key, and chat. No Cloudflare account needed.

Caveats: the URL changes each time you restart the tunnel and has no uptime
guarantee. Good for demos and trying it out.

## Option B — permanent free URL (one Cloudflare login)

For a stable `your-project.workers.dev` or custom domain, deploy to Cloudflare
Workers (Python Workers run FastAPI natively; free tier = zero cost):

```bash
npm i -g wrangler
wrangler login                 # one-time browser login
cp schema.sql D1_SCHEMA.sql     # already done; D1-ready schema
wrangler d1 create freewai --env production
wrangler d1 execute freewai --env production --file=D1_SCHEMA.sql
wrangler deploy                # reads wrangler.toml -> worker.py (wraps freewai.app)
```

`worker.py` swaps the local SQLite layer (`freewai.db`) for Cloudflare D1
(`edge_db.py`) so the same code runs serverless. See `docs/DEPLOY_CLOUDFLARE.md`.

## What works once it's public

- `POST /api/auth/signup` → email + password → returns a FreewAI API key + JWT
- `POST /v1/chat/completions` → OpenAI-compatible chat (streaming + non-streaming),
  routed across every configured free provider with failover
- `/builder` → describe an app, get a real AI app that calls FreewAI
- `/capacity` → live free-tier budget + the `FREEWAI_ALLOW_PAID=false` guarantee

## Configuration (env)

| Var | Default | Meaning |
|---|---|---|
| `FREEWAI_PORT` | 8000 | Listen port |
| `FREEWAI_DB_PATH` | `data/freewai.db` | SQLite file |
| `FREEWAI_ALLOW_ANONYMOUS` | true | Allow keyless use (off = sign-up required) |
| `FREEWAI_ALLOW_PAID` | **false** | Hard kill-switch: if false, paid models can never be routed (you are never charged) |
| `FREEWAI_SECRET` | auto (persisted) | JWT signing secret |

## Operator setup (one-time, lights up the whole gateway)

FreewAI ships with **no provider keys** — you add yours once (dashboard →
Admin, or `POST /api/admin/operator-key`). Every user then routes through your
keys at zero cost to them. Keys are encrypted at rest; each provider's free tier
is used, never a paid plan.
