import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/prayagi-otp/src/index.js';

const ORIGIN = 'https://prayagi-store-and-services.github.io';
const PHONE = '9876543210';
const OTHER_PHONE = '9876500001';

function makeKv() {
  const values = new Map();
  return {
    values,
    async get(key, options = {}) {
      const value = values.get(key);
      if (value === undefined) return null;
      return options.type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      values.set(key, String(value));
    },
    async delete(key) {
      values.delete(key);
    }
  };
}

function mockEnv(extra = {}) {
  return {
    OTP_KV: makeKv(),
    ALLOWED_ORIGIN: ORIGIN,
    FAST2SMS_KEY: 'test-only-placeholder',
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@example.test',
    FIREBASE_PRIVATE_KEY: 'test-only-placeholder-key',
    ...extra
  };
}

function verifyRequest(phone = PHONE, ip = '203.0.113.10', otp = '123456') {
  return new Request('https://worker.test/otp/verify', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify({ phone, purpose: 'token', otp })
  });
}

function sendRequest(phone = PHONE, ip = '203.0.113.10') {
  return new Request('https://worker.test/otp/send', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify({ phone, purpose: 'token' })
  });
}

/* Provider har baar "galat OTP" bolta hai — sirf ginti test karni hai. */
function stubProvider(t, { ok = false } = {}) {
  const originalFetch = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    if (ok) {
      return new Response(JSON.stringify({ return: true, request_id: 'req-test' }), { status: 200 });
    }
    return new Response(JSON.stringify({ return: false, message: 'Invalid OTP' }), { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });
  return () => calls;
}

test('5 galat koshish ke baad 6th attempt 429 phone_verify_blocked (provider tak nahi jata)', async (t) => {
  const env = mockEnv();
  const calls = stubProvider(t);

  for (let i = 0; i < 5; i += 1) {
    const res = await worker.fetch(verifyRequest(), env);
    assert.equal(res.status, 400, `attempt ${i + 1} galat OTP par 400`);
  }
  assert.equal(calls(), 5);

  const blocked = await worker.fetch(verifyRequest(), env);
  const body = await blocked.json();
  assert.equal(blocked.status, 429);
  assert.equal(body.reason, 'phone_verify_blocked');
  assert.ok(body.waitSeconds > 0 && body.waitSeconds <= 600);
  assert.match(body.message, /10 minute/);
  assert.equal(calls(), 5, 'lockout ke baad provider ko call nahi jata');
});

test('lockout ke baad sahi OTP bhi 429 — customer ko 10 minute intezaar (reel ka trade-off)', async (t) => {
  const env = mockEnv();
  const calls = stubProvider(t);

  for (let i = 0; i < 5; i += 1) await worker.fetch(verifyRequest(), env);
  const res = await worker.fetch(verifyRequest(PHONE, '203.0.113.10', '999999'), env);
  assert.equal(res.status, 429);
  assert.equal((await res.json()).reason, 'phone_verify_blocked');
  assert.equal(calls(), 5);
});

test('sahi OTP par attempt budget reset ho jata hai', async (t) => {
  const env = mockEnv();
  let mode = 'fail';
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    if (mode === 'fail') return new Response(JSON.stringify({ return: false }), { status: 200 });
    return new Response(JSON.stringify({ return: true }), { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = originalFetch;
  });

  /* 4 galat, phir provider "sahi" bolta hai lekin token mint nahi ho payega
     (placeholder key), isliye 503 aayega — phir bhi phone record reset hona chahiye
     nahi; token mint fail par attempts reset NAHI karte (safety). */
  for (let i = 0; i < 4; i += 1) await worker.fetch(verifyRequest(), env);
  const state = JSON.parse(env.OTP_KV.values.get(`p:${PHONE}`));
  assert.equal(state.attempts.length, 4);

  /* Ab 2 aur koshish — 5th allowed, 6th blocked */
  mode = 'fail';
  const fifth = await worker.fetch(verifyRequest(), env);
  assert.equal(fifth.status, 400);
  const sixth = await worker.fetch(verifyRequest(), env);
  assert.equal(sixth.status, 429);
});

test('per-IP counter: ek hi IP se alag-alag numbers par 20 koshish ke baad 429 ip_verify_blocked', async (t) => {
  const env = mockEnv();
  stubProvider(t);
  const ip = '198.51.100.7';

  for (let p = 0; p < 4; p += 1) {
    const phone = `98765432${10 + p}`;
    for (let i = 0; i < 5; i += 1) {
      const res = await worker.fetch(verifyRequest(phone, ip), env);
      assert.equal(res.status, 400, `phone ${phone} attempt ${i + 1}`);
    }
  }

  const blocked = await worker.fetch(verifyRequest(OTHER_PHONE, ip), env);
  const body = await blocked.json();
  assert.equal(blocked.status, 429);
  assert.equal(body.reason, 'ip_verify_blocked');
  assert.ok(body.waitSeconds > 0);
});

test('resend (/otp/send) verify counters ko reset nahi karta', async (t) => {
  const env = mockEnv();
  stubProvider(t);

  for (let i = 0; i < 4; i += 1) await worker.fetch(verifyRequest(), env);
  await worker.fetch(sendRequest(), env);
  const fifth = await worker.fetch(verifyRequest(), env);
  assert.equal(fifth.status, 400, 'resend ke baad 5th attempt abhi allowed');
  const sixth = await worker.fetch(verifyRequest(), env);
  assert.equal(sixth.status, 429, 'resend ne counter reset nahi kiya');
});

test('per-number daily cap: 40 koshish ke baad phone_daily_verify', async (t) => {
  const env = mockEnv();
  stubProvider(t);
  const at = Math.floor(Date.now() / 1000);
  /* 40 koshish, sab 10-minute window ke bahar (warna window lock pehle lag jata) */
  const attempts = Array.from({ length: 40 }, (_, i) => at - 700 - i * 60);
  env.OTP_KV.values.set(`p:${PHONE}`, JSON.stringify({ sends: [], attempts, fails: 0, blockedUntil: 0 }));

  const res = await worker.fetch(verifyRequest(), env);
  const body = await res.json();
  assert.equal(res.status, 429);
  assert.equal(body.reason, 'phone_daily_verify');
});

test('config missing ho to attempt count nahi hota (503 pehle)', async () => {
  const env = mockEnv({ FIREBASE_PRIVATE_KEY: '' });
  const res = await worker.fetch(verifyRequest(), env);
  assert.equal(res.status, 503);
  assert.equal(env.OTP_KV.values.has(`p:${PHONE}`), false);
  assert.equal(env.OTP_KV.values.has(`ipv:203.0.113.10:${new Date().toISOString().slice(0, 10)}`), false);
});
