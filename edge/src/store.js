/** Edge health store (KV-backed) and credential pool. */

import { PROVIDERS } from './catalog.js';
import { decryptSecret } from './crypto.js';

const HEALTH_KEY = 'health:v1';

export async function loadHealth(env) {
  try {
    return (await env.KV?.get(HEALTH_KEY, 'json')) || {};
  } catch {
    return {};
  }
}

export async function saveHealth(env, health) {
  try {
    await env.KV?.put(HEALTH_KEY, JSON.stringify(health), { expirationTtl: 86400 });
  } catch {
    /* health is best-effort; never fail a request over it */
  }
}

export function endpointState(health, id) {
  return health[id] || { status: 'unknown', latency: null, ok: 0, fail: 0, streak: 0, cooldown: 0 };
}

export function isAvailable(state, now = Date.now()) {
  if (state.status === 'down') return state.cooldown <= now;
  return (state.cooldown || 0) <= now;
}

export function recordResult(health, id, ok, latencyMs, error) {
  const s = endpointState(health, id);
  if (ok) {
    s.ok += 1;
    s.streak = 0;
    s.cooldown = 0;
    s.status = 'healthy';
    s.latency = s.latency == null ? latencyMs : Math.round(0.7 * s.latency + 0.3 * latencyMs);
    s.error = null;
  } else {
    s.fail += 1;
    s.streak += 1;
    s.error = String(error || '').slice(0, 200);
    if (s.streak >= 3) {
      s.status = 'down';
      s.cooldown = Date.now() + Math.min(1800, 60 * 2 ** (s.streak - 3)) * 1000;
    } else {
      s.status = 'degraded';
    }
  }
  s.checked = Date.now();
  health[id] = s;
  return s;
}

export function markRateLimited(health, id, retryAfterSec = 60) {
  const s = endpointState(health, id);
  s.cooldown = Date.now() + Math.max(5, Math.min(retryAfterSec, 3600)) * 1000;
  s.status = 'degraded';
  s.fail += 1;
  s.checked = Date.now();
  health[id] = s;
  return s;
}

export function successRate(state) {
  const total = state.ok + state.fail;
  return total < 3 ? 0.85 : state.ok / total;
}

// ------------------------------------------------------------- credentials
function sharedKeys(env, provider) {
  const raw = env[`FREEWAI_KEY_${provider.toUpperCase()}`] || '';
  return raw
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
}

/** BYOK first (user's own quota), then shared operator keys. */
export async function credentialsFor(env, provider, userId) {
  const out = [];

  if (userId && env.DB) {
    const { results } = await env.DB.prepare(
      'SELECT id, encrypted_key, extra FROM byok_keys WHERE user_id = ? AND provider = ? AND disabled = 0'
    )
      .bind(userId, provider)
      .all();
    for (const row of results || []) {
      const plain = await decryptSecret(row.encrypted_key, env.FREEWAI_SECRET);
      if (plain) {
        out.push({
          provider,
          apiKey: plain,
          source: 'byok',
          ref: row.id,
          extra: JSON.parse(row.extra || '{}'),
        });
      }
    }
  }

  const extra = {};
  if (provider === 'cloudflare' && env.FREEWAI_CLOUDFLARE_ACCOUNT_ID) {
    extra.account_id = env.FREEWAI_CLOUDFLARE_ACCOUNT_ID;
  }
  sharedKeys(env, provider).forEach((apiKey, i) => {
    out.push({ provider, apiKey, source: 'shared', ref: `shared:${i}`, extra });
  });

  return out;
}

export async function configuredProviders(env, userId) {
  const set = new Set(Object.keys(PROVIDERS).filter((p) => sharedKeys(env, p).length > 0));
  if (userId && env.DB) {
    const { results } = await env.DB.prepare(
      'SELECT DISTINCT provider FROM byok_keys WHERE user_id = ? AND disabled = 0'
    )
      .bind(userId)
      .all();
    for (const row of results || []) set.add(row.provider);
  }
  return set;
}
