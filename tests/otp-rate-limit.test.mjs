import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  handleRequest,
  OTP_RATE_LIMITS,
  resetOtpStateForTest,
  resetWorkerRateLimitsForTest,
} from '../workers/whatsapp-notify/worker.js';
import { maskIp, maskPhone } from '../workers/whatsapp-notify/otp.js';
import {
  OTP_CONFIG,
  OTP_GLOBAL_CAP_MESSAGE_HI,
} from '../firebase/otp-config.js';
import {
  attachOtpButtonGuard,
  formatOtpReasonHi,
  requestOtpGuarded,
  verifyOtpGuarded,
} from '../firebase/otp-guard.js';

const ORIGIN = 'https://prayagi-store-and-services.github.io';

function makeMockEnv(extra = {}) {
  return {
    ALLOWED_ORIGINS: ORIGIN,
    FAST2SMS_API_KEY: 'test-only-placeholder-key',
    FAST2SMS_OTP_MESSAGE_ID: '1234',
    FAST2SMS_PHONE_NUMBER_ID: '555000111222',
    FAST2SMS_OTP_MODE: 'whatsapp',
    OTP_PEPPER: 'test-only-pepper-value',
    ...extra,
  };
}

function makeOtpPost(path, body, { origin = ORIGIN, ip = '203.0.113.10', method = 'POST' } = {}) {
  return new Request(`https://worker.test${path}`, {
    method,
    headers: {
      ...(origin ? { Origin: origin } : {}),
      'Content-Type': 'application/json',
      'CF-Connecting-IP': ip,
    },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}

function makeMemoryKv() {
  const map = new Map();
  return {
    map,
    async get(key) {
      return map.has(key) ? map.get(key) : null;
    },
    async put(key, val) {
      map.set(key, String(val));
    },
    async delete(key) {
      map.delete(key);
    },
  };
}

test('single central OTP_RATE_LIMITS config matches required thresholds and holds zero secrets', () => {
  assert.equal(OTP_RATE_LIMITS.phoneCooldownSec, 60);
  assert.equal(OTP_RATE_LIMITS.phoneWindowMax, 3);
  assert.equal(OTP_RATE_LIMITS.phoneWindowSec, 900);
  assert.equal(OTP_RATE_LIMITS.phoneDailyMax, 5);
  assert.equal(OTP_RATE_LIMITS.phoneDailySec, 86400);
  assert.equal(OTP_RATE_LIMITS.maxVerifyAttempts, 5);
  assert.equal(OTP_RATE_LIMITS.verifyBlockSec, 1800);
  assert.equal(OTP_RATE_LIMITS.ipWindowMax, 5);
  assert.equal(OTP_RATE_LIMITS.ipWindowSec, 600);
  assert.equal(OTP_RATE_LIMITS.ipDailyMax, 20);
  assert.equal(OTP_RATE_LIMITS.ipDailySec, 86400);
  assert.equal(OTP_RATE_LIMITS.globalDailyMax, 200);
  assert.equal(OTP_RATE_LIMITS.globalDailySec, 86400);

  assert.equal(OTP_CONFIG.endpointUrl, 'https://prayagi-otp.deepak-kushwaha5276.workers.dev');
  assert.equal(
    OTP_GLOBAL_CAP_MESSAGE_HI,
    'Aaj OTP ki seema puri ho gayi hai, kal dobara koshish karein ya counter par aayein.'
  );

  for (const file of ['workers/whatsapp-notify/otp.js', 'firebase/otp-config.js', 'firebase/otp-guard.js']) {
    const src = fs.readFileSync(file, 'utf8');
    assert.equal(/api[_-]?key\s*[:=]\s*['"][^'"]+['"]/i.test(src), false, `secret found in ${file}`);
  }
});

test('OTP endpoint enforces Origin, POST-only, body size, strict field allowlist, Indian mobile, and purpose', async () => {
  resetOtpStateForTest();
  const env = makeMockEnv();
  const logs = [];
  const logFn = (e) => logs.push(e);

  // Missing / wrong origin -> 403
  const rNoOrigin = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }, { origin: '' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rNoOrigin.status, 403);
  const rBadOrigin = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }, { origin: 'https://evil.example' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rBadOrigin.status, 403);

  // GET -> 405
  const rGet = await handleRequest(makeOtpPost('/otp/send', {}, { method: 'GET' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rGet.status, 405);

  // Extra unexpected field -> 400
  const rExtra = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login', extra: 'x' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rExtra.status, 400);

  // Invalid phone (starts with 5) -> 400
  const rBadPhone = await handleRequest(makeOtpPost('/otp/send', { phone: '5876543210', purpose: 'login' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rBadPhone.status, 400);

  // Invalid purpose -> 400
  const rBadPurpose = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'admin' }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(rBadPurpose.status, 400);

  // Oversized body (>2KB) -> 413
  const big = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login', pad: 'a'.repeat(2500) }), env, async () => new Response(), () => 1_000_000, logFn);
  assert.equal(big.status, 413);
});

test('phone limits enforce exact order: 60s cooldown -> 3/15m window -> 5/24h daily, and never leak OTP or raw phone', async () => {
  resetOtpStateForTest();
  const env = makeMockEnv();
  const logs = [];
  const capturedOtps = [];
  let now = 10_000_000;
  const fetchMock = async (url) => {
    capturedOtps.push(new URL(url).searchParams.get('variables_values'));
    return new Response(JSON.stringify({ return: true, request_id: 'f2s_1' }), { status: 200 });
  };

  // 1st OTP allowed
  const r1 = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(r1.status, 200);
  const b1 = await r1.json();
  assert.deepEqual(Object.keys(b1).sort(), ['requestId', 'status', 'waitSeconds']);
  assert.equal(b1.status, 'allowed');
  assert.equal(b1.waitSeconds, 60);
  assert.equal(JSON.stringify(b1).includes(capturedOtps[0]), false);
  assert.equal(JSON.stringify(b1).includes('9876543210'), false);

  // 20s later -> phone_cooldown (40s left)
  now += 20_000;
  const rCool = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(rCool.status, 429);
  const bCool = await rCool.json();
  assert.equal(bCool.reason, 'phone_cooldown');
  assert.equal(bCool.waitSeconds, 40);
  assert.equal(capturedOtps.length, 1);

  // 2nd & 3rd allowed (after 61s each)
  now += 41_000;
  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'token' }), env, fetchMock, () => now, (e) => logs.push(e))).status, 200);
  now += 61_000;
  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'appointment' }), env, fetchMock, () => now, (e) => logs.push(e))).status, 200);

  // 4th after 61s -> blocked by phone_window (3 in 15 min)
  now += 61_000;
  const rWin = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(rWin.status, 429);
  const bWin = await rWin.json();
  assert.equal(bWin.reason, 'phone_window');
  assert.ok(bWin.waitSeconds > 600);

  // Jump past 15m -> 4th & 5th allowed (use different IP to isolate phone daily limit)
  now += 16 * 60_000;
  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }, { ip: '203.0.113.11' }), env, fetchMock, () => now, (e) => logs.push(e))).status, 200);
  now += 61_000;
  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }, { ip: '203.0.113.11' }), env, fetchMock, () => now, (e) => logs.push(e))).status, 200);

  // Jump past 15m again -> 6th in 24h blocked by phone_daily
  now += 16 * 60_000;
  const rDaily = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543210', purpose: 'login' }, { ip: '203.0.113.12' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(rDaily.status, 429);
  assert.equal((await rDaily.json()).reason, 'phone_daily');

  // Verify masking in every single log entry (zero raw phone, zero raw IP, zero OTP)
  assert.equal(maskPhone('9876543210'), '98******10');
  assert.equal(maskIp('203.0.113.10'), '203.0.113.x');
  assert.equal(maskIp('2001:db8:85a3::8a2e:370:7334'), '2001:db8::x');
  const serializedLogs = JSON.stringify(logs);
  assert.equal(serializedLogs.includes('9876543210'), false);
  assert.equal(serializedLogs.includes('203.0.113.10'), false);
  for (const code of capturedOtps) {
    assert.equal(serializedLogs.includes(code), false);
  }
});

