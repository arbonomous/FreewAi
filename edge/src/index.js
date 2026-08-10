/**
 * FreewAI edge Worker — OpenAI-compatible free LLM gateway on Cloudflare.
 *
 * Mirrors the FastAPI deployment: same catalog, same routing rules, same API.
 * D1 holds users/keys/usage, KV holds health + rate-limit counters.
 */

import { ALIASES, PROVIDERS, allEndpoints } from './catalog.js';
import {
  anonHash,
  createJwt,
  encryptSecret,
  generateApiKey,
  hashPassword,
  keyPrefix,
  newId,
  secretHint,
  sha256Hex,
  verifyJwt,
  verifyPassword,
} from './crypto.js';
import { NoRoute, routeChat } from './router.js';
import {
  configuredProviders,
  endpointState,
  isAvailable,
  loadHealth,
  saveHealth,
  successRate,
} from './store.js';

const JSON_HEADERS = { 'Content-Type': 'application/json' };
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
  'Access-Control-Allow-Headers': 'Authorization,Content-Type,x-api-key',
};

const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...CORS, ...headers } });

const errorBody = (message, type = 'invalid_request_error', code = null) => ({
  error: { message, type, code, param: null },
});

const fail = (message, status = 400, type = 'invalid_request_error', code = null, extra = {}) =>
  json({ ...errorBody(message, type, code), ...extra }, status);

// ============================================================== quotas
const buckets = () => {
  const d = new Date();
  const iso = d.toISOString();
  return { minute: iso.slice(0, 16), day: iso.slice(0, 10), month: iso.slice(0, 7) };
};

async function quotaCount(env, subject, window, bucket) {
  const v = await env.KV?.get(`q:${subject}:${window}:${bucket}`);
  return Number(v || 0);
}

async function quotaIncrement(env, subject) {
  const b = buckets();
  const ttl = { minute: 120, day: 172800, month: 2764800 };
  await Promise.all(
    Object.entries(b).map(async ([window, bucket]) => {
      const key = `q:${subject}:${window}:${bucket}`;
      const next = Number((await env.KV?.get(key)) || 0) + 1;
      await env.KV?.put(key, String(next), { expirationTtl: ttl[window] });
    })
  );
}

async function quotaCheck(env, principal) {
  const b = buckets();
  if (principal.rpmLimit > 0) {
    const used = await quotaCount(env, principal.subject, 'minute', b.minute);
    if (used >= principal.rpmLimit)
      return { allowed: false, reason: `Rate limit: ${principal.rpmLimit} requests/minute.`, retry: 60 };
  }
  if (principal.dailyLimit > 0) {
    const used = await quotaCount(env, principal.subject, 'day', b.day);
    if (used >= principal.dailyLimit)
      return {
        allowed: false,
        reason: `Daily free quota reached (${principal.dailyLimit} requests).`,
        retry: 3600,
      };
    return { allowed: true, remaining: principal.dailyLimit - used };
  }
  return { allowed: true, remaining: 0 };
}

// ============================================================== auth
function bearer(request) {
  const raw = request.headers.get('authorization') || '';
  const parts = raw.split(/\s+/);
  if (parts.length === 2 && parts[0].toLowerCase() === 'bearer') return parts[1];
  return request.headers.get('x-api-key') || null;
}

async function authenticate(env, request) {
  const token = bearer(request);
  if (token && env.DB) {
    const row = await env.DB.prepare(
      `SELECT k.id, k.user_id, k.daily_limit, k.monthly_limit, u.email
       FROM api_keys k JOIN users u ON u.id = k.user_id
       WHERE k.key_hash = ? AND k.revoked = 0`
    )
      .bind(await sha256Hex(token))
      .first();
    if (row) {
      await env.DB.prepare('UPDATE api_keys SET last_used_at = ? WHERE id = ?')
        .bind(Math.floor(Date.now() / 1000), row.id)
        .run();
      return {
        userId: row.user_id,
        apiKeyId: row.id,
        anon: false,
        subject: row.id,
        dailyLimit: row.daily_limit,
        monthlyLimit: row.monthly_limit,
        rpmLimit: Number(env.FREEWAI_RPM_LIMIT || 20),
      };
    }
    return { error: fail('Invalid FreewAI API key.', 401, 'authentication_error', 'invalid_api_key') };
  }

  if (String(env.FREEWAI_ALLOW_ANONYMOUS ?? 'true') !== 'true') {
    return { error: fail('Missing API key.', 401, 'authentication_error', 'missing_api_key') };
  }

  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const hash = await anonHash(ip, env.FREEWAI_SECRET || 'dev');
  const daily = Number(env.FREEWAI_ANON_DAILY_LIMIT || 25);
  return {
    userId: null,
    apiKeyId: null,
    anon: true,
    anonHash: hash,
    subject: `anon:${hash}`,
    dailyLimit: daily,
    monthlyLimit: daily * 5,
    rpmLimit: Math.max(5, Math.floor(Number(env.FREEWAI_RPM_LIMIT || 20) / 4)),
  };
}

