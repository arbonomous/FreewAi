"""Key generation, hashing, BYOK encryption and JWT sessions.

Everything is stdlib + `cryptography` so there is no auth SaaS to pay for.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import secrets
import time
from typing import Any

from cryptography.fernet import Fernet, InvalidToken

from .config import get_settings

API_KEY_PREFIX = "fw-"


# --------------------------------------------------------------------------
# FreewAI API keys
# --------------------------------------------------------------------------
def generate_api_key() -> str:
    return API_KEY_PREFIX + secrets.token_urlsafe(32)


def hash_api_key(key: str) -> str:
    """Keys are high-entropy random, so a single sha256 is appropriate here."""
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def key_prefix(key: str) -> str:
    return key[: len(API_KEY_PREFIX) + 8]


# --------------------------------------------------------------------------
# Password hashing (PBKDF2 — stdlib, no bcrypt dependency)
# --------------------------------------------------------------------------
_PBKDF2_ROUNDS = 260_000


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, _PBKDF2_ROUNDS)
    return f"pbkdf2${_PBKDF2_ROUNDS}${base64.b64encode(salt).decode()}${base64.b64encode(dk).decode()}"


def verify_password(password: str, stored: str | None) -> bool:
    if not stored:
        return False
    try:
        algo, rounds_s, salt_b64, hash_b64 = stored.split("$")
        if algo != "pbkdf2":
            return False
        dk = hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), base64.b64decode(salt_b64), int(rounds_s)
        )
        return hmac.compare_digest(dk, base64.b64decode(hash_b64))
    except (ValueError, TypeError):
        return False


# --------------------------------------------------------------------------
# BYOK encryption at rest
# --------------------------------------------------------------------------
def _fernet() -> Fernet:
    secret = get_settings().secret.encode("utf-8")
    material = hashlib.sha256(b"freewai-byok-v1" + secret).digest()
    return Fernet(base64.urlsafe_b64encode(material))


def encrypt_secret(plaintext: str) -> str:
    return _fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str | None:
    try:
        return _fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
    except (InvalidToken, ValueError):
        return None


def secret_hint(value: str) -> str:
    return f"…{value[-4:]}" if len(value) >= 4 else "…"


# --------------------------------------------------------------------------
# JWT (HS256) for dashboard sessions
# --------------------------------------------------------------------------
def _b64url(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _b64url_decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


def create_jwt(payload: dict[str, Any], ttl_seconds: int = 7 * 24 * 3600) -> str:
    header = {"alg": "HS256", "typ": "JWT"}
    body = {**payload, "iat": int(time.time()), "exp": int(time.time()) + ttl_seconds}
    signing_input = (
        _b64url(json.dumps(header, separators=(",", ":")).encode())
        + "."
        + _b64url(json.dumps(body, separators=(",", ":")).encode())
    )
    sig = hmac.new(
        get_settings().secret.encode("utf-8"), signing_input.encode("ascii"), hashlib.sha256
    ).digest()
    return f"{signing_input}.{_b64url(sig)}"


def verify_jwt(token: str) -> dict[str, Any] | None:
    try:
        header_b64, body_b64, sig_b64 = token.split(".")
    except ValueError:
        return None
    signing_input = f"{header_b64}.{body_b64}".encode("ascii")
    expected = hmac.new(
        get_settings().secret.encode("utf-8"), signing_input, hashlib.sha256
    ).digest()
    try:
        if not hmac.compare_digest(expected, _b64url_decode(sig_b64)):
            return None
        payload = json.loads(_b64url_decode(body_b64))
    except (ValueError, TypeError):
        return None
    if int(payload.get("exp", 0)) < int(time.time()):
        return None
    return payload


def anon_hash(ip: str) -> str:
    """Anonymous users are tracked by a salted hash — never the raw IP."""
    return hashlib.sha256(f"{get_settings().secret}|{ip}".encode()).hexdigest()[:32]