test('IP limits (5/10m, 20/24h) and global wallet cap (200/24h with exact count alert to shop)', async () => {
  resetOtpStateForTest();
  const env = makeMockEnv();
  const logs = [];
  const webhookCalls = [];
  let now = 50_000_000;
  const fetchMock = async (url, opts) => {
    if (String(url).startsWith('https://shop-alert.example/')) {
      webhookCalls.push(JSON.parse(opts.body));
      return new Response('ok', { status: 200 });
    }
    return new Response(JSON.stringify({ return: true }), { status: 200 });
  };

  // IP window: 5 unique phones from same IP allowed, 6th blocked by ip_window
  for (let i = 0; i < 5; i++) {
    const phone = `98000000${String(10 + i)}`;
    const r = await handleRequest(makeOtpPost('/otp/send', { phone, purpose: 'token' }, { ip: '198.51.100.7' }), env, fetchMock, () => now, (e) => logs.push(e));
    assert.equal(r.status, 200);
  }
  const ipWinBlk = await handleRequest(makeOtpPost('/otp/send', { phone: '9800000099', purpose: 'token' }, { ip: '198.51.100.7' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(ipWinBlk.status, 429);
  assert.equal((await ipWinBlk.json()).reason, 'ip_window');

  // IP daily: 4 windows * 5 = 20 total allowed across 10m steps; 21st blocked by ip_daily
  for (let w = 1; w < 4; w++) {
    now += 11 * 60_000;
    for (let i = 0; i < 5; i++) {
      const phone = `98${w}00000${String(10 + i)}`;
      assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone, purpose: 'login' }, { ip: '198.51.100.7' }), env, fetchMock, () => now, (e) => logs.push(e))).status, 200);
    }
  }
  now += 11 * 60_000;
  const ipDayBlk = await handleRequest(makeOtpPost('/otp/send', { phone: '9899999999', purpose: 'login' }, { ip: '198.51.100.7' }), env, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(ipDayBlk.status, 429);
  assert.equal((await ipDayBlk.json()).reason, 'ip_daily');

  // Global cap: test with KV and 200 cap alert webhook (180 remaining from 20 above)
  resetOtpStateForTest();
  const kv = makeMemoryKv();
  const alertEnv = makeMockEnv({ OTP_KV: kv, ALERT_WEBHOOK_URL: 'https://shop-alert.example/cap' });
  logs.length = 0;
  now = 90_000_000;

  for (let i = 0; i < 200; i++) {
    const phone = String(9000000000 + i);
    const ip = `192.0.2.${(i % 200) + 1}`;
    const r = await handleRequest(makeOtpPost('/otp/send', { phone, purpose: 'appointment' }, { ip }), alertEnv, fetchMock, () => now, (e) => logs.push(e));
    assert.equal(r.status, 200, `failed at ${i}`);
  }

  // 201st request -> blocked by global_cap, shop alerted ONCE with exact count 200
  const capRes = await handleRequest(makeOtpPost('/otp/send', { phone: '9999999991', purpose: 'login' }, { ip: '203.0.113.200' }), alertEnv, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(capRes.status, 429);
  const capBody = await capRes.json();
  assert.equal(capBody.reason, 'global_cap');
  assert.equal('globalCount24h' in capBody, false); // never exposed to browser!
  assert.equal(webhookCalls.length, 1);
  assert.equal(webhookCalls[0].count, 200);
  assert.equal(webhookCalls[0].cap, 200);

  // 202nd request -> still blocked, alert NOT spammed twice
  const capRes2 = await handleRequest(makeOtpPost('/otp/send', { phone: '9999999992', purpose: 'login' }, { ip: '203.0.113.201' }), alertEnv, fetchMock, () => now, (e) => logs.push(e));
  assert.equal(capRes2.status, 429);
  assert.equal(webhookCalls.length, 1);
});

