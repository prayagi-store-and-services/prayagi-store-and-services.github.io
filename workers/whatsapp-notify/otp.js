/* Server-side OTP rate limiter & sender module for the single Prayagi Cloudflare Worker.
 *
 * SECURITY PROPERTIES:
 * - Single source of truth for ALL OTP limits (OTP_RATE_LIMITS, overridable via Worker env).
 * - Counters store per-request epoch-ms timestamps per hashed phone, per hashed IP, and globally.
 * - Uses Cloudflare KV (env.OTP_KV) when bound for persistent cross-PoP storage; falls back
 *   to in-memory Maps ONLY for unit tests and local single-isolate development.
 * - Enforces exact check order on send:
 *     (phone_verify_blocked ->) phone_cooldown -> phone_window -> phone_daily
 *     -> ip_window -> ip_daily -> global_cap
 * - Generates 6-digit OTPs with crypto.getRandomValues (rejection sampling), stores ONLY a
 *   salted SHA-256 hash, compares in constant time, single-use, 10-min TTL.
 * - After 5 wrong verification attempts, burns the OTP and blocks that phone for 30 minutes.
 * - Never returns the OTP, raw phone number, another customer's phone, or internal counts to
 *   the browser. Exact 24h global count is recorded in server logs and sent once per 24h
 *   to optional env.ALERT_WEBHOOK_URL when the global wallet cap is reached.
 * - Masks phone (98******10) and IP (203.0.113.x / 2001:db8::x) in every log entry.
 */

export const OTP_RATE_LIMITS = Object.freeze({
  phoneCooldownSec: 60,        // 1 OTP per 60 seconds per phone
  phoneWindowMax: 3,           // max 3 OTPs per 15 minutes per phone
  phoneWindowSec: 15 * 60,
  phoneDailyMax: 5,            // max 5 OTPs per 24 hours per phone
  phoneDailySec: 24 * 60 * 60,
  maxVerifyAttempts: 5,        // after 5 wrong OTP attempts, block that phone
  verifyBlockSec: 30 * 60,     // 30-minute lockout
  ipWindowMax: 5,              // max 5 OTPs per 10 minutes per IP
  ipWindowSec: 10 * 60,
  ipDailyMax: 20,              // max 20 OTPs per 24 hours per IP
  ipDailySec: 24 * 60 * 60,
  globalDailyMax: 200,         // wallet cap: max 200 OTPs per 24 hours globally
  globalDailySec: 24 * 60 * 60,
  otpTtlSec: 10 * 60,          // OTP expires in 10 minutes
  maxBodyBytes: 2048,
  maxLogEntries: 200,
});

export const OTP_ALLOWED_PURPOSES = Object.freeze(['login', 'token', 'appointment']);

const SEND_ALLOWED_KEYS = new Set(['phone', 'purpose', 'action']);
const VERIFY_ALLOWED_KEYS = new Set(['phone', 'purpose', 'otp', 'action']);

const memoryKv = new Map();

export function resetOtpStateForTest() {
  memoryKv.clear();
}

function posInt(raw, fallback) {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 && Math.floor(n) === n ? n : fallback;
}

export function resolveOtpLimits(env = {}) {
  return {
    phoneCooldownSec: posInt(env.OTP_PHONE_COOLDOWN_SEC, OTP_RATE_LIMITS.phoneCooldownSec),
    phoneWindowMax: posInt(env.OTP_PHONE_WINDOW_MAX, OTP_RATE_LIMITS.phoneWindowMax),
    phoneWindowSec: posInt(env.OTP_PHONE_WINDOW_SEC, OTP_RATE_LIMITS.phoneWindowSec),
    phoneDailyMax: posInt(env.OTP_PHONE_DAILY_MAX, OTP_RATE_LIMITS.phoneDailyMax),
    phoneDailySec: posInt(env.OTP_PHONE_DAILY_SEC, OTP_RATE_LIMITS.phoneDailySec),
    maxVerifyAttempts: posInt(env.OTP_MAX_VERIFY_ATTEMPTS, OTP_RATE_LIMITS.maxVerifyAttempts),
    verifyBlockSec: posInt(env.OTP_VERIFY_BLOCK_SEC, OTP_RATE_LIMITS.verifyBlockSec),
    ipWindowMax: posInt(env.OTP_IP_WINDOW_MAX, OTP_RATE_LIMITS.ipWindowMax),
    ipWindowSec: posInt(env.OTP_IP_WINDOW_SEC, OTP_RATE_LIMITS.ipWindowSec),
    ipDailyMax: posInt(env.OTP_IP_DAILY_MAX, OTP_RATE_LIMITS.ipDailyMax),
    ipDailySec: posInt(env.OTP_IP_DAILY_SEC, OTP_RATE_LIMITS.ipDailySec),
    globalDailyMax: posInt(env.OTP_GLOBAL_DAILY_MAX, OTP_RATE_LIMITS.globalDailyMax),
    globalDailySec: posInt(env.OTP_GLOBAL_DAILY_SEC, OTP_RATE_LIMITS.globalDailySec),
    otpTtlSec: posInt(env.OTP_TTL_SEC, OTP_RATE_LIMITS.otpTtlSec),
    maxBodyBytes: OTP_RATE_LIMITS.maxBodyBytes,
    maxLogEntries: OTP_RATE_LIMITS.maxLogEntries,
  };
}