async function sessionUser(env, request) {
  const payload = await verifyJwt(bearer(request), env.FREEWAI_SECRET || 'dev');
  if (!payload?.sub) return null;
  return env.DB.prepare('SELECT id, email, github_login, created_at FROM users WHERE id = ?')
    .bind(payload.sub)
    .first();
}

// ============================================================== usage log
async function logUsage(env, row) {
  try {
    await env.DB?.prepare(
      `INSERT INTO usage_log (ts, api_key_id, user_id, anon_hash, requested_model, served_model,
                              provider, status, latency_ms, prompt_tokens, completion_tokens, attempts, error)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        Math.floor(Date.now() / 1000),
        row.apiKeyId ?? null,
        row.userId ?? null,
        row.anonHash ?? null,
        row.requestedModel ?? null,
        row.servedModel ?? null,
        row.provider ?? null,
        row.status ?? 0,
        row.latencyMs ?? 0,
        row.promptTokens ?? 0,
        row.completionTokens ?? 0,
        row.attempts ?? 1,
        row.error ? String(row.error).slice(0, 300) : null
      )
      .run();
  } catch {
    /* telemetry must never break a request */
  }
}

// ============================================================== endpoints
async function handleModels(env, request) {
  const principal = await authenticate(env, request).catch(() => null);
  const userId = principal && !principal.error ? principal.userId : null;
  const health = await loadHealth(env);
  const configured = await configuredProviders(env, userId);

  const data = [
    ...Object.entries(ALIASES).map(([id, spec]) => ({
      id,
      object: 'model',
      created: Math.floor(Date.now() / 1000),
      owned_by: 'freewai',
      freewai: { type: 'alias', description: spec.description, requires: spec.require || [] },
    })),
    ...allEndpoints().map((ep) => {
      const state = endpointState(health, ep.id);
      const usable = configured.has(ep.provider);
      return {
        id: ep.id,
        object: 'model',
        created: Math.floor(Date.now() / 1000),
        owned_by: ep.provider,
        freewai: {
          id: ep.id,
          provider: ep.provider,
          provider_label: PROVIDERS[ep.provider]?.label,
          model: ep.modelId,
          family: ep.family,
          display_name: ep.displayName,
          context_length: ep.ctx,
          max_output_tokens: ep.maxOutput,
          capabilities: ep.caps,
          quality: ep.quality,
          tier: ep.tier,
          status: usable ? state.status : 'unconfigured',
          latency_ms: state.latency,
          success_rate: Number(successRate(state).toFixed(3)),
          signup_url: PROVIDERS[ep.provider]?.signup_url,
          available_to_you: usable && isAvailable(state),
        },
      };
    }),
  ];
  return json({ object: 'list', data });
}

async function handleChat(env, request, ctx) {
  const principal = await authenticate(env, request);
  if (principal.error) return principal.error;

  let body;
  try {
    body = await request.json();
  } catch {
    return fail('Request body must be valid JSON.');
  }
  if (!Array.isArray(body.messages) || !body.messages.length) {
    return fail('`messages` must contain at least one message.');
  }

  const quota = await quotaCheck(env, principal);
  if (!quota.allowed) {
    return fail(
      quota.reason + (principal.anon ? ' Sign up for a free key at /dashboard.' : ''),
      429,
      'rate_limit_error',
      'quota_exceeded'
    );
  }
  ctx.waitUntil(quotaIncrement(env, principal.subject));

  const health = await loadHealth(env);
  const started = Date.now();
  const wantsStream = body.stream === true;

  let result;
  try {
    result = await routeChat(env, body, principal.userId, health, { stream: wantsStream });
  } catch (err) {
    ctx.waitUntil(saveHealth(env, health));
    const status = err instanceof NoRoute ? err.status : 500;
    ctx.waitUntil(
      logUsage(env, {
        ...principal,
        requestedModel: body.model,
        status,
        latencyMs: Date.now() - started,
        attempts: err.attempts?.length || 1,
        error: err.message,
      })
    );
    return json(
      {
        ...errorBody(err.message, 'upstream_error', 'no_route'),
        error: { ...errorBody(err.message, 'upstream_error', 'no_route').error, attempts: err.attempts || [] },
      },
      status
    );
  }

  ctx.waitUntil(saveHealth(env, health));
  const headers = {
    ...CORS,
    'X-FreewAI-Model': result.endpoint.id,
    'X-FreewAI-Provider': result.endpoint.provider,
    'X-FreewAI-Attempts': String(result.attempts.length + 1),
    'X-FreewAI-Key-Source': result.credential.source,
    'X-FreewAI-Quota-Remaining': String(quota.remaining ?? 0),
  };

  if (wantsStream) {
    ctx.waitUntil(
      logUsage(env, {
        ...principal,
        requestedModel: body.model,
        servedModel: result.endpoint.id,
        provider: result.endpoint.provider,
        status: 200,
        latencyMs: Date.now() - started,
        attempts: result.attempts.length + 1,
      })
    );
    // Stream upstream bytes straight through — zero buffering at the edge.
    return new Response(result.response.body, {
      status: 200,
      headers: { ...headers, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' },
    });
  }

  const data = await result.response.json();
  data.model = result.endpoint.id;
  ctx.waitUntil(
    logUsage(env, {
      ...principal,
      requestedModel: body.model,
      servedModel: result.endpoint.id,
      provider: result.endpoint.provider,
      status: 200,
      latencyMs: Date.now() - started,
      promptTokens: data.usage?.prompt_tokens || 0,
      completionTokens: data.usage?.completion_tokens || 0,
      attempts: result.attempts.length + 1,
    })
  );
  return json(data, 200, headers);
}

async function handleStatus(env) {
  const health = await loadHealth(env);
  const configured = await configuredProviders(env, null);
  const providers = {};
  let healthy = 0;

  for (const ep of allEndpoints()) {
    const state = endpointState(health, ep.id);
    const entry = (providers[ep.provider] ||= {
      label: PROVIDERS[ep.provider].label,
      configured: configured.has(ep.provider),
      models: 0,
      healthy: 0,
      signup_url: PROVIDERS[ep.provider].signup_url,
      free_tier: PROVIDERS[ep.provider].free_tier,
    });
    entry.models += 1;
    if (configured.has(ep.provider) && state.status === 'healthy') {
      entry.healthy += 1;
      healthy += 1;
    }
  }

  return json({
    registry: {
      providers: Object.keys(PROVIDERS).length,
      endpoints: allEndpoints().length,
      healthy,
    },
    providers,
    anonymous_access: String(env.FREEWAI_ALLOW_ANONYMOUS ?? 'true') === 'true',
  });
}

// ============================================================== dashboard API
async function handleSignup(env, request) {
  const { email, password } = await request.json();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email || '')) return fail('Enter a valid email address.');
  if ((password || '').length < 8) return fail('Password must be at least 8 characters.');

  const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
  if (exists) return fail('An account with that email already exists.', 409);

  const userId = newId('usr');
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    'INSERT INTO users (id, email, password_hash, created_at) VALUES (?, ?, ?, ?)'
  )
    .bind(userId, email, await hashPassword(password), now)
    .run();

  const raw = generateApiKey();
  await env.DB.prepare(
    `INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, daily_limit, monthly_limit, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      newId('key'),
      userId,
      'default',
      keyPrefix(raw),
      await sha256Hex(raw),
      Number(env.FREEWAI_DEFAULT_DAILY_LIMIT || 500),
      Number(env.FREEWAI_DEFAULT_MONTHLY_LIMIT || 10000),
      now
    )
    .run();

  return json({
    token: await createJwt({ sub: userId, email }, env.FREEWAI_SECRET),
    user: { id: userId, email },
    api_key: raw,
  });
}

async function handleLogin(env, request) {
  const { email, password } = await request.json();
  const row = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!row || !(await verifyPassword(password, row.password_hash))) {
    return fail('Incorrect email or password.', 401, 'authentication_error');
  }
  return json({
    token: await createJwt({ sub: row.id, email: row.email }, env.FREEWAI_SECRET),
    user: { id: row.id, email: row.email },
  });
}

