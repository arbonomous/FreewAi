#!/usr/bin/env python3
"""Live end-to-end verification of a running FreewAI gateway.

Exercises the real HTTP surface — no mocks, no test client. Run against a
server started with `bash build.sh run`.
"""

import json
import sys
import time
import urllib.error
import urllib.request

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8099"
# Unique per run so the script is safe to re-run against a long-lived server.
EMAIL = f"verify+{int(time.time())}@example.com"
PASSWORD = "verifypassword"
PASS, FAIL = [], []


def call(method, path, body=None, token=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Content-Type", "application/json")
    if token:
        req.add_header("Authorization", f"Bearer {token}")
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data, timeout=30) as r:
            payload = r.read()
            return r.status, dict(r.headers), (payload if raw else json.loads(payload or b"{}"))
    except urllib.error.HTTPError as e:
        payload = e.read()
        try:
            return e.code, dict(e.headers), json.loads(payload or b"{}")
        except json.JSONDecodeError:
            return e.code, dict(e.headers), {"raw": payload.decode(errors="replace")}


def check(name, condition, detail=""):
    (PASS if condition else FAIL).append(name)
    print(f"  {'PASS' if condition else 'FAIL'}  {name}{f' — {detail}' if detail and not condition else ''}")


print(f"\nVerifying FreewAI at {BASE}\n" + "=" * 62)

# ---------------------------------------------------------------- meta
print("\n[meta endpoints]")
st, _, body = call("GET", "/healthz")
check("GET /healthz returns ok", st == 200 and body.get("status") == "ok", str(body)[:120])
check("registry loaded endpoints", body.get("registry", {}).get("endpoints", 0) > 20,
      f"only {body.get('registry', {}).get('endpoints')}")

st, _, models = call("GET", "/v1/models")
ids = [m["id"] for m in models.get("data", [])]
check("GET /v1/models is OpenAI-shaped", st == 200 and models.get("object") == "list")
check("aliases present", "auto" in ids and "auto:vision" in ids)
check("real endpoints present", sum("/" in i for i in ids) > 20, f"{sum('/' in i for i in ids)} found")
card = next((m for m in models["data"] if m["id"].count("/") == 1), None)
check("model cards carry metadata",
      bool(card and card["freewai"].get("context_length") and card["freewai"].get("capabilities")))

st, _, provs = call("GET", "/v1/providers")
check("GET /v1/providers lists providers", st == 200 and len(provs.get("data", [])) >= 10)
check("providers expose signup links",
      all(p.get("signup_url", "").startswith("http") for p in provs["data"]))

st, _, status = call("GET", "/v1/status")
check("GET /v1/status reports registry", st == 200 and "registry" in status)

st, _, one = call("GET", "/v1/models/groq/llama-3.3-70b-versatile")
check("GET /v1/models/{id} works", st == 200 and one.get("id") == "groq/llama-3.3-70b-versatile")
st, _, _ = call("GET", "/v1/models/does-not-exist")
check("unknown model returns 404", st == 404)

# ---------------------------------------------------------------- auth
print("\n[accounts]")
st, _, signup = call("POST", "/api/auth/signup",
                     {"email": EMAIL, "password": PASSWORD})
check("signup succeeds", st == 200 and signup.get("api_key", "").startswith("fw-"), str(signup)[:150])
token, api_key = signup.get("token"), signup.get("api_key")

st, _, dupe = call("POST", "/api/auth/signup",
                   {"email": EMAIL, "password": PASSWORD})
check("duplicate signup rejected", st == 409)

st, _, weak = call("POST", "/api/auth/signup", {"email": "a@b.co", "password": "short"})
check("weak password rejected", st == 400)

st, _, login = call("POST", "/api/auth/login",
                    {"email": EMAIL, "password": PASSWORD})
check("login returns token", st == 200 and bool(login.get("token")))

st, _, bad = call("POST", "/api/auth/login",
                  {"email": EMAIL, "password": "wrong"})
check("bad password rejected", st == 401)

st, _, me = call("GET", "/api/me", token=token)
check("GET /api/me returns account", st == 200 and len(me.get("api_keys", [])) == 1)
check("quota limits exposed", me.get("limits", {}).get("daily", 0) > 0)
st, _, _ = call("GET", "/api/me")
check("GET /api/me requires auth", st == 401)

# The dashboard signs up and immediately calls /api/me with the returned JWT.
# Exercise that exact sequence on a brand-new account — a regression here logs
# every new user straight back out.
fresh_email = f"freshflow+{int(time.time())}@example.com"
st_s, _, fresh = call("POST", "/api/auth/signup",
                      {"email": fresh_email, "password": PASSWORD})
st_m, _, fresh_me = call("GET", "/api/me", token=fresh.get("token"))
check("signup token works immediately on /api/me",
      st_s == 200 and st_m == 200 and fresh_me.get("user", {}).get("email") == fresh_email,
      f"signup={st_s} me={st_m} body={str(fresh_me)[:150]}")