function createKvAdapter(env, nowFn) {
  const kv = env && env.OTP_KV && typeof env.OTP_KV.get === 'function' ? env.OTP_KV : null;
  if (kv) {
    return {
      async getJson(key, fallback) {
        const raw = await kv.get(key);
        if (!raw) return fallback;
        try { return JSON.parse(raw); } catch { return fallback; }
      },
      async putJson(key, value, ttlSec) {
        const opts = ttlSec && ttlSec > 0 ? { expirationTtl: Math.max(60, Math.ceil(ttlSec)) } : undefined;
        await kv.put(key, JSON.stringify(value), opts);
      },
      async del(key) {
        await kv.delete(key);
      },
    };
  }
  return {
    async getJson(key, fallback) {
      const entry = memoryKv.get(key);
      if (!entry) return fallback;
      if (entry.expiresAt && nowFn() > entry.expiresAt) {
        memoryKv.delete(key);
        return fallback;
      }
      return JSON.parse(entry.value);
    },
    async putJson(key, value, ttlSec) {
      const expiresAt = ttlSec && ttlSec > 0 ? nowFn() + ttlSec * 1000 : 0;
      memoryKv.set(key, { value: JSON.stringify(value), expiresAt });
    },
    async del(key) {
      memoryKv.delete(key);
    },
  };
}

function isValidIndianMobile(raw) {
  return typeof raw === 'string' && /^[6-9][0-9]{9}$/.test(raw);
}

function isValidPurpose(raw) {
  return typeof raw === 'string' && OTP_ALLOWED_PURPOSES.includes(raw);
}

function hasOnlyKeys(obj, allowed) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return false;
  for (const k of Object.keys(obj)) {
    if (!allowed.has(k)) return false;
  }
  return true;
}

export function maskPhone(phone) {
  const s = String(phone || '');
  if (!/^[6-9][0-9]{9}$/.test(s)) return 'invalid';
  return `${s.slice(0, 2)}******${s.slice(-2)}`;
}

export function maskIp(ip) {
  const s = String(ip || '').trim();
  if (!s || s === 'unknown') return 'unknown';
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(s)) {
    const parts = s.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.x`;
  }
  if (s.includes(':')) {
    const parts = s.split(':').filter(Boolean);
    return `${parts.slice(0, 2).join(':')}::x`;
  }
  return 'unknown';
}

function makeRequestId() {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return 'otp_' + Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function generateOtp6() {
  // Rejection sampling prevents modulo bias across 000000..999999.
  const limit = Math.floor(0x100000000 / 1000000) * 1000000;
  const buf = new Uint32Array(1);
  let val = 0;
  do {
    crypto.getRandomValues(buf);
    val = buf[0];
  } while (val >= limit);
  return String(val % 1000000).padStart(6, '0');
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function base64UrlEncodeBytes(bytes) {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlEncodeJson(obj) {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(obj)));
}

function pemToArrayBuffer(pem) {
  const b64 = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

export async function mintFirebaseCustomToken({ clientEmail, privateKeyPem, uid, claims, nowMs }) {
  const email = String(clientEmail || '').trim();
  const rawPem = String(privateKeyPem || '').trim();
  if (!email || !rawPem) return '';
  const iat = Math.floor((nowMs || Date.now()) / 1000);
  const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const payload = base64UrlEncodeJson({
    iss: email,
    sub: email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat,
    exp: iat + 3600,
    uid,
    claims,
  });
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(rawPem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(sigBuf))}`;
}

