#!/usr/bin/env bash
# Start the FreewAI gateway as a background server (survives the terminal session).
#
#   bash start.sh            # start (or restart) the server on :8000
#   bash start.sh stop       # stop the running server
#   bash start.sh status     # is it up?
#   bash start.sh logs       # tail the server log
#
# Logs go to data/server.log. The PID is tracked in data/freewai.pid so we can
# stop/restart cleanly. This uses the .venv created by `bash build.sh install`.
set -euo pipefail
cd "$(dirname "$0")"

VENV=".venv"
PY="$VENV/bin/python"
PIDFILE="data/freewai.pid"
LOGFILE="data/server.log"
PORT="${FREEWAI_PORT:-8000}"

mkdir -p data

# Make `freewai` importable the same way build.sh does: prefer the editable
# install, fall back to the source tree.
if ! "$PY" -c "import freewai" >/dev/null 2>&1; then
  export PYTHONPATH="$PWD/server"
fi

if [ ! -d "$VENV" ]; then
  echo "!! No .venv found. Run 'bash build.sh install' first."
  exit 1
fi

is_running() {
  [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null
}

case "${1:-start}" in
  stop)
    if is_running; then
      kill "$(cat "$PIDFILE")" && echo "stopped"
      rm -f "$PIDFILE"
    else
      echo "not running"
    fi
    ;;

  status)
    if is_running; then
      echo "running (pid $(cat "$PIDFILE")) -> http://127.0.0.1:$PORT"
    else
      echo "not running"
    fi
    ;;

  logs)
    tail -f "$LOGFILE"
    ;;

  start|"")
    if is_running; then
      echo "already running (pid $(cat "$PIDFILE")). Use 'bash start.sh restart' to bounce it."
      exit 0
    fi
    echo "==> Starting FreewAI on http://127.0.0.1:$PORT (logs: $LOGFILE)"
    # Launch detached (nohup) so it survives this shell. We track the PID ourselves.
    nohup "$PY" -m uvicorn \
      freewai.app:app --host 127.0.0.1 --port "$PORT" --log-level warning \
      > "$LOGFILE" 2>&1 &
    echo $! > "$PIDFILE"
    # Wait for readiness (up to ~20s)
    for i in $(seq 1 40); do
      if curl -sf -m 2 "http://127.0.0.1:$PORT/healthz" >/dev/null 2>&1; then
        echo "==> Up. Dashboard: http://127.0.0.1:$PORT/dashboard"
        exit 0
      fi
      sleep 0.5
    done
    echo "!! Started but /healthz not ready after 20s. Check $LOGFILE"
    ;;

  restart)
    bash "$0" stop || true
    sleep 1
    bash "$0" start
    ;;

  *)
    echo "Usage: bash start.sh [start|stop|restart|status|logs]" >&2
    exit 1
    ;;
esac
