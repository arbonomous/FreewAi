/** Crypto helpers: API-key hashing, PBKDF2 passwords, JWT, BYOK encryption.
 *  Uses only WebCrypto so it runs unmodified on Cloudflare Workers.
 */

const enc = new TextEncoder();
const dec = new TextDecoder();

const b64url = (buf) =>
  btoa(String.fromCharCode(...new Uint8Array(buf)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const b64urlDecode = (s) => {
  const pad = s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4);
  return Uint8Array.from(atob(pad), (c) => c.charCodeAt(0));
};

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function generateApiKey() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return 'fw-' + b64url(bytes);
}

export const keyPrefix = (key) => key.slice(0, 11);

// ---------------------------------------------------------------- passwords
const PBKDF2_ROUNDS = 210000;

export async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ROUNDS, hash: 'SHA-256' },
    key,
    256
  );
  return `pbkdf2$${PBKDF2_ROUNDS}$${b64url(salt)}$${b64url(bits)}`;
}

export async function verifyPassword(password, stored) {
  if (!stored) return false;
  const [algo, rounds, saltB64, hashB64] = stored.split('$');
  if (algo !== 'pbkdf2') return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, [
    'deriveBits',
  ]);
  const bits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: b64urlDecode(saltB64),
      iterations: Number(rounds),
      hash: 'SHA-256',
    },
    key,
    256
  );
  return b64url(bits) === hashB64;
}

// --------------------------------------------------------------------- JWT
async function hmacKey(secret) {
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  );
}

export async function createJwt(payload, secret, ttlSeconds = 7 * 24 * 3600) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(enc.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const body = b64url(enc.encode(JSON.stringify({ ...payload, iat: now, exp: now + ttlSeconds })));
  const input = `${header}.${body}`;
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(input));
  return `${input}.${b64url(sig)}`;
}

export async function verifyJwt(token, secret) {
  if (!token) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const input = `${parts[0]}.${parts[1]}`;
  const ok = await crypto.subtle.verify(
    'HMAC',
    await hmacKey(secret),
    b64urlDecode(parts[2]),
    enc.encode(input)
  );
  if (!ok) return null;
  try {
    const payload = JSON.parse(dec.decode(b64urlDecode(parts[1])));
    if ((payload.exp || 0) < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------- BYOK secrets
async function aesKey(secret) {
  const material = await crypto.subtle.digest('SHA-256', enc.encode('freewai-byok-v1' + secret));
  return crypto.subtle.importKey('raw', material, { name: 'AES-GCM' }, false, [
    'encrypt',
    'decrypt',
  ]);
}

export async function encryptSecret(plaintext, secret) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv },
    await aesKey(secret),
    enc.encode(plaintext)
  );
  return `${b64url(iv)}.${b64url(ct)}`;
}

export async function decryptSecret(blob, secret) {
  try {
    const [ivB64, ctB64] = blob.split('.');
    const plain = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: b64urlDecode(ivB64) },
      await aesKey(secret),
      b64urlDecode(ctB64)
    );
    return dec.decode(plain);
  } catch {
    return null;
  }
}

export const secretHint = (v) => (v.length >= 4 ? `…${v.slice(-4)}` : '…');

export async function anonHash(ip, secret) {
  return (await sha256Hex(`${secret}|${ip}`)).slice(0, 32);
}

export const newId = (prefix) => `${prefix}_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
