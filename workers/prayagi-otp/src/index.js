/**
 * Prayagi Store & Services — OTP endpoint (Cloudflare Worker)
 *
 * Contract expected by the site (firebase/otp-config.js + otp-guard.js):
 *   POST /otp/send    { phone, purpose }            -> { status: 'allowed', waitSeconds, requestId }
 *                                                   -> { status: 'blocked', reason, waitSeconds }
 *   POST /otp/verify  { phone, purpose, otp }        -> { status: 'verified', waitSeconds: 0, customToken? }
 *                                                   -> { status: 'blocked', reason, waitSeconds }
 *
 * The Fast2SMS key never leaves this Worker. The browser only ever sees
 * allowed / blocked, a wait time and a request id.
 */

const LIMITS = {
  phoneCooldownSeconds: 60,
  phoneWindowMinutes: 15,
  phoneWindowMax: 3,
  phoneDailyMax: 5,
  phoneVerifyFailMax: 5,
  phoneVerifyBlockMinutes: 30,
  ipWindowMinutes: 10,
  ipWindowMax: 5,
  ipDailyMax: 20,
  globalDailyMax: 200,
};

const PURPOSES = new Set(['login', 'token', 'appointment']);
const OTP_RE = /^[0-9]{4,10}$/;
const PHONE_RE = /^[6-9][0-9]{9}$/;

const CORS = (env) => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://prayagi-store-and-services.github.io',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
  'Access-Control-Max-Age': '86400',
});

const json = (body, status, env) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...CORS(env) },
  });

const now = () => Math.floor(Date.now() / 1000);
const dayKey = () => new Date().toISOString().slice(0, 10);
const maskPhone = (p) => (p ? p.slice(0, 2) + 'XXXXXX' + p.slice(-2) : '');
const maskIp = (ip) => (ip ? ip.split('.').slice(0, 2).join('.') + '.x.x' : '');