function timingSafeEqualHex(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function pruneTimestamps(list, windowMs, now) {
  if (!Array.isArray(list)) return [];
  const cutoff = now - windowMs;
  return list.filter((t) => typeof t === 'number' && Number.isFinite(t) && t > cutoff);
}

function waitUntilOldestExpires(sortedAsc, windowMs, now) {
  if (!sortedAsc.length) return 1;
  return Math.max(1, Math.ceil((sortedAsc[0] + windowMs - now) / 1000));
}

function isSafeHttpsWebhook(rawUrl) {
  if (!rawUrl) return false;
  try {
    const u = new URL(rawUrl);
    if (u.protocol !== 'https:') return false;
    const h = u.hostname.toLowerCase();
    if (
      h === 'localhost' ||
      h === '127.0.0.1' ||
      h === '::1' ||
      h === '169.254.169.254' ||
      /^10\./.test(h) ||
      /^192\.168\./.test(h) ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(h)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

async function appendAuditLog(store, limits, entry, logFn) {
  if (typeof logFn === 'function') {
    logFn(entry);
  } else {
    console.log(JSON.stringify(entry));
  }
  try {
    const existing = await store.getJson('otp:logs', []);
    const arr = Array.isArray(existing) ? existing : [];
    arr.push(entry);
    const bounded = arr.slice(-limits.maxLogEntries);
    await store.putJson('otp:logs', bounded, 7 * 24 * 60 * 60);
  } catch {
    // Audit storage failure must never leak internals to callers.
  }
}

async function notifyShopCapReached({ store, env, limits, count, now, requestId, fetchImpl, logFn }) {
  const alertKey = 'otp:global_cap_alerted_at';
  const lastAlert = await store.getJson(alertKey, 0);
  if (lastAlert && now - lastAlert < limits.globalDailySec * 1000) {
    return;
  }
  await store.putJson(alertKey, now, limits.globalDailySec);

  const alertPayload = {
    event: 'otp_global_cap_reached',
    requestId,
    count,
    cap: limits.globalDailyMax,
    windowHours: Math.round(limits.globalDailySec / 3600),
    at: new Date(now).toISOString(),
  };

  if (typeof logFn === 'function') {
    logFn(alertPayload);
  } else {
    console.log(JSON.stringify(alertPayload));
  }

  const webhook = String(env.ALERT_WEBHOOK_URL || '').trim();
  if (webhook && isSafeHttpsWebhook(webhook) && typeof fetchImpl === 'function') {
    try {
      await fetchImpl(webhook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(alertPayload),
      });
    } catch {
      // Never block or expose webhook errors to browser callers.
    }
  }
}

function jsonOut(body, status, baseHeaders = {}, retryAfter = null) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...baseHeaders,
  };
  if (retryAfter !== null && retryAfter > 0) {
    headers['Retry-After'] = String(Math.ceil(retryAfter));
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function checkSendLimits({ phoneTs, ipTs, globalTs, verifyBlockUntil, now, limits }) {
  // Block check for repeated wrong verification attempts (30-min lockout)
  if (verifyBlockUntil && now < verifyBlockUntil) {
    return {
      allowed: false,
      reason: 'phone_verify_blocked',
      waitSeconds: Math.max(1, Math.ceil((verifyBlockUntil - now) / 1000)),
    };
  }

  // Exact required check order:
  // 1. phone cooldown (1 / 60s)
  if (phoneTs.length > 0) {
    const last = phoneTs[phoneTs.length - 1];
    const cooldownMs = limits.phoneCooldownSec * 1000;
    if (now - last < cooldownMs) {
      return {
        allowed: false,
        reason: 'phone_cooldown',
        waitSeconds: Math.max(1, Math.ceil((last + cooldownMs - now) / 1000)),
      };
    }
  }

  // 2. phone window (3 / 15m)
  const pWinMs = limits.phoneWindowSec * 1000;
  const pWin = phoneTs.filter((t) => now - t < pWinMs);
  if (pWin.length >= limits.phoneWindowMax) {
    return {
      allowed: false,
      reason: 'phone_window',
      waitSeconds: waitUntilOldestExpires(pWin, pWinMs, now),
    };
  }

  // 3. phone daily (5 / 24h)
  const pDayMs = limits.phoneDailySec * 1000;
  if (phoneTs.length >= limits.phoneDailyMax) {
    return {
      allowed: false,
      reason: 'phone_daily',
      waitSeconds: waitUntilOldestExpires(phoneTs, pDayMs, now),
    };
  }

  // 4. IP window (5 / 10m)
  const ipWinMs = limits.ipWindowSec * 1000;
  const ipWin = ipTs.filter((t) => now - t < ipWinMs);
  if (ipWin.length >= limits.ipWindowMax) {
    return {
      allowed: false,
      reason: 'ip_window',
      waitSeconds: waitUntilOldestExpires(ipWin, ipWinMs, now),
    };
  }

  // 5. IP daily (20 / 24h)
  const ipDayMs = limits.ipDailySec * 1000;
  if (ipTs.length >= limits.ipDailyMax) {
    return {
      allowed: false,
      reason: 'ip_daily',
      waitSeconds: waitUntilOldestExpires(ipTs, ipDayMs, now),
    };
  }

  // 6. global wallet cap (200 / 24h)
  const gDayMs = limits.globalDailySec * 1000;
  if (globalTs.length >= limits.globalDailyMax) {
    return {
      allowed: false,
      reason: 'global_cap',
      waitSeconds: waitUntilOldestExpires(globalTs, gDayMs, now),
    };
  }

  return { allowed: true };
}

function getProviderConfig(env) {
  const mode = String(env.FAST2SMS_OTP_MODE || 'whatsapp').trim().toLowerCase() === 'sms' ? 'sms' : 'whatsapp';
  const apiKey = String(env.FAST2SMS_API_KEY || '').trim();
  const messageId = String(env.FAST2SMS_OTP_MESSAGE_ID || env.FAST2SMS_MESSAGE_ID || '').trim();
  const phoneNumberId = String(env.FAST2SMS_PHONE_NUMBER_ID || '').trim();
  if (!apiKey) return null;
  if (mode === 'whatsapp' && (!messageId || !phoneNumberId)) return null;
  return { mode, apiKey, messageId, phoneNumberId };
}

async function sendOtpViaProvider(provider, phone, otp, fetchImpl) {
  if (provider.mode === 'sms') {
    const res = await fetchImpl('https://www.fast2sms.com/dev/bulkV2', {
      method: 'POST',
      headers: {
        Authorization: provider.apiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        route: 'otp',
        variables_values: otp,
        numbers: phone,
      }),
    });
    const data = await res.json().catch(() => null);
    return res.ok && data?.return !== false;
  }

  const url = new URL('https://www.fast2sms.com/dev/whatsapp');
  url.searchParams.set('message_id', provider.messageId);
  url.searchParams.set('phone_number_id', provider.phoneNumberId);
  url.searchParams.set('numbers', phone);
  url.searchParams.set('variables_values', otp);
  const res = await fetchImpl(url.toString(), {
    method: 'GET',
    headers: { Authorization: provider.apiKey },
  });
  const data = await res.json().catch(() => null);
  return res.ok && data?.return !== false;
}

export async function handleOtpSend({ body, clientIp, env = {}, corsHeaders = {}, fetchImpl = globalThis.fetch, nowFn = () => Date.now(), logFn = null }) {
  const requestId = makeRequestId();
  const now = nowFn();
  const limits = resolveOtpLimits(env);
  const store = createKvAdapter(env, nowFn);
  const pepper = String(env.OTP_PEPPER || 'prayagi-default-dev-pepper');
  const maskedIp = maskIp(clientIp);

  if (!hasOnlyKeys(body, SEND_ALLOWED_KEYS)) {
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: 'invalid',
      purpose: 'unknown',
      maskedIp,
      decision: 'blocked:invalid_input',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'invalid_input', waitSeconds: 0, requestId }, 400, corsHeaders);
  }

  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
  const maskedPh = maskPhone(phone);

  if (!isValidIndianMobile(phone) || !isValidPurpose(purpose)) {
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose: isValidPurpose(purpose) ? purpose : 'invalid',
      maskedIp,
      decision: 'blocked:invalid_input',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'invalid_input', waitSeconds: 0, requestId }, 400, corsHeaders);
  }

  const provider = getProviderConfig(env);
  if (!provider) {
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose,
      maskedIp,
      decision: 'blocked:not_configured',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'not_configured', waitSeconds: 0, requestId }, 503, corsHeaders);
  }

  const phoneKeyHash = await sha256Hex(`${pepper}:phone:${phone}`);
  const ipKeyHash = await sha256Hex(`${pepper}:ip:${clientIp || 'unknown'}`);

  const phoneKey = `otp:p:${phoneKeyHash}`;
  const ipKey = `otp:i:${ipKeyHash}`;
  const globalKey = 'otp:global:24h';
  const verifyKey = `otp:v:${phoneKeyHash}`;

  const [rawPhoneTs, rawIpTs, rawGlobalTs, rawVerifyState] = await Promise.all([
    store.getJson(phoneKey, []),
    store.getJson(ipKey, []),
    store.getJson(globalKey, []),
    store.getJson(verifyKey, { fails: 0, blockUntil: 0 }),
  ]);

  const phoneTs = pruneTimestamps(rawPhoneTs, limits.phoneDailySec * 1000, now).sort((a, b) => a - b);
  const ipTs = pruneTimestamps(rawIpTs, limits.ipDailySec * 1000, now).sort((a, b) => a - b);
  const globalTs = pruneTimestamps(rawGlobalTs, limits.globalDailySec * 1000, now).sort((a, b) => a - b);
  const verifyBlockUntil = Number(rawVerifyState?.blockUntil || 0);

  const decision = checkSendLimits({ phoneTs, ipTs, globalTs, verifyBlockUntil, now, limits });
  if (!decision.allowed) {
    const logEntry = {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose,
      maskedIp,
      decision: `blocked:${decision.reason}`,
      waitSeconds: decision.waitSeconds,
      ...(decision.reason === 'global_cap' ? { globalCount24h: globalTs.length, globalCap: limits.globalDailyMax } : {}),
    };
    await appendAuditLog(store, limits, logEntry, logFn);
    if (decision.reason === 'global_cap') {
      await notifyShopCapReached({ store, env, limits, count: globalTs.length, now, requestId, fetchImpl, logFn });
    }
    return jsonOut(
      { status: 'blocked', reason: decision.reason, waitSeconds: decision.waitSeconds, requestId },
      429,
      corsHeaders,
      decision.waitSeconds
    );
  }

  // Reserve counters BEFORE calling provider to guard wallet cap against bursts.
  const otp = generateOtp6();
  const otpHash = await sha256Hex(`${pepper}:code:${phoneKeyHash}:${purpose}:${otp}`);

  phoneTs.push(now);
  ipTs.push(now);
  globalTs.push(now);

  await Promise.all([
    store.putJson(phoneKey, phoneTs, limits.phoneDailySec),
    store.putJson(ipKey, ipTs, limits.ipDailySec),
    store.putJson(globalKey, globalTs, limits.globalDailySec),
    store.putJson(`otp:c:${phoneKeyHash}:${purpose}`, { h: otpHash, exp: now + limits.otpTtlSec * 1000 }, limits.otpTtlSec),
  ]);

  let sentOk = false;
  try {
    sentOk = await sendOtpViaProvider(provider, phone, otp, fetchImpl);
  } catch {
    sentOk = false;
  }

  if (!sentOk) {
    await store.del(`otp:c:${phoneKeyHash}:${purpose}`);
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose,
      maskedIp,
      decision: 'provider_failed',
    }, logFn);
    return jsonOut(
      { status: 'blocked', reason: 'provider_failed', waitSeconds: limits.phoneCooldownSec, requestId },
      502,
      corsHeaders,
      limits.phoneCooldownSec
    );
  }

  await appendAuditLog(store, limits, {
    at: new Date(now).toISOString(),
    requestId,
    maskedPhone: maskedPh,
    purpose,
    maskedIp,
    decision: 'allowed',
  }, logFn);

  // Never return the OTP, phone number, or global count.
  return jsonOut(
    { status: 'allowed', waitSeconds: limits.phoneCooldownSec, requestId },
    200,
    corsHeaders,
    limits.phoneCooldownSec
  );
}

