import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/prayagi-otp/src/index.js';
import allowlist from '../data/staff-allowlist.json' with { type: 'json' };

const ORIGIN = 'https://prayagi-store-and-services.github.io';
const STAFF_PHONE = allowlist.staff[0].phone;
const STRANGER = '9876500001';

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
    FAST2SMS_OTP_ID: '1234',
    ...extra
  };
}

function post(path, body, ip = '203.0.113.10') {
  return new Request('https://worker.test' + path, {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': ip },
    body: JSON.stringify(body)
  });
}

function stubProvider(t) {
  const original = globalThis.fetch;
  let calls = 0;
  globalThis.fetch = async () => {
    calls += 1;
    return new Response(JSON.stringify({ return: true, request_id: 'req-1' }), { status: 200 });
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  return () => calls;
}

/* Q204 (30 Dec 2026): naam public file se hata diya — naam sirf Firestore
   `staff_allowlist` me hai. Fallback (Firestore na mile) me phone + role chalta hai. */
test('staff allowlist file se aati hai, dono numbers admin, par naam public me nahi', () => {
  assert.ok(allowlist.staff.length >= 2);
  assert.equal(allowlist.staff[0].phone, '9235939809');
  assert.equal(allowlist.staff[1].phone, '9336557781');
  for (const s of allowlist.staff) {
    assert.match(s.phone, /^[6-9][0-9]{9}$/);
    assert.ok(['admin', 'staff'].includes(s.role));
    assert.ok(!('name' in s), 'naam public allowlist me nahi hona chahiye');
    assert.ok(!('email' in s), 'email public allowlist me nahi hona chahiye');
  }
});

test('/staff/check allowlisted number par naam + role + masked number deta hai', async () => {
  const res = await worker.fetch(post('/staff/check', { phone: STAFF_PHONE }), env());
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.equal(body.role, 'admin');
  /* Test env me Firestore nahi hota, isliye naam khaali aata hai; naam Firestore
     se aata hai. Yahan sirf itna pin karte hain ki naam public file se leak na ho. */
  assert.equal(typeof body.name, 'string');
  assert.equal(body.name, '');
  assert.equal(body.phone, `${STAFF_PHONE.slice(0, 2)}XXXXXX${STAFF_PHONE.slice(-2)}`);
});

test('/staff/check ajnabi number par 403 not_staff — koi naam leak nahi', async () => {
  const res = await worker.fetch(post('/staff/check', { phone: STRANGER }), env());
  assert.equal(res.status, 403);
  const body = await res.json();
  assert.equal(body.reason, 'not_staff');
  assert.equal(body.name, undefined);
});

test('staff login OTP ajnabi number par nahi jata (provider call zero)', async (t) => {
  const calls = stubProvider(t);
  const res = await worker.fetch(post('/otp/send', { phone: STRANGER, purpose: 'login' }), env());
  assert.equal(res.status, 403);
  assert.equal((await res.json()).reason, 'not_staff');
  assert.equal(calls(), 0);
});

test('staff login OTP allowlisted number par jata hai', async (t) => {
  const calls = stubProvider(t);
  const res = await worker.fetch(post('/otp/send', { phone: STAFF_PHONE, purpose: 'login' }), env());
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'allowed');
  assert.equal(calls(), 1);
});

test('customer token OTP par staff allowlist lagu nahi hoti (purana flow safe)', async (t) => {
  const calls = stubProvider(t);
  const res = await worker.fetch(post('/otp/send', { phone: STRANGER, purpose: 'token' }), env());
  assert.equal(res.status, 200);
  assert.equal((await res.json()).status, 'allowed');
  assert.equal(calls(), 1);
});

test('staff login: number par 3 OTP / 10 min ke baad block', async (t) => {
  stubProvider(t);
  const e = env();
  const at = Math.floor(Date.now() / 1000);
  e.OTP_KV.values.set(`p:${STAFF_PHONE}`, JSON.stringify({ sends: [at - 90, at - 120, at - 150], fails: 0, blockedUntil: 0 }));
  const res = await worker.fetch(post('/otp/send', { phone: STAFF_PHONE, purpose: 'login' }), e);
  assert.equal(res.status, 429);
  const body = await res.json();
  assert.equal(body.reason, 'phone_window');
  assert.ok(body.waitSeconds > 0 && body.waitSeconds <= 600);
});

test('staff login: ek IP se 10 OTP / hour ke baad block', async (t) => {
  stubProvider(t);
  const e = env();
  const at = Math.floor(Date.now() / 1000);
  const ip = '198.51.100.9';
  const day = new Date().toISOString().slice(0, 10);
  const sends = Array.from({ length: 10 }, (_, i) => at - 60 * (i + 1));
  e.OTP_KV.values.set(`ip:${ip}:${day}`, JSON.stringify({ sends }));
  const res = await worker.fetch(post('/otp/send', { phone: STAFF_PHONE, purpose: 'login' }, ip), e);
  assert.equal(res.status, 429);
  assert.equal((await res.json()).reason, 'ip_window');
});
