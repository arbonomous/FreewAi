/** Edge routing engine: capability filtering, scoring, and failover. */

import { ALIASES, PROVIDERS, allEndpoints, resolveModel } from './catalog.js';
import {
  configuredProviders,
  credentialsFor,
  endpointState,
  isAvailable,
  markRateLimited,
  recordResult,
  successRate,
} from './store.js';

const W = { quality: 0.4, success: 0.3, speed: 0.2, fresh: 0.1 };

export class NoRoute extends Error {
  constructor(message, attempts = [], status = 503) {
    super(message);
    this.attempts = attempts;
    this.status = status;
  }
}

// ------------------------------------------------------------------ scoring
const latencyScore = (state) => (state.latency == null ? 0.6 : 1 / (1 + state.latency / 2000));

function freshnessScore(state) {
  if (!state.checked) return 0.5;
  const age = (Date.now() - state.checked) / 1000;
  if (age < 300) return 1;
  if (age < 3600) return 0.8;
  return 0.5;
}

export function scoreEndpoint(ep, state, prefer = 'quality') {
  const speed = latencyScore(state) * (PROVIDERS[ep.provider]?.speed_score ?? 0.7);
  let base =
    W.quality * ep.quality +
    W.success * successRate(state) +
    W.speed * speed +
    W.fresh * freshnessScore(state);

  if (prefer === 'speed') base = 0.65 * speed + 0.25 * successRate(state) + 0.1 * ep.quality;
  else if (prefer === 'context')
    base = 0.55 * Math.min(1, ep.ctx / 1000000) + 0.25 * ep.quality + 0.2 * successRate(state);

  if (state.status === 'degraded') base *= 0.6;
  else if (state.status === 'unknown') base *= 0.92;
  return base;
}

// --------------------------------------------------------------- capability
export function requiredCaps(body) {
  const caps = [];
  const hasImage = (body.messages || []).some(
    (m) =>
      Array.isArray(m.content) &&
      m.content.some((p) => ['image_url', 'input_image', 'image'].includes(p?.type))
  );
  if (hasImage) caps.push('vision');
  if (body.tools?.length) caps.push('tools');
  if (['json_object', 'json_schema'].includes(body.response_format?.type)) caps.push('json');
  return caps;
}

function approxPromptTokens(body) {
  let total = 0;
  for (const m of body.messages || []) {
    if (typeof m.content === 'string') total += m.content.length;
    else if (Array.isArray(m.content))
      for (const p of m.content) total += String(p?.text || '').length + 800;
  }
  return Math.floor(total / 4) + 8;
}

export async function selectEndpoints(env, body, userId, health, limit = 4) {
  const model = (body.model || 'auto').trim();
  const alias = ALIASES[model.toLowerCase()];
  let candidates;
  let caps = requiredCaps(body);
  let prefer = 'quality';

  if (alias) {
    candidates = allEndpoints();
    caps = [...new Set([...caps, ...(alias.require || [])])];
    prefer = (alias.prefer || ['quality'])[0];
  } else {
    candidates = resolveModel(model, allEndpoints());
  }

  if (!candidates.length) {
    throw new NoRoute(`Unknown model '${model}'. Call GET /v1/models for the live list.`, [], 404);
  }

  const available = await configuredProviders(env, userId);
  const minCtx = Math.max(body.freewai_min_context || 0, approxPromptTokens(body) + 256);
  const allow = new Set((body.freewai_providers || []).map((p) => p.toLowerCase()));
  const deny = new Set((body.freewai_exclude || []).map((p) => p.toLowerCase()));

  const usable = candidates.filter((ep) => {
    if (!available.has(ep.provider)) return false;
    if (allow.size && !allow.has(ep.provider)) return false;
    if (deny.has(ep.provider)) return false;
    if (!isAvailable(endpointState(health, ep.id))) return false;
    if (caps.some((c) => !ep.caps.includes(c))) return false;
    if (ep.ctx < minCtx) return false;
    return true;
  });

  if (!usable.length) {
    if (!available.size) {
      throw new NoRoute(
        'No provider credentials are configured. Add a free provider key in the dashboard (BYOK), ' +
          'or set FREEWAI_KEY_* secrets on the Worker.'
      );
    }
    if (caps.length) {
      throw new NoRoute(
        `No healthy free model currently supports ${caps.join(', ')} with the configured providers.`
      );
    }
    throw new NoRoute('All matching free endpoints are rate limited or cooling down.');
  }

  usable.sort(
    (a, b) =>
      scoreEndpoint(b, endpointState(health, b.id), prefer) -
      scoreEndpoint(a, endpointState(health, a.id), prefer)
  );
  return usable.slice(0, limit);
}