async function handleMe(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return fail('Sign in required.', 401, 'authentication_error');

  const keys = await env.DB.prepare(
    `SELECT id, name, key_prefix, daily_limit, monthly_limit, revoked, created_at, last_used_at
     FROM api_keys WHERE user_id = ? ORDER BY created_at DESC`
  )
    .bind(user.id)
    .all();
  const byok = await env.DB.prepare(
    'SELECT id, provider, label, hint, extra, disabled, created_at FROM byok_keys WHERE user_id = ?'
  )
    .bind(user.id)
    .all();

  const b = buckets();
  const usage = { minute: 0, day: 0, month: 0 };
  for (const k of keys.results || []) {
    if (k.revoked) continue;
    usage.day += await quotaCount(env, k.id, 'day', b.day);
    usage.month += await quotaCount(env, k.id, 'month', b.month);
  }

  return json({
    user,
    api_keys: keys.results || [],
    byok_keys: (byok.results || []).map((r) => ({ ...r, extra: JSON.parse(r.extra || '{}') })),
    usage,
    limits: {
      daily: Number(env.FREEWAI_DEFAULT_DAILY_LIMIT || 500),
      monthly: Number(env.FREEWAI_DEFAULT_MONTHLY_LIMIT || 10000),
      rpm: Number(env.FREEWAI_RPM_LIMIT || 20),
    },
    stats: { requests_24h: usage.day, success_rate: null, avg_latency_ms: null, top_models: [] },
    configured_providers: [...(await configuredProviders(env, user.id))].sort(),
  });
}

