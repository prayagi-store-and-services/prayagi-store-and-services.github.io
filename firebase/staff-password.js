/* ==========================================================================
   Staff password — browser side
   PBKDF2-SHA256 (600,000 rounds) yahan chalta hai, worker par nahi.
   Worker tak sirf derived key jati hai; plaintext password kahin nahi jata.
   Worker us derived key ka HMAC (pepper ke saath) store karta hai.
   ========================================================================== */
import { OTP_CONFIG } from './otp-config.js';

export const PASSWORD_RULES = Object.freeze({
  minLength: 8,
  maxLength: 30,
  iterations: 600000,
  algorithm: 'PBKDF2-SHA256',
});

function endpoint(path) {
  const base = String(OTP_CONFIG.endpointUrl || '').trim().replace(/\/+$/, '');
  return base ? base + path : '';
}

function b64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function fromB64(text) {
  const binary = atob(String(text || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '').slice(-10);
}

export function passwordProblem(password, confirm) {
  const value = String(password || '');
  if (value.length < PASSWORD_RULES.minLength) return 'password_too_short';
  if (value.length > PASSWORD_RULES.maxLength) return 'password_too_long';
  if (confirm !== undefined && value !== String(confirm || '')) return 'password_mismatch';
  return '';
}

/**
 * PBKDF2-SHA256(password, salt, iterations) -> 32-byte key (base64).
 * Same salt + same password = same key (test isi par hai).
 */
export async function deriveKey(password, saltB64, iterations = PASSWORD_RULES.iterations) {
  if (!globalThis.crypto?.subtle) throw new Error('WebCrypto available nahi hai');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(String(password)),
    'PBKDF2',
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: fromB64(saltB64), iterations, hash: 'SHA-256' },
    key,
    256
  );
  return b64(new Uint8Array(bits));
}

async function call(path, body, { fetchImpl = globalThis.fetch, method = 'POST' } = {}) {
  const url = endpoint(path);
  if (!url) return { status: 'blocked', reason: 'not_configured' };
  const res = await fetchImpl(url, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body || {})
  });
  let payload = {};
  try {
    payload = await res.json();
  } catch {
    payload = {};
  }
  return { ...payload, httpStatus: res.status };
}

export async function fetchSalt(phone, options = {}) {
  const clean = normalizePhone(phone);
  if (!/^[6-9][0-9]{9}$/.test(clean)) return { status: 'blocked', reason: 'invalid_phone' };
  return call(`/staff/password/salt?phone=${encodeURIComponent(clean)}`, null, { ...options, method: 'GET' });
}

export async function passwordState(phone, options = {}) {
  return call('/staff/password/state', { phone: normalizePhone(phone) }, options);
}

/** derived = deriveKey(password, salt). Plaintext worker tak nahi jata. */
export async function setPassword(phone, derived, options = {}) {
  return call('/staff/password/set', { phone: normalizePhone(phone), derived }, options);
}

export async function verifyPassword(phone, derived, options = {}) {
  return call('/staff/password/verify', { phone: normalizePhone(phone), derived }, options);
}

export async function changePassword(phone, oldDerived, newDerived, options = {}) {
  return call('/staff/password/change', {
    phone: normalizePhone(phone),
    oldDerived,
    newDerived
  }, options);
}

export async function resetPassword(phone, newDerived, options = {}) {
  return call('/staff/password/reset', { phone: normalizePhone(phone), newDerived }, options);
}

/** Poora flow ek jagah: salt lao, derive karo, endpoint call karo. */
export async function withDerived(phone, password, run, options = {}) {
  const salt = await fetchSalt(phone, options);
  if (salt.status !== 'ok' || !salt.salt) return salt;
  const iterations = Number(salt.iterations) || PASSWORD_RULES.iterations;
  const derived = await deriveKey(password, salt.salt, iterations);
  return run(derived, salt);
}
