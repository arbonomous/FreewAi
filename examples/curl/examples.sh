#!/usr/bin/env bash
# FreewAI — raw HTTP examples. No SDK, no dependencies beyond curl.
#
#   export FREEWAI_API_KEY=fw-...
#   bash examples/curl/examples.sh
set -uo pipefail

BASE="${FREEWAI_BASE_URL:-http://localhost:8000}"
KEY="${FREEWAI_API_KEY:-anonymous}"
AUTH=(-H "Authorization: Bearer ${KEY}" -H "Content-Type: application/json")

section() { printf '\n\033[1;36m=== %s ===\033[0m\n' "$1"; }

section "list healthy models"
curl -s "${BASE}/v1/models" | head -c 600; echo

section "gateway + provider status"
curl -s "${BASE}/v1/status"; echo

section "basic chat completion (auto-routed)"
curl -s "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto",
  "messages": [{"role": "user", "content": "Say hello in five words."}]
}'; echo

section "show the routing headers"
curl -s -D - -o /dev/null "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto",
  "messages": [{"role": "user", "content": "hi"}]
}' | grep -i '^x-freewai'

section "streaming (server-sent events)"
curl -sN "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto:fast",
  "messages": [{"role": "user", "content": "Count to three."}],
  "stream": true
}' | head -20

section "pin to specific providers"
curl -s "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto",
  "messages": [{"role": "user", "content": "hi"}],
  "freewai_providers": ["groq", "cerebras"]
}'; echo

section "require a large context window"
curl -s "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto",
  "messages": [{"role": "user", "content": "hi"}],
  "freewai_min_context": 200000
}'; echo

section "json mode"
curl -s "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto",
  "messages": [{"role": "user", "content": "Return {\"ok\": true} as JSON."}],
  "response_format": {"type": "json_object"}
}'; echo

section "tool calling"
curl -s "${BASE}/v1/chat/completions" "${AUTH[@]}" -d '{
  "model": "auto:tools",
  "messages": [{"role": "user", "content": "Weather in Berlin?"}],
  "tools": [{
    "type": "function",
    "function": {
      "name": "get_weather",
      "parameters": {"type": "object", "properties": {"city": {"type": "string"}}}
    }
  }]
}'; echo