# ---------------------------------------------------------------- keys
print("\n[api keys]")
st, _, newkey = call("POST", "/api/keys", {"name": "verification"}, token=token)
check("create key", st == 200 and newkey.get("key", "").startswith("fw-"))
st, _, me2 = call("GET", "/api/me", token=token)
check("new key listed", len(me2.get("api_keys", [])) == 2)
check("only prefix stored/returned",
      all("key" not in k or not str(k.get("key", "")).startswith("fw-") for k in me2["api_keys"]))
st, _, _ = call("DELETE", f"/api/keys/{newkey['id']}", token=token)
st, _, me3 = call("GET", "/api/me", token=token)
check("key revoked",
      next(k for k in me3["api_keys"] if k["id"] == newkey["id"])["revoked"] == 1)

# ---------------------------------------------------------------- byok
print("\n[byok]")
st, _, byok = call("POST", "/api/byok",
                   {"provider": "groq", "api_key": "gsk_fake_verification_key_1234"}, token=token)
check("add byok key", st == 200 and byok.get("hint") == "…1234", str(byok)[:150])
st, _, me4 = call("GET", "/api/me", token=token)
check("byok listed with hint only",
      len(me4["byok_keys"]) == 1 and "gsk_fake" not in json.dumps(me4["byok_keys"]))
check("byok unlocks provider", "groq" in me4.get("configured_providers", []))
st, _, badp = call("POST", "/api/byok", {"provider": "nope", "api_key": "12345678"}, token=token)
check("unknown provider rejected", st == 400)
st, _, missing = call("POST", "/api/byok",
                      {"provider": "cloudflare", "api_key": "12345678"}, token=token)
check("missing required field rejected", st == 400 and "account_id" in json.dumps(missing))

# ---------------------------------------------------------------- routing
print("\n[routing + errors]")
st, hdrs, err = call("POST", "/v1/chat/completions",
                     {"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
                     token=api_key)
# The fake BYOK key will be rejected upstream; what matters is that we routed,
# failed over, and reported it in OpenAI's error envelope.
check("chat returns OpenAI error envelope on upstream failure",
      st in (502, 503) and "error" in err, f"status={st} body={str(err)[:120]}")
check("failover attempts reported", len(err.get("error", {}).get("attempts", [])) >= 1,
      json.dumps(err)[:200])

st, _, err2 = call("POST", "/v1/chat/completions",
                   {"model": "definitely-not-a-real-model",
                    "messages": [{"role": "user", "content": "hi"}]}, token=api_key)
check("unknown model returns 404", st == 404)

st, _, err3 = call("POST", "/v1/chat/completions", {"model": "auto", "messages": []}, token=api_key)
check("empty messages returns 400", st == 400)

st, _, err4 = call("POST", "/v1/chat/completions",
                   {"model": "auto", "messages": [{"role": "user", "content": "hi"}]},
                   token="fw-totally-invalid-key")
check("invalid api key returns 401",
      st == 401 and err4.get("error", {}).get("code") == "invalid_api_key")

st, _, err5 = call("POST", "/v1/chat/completions",
                   {"model": "auto", "messages": [{"role": "user", "content": "hi"}],
                    "freewai_providers": ["mistral"]}, token=api_key)
check("provider pinning respected (mistral unconfigured)", st == 503, f"status={st}")

# ---------------------------------------------------------------- usage
print("\n[usage log]")
# Send a request carrying a distinctive sentinel so a prompt leak is unambiguous.
SENTINEL = "ZZQX-SENTINEL-PROMPT-9137"
call("POST", "/v1/chat/completions",
     {"model": "auto", "messages": [{"role": "user", "content": SENTINEL}]}, token=api_key)

st, _, usage = call("GET", "/api/usage", token=token)
check("usage endpoint returns history", st == 200 and len(usage.get("data", [])) >= 1)
if usage.get("data"):
    row = usage["data"][0]
    check("usage records requested model", bool(row.get("requested_model")))
    check("usage stores no prompt text", SENTINEL not in json.dumps(usage["data"]))

# ---------------------------------------------------------------- dashboard
print("\n[static pages]")
for path, needle in [("/", b"FreewAI"), ("/dashboard", b"Dashboard"),
                     ("/docs", b"Quickstart"), ("/models", b"Model catalog"),
                     ("/app.css", b"--bg"), ("/app.js", b"FW")]:
    st, _, content = call("GET", path, raw=True)
    check(f"GET {path} serves content", st == 200 and needle in content,
          f"status={st}")

st, _, spec = call("GET", "/openapi.json")
check("OpenAPI spec generated", st == 200 and "/v1/chat/completions" in json.dumps(spec))

# ---------------------------------------------------------------- summary
print("\n" + "=" * 62)
print(f"  {len(PASS)} passed, {len(FAIL)} failed")
if FAIL:
    print("\n  failures:")
    for f in FAIL:
        print(f"    - {f}")
print("=" * 62)
sys.exit(1 if FAIL else 0)
