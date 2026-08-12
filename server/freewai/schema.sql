-- FreewAI schema. Plain SQLite so the same shape ports to Cloudflare D1.

CREATE TABLE IF NOT EXISTS users (
    id            TEXT PRIMARY KEY,
    email         TEXT UNIQUE,
    github_login  TEXT UNIQUE,
    password_hash TEXT,
    created_at    INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS api_keys (
    id            TEXT PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name          TEXT NOT NULL,
    key_prefix    TEXT NOT NULL,           -- shown in the dashboard, e.g. fw-a1b2c3d4
    key_hash      TEXT NOT NULL UNIQUE,    -- sha256 of the full key
    daily_limit   INTEGER NOT NULL,
    monthly_limit INTEGER NOT NULL,
    revoked       INTEGER NOT NULL DEFAULT 0,
    created_at    INTEGER NOT NULL,
    last_used_at  INTEGER
);
CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);

-- Bring-Your-Own-Key: user supplied provider credentials, encrypted at rest.
CREATE TABLE IF NOT EXISTS byok_keys (
    id             TEXT PRIMARY KEY,
    user_id        TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    provider       TEXT NOT NULL,
    label          TEXT NOT NULL DEFAULT '',
    encrypted_key  TEXT NOT NULL,
    hint           TEXT NOT NULL DEFAULT '',   -- last 4 chars, for the UI
    extra          TEXT NOT NULL DEFAULT '{}', -- e.g. cloudflare account_id
    disabled       INTEGER NOT NULL DEFAULT 0,
    created_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_byok_user ON byok_keys(user_id, provider);

-- One row per proxied request. Prompt/response content is never stored.
CREATE TABLE IF NOT EXISTS usage_log (
    id             INTEGER PRIMARY KEY AUTOINCREMENT,
    ts             INTEGER NOT NULL,
    api_key_id     TEXT,
    user_id        TEXT,
    anon_hash      TEXT,
    requested_model TEXT,
    served_model   TEXT,
    provider       TEXT,
    status         INTEGER,
    latency_ms     INTEGER,
    prompt_tokens  INTEGER DEFAULT 0,
    completion_tokens INTEGER DEFAULT 0,
    attempts       INTEGER DEFAULT 1,
    error          TEXT
);
CREATE INDEX IF NOT EXISTS idx_usage_ts ON usage_log(ts);
CREATE INDEX IF NOT EXISTS idx_usage_key ON usage_log(api_key_id, ts);

-- Rolling counters so quota checks never scan usage_log.
CREATE TABLE IF NOT EXISTS quota_counters (
    subject   TEXT NOT NULL,   -- api key id, or 'anon:<hash>'
    window    TEXT NOT NULL,   -- 'day' | 'month' | 'minute'
    bucket    TEXT NOT NULL,   -- 2026-08-10 / 2026-08 / 2026-08-10T12:04
    count     INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (subject, window, bucket)
);

-- Live health/latency state per model endpoint, keyed by "provider/model".
CREATE TABLE IF NOT EXISTS endpoint_health (
    endpoint_id   TEXT PRIMARY KEY,
    provider      TEXT NOT NULL,
    model_id      TEXT NOT NULL,
    status        TEXT NOT NULL DEFAULT 'unknown',  -- healthy|degraded|down|unconfigured
    latency_ms    INTEGER,
    success_count INTEGER NOT NULL DEFAULT 0,
    failure_count INTEGER NOT NULL DEFAULT 0,
    consecutive_failures INTEGER NOT NULL DEFAULT 0,
    cooldown_until INTEGER NOT NULL DEFAULT 0,
    last_checked  INTEGER,
    last_error    TEXT
);

-- Models discovered at runtime from provider list endpoints.
CREATE TABLE IF NOT EXISTS discovered_models (
    endpoint_id TEXT PRIMARY KEY,
    provider    TEXT NOT NULL,
    payload     TEXT NOT NULL,
    first_seen  INTEGER NOT NULL,
    last_seen   INTEGER NOT NULL
);

-- Operator-managed shared provider keys, set at runtime via the admin UI.
-- These light up the whole gateway for every user — no .env edit, no restart.
CREATE TABLE IF NOT EXISTS operator_keys (
    id           TEXT PRIMARY KEY,
    provider     TEXT NOT NULL,
    encrypted_key TEXT NOT NULL,
    hint         TEXT NOT NULL DEFAULT '',
    disabled     INTEGER NOT NULL DEFAULT 0,
    added_at     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_opkeys_provider ON operator_keys(provider, disabled);

-- Builder (Base44-style) apps created by users, persisted per account.
CREATE TABLE IF NOT EXISTS builder_apps (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title        TEXT NOT NULL DEFAULT 'Untitled app',
    app_type     TEXT NOT NULL DEFAULT 'web',   -- 'web' | 'ai-agent'
    html         TEXT NOT NULL,
    share_id     TEXT,                           -- non-null => publicly viewable at /apps/<share_id>
    created_at   INTEGER NOT NULL,
    updated_at   INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_builder_apps_user ON builder_apps(user_id);
CREATE INDEX IF NOT EXISTS idx_builder_apps_share ON builder_apps(share_id);

-- Key/value store for generated apps (real persistence through the gateway,
-- not just browser localStorage). Scoped per app so each shared app keeps its
-- own state. k0/k1/k2 let apps use a small composite key (e.g. userId + slot).
CREATE TABLE IF NOT EXISTS builder_app_data (
    app_id  TEXT NOT NULL,
    k0      TEXT NOT NULL DEFAULT '',
    k1      TEXT NOT NULL DEFAULT '',
    k2      TEXT NOT NULL DEFAULT '',
    value   TEXT NOT NULL,
    updated_at INTEGER NOT NULL,
    PRIMARY KEY (app_id, k0, k1, k2)
);
CREATE INDEX IF NOT EXISTS idx_builder_data_app ON builder_app_data(app_id);
