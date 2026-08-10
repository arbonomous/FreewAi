# FreewAI gateway — single-stage, slim, no build tooling in the final image.
FROM python:3.12-slim

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    PIP_NO_CACHE_DIR=1 \
    FREEWAI_DB_PATH=/data/freewai.db

WORKDIR /app

# Dependencies first so edits to source don't invalidate the layer.
COPY pyproject.toml README.md ./
COPY server/ ./server/
RUN pip install --no-cache-dir .

# SQLite lives on a volume; without one it is wiped on every restart.
RUN mkdir -p /data
VOLUME ["/data"]

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/healthz', timeout=4).status == 200 else 1)"

CMD ["uvicorn", "freewai.app:app", "--host", "0.0.0.0", "--port", "8000"]