async function readJson(req) {
  try {
    const body = await req.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

// Counter helpers: one KV key per bucket, value is a JSON list of unix seconds.
async function readList(env, key) {
  const raw = await env.OTP_KV.get(key);
  if (!raw) return [];
  try {
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function pushList(env, key, list, ttlSeconds) {
  await env.OTP_KV.put(key, JSON.stringify(list), { expirationTtl: Math.max(60, ttlSeconds) });
}

function recent(list, windowSeconds, at) {
  return list.filter((t) => at - t < windowSeconds);
}

/**
 * Checks every limit in the order the owner asked for.
 * Returns { allowed: true } or { allowed: false, reason, waitSeconds }.
 */
async function checkLimits(env, phone, ip) {
  const at = now();

  const phoneKey = `p:${phone}`;
  const phoneState = (await env.OTP_KV.get(phoneKey, { type: 'json' })) || {
    sends: [],
    fails: 0,
    blockedUntil: 0,
  };

  if (phoneState.blockedUntil && at < phoneState.blockedUntil) {
    return { allowed: false, reason: 'phone_verify_blocked', waitSeconds: phoneState.blockedUntil - at };
  }

  const sends = recent(phoneState.sends || [], 24 * 3600, at);

  const last = sends.length ? Math.max(...sends) : 0;
  if (last && at - last < LIMITS.phoneCooldownSeconds) {
    return { allowed: false, reason: 'phone_cooldown', waitSeconds: LIMITS.phoneCooldownSeconds - (at - last) };
  }

  const windowSends = recent(sends, LIMITS.phoneWindowMinutes * 60, at);
  if (windowSends.length >= LIMITS.phoneWindowMax) {
    return {
      allowed: false,
      reason: 'phone_window',
      waitSeconds: LIMITS.phoneWindowMinutes * 60 - (at - Math.min(...windowSends)),
    };
  }

  if (sends.length >= LIMITS.phoneDailyMax) {
    return {
      allowed: false,
      reason: 'phone_daily',
      waitSeconds: 24 * 3600 - (at - Math.min(...sends)),
    };
  }

  const ipKey = `ip:${ip}:${dayKey()}`;
  const ipState = (await env.OTP_KV.get(ipKey, { type: 'json' })) || { sends: [] };
  const ipSends = recent(ipState.sends || [], 24 * 3600, at);

  const ipWindow = recent(ipSends, LIMITS.ipWindowMinutes * 60, at);
  if (ipWindow.length >= LIMITS.ipWindowMax) {
    return {
      allowed: false,
      reason: 'ip_window',
      waitSeconds: LIMITS.ipWindowMinutes * 60 - (at - Math.min(...ipWindow)),
    };
  }
  if (ipSends.length >= LIMITS.ipDailyMax) {
    return { allowed: false, reason: 'ip_daily', waitSeconds: 24 * 3600 - (at - Math.min(...ipSends)) };
  }

  const globalKey = `global:${dayKey()}`;
  const globalCount = Number((await env.OTP_KV.get(globalKey)) || 0);
  if (globalCount >= LIMITS.globalDailyMax) {
    return { allowed: false, reason: 'global_cap', waitSeconds: 0 };
  }

  return { allowed: true, phoneKey, phoneState, sends, ipKey, ipState, ipSends, globalKey, globalCount };
}

async function logLine(env, entry) {
  // Server-side log: no full phone, no full IP, no OTP.
  console.log(JSON.stringify(entry));
}

async function handleSend(req, env, ip) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const purpose = String(body?.purpose || '').trim();

  if (!PHONE_RE.test(phone) || !PURPOSES.has(purpose)) {
    return json({ status: 'blocked', reason: 'bad_request', waitSeconds: 0 }, 400, env);
  }

  const check = await checkLimits(env, phone, ip);
  if (!check.allowed) {
    await logLine(env, { at: now(), phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'blocked', reason: check.reason });
    return json({ status: 'blocked', reason: check.reason, waitSeconds: check.waitSeconds }, 429, env);
  }

  if (!env.FAST2SMS_KEY || !env.FAST2SMS_OTP_ID) {
    // Fail safe: no key or no OTP template configured, send nothing.
    await logLine(env, { at: now(), phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'not_configured' });
    return json({ status: 'blocked', reason: 'not_configured', waitSeconds: 0 }, 503, env);
  }

  let provider = { ok: false, status: 0, requestId: '', message: '' };
  try {
    const res = await fetch('https://www.fast2sms.com/dev/otp/send', {
      method: 'POST',
      headers: { authorization: env.FAST2SMS_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mobile: phone,
        otp_id: env.FAST2SMS_OTP_ID,
        otp_expiry: Number(env.OTP_EXPIRY_MINUTES || 10),
        otp_length: 6,
      }),
    });
    const data = await res.json().catch(() => ({}));
    provider = {
      ok: res.ok && data?.return === true,
      status: res.status,
      requestId: String(data?.request_id || ''),
      message: String(data?.message || ''),
    };
  } catch {
    provider = { ok: false, status: 0, requestId: '', message: 'network' };
  }

  if (!provider.ok) {
    await logLine(env, {
      at: now(),
      phone: maskPhone(phone),
      ip: maskIp(ip),
      purpose,
      decision: 'provider_failed',
      providerStatus: provider.status,
    });
    return json({ status: 'blocked', reason: 'provider_failed', waitSeconds: 30 }, 502, env);
  }

  // Count only real sends.
  const at = now();
  await env.OTP_KV.put(
    check.phoneKey,
    JSON.stringify({ ...check.phoneState, sends: [...check.sends, at], fails: 0 }),
    { expirationTtl: 24 * 3600 + 3600 }
  );
  await env.OTP_KV.put(
    check.ipKey,
    JSON.stringify({ sends: [...check.ipSends, at] }),
    { expirationTtl: 24 * 3600 + 3600 }
  );
  await env.OTP_KV.put(check.globalKey, String(check.globalCount + 1), { expirationTtl: 24 * 3600 + 3600 });

  await logLine(env, {
    at,
    phone: maskPhone(phone),
    ip: maskIp(ip),
    purpose,
    decision: 'allowed',
    requestId: provider.requestId,
  });

  return json({ status: 'allowed', waitSeconds: LIMITS.phoneCooldownSeconds, requestId: provider.requestId }, 200, env);
}

async function handleVerify(req, env, ip) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const purpose = String(body?.purpose || '').trim();
  const otp = String(body?.otp || '').trim();

  if (!PHONE_RE.test(phone) || !PURPOSES.has(purpose) || !OTP_RE.test(otp)) {
    return json({ status: 'blocked', reason: 'bad_request', waitSeconds: 0 }, 400, env);
  }

  const phoneKey = `p:${phone}`;
  const phoneState = (await env.OTP_KV.get(phoneKey, { type: 'json' })) || { sends: [], fails: 0, blockedUntil: 0 };
  const at = now();

  if (phoneState.blockedUntil && at < phoneState.blockedUntil) {
    return json({ status: 'blocked', reason: 'phone_verify_blocked', waitSeconds: phoneState.blockedUntil - at }, 429, env);
  }

  if (!env.FAST2SMS_KEY) {
    return json({ status: 'blocked', reason: 'not_configured', waitSeconds: 0 }, 503, env);
  }

  let provider = { ok: false, status: 0, message: '' };
  try {
    const res = await fetch('https://www.fast2sms.com/dev/otp/verify', {
      method: 'POST',
      headers: { authorization: env.FAST2SMS_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ mobile: phone, otp }),
    });
    const data = await res.json().catch(() => ({}));
    provider = { ok: res.ok && data?.return === true, status: res.status, message: String(data?.message || '') };
  } catch {
    provider = { ok: false, status: 0, message: 'network' };
  }

  if (!provider.ok) {
    const fails = Number(phoneState.fails || 0) + 1;
    const blockedUntil =
      fails >= LIMITS.phoneVerifyFailMax ? at + LIMITS.phoneVerifyBlockMinutes * 60 : Number(phoneState.blockedUntil || 0);
    await env.OTP_KV.put(
      phoneKey,
      JSON.stringify({ ...phoneState, fails, blockedUntil }),
      { expirationTtl: 24 * 3600 + 3600 }
    );
    await logLine(env, {
      at,
      phone: maskPhone(phone),
      ip: maskIp(ip),
      purpose,
      decision: 'verify_failed',
      fails,
    });
    return json(
      {
        status: 'blocked',
        reason: fails >= LIMITS.phoneVerifyFailMax ? 'phone_verify_blocked' : 'otp_invalid',
        waitSeconds: fails >= LIMITS.phoneVerifyFailMax ? LIMITS.phoneVerifyBlockMinutes * 60 : 0,
      },
      400,
      env
    );
  }

  await env.OTP_KV.put(phoneKey, JSON.stringify({ sends: phoneState.sends || [], fails: 0, blockedUntil: 0 }), {
    expirationTtl: 24 * 3600 + 3600,
  });
  await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verified' });

  const customToken = await mintCustomToken(env, phone);
  if (customToken) {
    return json({ status: 'verified', waitSeconds: 0, customToken }, 200, env);
  }

  // STEP B (later): mint a Firebase Custom Auth token here with the claims
  // otpVerified: true and verifiedMobile: phone, using a service account held
  // in this Worker's secrets, and return it as customToken. Until that secret
  // exists this endpoint only reports "verified" and the site's OTP gate stays
  // switched off (isOtpGateLive() === false in firestore.rules).
  return json({ status: 'verified', waitSeconds: 0 }, 200, env);
}