test('5 wrong verification attempts burn OTP and block phone for 30 minutes; valid single-use OTP succeeds', async () => {
  resetOtpStateForTest();
  const env = makeMockEnv();
  let lastOtp = '';
  let now = 20_000_000;
  const fetchMock = async (url) => {
    lastOtp = new URL(url).searchParams.get('variables_values');
    return new Response(JSON.stringify({ return: true }), { status: 200 });
  };

  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543222', purpose: 'login' }), env, fetchMock, () => now)).status, 200);
  const wrongOtp = lastOtp === '000000' ? '111111' : '000000';

  for (let i = 0; i < 4; i++) {
    const r = await handleRequest(makeOtpPost('/otp/verify', { phone: '9876543222', purpose: 'login', otp: wrongOtp }), env, fetchMock, () => now);
    assert.equal(r.status, 400);
    assert.equal((await r.json()).reason, 'invalid_otp');
  }

  // 5th wrong attempt -> 30-min block
  const blk = await handleRequest(makeOtpPost('/otp/verify', { phone: '9876543222', purpose: 'login', otp: wrongOtp }), env, fetchMock, () => now);
  assert.equal(blk.status, 429);
  const blkBody = await blk.json();
  assert.equal(blkBody.reason, 'phone_verify_blocked');
  assert.equal(blkBody.waitSeconds, 1800);

  // Even sending a new OTP is blocked during the 30-min lockout
  now += 120_000;
  const sendBlocked = await handleRequest(makeOtpPost('/otp/send', { phone: '9876543222', purpose: 'login' }, { ip: '203.0.113.55' }), env, fetchMock, () => now);
  assert.equal(sendBlocked.status, 429);
  assert.equal((await sendBlocked.json()).reason, 'phone_verify_blocked');

  // After 30 minutes -> send works and single-use verification succeeds once
  now += 29 * 60_000;
  assert.equal((await handleRequest(makeOtpPost('/otp/send', { phone: '9876543222', purpose: 'login' }, { ip: '203.0.113.56' }), env, fetchMock, () => now)).status, 200);
  const okV = await handleRequest(makeOtpPost('/otp/verify', { phone: '9876543222', purpose: 'login', otp: lastOtp }), env, fetchMock, () => now);
  assert.equal(okV.status, 200);
  assert.equal((await okV.json()).status, 'verified');

  // Replaying same OTP fails
  const replay = await handleRequest(makeOtpPost('/otp/verify', { phone: '9876543222', purpose: 'login', otp: lastOtp }), env, fetchMock, () => now);
  assert.equal(replay.status, 400);
});

