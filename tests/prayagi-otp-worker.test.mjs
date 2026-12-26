import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../workers/prayagi-otp/src/index.js';

const ORIGIN = 'https://prayagi-store-and-services.github.io';

function makeKv() {
  const values = new Map();
  return {
    async get(key, options = {}) {
      const value = values.get(key);
      if (value === undefined) return null;
      return options.type === 'json' ? JSON.parse(value) : value;
    },
    async put(key, value) {
      values.set(key, String(value));
    },
  };
}

function verifyRequest() {
  return new Request('https://worker.test/otp/verify', {
    method: 'POST',
    headers: { Origin: ORIGIN, 'Content-Type': 'application/json', 'CF-Connecting-IP': '203.0.113.10' },
    body: JSON.stringify({ phone: '9876543210', purpose: 'token', otp: '123456' }),
  });
}

function mockEnv(extra = {}) {
  return {
    OTP_KV: makeKv(),
    ALLOWED_ORIGIN: ORIGIN,
    FAST2SMS_KEY: 'test-only-placeholder',
    ...extra,
  };
}

test('OTP verification does not consume/accept OTP when Firebase token signing is not configured', async () => {
  const env = mockEnv();
  let upstreamCalls = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    upstreamCalls += 1;
    return new Response(JSON.stringify({ return: true }), { status: 200 });
  };
  let response;
  try {
    response = await worker.fetch(verifyRequest(), env);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { status: 'blocked', reason: 'auth_not_configured', waitSeconds: 0 });
  assert.equal(upstreamCalls, 0);
});

test('valid OTP returns a signed Firebase custom token carrying the verified phone claims', async () => {
  const keyPair = await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify']
  );
  const der = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  const base64 = Buffer.from(der).toString('base64').match(/.{1,64}/g).join('\n');
  const env = mockEnv({
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@netra-ai-jan.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: `-----BEGIN PRIVATE KEY-----\n${base64}\n-----END PRIVATE KEY-----`,
  });
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify({ return: true }), { status: 200 });
  let response;
  try {
    response = await worker.fetch(verifyRequest(), env);
  } finally {
    globalThis.fetch = originalFetch;
  }
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.status, 'verified');
  assert.equal(typeof body.customToken, 'string');

  const [headerPart, payloadPart, signaturePart] = body.customToken.split('.');
  const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8'));
  assert.equal(payload.iss, env.FIREBASE_CLIENT_EMAIL);
  assert.equal(payload.aud, 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit');
  assert.equal(payload.claims.otpVerified, true);
  assert.equal(payload.claims.verifiedMobile, '9876543210');
  assert.equal(payload.claims.otpPurpose, 'token');
  assert.match(payload.uid, /^otp_[0-9a-f]{24}$/);
  const valid = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5', keyPair.publicKey, Buffer.from(signaturePart, 'base64url'),
    new TextEncoder().encode(`${headerPart}.${payloadPart}`)
  );
  assert.equal(valid, true);
});
