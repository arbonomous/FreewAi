#!/usr/bin/env bash
# Boot FreewAI AND expose it on a public URL via a Cloudflare quick tunnel.
# Zero cost, no account. Run:  bash run_public.sh
#
# This keeps BOTH the local server (start.sh) and the public tunnel alive.
# If the tunnel dies, it is restarted automatically (up to 10 tries).
set -u

cd "$(dirname "$0")"

echo "==> Starting FreewAI server..."
bash start.sh restart >/dev/null 2>&1
for i in $(seq 1 40); do
  curl -sf -m 3 http://127.0.0.1:8000/healthz >/dev/null 2>&1 && break
  sleep 0.4
done
curl -sf -m 3 http://127.0.0.1:8000/healthz >/dev/null 2>&1 \
  && echo "==> Server up on http://127.0.0.1:8000" \
  || { echo "!! server failed to start"; exit 1; }

tries=0
while [ "$tries" -lt 10 ]; do
  tries=$((tries+1))
  echo "==> Opening public tunnel (attempt $tries/10)..."
  cloudflared tunnel --url http://localhost:8000
  echo "!! tunnel exited; restarting in 3s..."
  sleep 3
done
echo "!! gave up after 10 attempts"