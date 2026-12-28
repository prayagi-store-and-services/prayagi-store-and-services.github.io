/* Staff login me number server se aata hai (worker /staff/list -> Firestore).
   Client sirf staffId bhejta hai; phone bhejna zaroori nahi.
   Ye test dekhta hai ki client ka request body wahi hai jo worker samajhta hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { requestOtpGuarded, verifyOtpGuarded } from '../firebase/otp-guard.js';

const CONFIG = {
  endpointUrl: 'https://worker.example',
  sendPath: '/otp/send',
  verifyPath: '/otp/verify',
  allowedPurposes: ['login', 'token', 'appointment'],
  requestTimeoutMs: 1000,
  defaultCooldownSeconds: 60,
};

function stub(payload, status = 200) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: status < 400, status, json: async () => payload };
  };
  return { fetchImpl, calls };
}

const STAFF_ID = 's_d9b29a106d99';

test('login OTP: staffId se bhejta hai, phone body me nahi jata', async () => {
  const { fetchImpl, calls } = stub({ status: 'allowed', waitSeconds: 60, requestId: 'req1' });
  const out = await requestOtpGuarded({ staffId: STAFF_ID, purpose: 'login', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'allowed');
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].body, { purpose: 'login', staffId: STAFF_ID });
  assert.equal('phone' in calls[0].body, false);
});

test('login OTP: phone bhi diya ho to bhi body me sirf staffId jata hai', async () => {
  const { fetchImpl, calls } = stub({ status: 'allowed', waitSeconds: 60 });
  await requestOtpGuarded({ phone: '9336557781', staffId: STAFF_ID, purpose: 'login', config: CONFIG, fetchImpl });
  assert.deepEqual(calls[0].body, { purpose: 'login', staffId: STAFF_ID });
});

test('login OTP: na phone na staffId -> blocked, koi network call nahi', async () => {
  const { fetchImpl, calls } = stub({ status: 'allowed' });
  const out = await requestOtpGuarded({ purpose: 'login', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'blocked');
  assert.equal(out.reason, 'invalid_input');
  assert.equal(calls.length, 0);
});

test('login OTP: galat shape ka staffId phone ke bina nahi chalta', async () => {
  const { fetchImpl, calls } = stub({ status: 'allowed' });
  const out = await requestOtpGuarded({ staffId: 'abc', purpose: 'login', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'blocked');
  assert.equal(calls.length, 0);
});

test('customer OTP (token) staffId ke bina waisa hi chalta hai', async () => {
  const { fetchImpl, calls } = stub({ status: 'allowed', waitSeconds: 60 });
  const out = await requestOtpGuarded({ phone: '9235939809', purpose: 'token', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'allowed');
  assert.deepEqual(calls[0].body, { phone: '9235939809', purpose: 'token' });
});

test('verify: staffId se verify, phone body me nahi jata', async () => {
  const { fetchImpl, calls } = stub({ status: 'verified', customToken: 'tok' });
  const out = await verifyOtpGuarded({ staffId: STAFF_ID, purpose: 'login', otp: '123456', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'verified');
  assert.equal(out.customToken, 'tok');
  assert.deepEqual(calls[0].body, { purpose: 'login', staffId: STAFF_ID, otp: '123456' });
});

test('verify: purana phone path abhi bhi chalta hai (backward compatible)', async () => {
  const { fetchImpl, calls } = stub({ status: 'verified', customToken: 'tok' });
  await verifyOtpGuarded({ phone: '9336557781', purpose: 'login', otp: '123456', config: CONFIG, fetchImpl });
  assert.deepEqual(calls[0].body, { phone: '9336557781', purpose: 'login', otp: '123456' });
});

test('verify: na phone na staffId -> blocked', async () => {
  const { fetchImpl, calls } = stub({ status: 'verified' });
  const out = await verifyOtpGuarded({ purpose: 'login', otp: '123456', config: CONFIG, fetchImpl });
  assert.equal(out.status, 'blocked');
  assert.equal(out.reason, 'invalid_input');
  assert.equal(calls.length, 0);
});
