/**
 * Edge runtime tests — run with `npm test` (node --test, no dependencies).
 *
 * Covers the pure logic that the Worker shares with the Python gateway:
 * crypto primitives, model resolution, capability filtering, and scoring.
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';

import { ALIASES, PROVIDERS, allEndpoints, resolveModel } from '../src/catalog.js';
import {
  createJwt,
  decryptSecret,
  encryptSecret,
  generateApiKey,
  hashPassword,
  keyPrefix,
  secretHint,
  sha256Hex,
  verifyJwt,
  verifyPassword,
} from '../src/crypto.js';
import { buildUpstream, requiredCaps, scoreEndpoint } from '../src/router.js';
import { endpointState, isAvailable, markRateLimited, recordResult, successRate } from '../src/store.js';

const SECRET = 'test-secret';

// ------------------------------------------------------------------ catalog
test('catalog loads providers, models, and aliases', () => {
  assert.ok(Object.keys(PROVIDERS).length >= 10);
  assert.ok(allEndpoints().length >= 25);
  assert.ok(ALIASES.auto);
  assert.ok(ALIASES['auto:vision'].require.includes('vision'));
});

test('every endpoint has the fields the router needs', () => {
  for (const ep of allEndpoints()) {
    assert.ok(ep.id.includes('/'), `bad id: ${ep.id}`);
    assert.ok(PROVIDERS[ep.provider], `unknown provider: ${ep.provider}`);
    assert.ok(ep.ctx > 0 && ep.maxOutput > 0, `bad limits on ${ep.id}`);
    assert.ok(Array.isArray(ep.caps) && ep.caps.length, `no caps on ${ep.id}`);
  }
});

test('resolveModel handles exact, family, and fuzzy matches', () => {
  const eps = allEndpoints();
  assert.equal(resolveModel('groq/llama-3.3-70b-versatile', eps).length, 1);
  assert.ok(resolveModel('llama-3.3-70b', eps).length > 1);
  assert.ok(resolveModel('gpt-oss', eps).length >= 1);
  assert.equal(resolveModel('auto', eps).length, eps.length);
  assert.equal(resolveModel('nonexistent-model-xyz', eps).length, 0);
});

// ------------------------------------------------------------------- crypto
test('api keys are prefixed and unique', () => {
  const a = generateApiKey();
  const b = generateApiKey();
  assert.ok(a.startsWith('fw-'));
  assert.notEqual(a, b);
  assert.equal(keyPrefix(a).length, 11);
});

test('sha256 is stable and collision-free for distinct inputs', async () => {
  assert.equal(await sha256Hex('abc'), await sha256Hex('abc'));
  assert.notEqual(await sha256Hex('abc'), await sha256Hex('abd'));
});

test('password hashing round-trips and rejects wrong passwords', async () => {
  const stored = await hashPassword('correct horse');
  assert.ok(stored.startsWith('pbkdf2$'));
  assert.equal(await verifyPassword('correct horse', stored), true);
  assert.equal(await verifyPassword('wrong', stored), false);
  assert.equal(await verifyPassword('x', null), false);
});

test('jwt round-trips, and rejects tampering and expiry', async () => {
  const token = await createJwt({ sub: 'usr_1' }, SECRET);
  assert.equal((await verifyJwt(token, SECRET)).sub, 'usr_1');
  assert.equal(await verifyJwt(token, 'other-secret'), null);
  assert.equal(await verifyJwt(token.slice(0, -3) + 'aaa', SECRET), null);
  assert.equal(await verifyJwt(await createJwt({ sub: 'x' }, SECRET, -10), SECRET), null);
});

test('byok secrets encrypt, decrypt, and never leak in ciphertext', async () => {
  const secret = 'gsk_live_supersecret_value';
  const blob = await encryptSecret(secret, SECRET);
  assert.ok(!blob.includes(secret));
  assert.equal(await decryptSecret(blob, SECRET), secret);
  assert.equal(await decryptSecret(blob, 'wrong-secret'), null);
  assert.equal(secretHint(secret), '…alue');
});

// ------------------------------------------------------------- capabilities
test('vision is required when a message carries an image', () => {
  assert.deepEqual(requiredCaps({ messages: [{ role: 'user', content: 'hi' }] }), []);
  assert.ok(
    requiredCaps({
      messages: [
        { role: 'user', content: [{ type: 'image_url', image_url: { url: 'x' } }] },
      ],
    }).includes('vision')
  );
});

test('tools and json mode are detected', () => {
  assert.ok(requiredCaps({ messages: [], tools: [{ type: 'function' }] }).includes('tools'));
  assert.ok(
    requiredCaps({ messages: [], response_format: { type: 'json_object' } }).includes('json')
  );
});

// -------------------------------------------------------------------- health
test('three consecutive failures trip the breaker with a cooldown', () => {
  const health = {};
  for (let i = 0; i < 3; i += 1) recordResult(health, 'groq/x', false, null, 'boom');
  const state = endpointState(health, 'groq/x');
  assert.equal(state.status, 'down');
  assert.ok(state.cooldown > Date.now());
  assert.equal(isAvailable(state), false);
});

test('a success clears the failure streak', () => {
  const health = {};
  recordResult(health, 'groq/x', false, null, 'boom');
  recordResult(health, 'groq/x', true, 120);
  const state = endpointState(health, 'groq/x');
  assert.equal(state.status, 'healthy');
  assert.equal(state.streak, 0);
  assert.equal(state.latency, 120);
});

test('latency is smoothed, not replaced', () => {
  const health = {};
  recordResult(health, 'groq/x', true, 100);
  recordResult(health, 'groq/x', true, 1100);
  assert.equal(endpointState(health, 'groq/x').latency, 400);
});

test('rate limiting parks an endpoint without marking it dead', () => {
  const health = {};
  markRateLimited(health, 'groq/x', 60);
  const state = endpointState(health, 'groq/x');
  assert.equal(isAvailable(state), false);
  assert.equal(state.status, 'degraded');
});

test('success rate is optimistic until there is real data', () => {
  assert.equal(successRate({ ok: 0, fail: 0 }), 0.85);
  assert.equal(successRate({ ok: 8, fail: 2 }), 0.8);
});

// -------------------------------------------------------------------- scoring
test('faster endpoints outscore slower ones', () => {
  const [a, b] = [allEndpoints()[0], allEndpoints()[0]];
  const fast = scoreEndpoint(a, { ok: 10, fail: 0, latency: 200, status: 'healthy', checked: Date.now() });
  const slow = scoreEndpoint(b, { ok: 10, fail: 0, latency: 5000, status: 'healthy', checked: Date.now() });
  assert.ok(fast > slow);
});

test('degraded endpoints are penalised', () => {
  const ep = allEndpoints()[0];
  const state = { ok: 10, fail: 0, latency: 300, status: 'healthy', checked: Date.now() };
  const healthy = scoreEndpoint(ep, state);
  const degraded = scoreEndpoint(ep, { ...state, status: 'degraded' });
  assert.ok(degraded < healthy);
});

// ------------------------------------------------------------------ upstream
test('upstream payload uses the bare model id and drops freewai fields', () => {
  const ep = allEndpoints().find((e) => e.provider === 'groq');
  const { url, payload, headers } = buildUpstream(
    ep,
    {
      model: ep.id,
      messages: [{ role: 'user', content: 'hi' }],
      freewai_providers: ['groq'],
      freewai_min_context: 1000,
    },
    { apiKey: 'test-key', extra: {} },
    false
  );
  assert.equal(payload.model, ep.modelId);
  assert.equal(payload.freewai_providers, undefined);
  assert.equal(payload.freewai_min_context, undefined);
  assert.ok(url.startsWith('https://'));
  assert.equal(headers.Authorization, 'Bearer test-key');
});

test('max_tokens is clamped to what the endpoint allows', () => {
  const ep = allEndpoints().find((e) => e.provider === 'groq');
  const { payload } = buildUpstream(
    ep,
    { messages: [], max_tokens: 999999 },
    { apiKey: 'k', extra: {} },
    false
  );
  assert.equal(payload.max_tokens, ep.maxOutput);
});

test('unsupported parameters are stripped per endpoint', () => {
  const noTools = allEndpoints().find((e) => !e.caps.includes('tools'));
  if (!noTools) return;
  const { payload } = buildUpstream(
    noTools,
    { messages: [], tools: [{ type: 'function' }], response_format: { type: 'json_object' } },
    { apiKey: 'k', extra: {} },
    false
  );
  assert.equal(payload.tools, undefined);
});

test('cloudflare account_id is substituted into the base url', () => {
  const ep = allEndpoints().find((e) => e.provider === 'cloudflare');
  if (!ep) return;
  const { url } = buildUpstream(
    ep,
    { messages: [] },
    { apiKey: 'k', extra: { account_id: 'acct123' } },
    false
  );
  assert.ok(url.includes('acct123'));
  assert.ok(!url.includes('{account_id}'));
});