export async function handleOtpVerify({ body, clientIp, env = {}, corsHeaders = {}, nowFn = () => Date.now(), logFn = null }) {
  const requestId = makeRequestId();
  const now = nowFn();
  const limits = resolveOtpLimits(env);
  const store = createKvAdapter(env, nowFn);
  const pepper = String(env.OTP_PEPPER || 'prayagi-default-dev-pepper');
  const maskedIp = maskIp(clientIp);

  if (!hasOnlyKeys(body, VERIFY_ALLOWED_KEYS)) {
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: 'invalid',
      purpose: 'unknown',
      maskedIp,
      decision: 'blocked:invalid_input',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'invalid_input', waitSeconds: 0, requestId }, 400, corsHeaders);
  }

  const phone = typeof body.phone === 'string' ? body.phone.trim() : '';
  const purpose = typeof body.purpose === 'string' ? body.purpose.trim() : '';
  const otp = typeof body.otp === 'string' ? body.otp.trim() : '';
  const maskedPh = maskPhone(phone);

  if (!isValidIndianMobile(phone) || !isValidPurpose(purpose) || !/^[0-9]{6}$/.test(otp)) {
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose: isValidPurpose(purpose) ? purpose : 'invalid',
      maskedIp,
      decision: 'blocked:invalid_input',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'invalid_input', waitSeconds: 0, requestId }, 400, corsHeaders);
  }

  const phoneKeyHash = await sha256Hex(`${pepper}:phone:${phone}`);
  const verifyKey = `otp:v:${phoneKeyHash}`;
  const codeKey = `otp:c:${phoneKeyHash}:${purpose}`;

  const verifyState = await store.getJson(verifyKey, { fails: 0, blockUntil: 0 });
  const blockUntil = Number(verifyState?.blockUntil || 0);
  if (blockUntil && now < blockUntil) {
    const waitSeconds = Math.max(1, Math.ceil((blockUntil - now) / 1000));
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose,
      maskedIp,
      decision: 'blocked:phone_verify_blocked',
      waitSeconds,
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'phone_verify_blocked', waitSeconds, requestId }, 429, corsHeaders, waitSeconds);
  }

  const saved = await store.getJson(codeKey, null);
  const expectedHash = saved && typeof saved.h === 'string' && now <= Number(saved.exp || 0) ? saved.h : '';
  const actualHash = await sha256Hex(`${pepper}:code:${phoneKeyHash}:${purpose}:${otp}`);

  if (!expectedHash || !timingSafeEqualHex(expectedHash, actualHash)) {
    const nextFails = (blockUntil && now >= blockUntil ? 0 : Number(verifyState?.fails || 0)) + 1;
    if (nextFails >= limits.maxVerifyAttempts) {
      const nextBlockUntil = now + limits.verifyBlockSec * 1000;
      await Promise.all([
        store.putJson(verifyKey, { fails: 0, blockUntil: nextBlockUntil }, limits.verifyBlockSec),
        store.del(codeKey),
      ]);
      await appendAuditLog(store, limits, {
        at: new Date(now).toISOString(),
        requestId,
        maskedPhone: maskedPh,
        purpose,
        maskedIp,
        decision: 'blocked:phone_verify_blocked',
        waitSeconds: limits.verifyBlockSec,
      }, logFn);
      return jsonOut(
        { status: 'blocked', reason: 'phone_verify_blocked', waitSeconds: limits.verifyBlockSec, requestId },
        429,
        corsHeaders,
        limits.verifyBlockSec
      );
    }

    await store.putJson(verifyKey, { fails: nextFails, blockUntil: 0 }, limits.verifyBlockSec);
    await appendAuditLog(store, limits, {
      at: new Date(now).toISOString(),
      requestId,
      maskedPhone: maskedPh,
      purpose,
      maskedIp,
      decision: 'invalid_otp',
    }, logFn);
    return jsonOut({ status: 'blocked', reason: 'invalid_otp', waitSeconds: 0, requestId }, 400, corsHeaders);
  }

  // Single-use OTP: delete code and clear failed attempts on success.
  await Promise.all([store.del(codeKey), store.del(verifyKey)]);

  let customToken = '';
  if (env.FIREBASE_CLIENT_EMAIL && env.FIREBASE_PRIVATE_KEY) {
    try {
      customToken = await mintFirebaseCustomToken({
        clientEmail: env.FIREBASE_CLIENT_EMAIL,
        privateKeyPem: env.FIREBASE_PRIVATE_KEY,
        uid: `otp_${phoneKeyHash.slice(0, 24)}`,
        claims: {
          otpVerified: true,
          verifiedMobile: phone,
          otpPurpose: purpose,
        },
        nowMs: now,
      });
    } catch {
      customToken = '';
    }
  }

  await appendAuditLog(store, limits, {
    at: new Date(now).toISOString(),
    requestId,
    maskedPhone: maskedPh,
    purpose,
    maskedIp,
    decision: 'verified',
  }, logFn);
  return jsonOut(
    {
      status: 'verified',
      waitSeconds: 0,
      requestId,
      ...(customToken ? { customToken } : {}),
    },
    200,
    corsHeaders
  );
}