// ---------------------------------------------------------------------------
// Firebase custom token (STEP B)
// The site's Firestore rules trust request.auth.token.verifiedMobile, so after a
// successful OTP verify this Worker mints a Firebase custom token for that
// phone. It needs one secret: FIREBASE_SA_JSON (a service account JSON for the
// Firebase project, stored only in the Worker). Without it the endpoint still
// answers "verified" and returns no token, exactly like before.
// ---------------------------------------------------------------------------

const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const b64urlJson = (obj) => b64url(new TextEncoder().encode(JSON.stringify(obj)));

function pemToPkcs8(pem) {
  const body = String(pem).replace(/-----[^-]+-----/g, '').replace(/\s+/g, '');
  const raw = atob(body);
  const buf = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) buf[i] = raw.charCodeAt(i);
  return buf.buffer;
}

async function mintCustomToken(env, phone) {
  if (!env.FIREBASE_SA_JSON) return '';
  let sa;
  try {
    sa = JSON.parse(env.FIREBASE_SA_JSON);
  } catch {
    return '';
  }
  if (!sa.client_email || !sa.private_key) return '';

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: 'RS256', typ: 'JWT' };
  const payload = {
    iss: sa.client_email,
    sub: sa.client_email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: now,
    exp: now + 3600,
    uid: 'otp_' + phone,
    claims: { verifiedMobile: phone, otpVerified: true },
  };
  const unsigned = b64urlJson(header) + '.' + b64urlJson(payload);
  try {
    const key = await crypto.subtle.importKey(
      'pkcs8',
      pemToPkcs8(sa.private_key),
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
    return unsigned + '.' + b64url(sig);
  } catch {
    return '';
  }
}


