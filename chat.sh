#!/usr/bin/env bash
# FreewAI chat loop — works in bash AND zsh.
# Usage:
#   ./chat.sh                                    (prompts for your fw- key on first run)
#   ./chat.sh fw-XXXXXXXX                        (pass key as arg)
#   KEY=fw-XXXX ./chat.sh                        (pass key via env)
#
# Type 'exit' to quit. Conversation memory is kept within the session.
set -u

BASE="http://127.0.0.1:8000"

# --- API key (arg > env > ask once) ---
if [ -n "${1:-}" ]; then
  KEY="$1"
elif [ -n "${KEY:-}" ]; then
  : # already set
else
  printf "Paste your FreewAI API key (fw-...): "
  IFS= read -r KEY
fi

if [ -z "${KEY:-}" ]; then
  echo "No key provided. Get one from the dashboard at $BASE/dashboard"
  exit 1
fi

# --- chat history (JSON array) ---
HIST='[{"role":"system","content":"You are a helpful assistant."}]'

while true; do
  printf "you> "
  IFS= read -r MSG || break
  [ -z "${MSG:-}" ] && continue
  [ "${MSG}" = "exit" ] && { echo "bye"; break; }

  # append user message
  HIST=$(printf '%s' "$HIST" | python3 -c "import sys,json;h=json.load(sys.stdin);h.append({'role':'user','content':sys.argv[1]});print(json.dumps(h))" "$MSG")

  # build request body from history
  BODY=$(printf '%s' "$HIST" | python3 -c "import sys,json;print(json.dumps({'model':'auto','messages':json.load(sys.stdin)}))")

  RESP=$(curl -s -m 60 -X POST "$BASE/v1/chat/completions" \
    -H "Authorization: Bearer $KEY" \
    -H 'Content-Type: application/json' \
    -d "$BODY")

  # print reply, or the raw error if something went wrong
  OUT=$(printf '%s' "$RESP" | python3 -c "
import sys,json
try:
    d=json.load(sys.stdin)
    print(d['choices'][0]['message']['content'])
except Exception:
    print('--- raw response ---'); print(sys.stdin.read())
")
  echo "bot> $OUT"

  # remember the assistant reply for next turn
  HIST=$(printf '%s' "$HIST" | python3 -c "import sys,json;h=json.load(sys.stdin);h.append({'role':'assistant','content':sys.argv[1]});print(json.dumps(h))" "$OUT")
done