async function handleCreateKey(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return fail('Sign in required.', 401, 'authentication_error');
  const { name } = await request.json().catch(() => ({}));
  const raw = generateApiKey();
  const id = newId('key');
  await env.DB.prepare(
    `INSERT INTO api_keys (id, user_id, name, key_prefix, key_hash, daily_limit, monthly_limit, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      user.id,
      (name || 'default').slice(0, 60),
      keyPrefix(raw),
      await sha256Hex(raw),
      Number(env.FREEWAI_DEFAULT_DAILY_LIMIT || 500),
      Number(env.FREEWAI_DEFAULT_MONTHLY_LIMIT || 10000),
      Math.floor(Date.now() / 1000)
    )
    .run();
  return json({ id, name: name || 'default', key: raw, prefix: keyPrefix(raw) });
}

async function handleAddByok(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return fail('Sign in required.', 401, 'authentication_error');

  const body = await request.json();
  const provider = (body.provider || '').toLowerCase();
  if (!PROVIDERS[provider]) return fail(`Unknown provider '${provider}'.`);
  if ((body.api_key || '').length < 8) return fail('That does not look like a valid API key.');

  const extra = {};
  for (const field of PROVIDERS[provider].requires || []) {
    if (!body[field]) return fail(`${provider} also requires '${field}'.`);
    extra[field] = body[field];
  }

  const id = newId('byok');
  await env.DB.prepare(
    `INSERT INTO byok_keys (id, user_id, provider, label, encrypted_key, hint, extra, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      id,
      user.id,
      provider,
      (body.label || provider).slice(0, 60),
      await encryptSecret(body.api_key, env.FREEWAI_SECRET),
      secretHint(body.api_key),
      JSON.stringify(extra),
      Math.floor(Date.now() / 1000)
    )
    .run();
  return json({ id, provider, hint: secretHint(body.api_key) });
}

async function handleDelete(env, request, table, id) {
  const user = await sessionUser(env, request);
  if (!user) return fail('Sign in required.', 401, 'authentication_error');
  if (table === 'api_keys') {
    await env.DB.prepare('UPDATE api_keys SET revoked = 1 WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .run();
  } else {
    await env.DB.prepare('DELETE FROM byok_keys WHERE id = ? AND user_id = ?')
      .bind(id, user.id)
      .run();
  }
  return json({ ok: true });
}

async function handleUsageLog(env, request) {
  const user = await sessionUser(env, request);
  if (!user) return fail('Sign in required.', 401, 'authentication_error');
  const { results } = await env.DB.prepare(
    `SELECT ts, requested_model, served_model, provider, status, latency_ms,
            prompt_tokens, completion_tokens, attempts, error
     FROM usage_log WHERE user_id = ? ORDER BY ts DESC LIMIT 50`
  )
    .bind(user.id)
    .all();
  return json({ data: results || [] });
}

// ============================================================== scheduled
async function runHealthSweep(env) {
  const health = await loadHealth(env);
  const configured = await configuredProviders(env, null);
  const targets = allEndpoints().filter((ep) => configured.has(ep.provider));

  await Promise.all(
    targets.slice(0, 25).map(async (ep) => {
      const creds = await credentialsForSafe(env, ep.provider);
      if (!creds.length) return;
      const started = Date.now();
      try {
        const { buildUpstream } = await import('./router.js');
        const req = buildUpstream(
          ep,
          { messages: [{ role: 'user', content: 'ping' }], max_tokens: 1 },
          creds[0],
          false
        );
        const res = await fetch(req.url, {
          method: 'POST',
          headers: req.headers,
          body: JSON.stringify(req.payload),
        });
        const { markRateLimited, recordResult } = await import('./store.js');
        if (res.status === 429) markRateLimited(health, ep.id, 120);
        else if (res.ok) recordResult(health, ep.id, true, Date.now() - started);
        else recordResult(health, ep.id, false, null, `HTTP ${res.status}`);
      } catch (err) {
        const { recordResult } = await import('./store.js');
        recordResult(health, ep.id, false, null, err);
      }
    })
  );

  await saveHealth(env, health);
  return { checked: targets.length };
}

async function credentialsForSafe(env, provider) {
  const { credentialsFor } = await import('./store.js');
  try {
    return await credentialsFor(env, provider, null);
  } catch {
    return [];
  }
}

// ============================================================== entry
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });

    try {
      // --- OpenAI-compatible surface ---
      if (path === '/v1/chat/completions' && request.method === 'POST')
        return await handleChat(env, request, ctx);
      if (path === '/v1/models') return await handleModels(env, request);
      if (path === '/v1/status') return await handleStatus(env);
      if (path === '/v1/providers')
        return json({
          data: Object.entries(PROVIDERS).map(([name, p]) => ({
            name,
            label: p.label,
            signup_url: p.signup_url,
            free_tier: p.free_tier,
            tos_note: p.tos_note,
            shared_ok: p.shared_ok,
            byok_fields: ['api_key', ...(p.requires || [])],
            models: allEndpoints().filter((e) => e.provider === name).length,
          })),
        });
      if (path === '/healthz') return json({ status: 'ok', runtime: 'cloudflare-workers' });

      // --- dashboard API ---
      if (path === '/api/auth/signup' && request.method === 'POST')
        return await handleSignup(env, request);
      if (path === '/api/auth/login' && request.method === 'POST')
        return await handleLogin(env, request);
      if (path === '/api/me') return await handleMe(env, request);
      if (path === '/api/keys' && request.method === 'POST')
        return await handleCreateKey(env, request);
      if (path.startsWith('/api/keys/') && request.method === 'DELETE')
        return await handleDelete(env, request, 'api_keys', path.split('/').pop());
      if (path === '/api/byok' && request.method === 'POST')
        return await handleAddByok(env, request);
      if (path.startsWith('/api/byok/') && request.method === 'DELETE')
        return await handleDelete(env, request, 'byok_keys', path.split('/').pop());
      if (path === '/api/usage') return await handleUsageLog(env, request);
      if (path === '/api/admin/refresh' && request.method === 'POST')
        return json({ health: await runHealthSweep(env) });

      // --- static assets (landing page, dashboard, docs) ---
      if (env.ASSETS) {
        const pretty = { '/dashboard': '/dashboard.html', '/docs': '/docs.html', '/models': '/models.html' };
        if (pretty[path]) {
          return env.ASSETS.fetch(new Request(new URL(pretty[path], url), request));
        }
        return env.ASSETS.fetch(request);
      }
      return fail('Not found.', 404);
    } catch (err) {
      return fail(`Unhandled error: ${err.message}`, 500, 'api_error');
    }
  },

  async scheduled(event, env, ctx) {
    ctx.waitUntil(runHealthSweep(env));
  },
};
