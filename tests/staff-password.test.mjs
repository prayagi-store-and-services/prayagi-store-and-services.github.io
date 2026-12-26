import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/prayagi-otp/src/index.js';
import allowlist from '../data/staff-allowlist.json' with { type: 'json' };

const ORIGIN = 'https://prayagi-store-and-services.github.io';
const PHONE = allowlist.staff[0].phone;
const STRANGER = '9876500009';
const PW = 'shopPass123';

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
    PBKDF2_ITERATIONS: '10000', // tests me tez; production default 600000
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

function withOtpMarker(e, phone = PHONE) {
  e.OTP_KV.values.set(`staff_otp:${phone}`, JSON.stringify({ at: Math.floor(Date.now() / 1000), ip: '203.0.x.x' }));
}

test('password state: allowlisted par set:false, ajnabi par 403', async () => {
  const e = env();
  const ok = await worker.fetch(post('/staff/password/state', { phone: PHONE }), e);
  assert.equal(ok.status, 200);
  assert.equal((await ok.json()).set, false);

  const bad = await worker.fetch(post('/staff/password/state', { phone: STRANGER }), e);
  assert.equal(bad.status, 403);
});

test('password set bina OTP marker ke nahi hota', async () => {
  const e = env();
  const res = await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);
  assert.equal(res.status, 403);
  assert.equal((await res.json()).reason, 'otp_required');
  assert.equal(e.OTP_KV.values.has(`staff_auth:${PHONE}`), false);
});

test('OTP ke baad set hota hai, dobara set 409, aur record me plaintext nahi', async () => {
  const e = env();
  withOtpMarker(e);
  const res = await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);
  assert.equal(res.status, 200);

  const stored = e.OTP_KV.values.get(`staff_auth:${PHONE}`);
  assert.ok(stored && !stored.includes(PW), 'plaintext password store me nahi hona chahiye');
  const parsed = JSON.parse(stored);
  assert.equal(typeof parsed.hash, 'string');
  assert.equal(typeof parsed.salt, 'string');
  assert.equal(parsed.iterations, 10000);

  withOtpMarker(e);
  const again = await worker.fetch(post('/staff/password/set', { phone: PHONE, password: 'anotherPass1' }), e);
  assert.equal(again.status, 409);
});

test('chhota ya lamba password reject hota hai', async () => {
  const e = env();
  withOtpMarker(e);
  const short = await worker.fetch(post('/staff/password/set', { phone: PHONE, password: 'short' }), e);
  assert.equal(short.status, 400);
  assert.equal((await short.json()).reason, 'password_too_short');

  const long = await worker.fetch(post('/staff/password/set', { phone: PHONE, password: 'x'.repeat(31) }), e);
  assert.equal(long.status, 400);
  assert.equal((await long.json()).reason, 'password_too_long');
});

test('verify: sahi password ok, galat password 401, 5 galat par 429 block', async () => {
  const e = env();
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);

  const good = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: PW }), e);
  assert.equal(good.status, 200);
  assert.equal((await good.json()).next, 'otp');

  for (let i = 0; i < 4; i += 1) {
    const bad = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: 'wrongPass1' }), e);
    assert.equal(bad.status, 401);
  }
  const fifth = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: 'wrongPass1' }), e);
  const fifthBody = await fifth.json();
  assert.equal(fifth.status, 401);
  assert.equal(fifthBody.reason, 'password_blocked');

  const blocked = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: PW }), e);
  assert.equal(blocked.status, 429);
  assert.equal((await blocked.json()).reason, 'password_blocked');
});

test('change: purana password galat ho to nahi, sahi + OTP marker ke baad haan', async () => {
  const e = env();
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);

  const wrongOld = await worker.fetch(
    post('/staff/password/change', { phone: PHONE, oldPassword: 'nopeNope1', newPassword: 'newPass456' }),
    e
  );
  assert.equal(wrongOld.status, 401);

  const noOtp = await worker.fetch(
    post('/staff/password/change', { phone: PHONE, oldPassword: PW, newPassword: 'newPass456' }),
    e
  );
  assert.equal(noOtp.status, 403);
  assert.equal((await noOtp.json()).reason, 'otp_required');

  withOtpMarker(e);
  const ok = await worker.fetch(
    post('/staff/password/change', { phone: PHONE, oldPassword: PW, newPassword: 'newPass456' }),
    e
  );
  assert.equal(ok.status, 200);

  const oldFails = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: PW }), e);
  assert.equal(oldFails.status, 401);
  const newWorks = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: 'newPass456' }), e);
  assert.equal(newWorks.status, 200);
});

test('reset: OTP ke bina nahi, OTP ke baad purana password chhod kar naya set', async () => {
  const e = env();
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);

  const noOtp = await worker.fetch(post('/staff/password/reset', { phone: PHONE, newPassword: 'resetPass9' }), e);
  assert.equal(noOtp.status, 403);

  withOtpMarker(e);
  const ok = await worker.fetch(post('/staff/password/reset', { phone: PHONE, newPassword: 'resetPass9' }), e);
  assert.equal(ok.status, 200);

  const newWorks = await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: 'resetPass9' }), e);
  assert.equal(newWorks.status, 200);
});

test('password kabhi log me nahi jata', async (t) => {
  const lines = [];
  const originalLog = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  t.after(() => {
    console.log = originalLog;
  });

  const e = env();
  withOtpMarker(e);
  await worker.fetch(post('/staff/password/set', { phone: PHONE, password: PW }), e);
  await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: PW }), e);
  await worker.fetch(post('/staff/password/verify', { phone: PHONE, password: 'wrongPass1' }), e);

  const joined = lines.join('\n');
  assert.ok(lines.length > 0, 'logs likhe gaye');
  assert.equal(joined.includes(PW), false);
  assert.equal(joined.includes('wrongPass1'), false);
});
