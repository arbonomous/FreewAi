# FreewAI — Docker image (for Hugging Face Spaces / any container host)
# Runs the exact same FastAPI/uvicorn stack as local `start.sh`.
FROM python:3.12-slim

WORKDIR /app

# System deps (none required beyond python)
COPY requirements.txt /app/requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

# The app lives in server/freewai; make it importable.
COPY server /app/server
COPY schema.sql /app/schema.sql

# Persist this for Cloudflare-compat; on HF we use local SQLite in /data.
ENV FREEWAI_DB_PATH=/data/freewai.db \
    FREEWAI_ALLOW_ANONYMOUS=true \
    FREEWAI_ALLOW_PAID=false \
    PYTHONPATH=/app/server

EXPOSE 8000

CMD ["sh", "-c", "mkdir -p /data && uvicorn freewai.app:app --host 0.0.0.0 --port 8000"]
