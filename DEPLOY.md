# Deploy FreewAI (make it a real, reachable product)

FreewAI is a single FastAPI app (`server/freewai/app.py`) served by uvicorn.
It runs locally with `bash start.sh` (listens on `127.0.0.1:8000`).

## Option A — instant public URL (no account, zero cost) ✅ working now

```bash
bash run_public.sh    # starts the server AND a Cloudflare quick tunnel
```

You get a `https://….trycloudflare.com` URL anyone can use: sign up, get a
free key, chat through a free model. No Cloudflare account needed. The URL
changes on restart and has no uptime guarantee — fine for demos/showing it
running. The tunnel auto-restarts if it drops (up to 10 tries).

**Current live URL:** set when you run `run_public.sh` (the `cloudflared`
output prints it). The previous session's URL expired on restart.

## Option B — permanent free URL (one account login)

Cloudflare **Python Workers** (the `python_workers` beta) currently cannot
resolve the `pydantic-core` wheel for our FastAPI stack under pyodide, so that
path is blocked until Cloudflare ships matching wheels. Use a standard
container host instead — they run our exact Docker image with no pyodide:

- **Hugging Face Spaces** (free, permanent `*.hf.space`): create a Docker
  Space, push this repo (it has a `Dockerfile`), set `FREEWAI_SECRET` +
  `FREEWAI_ADMIN_PASSWORD` as Space secrets. Needs an HF token (paste, not
  OAuth). Zero config beyond that.
- **Render / Railway / Fly**: `docker` build from the `Dockerfile`, expose 8000,
  run `uvicorn freewai.app:app`. Needs a GitHub repo + that host's account.

All three run the same code; only the host differs.

## What works once it's public

- `POST /api/auth/signup` → email + password → returns a FreewAI API key + JWT
- `POST /v1/chat/completions` → OpenAI-compatible chat (streaming + non-stream)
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
keys at zero cost to them. Keys are encrypted at rest (pure-Python AES via
`pyaes`, no `cryptography` C-extension — so it also runs on Cloudflare's
pyodide runtime); each provider's free tier is used, never a paid plan.