// ---------------------------------------------------------------------------
// Token WhatsApp notification (owner order 25 Dec 2026)
// Staff makes a token -> the customer gets the already-approved template.
//   POST /notify/token  { name, service, when, tokenNumber, mobile }
// Fast2SMS "Send Template Message (Simple)": POST /dev/whatsapp with
// message_id + phone_number_id + numbers + variables_values (pipe joined).
// ---------------------------------------------------------------------------

async function handleNotifyToken(req, env, ip) {
  const body = await readJson(req);
  // Do shapes chalte hain: site ka { to, templateName, variables:{...} } aur
  // seedha { mobile, name, service, when, tokenNumber }.
  const vars = (body && typeof body.variables === 'object' && body.variables) || {};
  const pick = (k) => String((body && body[k]) ?? vars[k] ?? '').trim();
  const phone = String(pick('mobile') || pick('to')).replace(/\D/g, '').slice(-10);
  const name = pick('name').slice(0, 60);
  const service = pick('service').slice(0, 60);
  const when = pick('when').slice(0, 40);
  const tokenNumber = pick('tokenNumber').slice(0, 12);

  if (!PHONE_RE.test(phone) || !name || !service || !tokenNumber) {
    return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  }
  if (!env.FAST2SMS_KEY || !env.WA_MESSAGE_ID || !env.WA_PHONE_NUMBER_ID) {
    return json({ status: 'blocked', reason: 'not_configured' }, 503, env);
  }

  const dedupeKey = 'wa:' + phone + ':' + tokenNumber;
  const seen = await env.OTP_KV.get(dedupeKey);
  if (seen) return json({ status: 'duplicate', messageId: seen }, 200, env);

  const waKey = 'wa-ip:' + ip + ':' + dayKey();
  const waCount = Number((await env.OTP_KV.get(waKey)) || 0);
  if (waCount >= 30) return json({ status: 'blocked', reason: 'ip_daily' }, 429, env);

  const values = [name, service, when || '-', tokenNumber].join('|');
  const url =
    'https://www.fast2sms.com/dev/whatsapp' +
    '?message_id=' + encodeURIComponent(env.WA_MESSAGE_ID) +
    '&phone_number_id=' + encodeURIComponent(env.WA_PHONE_NUMBER_ID) +
    '&numbers=' + encodeURIComponent(phone) +
    '&variables_values=' + encodeURIComponent(values);

  let provider = { ok: false, status: 0, requestId: '' };
  try {
    const res = await fetch(url, { method: 'POST', headers: { authorization: env.FAST2SMS_KEY } });
    const data = await res.json().catch(() => ({}));
    provider = { ok: res.ok && data?.return === true, status: res.status, requestId: String(data?.request_id || '') };
  } catch {
    provider = { ok: false, status: 0, requestId: '' };
  }

  await logLine(env, { at: now(), phone: maskPhone(phone), ip: maskIp(ip), decision: provider.ok ? 'wa_sent' : 'wa_failed', providerStatus: provider.status });

  if (!provider.ok) return json({ status: 'failed', reason: 'provider_failed' }, 502, env);

  await env.OTP_KV.put(dedupeKey, provider.requestId || 'sent', { expirationTtl: 12 * 3600 });
  await env.OTP_KV.put(waKey, String(waCount + 1), { expirationTtl: 24 * 3600 });
  return json({ status: 'sent', messageId: provider.requestId }, 200, env);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ip = req.headers.get('CF-Connecting-IP') || '0.0.0.0';

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS(env) });
    if (req.method !== 'POST') return json({ status: 'blocked', reason: 'method_not_allowed', waitSeconds: 0 }, 405, env);

    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || 'https://prayagi-store-and-services.github.io';
    if (origin && origin !== allowed) {
      return json({ status: 'blocked', reason: 'bad_origin', waitSeconds: 0 }, 403, env);
    }

    if (url.pathname === '/otp/send') return handleSend(req, env, ip);
    if (url.pathname === '/notify/token') return handleNotifyToken(req, env, ip);
    if (url.pathname === '/otp/verify') return handleVerify(req, env, ip);
    return json({ status: 'blocked', reason: 'not_found', waitSeconds: 0 }, 404, env);
  },
};