test('client otp-guard shows exact Hindi messages, disables button with countdown, and hides raw errors', async () => {
  assert.equal(formatOtpReasonHi('global_cap', 3600), OTP_GLOBAL_CAP_MESSAGE_HI);
  assert.match(formatOtpReasonHi('phone_cooldown', 45), /45 second/);
  assert.match(formatOtpReasonHi('phone_verify_blocked', 1800), /30 minute/);

  const cfg = { ...OTP_CONFIG, endpointUrl: 'https://mock.workers.dev' };
  const okRes = await requestOtpGuarded({
    phone: '9876543210',
    purpose: 'token',
    config: cfg,
    fetchImpl: async () => new Response(JSON.stringify({ status: 'allowed', waitSeconds: 60, requestId: 'otp_abc' }), { status: 200 }),
  });
  assert.equal(okRes.status, 'allowed');
  assert.equal(okRes.waitSeconds, 60);

  const capRes = await requestOtpGuarded({
    phone: '9876543210',
    purpose: 'appointment',
    config: cfg,
    fetchImpl: async () => new Response(JSON.stringify({ status: 'blocked', reason: 'global_cap', waitSeconds: 4000, requestId: 'otp_cap' }), { status: 429 }),
  });
  assert.equal(capRes.message, OTP_GLOBAL_CAP_MESSAGE_HI);

  // Network crash -> plain Hindi fallback, no stack trace
  const errRes = await verifyOtpGuarded({
    phone: '9876543210',
    purpose: 'login',
    otp: '123456',
    config: cfg,
    fetchImpl: async () => { throw new Error('ECONNREFUSED secret internal host'); },
  });
  assert.equal(errRes.status, 'blocked');
  assert.equal(/ECONNREFUSED|secret/.test(errRes.message), false);

  // Button countdown controller
  const btn = { disabled: false, textContent: 'OTP bhejein' };
  const statusEl = { textContent: '', setAttribute() {} };
  let tick = null;
  const guard = attachOtpButtonGuard({
    buttonEl: btn,
    statusEl,
    setIntervalImpl: (fn) => { tick = fn; return 1; },
    clearIntervalImpl: () => { tick = null; },
  });
  guard.applyResult({ status: 'blocked', reason: 'phone_cooldown', waitSeconds: 2, message: 'Kripya 2 second baad OTP dobara bhejein.' });
  assert.equal(btn.disabled, true);
  assert.equal(btn.textContent, '2s baad dobara bhejein');
  tick();
  assert.equal(btn.textContent, '1s baad dobara bhejein');
  tick();
  assert.equal(btn.disabled, false);
  assert.equal(btn.textContent, 'OTP bhejein');
  guard.destroy();
  resetWorkerRateLimitsForTest();
});

