import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/prayagi-otp/src/index.js';
import allowlist from '../data/staff-allowlist.json' with { type: 'json' };

const ORIGIN = 'https://prayagi-store-and-services.github.io';
const PHONE = allowlist.staff[0].phone;
const STRANGER = '9876500009';
const PEPPER = 'test-only-pepper-value';
const ITERATIONS = 5000; // tests me tez; production 600000 browser-side
const PW = 'shopPass123';
const PW2 = 'newPass456';

function makeKv() {
  const values = new Map();
  return {
    values,
    async get(key, options = {}) {
      const v = values.get(key);
      if (v === undefined) return null;
      return options.type === 'json' ? JSON.parse(v) : v;
    },
    async put(key, value) {
      values.set(key, String(value));
    },
    async delete(key) {
      values.delete(key);
    }
  };
}

function env(extra = {}) {
  return {
    OTP_KV: makeKv(),
    ALLOWED_ORIGIN: ORIGIN,
    FAST2SMS_KEY: 'test-only-placeholder',
    PASSWORD_PEPPER: PEPPER,
    PBKDF2_ITERATIONS: String(ITERATIONS),
    ...extra
  };
}

function post(path, body) {
  return new Request('https://worker.test' + path, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify(body)
  });
}

function get(path) {
  return new Request('https://worker.test' + path, {
    method: 'GET',
    headers: { Origin: ORIGIN, 'CF-Connecting-IP': '203.0.113.10' }
  });
}

function b64(bytes) {
  return Buffer.from(bytes).toString('base64');
}

/* Browser jaisa hi: PBKDF2-SHA256(password, salt, iterations) -> 32 bytes */
async function derive(password, saltB64, iterations = ITERATIONS) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: new Uint8Array(Buffer.from(saltB64, 'base64')), iterations, hash: 'SHA-256' },
    key,
    256
  );
  return b64(new Uint8Array(bits));
}

async function saltFor(e, phone = PHONE) {
  const res = await worker.fetch(get(`/staff/password/salt?phone=${phone}`), e);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.algorithm, 'PBKDF2-SHA256');
  assert.ok(body.iterations >= 1000);
  return body.salt;
}

function withOtpMarker(e, phone = PHONE) {
  e.OTP_KV.values.set(`staff_otp:${phone}`, JSON.stringify({ at: Math.floor(Date.now() / 1000), ip: '203.0.x.x' }));
}

test('salt endpoint: allowlisted ko salt+iterations, ajnabi ko 403', async () => {
  const e = env();
  const salt = await saltFor(e);
  assert.ok(salt.length >= 16);

  const bad = await worker.fetch(get(`/staff/password/salt?phone=${STRANGER}`), e);
  assert.equal(bad.status, 403);
});

test('set: OTP marker ke bina nahi; marker ke baad derived key se hota hai', async () => {
  const e = env();
  const salt = await saltFor(e);
  const derived = await derive(PW, salt);

  const noOtp = await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);
  assert.equal(noOtp.status, 403);
  assert.equal((await noOtp.json()).reason, 'otp_required');

  withOtpMarker(e);
  const ok = await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);
  assert.equal(ok.status, 200);

  const stored = JSON.parse(e.OTP_KV.values.get(`staff_auth:${PHONE}`));
  assert.equal(typeof stored.verifier, 'string');
  assert.equal(stored.verifier.includes(derived), false, 'derived key bhi store me nahi');
  assert.equal(JSON.stringify(stored).includes(PW), false, 'plaintext kahin nahi');
});

test('verify: sahi derived ok, galat 401, 5 galat par 429 block', async () => {
  const e = env();
  const salt = await saltFor(e);
  const derived = await derive(PW, salt);
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);

  const good = await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived }), e);
  assert.equal(good.status, 200);
  assert.equal((await good.json()).next, 'otp');

  const wrong = await derive('wrongPass1', salt);
  for (let i = 0; i < 4; i += 1) {
    const bad = await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: wrong }), e);
    assert.equal(bad.status, 401);
  }
  const fifth = await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: wrong }), e);
  assert.equal((await fifth.json()).reason, 'password_blocked');

  const blocked = await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived }), e);
  assert.equal(blocked.status, 429);
});

test('change: purana galat → 401; sahi + OTP marker → naya chalta hai', async () => {
  const e = env();
  const salt = await saltFor(e);
  const oldDerived = await derive(PW, salt);
  const newDerived = await derive(PW2, salt);
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, derived: oldDerived }), e);

  const wrongOld = await worker.fetch(
    post('/staff/password/change', { phone: PHONE, oldDerived: await derive('nopeNope1', salt), newDerived }),
    e
  );
  assert.equal(wrongOld.status, 401);

  const noOtp = await worker.fetch(post('/staff/password/change', { phone: PHONE, oldDerived, newDerived }), e);
  assert.equal(noOtp.status, 403);

  withOtpMarker(e);
  const ok = await worker.fetch(post('/staff/password/change', { phone: PHONE, oldDerived, newDerived }), e);
  assert.equal(ok.status, 200);

  assert.equal((await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: oldDerived }), e)).status, 401);
  assert.equal((await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: newDerived }), e)).status, 200);
});

test('reset: OTP ke baad purana password chhod kar naya derived set', async () => {
  const e = env();
  const salt = await saltFor(e);
  const oldDerived = await derive(PW, salt);
  const newDerived = await derive('resetPass9', salt);
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, derived: oldDerived }), e);

  assert.equal((await worker.fetch(post('/staff/password/reset', { phone: PHONE, newDerived }), e)).status, 403);
  withOtpMarker(e);
  assert.equal((await worker.fetch(post('/staff/password/reset', { phone: PHONE, newDerived }), e)).status, 200);
  assert.equal((await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: newDerived }), e)).status, 200);
});

test('pepper ke bina stored verifier kaam nahi karta (KV dump alone useless)', async () => {
  const e = env();
  const salt = await saltFor(e);
  const derived = await derive(PW, salt);
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);

  const otherPepper = env({ PASSWORD_PEPPER: 'a-different-pepper' });
  otherPepper.OTP_KV = e.OTP_KV; // wahi KV, alag pepper
  const res = await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived }), otherPepper);
  assert.equal(res.status, 401);
});

test('pepper missing ho to 503 (fail safe)', async () => {
  const e = env({ PASSWORD_PEPPER: '' });
  const salt = await saltFor(e);
  const derived = await derive(PW, salt);
  withOtpMarker(e);
  const res = await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);
  assert.equal(res.status, 503);
});

test('naam ya derived key kabhi log me nahi jate', async (t) => {
  const lines = [];
  const originalLog = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  t.after(() => {
    console.log = originalLog;
  });

  const e = env();
  const salt = await saltFor(e);
  const derived = await derive(PW, salt);
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, derived }), e);
  await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived }), e);
  await worker.fetch(post('/staff/password/verify', { phone: PHONE, derived: await derive('wrongPass1', salt) }), e);

  const joined = lines.join('\n');
  assert.ok(lines.length > 0);
  assert.equal(joined.includes(PW), false);
  assert.equal(joined.includes(derived), false);
});