// ------------------------------------------------------------------ upstream
export function baseUrl(provider, cred) {
  const p = PROVIDERS[provider];
  let url = p.adapter === 'gemini' && p.openai_base_url ? p.openai_base_url : p.base_url;
  if (url.includes('{account_id}')) {
    if (!cred.extra?.account_id) throw new NoRoute(`${provider} requires an account_id`, [], 400);
    url = url.replace('{account_id}', cred.extra.account_id);
  }
  return url.replace(/\/$/, '');
}

export function buildUpstream(ep, body, cred, stream) {
  const p = PROVIDERS[ep.provider];
  const payload = { ...body, model: ep.modelId, stream };

  delete payload.freewai_providers;
  delete payload.freewai_exclude;
  delete payload.freewai_min_context;

  if (payload.max_tokens) payload.max_tokens = Math.min(payload.max_tokens, ep.maxOutput);
  if (!ep.caps.includes('tools')) {
    delete payload.tools;
    delete payload.tool_choice;
  }
  if (!ep.caps.includes('json')) delete payload.response_format;

  return {
    url: `${baseUrl(ep.provider, cred)}/chat/completions`,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${cred.apiKey}`,
      ...(p.extra_headers || {}),
    },
    payload,
  };
}

function classify(status, text) {
  const snippet = String(text).slice(0, 300);
  if (status === 429) return { message: `rate limited: ${snippet}`, status, retryable: true };
  if (status === 400)
    return { message: `upstream rejected request: ${snippet}`, status, retryable: false };
  return { message: `upstream error ${status}: ${snippet}`, status, retryable: true };
}

/** Try each endpoint (and up to two keys each) until one works. */
export async function routeChat(env, body, userId, health, { stream = false } = {}) {
  const maxFailover = Number(env.FREEWAI_MAX_FAILOVER || 4);
  const endpoints = await selectEndpoints(env, body, userId, health, maxFailover);
  const attempts = [];

  for (const ep of endpoints) {
    const creds = await credentialsFor(env, ep.provider, userId);
    if (!creds.length) {
      attempts.push({ endpoint: ep.id, error: 'no credential available', status: 401 });
      continue;
    }

    for (const cred of creds.slice(0, 2)) {
      const req = buildUpstream(ep, body, cred, stream);
      const started = Date.now();
      let response;
      try {
        response = await fetch(req.url, {
          method: 'POST',
          headers: req.headers,
          body: JSON.stringify(req.payload),
        });
      } catch (err) {
        attempts.push({ endpoint: ep.id, error: String(err), status: 502 });
        recordResult(health, ep.id, false, null, err);
        continue;
      }

      if (!response.ok) {
        const text = await response.text();
        const info = classify(response.status, text);
        attempts.push({ endpoint: ep.id, error: info.message, status: info.status });
        if (response.status === 429) {
          markRateLimited(health, ep.id, Number(response.headers.get('retry-after')) || 60);
        } else {
          recordResult(health, ep.id, false, null, info.message);
        }
        if (!info.retryable) throw new NoRoute(info.message, attempts, info.status);
        continue;
      }

      recordResult(health, ep.id, true, Date.now() - started);
      return { endpoint: ep, credential: cred, response, attempts };
    }
  }

  throw new NoRoute('Every free endpoint we tried failed. See `attempts` for details.', attempts);
}
