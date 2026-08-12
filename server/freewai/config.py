"""Configuration loaded from environment variables (and an optional .env file).

Nothing here is required to boot: every value has a sane free-tier default so a
fresh clone runs with `bash build.sh` and no setup at all.
"""

from __future__ import annotations

import os
import secrets
from dataclasses import dataclass, field
from functools import lru_cache
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]

# Providers that can be configured with a shared, service-managed key.
# The value is the env var suffix, e.g. FREEWAI_KEY_GROQ.
SHARED_KEY_PROVIDERS = (
    "gemini",
    "groq",
    "cerebras",
    "mistral",
    "openrouter",
    "github",
    "huggingface",
    "cloudflare",
    "nvidia",
    "scaleway",
    "cohere",
)


def _load_dotenv(path: Path) -> None:
    """Minimal .env loader — avoids a dependency for six lines of parsing."""
    if not path.is_file():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip().strip('"').strip("'")
        # Real environment always wins over the file.
        os.environ.setdefault(key, value)


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _env_int(name: str, default: int) -> int:
    try:
        return int(_env(name) or default)
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    raw = _env(name).lower()
    if not raw:
        return default
    return raw in {"1", "true", "yes", "on"}


def _env_keys(name: str) -> list[str]:
    """Comma-separated key list -> deduplicated list, order preserved."""
    raw = _env(name)
    if not raw:
        return []
    seen: set[str] = set()
    out: list[str] = []
    for part in raw.split(","):
        key = part.strip()
        if key and key not in seen:
            seen.add(key)
            out.append(key)
    return out


@dataclass(frozen=True)
class Settings:
    secret: str
    db_path: Path
    host: str
    port: int
    public_url: str
    log_level: str

    allow_anonymous: bool
    anon_daily_limit: int
    default_daily_limit: int
    default_monthly_limit: int
    rpm_limit: int
    max_failover: int
    request_timeout: int
    connect_timeout: int
    allow_paid: bool

    health_interval: int
    discovery_interval: int

    shared_keys: dict[str, list[str]] = field(default_factory=dict)
    cloudflare_account_id: str = ""
    github_client_id: str = ""
    github_client_secret: str = ""

    @property
    def web_dir(self) -> Path:
        return Path(__file__).resolve().parent / "web"

    def keys_for(self, provider: str) -> list[str]:
        return self.shared_keys.get(provider, [])

    @property
    def has_shared_keys(self) -> bool:
        return any(self.shared_keys.values())


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    _load_dotenv(REPO_ROOT / ".env")

    db_path = Path(_env("FREEWAI_DB_PATH", str(REPO_ROOT / "data" / "freewai.db")))
    if not db_path.is_absolute():
        db_path = (REPO_ROOT / db_path).resolve()

    secret = _env("FREEWAI_SECRET")
    if not secret or secret == "change-me-to-a-long-random-string":
        # Persist a stable secret across restarts. Operator keys are encrypted
        # with this secret, so a fresh random value on every boot would make
        # previously-saved keys undecryptable. We write it next to the DB.
        secret = ""  # drop placeholder/empty before re-deriving
        secret_file = db_path.parent / ".secret"
        try:
            if secret_file.is_file():
                secret = secret_file.read_text(encoding="utf-8").strip()
        except OSError:
            secret = ""
        if not secret:
            secret = secrets.token_hex(32)
            try:
                secret_file.write_text(secret, encoding="utf-8")
                secret_file.chmod(0o600)
            except OSError:
                pass  # ephemeral fallback: stable for this process only

        db_path = (REPO_ROOT / db_path).resolve()

    shared_keys = {p: _env_keys(f"FREEWAI_KEY_{p.upper()}") for p in SHARED_KEY_PROVIDERS}

    return Settings(
        secret=secret,
        db_path=db_path,
        host=_env("FREEWAI_HOST", "127.0.0.1"),
        port=_env_int("FREEWAI_PORT", 8080),
        public_url=_env("FREEWAI_PUBLIC_URL", "http://127.0.0.1:8080").rstrip("/"),
        log_level=_env("FREEWAI_LOG_LEVEL", "INFO").upper(),
        allow_anonymous=_env_bool("FREEWAI_ALLOW_ANONYMOUS", True),
        anon_daily_limit=_env_int("FREEWAI_ANON_DAILY_LIMIT", 25),
        default_daily_limit=_env_int("FREEWAI_DEFAULT_DAILY_LIMIT", 500),
        default_monthly_limit=_env_int("FREEWAI_DEFAULT_MONTHLY_LIMIT", 10000),
        rpm_limit=_env_int("FREEWAI_RPM_LIMIT", 20),
        max_failover=_env_int("FREEWAI_MAX_FAILOVER", 4),
        request_timeout=_env_int("FREEWAI_REQUEST_TIMEOUT", 60),
        connect_timeout=_env_int("FREEWAI_CONNECT_TIMEOUT", 8),
        # Free-only mode is the DEFAULT. When False (default), the gateway will
        # never route to, or even catalog, any model whose tier is not "free".
        # Set FREEWAI_ALLOW_PAID=true only if you intentionally want to permit
        # paid providers — that path can incur cost and is off by design.
        allow_paid=_env_bool("FREEWAI_ALLOW_PAID", False),
        health_interval=_env_int("FREEWAI_HEALTH_INTERVAL", 180),
        discovery_interval=_env_int("FREEWAI_DISCOVERY_INTERVAL", 3600),
        shared_keys=shared_keys,
        cloudflare_account_id=_env("FREEWAI_CLOUDFLARE_ACCOUNT_ID"),
        github_client_id=_env("FREEWAI_GITHUB_CLIENT_ID"),
        github_client_secret=_env("FREEWAI_GITHUB_CLIENT_SECRET"),
    )
