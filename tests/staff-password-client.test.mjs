import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSWORD_RULES,
  changePassword,
  deriveKey,
  fetchSalt,
  passwordProblem,
  resetPassword,
  setPassword,
  verifyPassword,
  withDerived
} from '../firebase/staff-password.js';

const PHONE = '9235939809';
const SALT = Buffer.from('0123456789abcdef').toString('base64');
const FAST = 2000; // tests me tez

function mockFetch(t, reply = { status: 'ok' }) {
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method || 'GET', body: init.body ? JSON.parse(init.body) : null });
    return new Response(JSON.stringify(reply), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  t.after(() => {
    delete globalThis.fetch;
  });
  return calls;
}

test('deriveKey: same salt+password = same key, alag salt/password = alag key', async () => {
  const a = await deriveKey('shopPass123', SALT, FAST);
  const b = await deriveKey('shopPass123', SALT, FAST);
  const c = await deriveKey('shopPass123', Buffer.from('fedcba9876543210').toString('base64'), FAST);
  const d = await deriveKey('shopPass124', SALT, FAST);
  assert.equal(a, b);
  assert.notEqual(a, c);
  assert.notEqual(a, d);
  assert.equal(Buffer.from(a, 'base64').length, 32);
});

test('password rules: min 8, max 30, confirm match', () => {
  assert.equal(passwordProblem('short'), 'password_too_short');
  assert.equal(passwordProblem('x'.repeat(31)), 'password_too_long');
  assert.equal(passwordProblem('shopPass123', 'shopPass124'), 'password_mismatch');
  assert.equal(passwordProblem('shopPass123', 'shopPass123'), '');
});

test('fetchSalt sahi URL banata hai aur iterations deta hai', async (t) => {
  const calls = mockFetch(t, { status: 'ok', salt: SALT, iterations: 600000, algorithm: 'PBKDF2-SHA256' });
  const res = await fetchSalt('+91 92359 39809');
  assert.equal(res.status, 'ok');
  assert.equal(res.iterations, 600000);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /\/staff\/password\/salt\?phone=9235939809$/);
  assert.equal(calls[0].method, 'GET');
});

test('setPassword body me sirf derived key jati hai, plaintext nahi', async (t) => {
  const calls = mockFetch(t);
  const derived = await deriveKey('shopPass123', SALT, FAST);
  await setPassword(PHONE, derived);
  assert.equal(calls[0].url.endsWith('/staff/password/set'), true);
  assert.equal(calls[0].body.derived, derived);
  assert.equal(JSON.stringify(calls[0].body).includes('shopPass123'), false);
});

test('verify / change / reset sahi fields bhejte hain', async (t) => {
  const calls = mockFetch(t);
  const a = await deriveKey('shopPass123', SALT, FAST);
  const b = await deriveKey('newPass456', SALT, FAST);

  await verifyPassword(PHONE, a);
  await changePassword(PHONE, a, b);
  await resetPassword(PHONE, b);

  assert.deepEqual(calls[0].body, { phone: PHONE, derived: a });
  assert.deepEqual(calls[1].body, { phone: PHONE, oldDerived: a, newDerived: b });
  assert.deepEqual(calls[2].body, { phone: PHONE, newDerived: b });
});

test('withDerived: salt laata hai, derive karta hai, phir endpoint chalta hai', async (t) => {
  const calls = [];
  let step = 0;
  globalThis.fetch = async (url, init = {}) => {
    calls.push(String(url));
    step += 1;
    const payload = step === 1 ? { status: 'ok', salt: SALT, iterations: FAST } : { status: 'ok' };
    return new Response(JSON.stringify(payload), { status: 200 });
  };
  t.after(() => {
    delete globalThis.fetch;
  });

  let seen = null;
  const res = await withDerived(PHONE, 'shopPass123', async (derived) => {
    seen = derived;
    return { status: 'ok' };
  });

  assert.equal(res.status, 'ok');
  assert.equal(calls.length, 1, 'sirf salt call yahan');
  assert.equal(seen, await deriveKey('shopPass123', SALT, FAST));
});

test('ajnabi number par salt call hi nahi jata (client-side validation)', async (t) => {
  const calls = mockFetch(t);
  const res = await fetchSalt('12345');
  assert.equal(res.reason, 'invalid_phone');
  assert.equal(calls.length, 0);
});
