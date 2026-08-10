#!/usr/bin/env bash
# One command to set up and run FreewAI locally.
#
#   bash build.sh              # install deps + run the dev server
#   bash build.sh install      # install deps only
#   bash build.sh test         # run the test suite
#   bash build.sh verify       # live HTTP checks against a running server
#   bash build.sh check        # lint + format + test
#   bash build.sh discover     # refresh the model catalog from live providers
set -euo pipefail

cd "$(dirname "$0")"

# A PYTHONPATH inherited from another toolchain silently shadows this venv and
# makes installs land in the wrong interpreter. Always start clean.
unset PYTHONPATH PYTHONHOME

VENV=".venv"
PY="$VENV/bin/python"
PORT="${FREEWAI_PORT:-8000}"

if [ ! -d "$VENV" ]; then
  echo "==> Creating virtualenv in $VENV"
  python3 -m venv "$VENV"
fi

echo "==> Installing dependencies"
"$PY" -m pip install --quiet --upgrade pip
"$PY" -m pip install --quiet -e ".[dev]"

# macOS can set the 'hidden' flag on files written into site-packages; Python
# 3.13+ skips hidden .pth files, which breaks the editable install.
if command -v chflags >/dev/null 2>&1; then
  find "$VENV" -name "*.pth" -exec chflags nohidden {} + 2>/dev/null || true
fi

# Fall back to the source tree if the editable install still isn't importable.
if ! "$PY" -c "import freewai" >/dev/null 2>&1; then
  export PYTHONPATH="$PWD/server"
  "$PY" -c "import freewai" >/dev/null 2>&1 || {
    echo "!! freewai is not importable from $PY" >&2
    exit 1
  }
fi

if [ ! -f .env ]; then
  echo "==> No .env found, copying .env.example -> .env"
  cp .env.example .env
fi

mkdir -p data

case "${1:-run}" in
  install)
    echo "==> Done. Start the server with: bash build.sh"
    ;;

  test)
    echo "==> Running tests"
    "$PY" -m pytest -q
    ;;

  verify)
    BASE="${2:-http://127.0.0.1:$PORT}"
    echo "==> Verifying live server at $BASE"
    echo "    (start one first with: bash build.sh run)"
    "$PY" scripts/verify_live.py "$BASE"
    ;;

  check)
    echo "==> Lint"
    "$PY" -m ruff check server tests scripts || true
    echo "==> Format check"
    "$PY" -m ruff format --check server tests scripts || true
    echo "==> Tests"
    "$PY" -m pytest -q
    ;;

  discover)
    echo "==> Refreshing catalog from live provider APIs"
    "$PY" -m freewai.cli discover
    ;;

  models)
    "$PY" -m freewai.cli models "${@:2}"
    ;;

  run)
    echo "==> FreewAI starting on http://127.0.0.1:$PORT"
    echo "    dashboard: http://127.0.0.1:$PORT/dashboard"
    exec "$PY" -m uvicorn freewai.app:app --host 127.0.0.1 --port "$PORT" --reload
    ;;

  *)
    echo "Usage: bash build.sh [run|install|test|verify|check|discover|models]" >&2
    exit 1
    ;;
esac