test('Worker /otp/verify mints RS256 Firebase Custom Auth JWT with otpVerified and verifiedMobile claims', async () => {
  resetOtpStateForTest();
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', keyPair.privateKey);
  const b64 = Buffer.from(pkcs8).toString('base64').match(/.{1,64}/g).join('\n');
  const pem = `-----BEGIN PRIVATE KEY-----\n${b64}\n-----END PRIVATE KEY-----`;

  const env = makeMockEnv({
    FIREBASE_CLIENT_EMAIL: 'firebase-adminsdk@netra-ai-jan.iam.gserviceaccount.com',
    FIREBASE_PRIVATE_KEY: pem,
  });

  let sentOtp = '';
  const fetchMock = async (url) => {
    sentOtp = new URL(url).searchParams.get('variables_values');
    return new Response(JSON.stringify({ return: true }), { status: 200 });
  };
  let now = 5_000_000;
  const sRes = await handleRequest(
    makeOtpPost('/otp/send', { phone: '9876543219', purpose: 'token' }),
    env,
    fetchMock,
    () => now
  );
  assert.equal(sRes.status, 200);

  const vRes = await handleRequest(
    makeOtpPost('/otp/verify', { phone: '9876543219', purpose: 'token', otp: sentOtp }),
    env,
    fetchMock,
    () => now
  );
  assert.equal(vRes.status, 200);
  const vBody = await vRes.json();
  assert.equal(vBody.status, 'verified');
  assert.equal(typeof vBody.customToken, 'string');

  const [hdrB64, payB64, sigB64] = vBody.customToken.split('.');
  assert.ok(hdrB64 && payB64 && sigB64);
  const payload = JSON.parse(Buffer.from(payB64, 'base64url').toString('utf8'));
  assert.equal(payload.iss, env.FIREBASE_CLIENT_EMAIL);
  assert.equal(payload.claims.otpVerified, true);
  assert.equal(payload.claims.verifiedMobile, '9876543219');
  assert.equal(payload.claims.otpPurpose, 'token');
  assert.match(payload.uid, /^otp_[0-9a-f]{24}$/);

  const sigOk = await crypto.subtle.verify(
    'RSASSA-PKCS1-v1_5',
    keyPair.publicKey,
    Buffer.from(sigB64, 'base64url'),
    new TextEncoder().encode(`${hdrB64}.${payB64}`)
  );
  assert.equal(sigOk, true);

  // verifyOtpGuarded forwards customToken cleanly
  const guarded = await verifyOtpGuarded({
    phone: '9876543219',
    purpose: 'token',
    otp: sentOtp,
    config: { ...OTP_CONFIG, endpointUrl: 'https://mock.workers.dev' },
    fetchImpl: async () => new Response(JSON.stringify(vBody), { status: 200 }),
  });
  assert.equal(guarded.status, 'verified');
  assert.equal(guarded.customToken, vBody.customToken);
});

