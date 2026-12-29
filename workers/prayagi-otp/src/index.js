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

import staffAllowlist from '../../../data/staff-allowlist.json' with { type: 'json' };

/* Staff allowlist ek hi file se aati hai (data/staff-allowlist.json) — site bhi
   wahi file padhti hai. Yahan sirf lookup ke liye map banta hai. */
const STAFF = new Map(
  (staffAllowlist.staff || []).map((entry) => [String(entry.phone).replace(/\D/g, '').slice(-10), entry])
);

function staffFor(phone) {
  return STAFF.get(String(phone || '').replace(/\D/g, '').slice(-10)) || null;
}

/* ---------------------------------------------------------------------------
   Staff list (owner order 28 Dec 2026): number client se nahi aata.
   Ek hi list: Firestore `staff_allowlist` (owner staff UI se manage karta hai -
   name, mobile, category, active). Worker service-account token se padhta hai.
   Firestore na mile to repo ki data/staff-allowlist.json fallback hai, taaki
   staff login kabhi na toote.
   --------------------------------------------------------------------------- */
const STAFF_CACHE = { at: 0, list: [] };
const OAUTH_CACHE = { at: 0, token: '', exp: 0 };

function maskMobile(phone) {
  const p = String(phone || '').replace(/\D/g, '').slice(-10);
  return p.length === 10 ? p.slice(0, 2) + 'XXXXXX' + p.slice(-2) : '';
}

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(text)));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/* Public id: number se banaya gaya, par wapas number nahi nikalta. */
async function staffIdFor(phone) {
  return 's_' + (await sha256Hex('prayagi-staff:' + String(phone).replace(/\D/g, '').slice(-10))).slice(0, 12);
}

async function googleAccessToken(env, scope) {
  const at = now();
  if (OAUTH_CACHE.token && OAUTH_CACHE.exp > at + 60) return OAUTH_CACHE.token;
  const email = String(env?.FIREBASE_CLIENT_EMAIL || '').trim();
  const pem = String(env?.FIREBASE_PRIVATE_KEY || '').trim();
  if (!email || !pem) return '';
  const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const payload = base64UrlEncodeJson({ iss: email, scope, aud: 'https://oauth2.googleapis.com/token', iat: at, exp: at + 3600 });
  const input = `${header}.${payload}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(pem),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(input));
  const assertion = `${input}.${base64UrlEncodeBytes(new Uint8Array(sig))}`;
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body:
      'grant_type=' + encodeURIComponent('urn:ietf:params:oauth:grant-type:jwt-bearer') +
      '&assertion=' + encodeURIComponent(assertion),
  });
  const data = await res.json().catch(() => ({}));
  const token = String(data?.access_token || '');
  if (!token) return '';
  OAUTH_CACHE.token = token;
  OAUTH_CACHE.at = at;
  OAUTH_CACHE.exp = at + Number(data?.expires_in || 3600);
  return token;
}

/* Firestore staff_allowlist -> [{ id, phone, name, category, email }].
   Sirf active + mobile wale. 60s cache (per isolate). */
async function readStaffList(env) {
  const at = now();
  if (STAFF_CACHE.list.length && at - STAFF_CACHE.at < 60) return STAFF_CACHE.list;
  const project = firebaseProjectId(env);
  let list = [];
  try {
    const token = await googleAccessToken(env, 'https://www.googleapis.com/auth/datastore');
    if (token && project) {
      const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents/staff_allowlist?pageSize=100`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (res.ok) {
        const data = await res.json().catch(() => ({}));
        list = (data?.documents || [])
          .map((doc) => {
            const f = doc?.fields || {};
            const str = (k) => String((f[k] && f[k].stringValue) || '').trim();
            const active = f.active ? f.active.booleanValue === true : false;
            return {
              email: str('email'),
              name: str('name'),
              category: str('category'),
              phone: str('mobile').replace(/\D/g, '').slice(-10),
              active,
            };
          })
          .filter((s) => s.active && PHONE_RE.test(s.phone));
      }
    }
  } catch {
    /* fallback niche */
  }
  if (!list.length) {
    list = (staffAllowlist.staff || [])
      .map((s) => ({
        email: '',
        name: String(s.name || ''),
        category: String(s.role || ''),
        phone: String(s.phone || '').replace(/\D/g, '').slice(-10),
        active: true,
      }))
      .filter((s) => PHONE_RE.test(s.phone));
  }
  for (const s of list) s.id = await staffIdFor(s.phone);
  STAFF_CACHE.at = at;
  STAFF_CACHE.list = list;
  return list;
}

async function staffForPhone(env, phone) {
  const p = String(phone || '').replace(/\D/g, '').slice(-10);
  if (!PHONE_RE.test(p)) return null;
  const list = await readStaffList(env);
  return list.find((s) => s.phone === p) || null;
}

/* staffId pehle, phone sirf backward compatibility ke liye (site purana
   version bhej raha ho). Number hamesha list se hi aata hai. */
async function resolveStaff(env, body) {
  const staffId = String(body?.staffId || '').trim();
  const list = await readStaffList(env);
  if (staffId) return list.find((s) => s.id === staffId) || null;
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  if (!PHONE_RE.test(phone)) return null;
  return list.find((s) => s.phone === phone) || null;
}

const NOT_STAFF_MESSAGE_HI = 'Ye number staff list me nahi hai.';

const LIMITS = {
  phoneCooldownSeconds: 60,
  phoneWindowMinutes: 15,
  phoneWindowMax: 3,
  phoneDailyMax: 5,
  phoneVerifyFailMax: 5,
  phoneVerifyBlockMinutes: 10,
  ipWindowMinutes: 10,
  ipWindowMax: 5,
  ipDailyMax: 20,
  /* Staff login OTP par alag (kade) send limits — owner order 26 Dec 2026. */
  staffPhoneWindowMinutes: 10,
  staffIpWindowMinutes: 60,
  staffIpWindowMax: 10,
  globalDailyMax: 200,
  /* Verify attempts: OTP check se PEHLE ginte hain (reel ka fix).
     4-digit OTP ke 10,000 combination hote hain, isliye bina ginti ke bot
     seconds me tod deta hai. Ye teen seemayein alag-alag attack shape rokhti hain. */
  verifyWindowMinutes: 10,
  verifyPhoneWindowMax: 5,
  verifyIpWindowMax: 20,
  verifyDailyMax: 40,
};

/* Lockout par user ko saaf batao ki kitni der baad try karna hai. */
const VERIFY_LOCK_MESSAGE_HI = 'Bahut zyada galat koshish. 10 minute baad dobara koshish karein.';
const VERIFY_DAILY_MESSAGE_HI = 'Aaj OTP ki koshish ki seema puri ho gayi. Kal dobara koshish karein.';

/* Password hashing (owner order 26 Dec 2026): PBKDF2-SHA256, per-user random
   salt, constant-time compare. Iterations env se aate hain kyunki Cloudflare
   free tier par CPU time seemit hai — deploy ke waqt PBKDF2_ITERATIONS set karo.
   Plaintext password kabhi log/analytics/error me nahi jata. */
/* Password: PBKDF2 browser me chalta hai (600k iterations — free-tier CPU bachane
   ke liye). Worker tak sirf derived key aati hai; worker usko PEPPER ke saath HMAC
   karke store karta hai. Plaintext password worker tak aata hi nahi.
   PEPPER Worker secret (env.PASSWORD_PEPPER) me — KV me kabhi nahi. */
const PASSWORD = {
  derivedBytes: 32,
  failMax: 5,
  blockMinutes: 10,
  otpMarkerTtlSeconds: 600,
};

const PURPOSES = new Set(['login', 'token', 'appointment']);
const OTP_RE = /^[0-9]{4,10}$/;
const PHONE_RE = /^[6-9][0-9]{9}$/;

const CORS = (env) => ({
  'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN || 'https://prayagi-store-and-services.github.io',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  /* Authorization: staff ka Firebase ID token (/notify/token). Iske bina
     browser ka preflight hi fail ho jata hai. */
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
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

function b64FromBytes(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function bytesFromB64(text) {
  const binary = atob(String(text || ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

function passwordPepper(env) {
  return String(env?.PASSWORD_PEPPER || '').trim();
}

function isDerivedKey(value) {
  const text = String(value || '');
  if (!text || text.length < 20) return false;
  try {
    return bytesFromB64(text).length === PASSWORD.derivedBytes;
  } catch {
    return false;
  }
}

/* Constant-time compare — verifier dono taraf same length (b64 HMAC). */
function sameSecret(a, b) {
  const x = String(a || '');
  const y = String(b || '');
  let diff = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i += 1) {
    diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function derivedProblem(derived) {
  return isDerivedKey(derived) ? '' : 'bad_derived_key';
}

/* Server-side verifier: HMAC-SHA256(derivedKey, PEPPER). KV dump hone par bhi
   pepper ke bina verify nahi ho sakta. */
async function derivedVerifier(env, derivedKey) {
  const pepper = passwordPepper(env);
  if (!pepper) throw new Error('PASSWORD_PEPPER missing');
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(pepper),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, bytesFromB64(derivedKey));
  return b64FromBytes(new Uint8Array(sig));
}

/* Per-user salt. Staff ke liye random (stored); ajnabi number par bhi salt banti
   hai taaki response shape same rahe. */
async function saltForPhone(env, phone) {
  const record = await env.OTP_KV.get(`staff_salt:${phone}`, { type: 'json' });
  if (record && record.salt) return record.salt;
  const fresh = b64FromBytes(crypto.getRandomValues(new Uint8Array(16)));
  await env.OTP_KV.put(`staff_salt:${phone}`, JSON.stringify({ salt: fresh }), { expirationTtl: 90 * 24 * 3600 });
  return fresh;
}

function base64UrlEncodeBytes(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_');
}

function base64UrlEncodeJson(value) {
  return base64UrlEncodeBytes(new TextEncoder().encode(JSON.stringify(value)));
}

function pemToArrayBuffer(pem) {
  const b64 = String(pem || '')
    .replace(/\\n/g, '\n')
    .replace(/-----BEGIN [A-Z ]+-----/g, '')
    .replace(/-----END [A-Z ]+-----/g, '')
    .replace(/\s+/g, '');
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

async function mintFirebaseCustomToken({ clientEmail, privateKeyPem, uid, claims, nowMs = Date.now() }) {
  const email = String(clientEmail || '').trim();
  const rawPem = String(privateKeyPem || '').trim();
  if (!email || !rawPem) throw new Error('Firebase custom-token signing is not configured');
  const issuedAt = Math.floor(nowMs / 1000);
  const header = base64UrlEncodeJson({ alg: 'RS256', typ: 'JWT' });
  const payload = base64UrlEncodeJson({
    iss: email,
    sub: email,
    aud: 'https://identitytoolkit.googleapis.com/google.identity.identitytoolkit.v1.IdentityToolkit',
    iat: issuedAt,
    exp: issuedAt + 3600,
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
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(signingInput)
  );
  return `${signingInput}.${base64UrlEncodeBytes(new Uint8Array(signature))}`;
}

async function otpFirebaseUid(phone) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(phone));
  const hex = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  return `otp_${hex.slice(0, 24)}`;
}

/* ---------------------------------------------------------------------------
   Auth: /notify/token sirf staff ke liye.
   Site public hai, isliye koi shared secret site me nahi rakha ja sakta.
   Staff page Firebase se sign-in hota hai - wahi ID token yahan verify hota
   hai (Google ke public keys se RS256). Token ka verifiedMobile staff
   allowlist me hona chahiye, warna 403.
   --------------------------------------------------------------------------- */
const GOOGLE_JWKS_URL = 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';
let jwksCache = { at: 0, keys: [] };

function firebaseProjectId(env) {
  const explicit = String((env && env.FIREBASE_PROJECT_ID) || '').trim();
  if (explicit) return explicit;
  const email = String((env && env.FIREBASE_CLIENT_EMAIL) || '').trim();
  const m = email.match(/@([^.]+)\.iam\.gserviceaccount\.com$/);
  return m ? m[1] : '';
}

function b64UrlToBytes(text) {
  const s = String(text || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = s.length % 4 ? '='.repeat(4 - (s.length % 4)) : '';
  return bytesFromB64(s + pad);
}

function b64UrlToJson(text) {
  return JSON.parse(new TextDecoder().decode(b64UrlToBytes(text)));
}

async function googleSigningKeys() {
  const at = now();
  if (jwksCache.keys.length && at - jwksCache.at < 3600) return jwksCache.keys;
  const res = await fetch(GOOGLE_JWKS_URL, { cf: { cacheTtl: 3600 } });
  if (!res.ok) return jwksCache.keys;
  const data = await res.json().catch(() => ({}));
  const keys = Array.isArray(data && data.keys) ? data.keys : [];
  if (keys.length) jwksCache = { at, keys };
  return keys;
}

/* Returns claims jab token asli ho, warna null. Koi bhi shaq ho to null. */
async function verifyFirebaseIdToken(env, idToken) {
  const parts = String(idToken || '').split('.');
  if (parts.length !== 3) return null;
  let header;
  let payload;
  try {
    header = b64UrlToJson(parts[0]);
    payload = b64UrlToJson(parts[1]);
  } catch {
    return null;
  }
  if (!header || header.alg !== 'RS256' || !header.kid) return null;
  const project = firebaseProjectId(env);
  if (!project) return null;
  const keys = await googleSigningKeys();
  const jwk = keys.find((k) => k.kid === header.kid);
  if (!jwk) return null;
  let valid = false;
  try {
    const key = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    valid = await crypto.subtle.verify(
      'RSASSA-PKCS1-v1_5',
      key,
      b64UrlToBytes(parts[2]),
      new TextEncoder().encode(parts[0] + '.' + parts[1])
    );
  } catch {
    return null;
  }
  if (!valid) return null;
  const at = now();
  if (!payload || payload.aud !== project) return null;
  if (payload.iss !== 'https://securetoken.google.com/' + project) return null;
  if (!payload.sub || !payload.exp || payload.exp < at) return null;
  if (payload.iat && payload.iat > at + 300) return null;
  return payload;
}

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
async function checkLimits(env, phone, ip, purpose) {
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

  const isStaffLogin = purpose === 'login';
  const phoneWindowMinutes = isStaffLogin ? LIMITS.staffPhoneWindowMinutes : LIMITS.phoneWindowMinutes;
  const windowSends = recent(sends, phoneWindowMinutes * 60, at);
  if (windowSends.length >= LIMITS.phoneWindowMax) {
    return {
      allowed: false,
      reason: 'phone_window',
      waitSeconds: phoneWindowMinutes * 60 - (at - Math.min(...windowSends)),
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

  const ipWindowMinutes = isStaffLogin ? LIMITS.staffIpWindowMinutes : LIMITS.ipWindowMinutes;
  const ipWindowMax = isStaffLogin ? LIMITS.staffIpWindowMax : LIMITS.ipWindowMax;
  const ipWindow = recent(ipSends, ipWindowMinutes * 60, at);
  if (ipWindow.length >= ipWindowMax) {
    return {
      allowed: false,
      reason: 'ip_window',
      waitSeconds: ipWindowMinutes * 60 - (at - Math.min(...ipWindow)),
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
  let phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const purpose = String(body?.purpose || '').trim();

  /* Staff login OTP: number client se nahi, staff list se. staffId aaya ho to
     usi se resolve, warna purana phone (sirf tab jab wo list me ho). */
  if (purpose === 'login') {
    const staff = await resolveStaff(env, body);
    if (!staff) {
      await logLine(env, { at: now(), phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'not_staff' });
      return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI, waitSeconds: 0 }, 403, env);
    }
    phone = staff.phone;
  }

  if (!PHONE_RE.test(phone) || !PURPOSES.has(purpose)) {
    return json({ status: 'blocked', reason: 'bad_request', waitSeconds: 0 }, 400, env);
  }

  const check = await checkLimits(env, phone, ip, purpose);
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

/* Number allowlist me hai ya nahi — OTP bhejne se pehle preview ke liye.
   Naam/role sirf allowlisted number par hi lautate hain. */
async function handleStaffCheck(req, env) {
  const body = await readJson(req);
  const staff = await resolveStaff(env, body);
  if (!staff) {
    await logLine(env, { at: now(), decision: 'staff_check_failed' });
    return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI, waitSeconds: 0 }, 403, env);
  }
  return json(
    { status: 'ok', id: staff.id, name: staff.name, role: staff.category || 'staff', phone: maskMobile(staff.phone) },
    200,
    env
  );
}

/* Login screen ke liye list: sirf id, naam aur masked number. Poora number
   ya email kabhi bahar nahi jaata. */
async function handleStaffList(req, env) {
  const list = await readStaffList(env);
  return json(
    {
      status: 'ok',
      staff: list.map((s) => ({ id: s.id, name: s.name, masked: maskMobile(s.phone) })),
    },
    200,
    env
  );
}

/* ---------------------------------------------------------------------------
   Staff password (email+password route ka base). Firebase Auth me password
   nahi jata — hash yahan KV me rehta hai: staff_auth:<phone>
   { salt, hash, iterations, updatedAt }
   --------------------------------------------------------------------------- */
async function staffOtpMarker(env, phone) {
  return (await env.OTP_KV.get(`staff_otp:${phone}`, { type: 'json' })) || null;
}

async function readPasswordRecord(env, phone) {
  return (await env.OTP_KV.get(`staff_auth:${phone}`, { type: 'json' })) || null;
}

async function writePasswordRecord(env, phone, derivedKey) {
  const verifier = await derivedVerifier(env, derivedKey);
  const record = { verifier, updatedAt: now(), iterations: Number(env?.PBKDF2_ITERATIONS || 600000) };
  await env.OTP_KV.put(`staff_auth:${phone}`, JSON.stringify(record));
  return record;
}

/* Password kitni der me galat try hui — 5 galat par 10 min block. */
async function passwordFailState(env, phone) {
  const at = now();
  const key = `pwfail:${phone}`;
  const state = (await env.OTP_KV.get(key, { type: 'json' })) || { fails: 0, blockedUntil: 0 };
  return { at, key, state };
}

async function notePasswordFail(env, phone) {
  const { at, key, state } = await passwordFailState(env, phone);
  const fails = Number(state.fails || 0) + 1;
  const blockedUntil = fails >= PASSWORD.failMax ? at + PASSWORD.blockMinutes * 60 : Number(state.blockedUntil || 0);
  await env.OTP_KV.put(key, JSON.stringify({ fails, blockedUntil }), {
    expirationTtl: PASSWORD.blockMinutes * 60 + 3600,
  });
  return { fails, blockedUntil };
}

async function clearPasswordFails(env, phone) {
  await env.OTP_KV.delete(`pwfail:${phone}`);
}

async function verifyPasswordRecord(env, phone, derivedKey) {
  const record = await readPasswordRecord(env, phone);
  if (!record) return { ok: false, reason: 'password_not_set' };
  const verifier = await derivedVerifier(env, derivedKey);
  return { ok: sameSecret(verifier, record.verifier), record };
}

/* Salt + iterations: browser isi se PBKDF2 (600k) chalata hai. Plaintext
   password worker tak kabhi nahi aata. */
async function handlePasswordSalt(req, env, url) {
  let phone = '';
  if (req.method === 'GET') {
    phone = String(url.searchParams.get('phone') || '');
  } else {
    const body = await readJson(req);
    phone = String(body?.phone || '');
  }
  phone = phone.replace(/\D/g, '').slice(-10);
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) {
    return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  }
  const salt = await saltForPhone(env, phone);
  return json(
    { status: 'ok', salt, iterations: Number(env?.PBKDF2_ITERATIONS || 600000), algorithm: 'PBKDF2-SHA256' },
    200,
    env
  );
}

/* GET jaise state check ke liye POST — password hai ya nahi (sirf allowlisted). */
async function handlePasswordState(req, env) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  const record = await readPasswordRecord(env, phone);
  return json({ status: 'ok', set: Boolean(record), updatedAt: record ? record.updatedAt : 0 }, 200, env);
}

/* Pehli baar password set karna — sirf OTP ke baad (marker worker khud lagata hai). */
async function handlePasswordSet(req, env) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const derived = String(body?.derived || '');
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  const problem = derivedProblem(derived);
  if (problem) return json({ status: 'blocked', reason: problem }, 400, env);
  if (!passwordPepper(env)) return json({ status: 'blocked', reason: 'not_configured' }, 503, env);
  if (!(await staffOtpMarker(env, phone))) {
    return json({ status: 'blocked', reason: 'otp_required', message: 'Pehle WhatsApp OTP verify karein.' }, 403, env);
  }
  const existing = await readPasswordRecord(env, phone);
  if (existing) return json({ status: 'blocked', reason: 'password_exists' }, 409, env);
  await writePasswordRecord(env, phone, derived);
  await env.OTP_KV.delete(`staff_otp:${phone}`);
  await logLine(env, { at: now(), phone: maskPhone(phone), decision: 'password_set' });
  return json({ status: 'ok', set: true }, 200, env);
}

/* Email+password login ka pehla hissa: password verify (5 galat → 10 min). */
async function handlePasswordVerify(req, env) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const derived = String(body?.derived || '');
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  if (!isDerivedKey(derived)) return json({ status: 'blocked', reason: 'bad_derived_key' }, 400, env);
  if (!passwordPepper(env)) return json({ status: 'blocked', reason: 'not_configured' }, 503, env);

  const { at, state } = await passwordFailState(env, phone);
  if (state.blockedUntil && at < state.blockedUntil) {
    return json(
      { status: 'blocked', reason: 'password_blocked', waitSeconds: state.blockedUntil - at, message: '5 galat koshish. 10 minute baad try karein.' },
      429,
      env
    );
  }
  const result = await verifyPasswordRecord(env, phone, derived);
  if (result.reason === 'password_not_set') {
    return json({ status: 'blocked', reason: 'password_not_set', waitSeconds: 0 }, 409, env);
  }
  if (!result.ok) {
    const fail = await notePasswordFail(env, phone);
    await logLine(env, { at, phone: maskPhone(phone), decision: 'password_wrong', fails: fail.fails });
    return json(
      {
        status: 'blocked',
        reason: fail.fails >= PASSWORD.failMax ? 'password_blocked' : 'password_wrong',
        waitSeconds: fail.fails >= PASSWORD.failMax ? PASSWORD.blockMinutes * 60 : 0,
      },
      401,
      env
    );
  }
  await clearPasswordFails(env, phone);
  await logLine(env, { at, phone: maskPhone(phone), decision: 'password_ok' });
  return json({ status: 'ok', next: 'otp' }, 200, env);
}

/* Change: purana password + naya password + OTP marker (dono zaroori). */
async function handlePasswordChange(req, env) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const oldDerived = String(body?.oldDerived || '');
  const newDerived = String(body?.newDerived || '');
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  const problem = derivedProblem(newDerived);
  if (problem) return json({ status: 'blocked', reason: problem }, 400, env);
  if (!isDerivedKey(oldDerived)) return json({ status: 'blocked', reason: 'bad_derived_key' }, 400, env);
  if (!passwordPepper(env)) return json({ status: 'blocked', reason: 'not_configured' }, 503, env);

  const { at, state } = await passwordFailState(env, phone);
  if (state.blockedUntil && at < state.blockedUntil) {
    return json({ status: 'blocked', reason: 'password_blocked', waitSeconds: state.blockedUntil - at }, 429, env);
  }
  const result = await verifyPasswordRecord(env, phone, oldDerived);
  if (!result.ok) {
    const fail = await notePasswordFail(env, phone);
    return json(
      { status: 'blocked', reason: fail.fails >= PASSWORD.failMax ? 'password_blocked' : 'password_wrong', waitSeconds: fail.fails >= PASSWORD.failMax ? PASSWORD.blockMinutes * 60 : 0 },
      401,
      env
    );
  }
  if (!(await staffOtpMarker(env, phone))) {
    return json({ status: 'blocked', reason: 'otp_required', message: 'Pehle WhatsApp OTP verify karein.' }, 403, env);
  }
  await writePasswordRecord(env, phone, newDerived);
  await env.OTP_KV.delete(`staff_otp:${phone}`);
  await clearPasswordFails(env, phone);
  await logLine(env, { at, phone: maskPhone(phone), decision: 'password_changed' });
  return json({ status: 'ok', changed: true }, 200, env);
}

/* Reset: purana password NAHI chahiye — sirf OTP marker + naya password. */
async function handlePasswordReset(req, env) {
  const body = await readJson(req);
  const phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const newDerived = String(body?.newDerived || '');
  if (!PHONE_RE.test(phone)) return json({ status: 'blocked', reason: 'bad_request' }, 400, env);
  if (!(await staffForPhone(env, phone))) return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI }, 403, env);
  const problem = derivedProblem(newDerived);
  if (problem) return json({ status: 'blocked', reason: problem }, 400, env);
  if (!passwordPepper(env)) return json({ status: 'blocked', reason: 'not_configured' }, 503, env);
  if (!(await staffOtpMarker(env, phone))) {
    return json({ status: 'blocked', reason: 'otp_required', message: 'Pehle WhatsApp OTP verify karein.' }, 403, env);
  }
  await writePasswordRecord(env, phone, newDerived);
  await env.OTP_KV.delete(`staff_otp:${phone}`);
  await clearPasswordFails(env, phone);
  await logLine(env, { at: now(), phone: maskPhone(phone), decision: 'password_reset' });
  return json({ status: 'ok', reset: true }, 200, env);
}

async function handleVerify(req, env, ip) {
  const body = await readJson(req);
  let phone = String(body?.phone || '').replace(/\D/g, '').slice(-10);
  const purpose = String(body?.purpose || '').trim();
  const otp = String(body?.otp || '').trim();

  /* Staff login verify: number client se nahi, staff list se (send ke jaisa hi).
     staffId aaya to usi se resolve, warna purana phone (list me ho tab hi). */
  if (purpose === 'login') {
    const staff = await resolveStaff(env, body);
    if (!staff) {
      await logLine(env, { at: now(), phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verify_not_staff' });
      return json({ status: 'blocked', reason: 'not_staff', message: NOT_STAFF_MESSAGE_HI, waitSeconds: 0 }, 403, env);
    }
    phone = staff.phone;
  }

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
  // Do not consume the provider OTP unless this Worker can also create the
  // Firebase session required by Firestore security rules.
  if (!env.FIREBASE_CLIENT_EMAIL || !env.FIREBASE_PRIVATE_KEY) {
    return json({ status: 'blocked', reason: 'auth_not_configured', waitSeconds: 0 }, 503, env);
  }

  /* --- Attempt budget: OTP check se PEHLE ------------------------------
     Har verify koshish (sahi ya galat) pehle ginti me aati hai, phir provider
     ko bheji jaati hai. Isse parallel requests ka burst bhi nahi bachta, aur
     resend (/otp/send) in counters ko chhoota nahi. */
  const attempts = recent(phoneState.attempts || [], 24 * 3600, at);
  const ipvKey = `ipv:${ip}:${dayKey()}`;
  const ipvState = (await env.OTP_KV.get(ipvKey, { type: 'json' })) || { attempts: [] };
  const ipAttempts = recent(ipvState.attempts || [], 24 * 3600, at);
  const windowAttempts = recent(attempts, LIMITS.verifyWindowMinutes * 60, at);
  const ipWindowAttempts = recent(ipAttempts, LIMITS.verifyWindowMinutes * 60, at);
  const waitFor = (list) =>
    Math.max(1, LIMITS.verifyWindowMinutes * 60 - (at - Math.min(...list)));

  if (attempts.length >= LIMITS.verifyDailyMax) {
    await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verify_daily_cap', attempts: attempts.length });
    return json(
      { status: 'blocked', reason: 'phone_daily_verify', waitSeconds: 0, message: VERIFY_DAILY_MESSAGE_HI },
      429,
      env
    );
  }
  if (windowAttempts.length >= LIMITS.verifyPhoneWindowMax) {
    const until = at + LIMITS.verifyWindowMinutes * 60;
    await env.OTP_KV.put(
      phoneKey,
      JSON.stringify({ ...phoneState, attempts, fails: Number(phoneState.fails || 0), blockedUntil: until }),
      { expirationTtl: 24 * 3600 + 3600 }
    );
    await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verify_locked', attempts: windowAttempts.length });
    return json(
      { status: 'blocked', reason: 'phone_verify_blocked', waitSeconds: waitFor(windowAttempts), message: VERIFY_LOCK_MESSAGE_HI },
      429,
      env
    );
  }
  if (ipWindowAttempts.length >= LIMITS.verifyIpWindowMax) {
    await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verify_ip_locked', attempts: ipWindowAttempts.length });
    return json(
      { status: 'blocked', reason: 'ip_verify_blocked', waitSeconds: waitFor(ipWindowAttempts), message: VERIFY_LOCK_MESSAGE_HI },
      429,
      env
    );
  }
  /* Koshish pehle reserve karo, phir provider ko bhejo. */
  const attemptsWithThis = [...attempts, at];
  await env.OTP_KV.put(
    phoneKey,
    JSON.stringify({ ...phoneState, sends: phoneState.sends || [], attempts: attemptsWithThis }),
    { expirationTtl: 24 * 3600 + 3600 }
  );
  await env.OTP_KV.put(ipvKey, JSON.stringify({ attempts: [...ipAttempts, at] }), {
    expirationTtl: 24 * 3600 + 3600,
  });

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
    /* Lock lagana ab attempt-window ka kaam hai (upar), yahan sirf ginti. */
    const fails = Number(phoneState.fails || 0) + 1;
    await env.OTP_KV.put(
      phoneKey,
      JSON.stringify({ ...phoneState, attempts: attemptsWithThis, fails, blockedUntil: Number(phoneState.blockedUntil || 0) }),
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

  let customToken = '';
  try {
    customToken = await mintFirebaseCustomToken({
      clientEmail: env.FIREBASE_CLIENT_EMAIL,
      privateKeyPem: env.FIREBASE_PRIVATE_KEY,
      uid: await otpFirebaseUid(phone),
      claims: { otpVerified: true, verifiedMobile: phone, otpPurpose: purpose },
      nowMs: at * 1000,
    });
  } catch {
    await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'token_mint_failed' });
    return json({ status: 'blocked', reason: 'auth_not_configured', waitSeconds: 0 }, 503, env);
  }

  /* Sahi OTP: phone ka attempt budget saaf — asli customer lock nahi rehta. */
  await env.OTP_KV.put(
    phoneKey,
    JSON.stringify({ sends: phoneState.sends || [], attempts: [], fails: 0, blockedUntil: 0 }),
    { expirationTtl: 24 * 3600 + 3600 }
  );
  /* Staff login OTP verify hua — 10 minute ke liye marker, taaki password
     set/reset/change sirf OTP ke baad hi ho sake (server par enforce). */
  if (purpose === 'login') {
    await env.OTP_KV.put(
      `staff_otp:${phone}`,
      JSON.stringify({ at, ip: maskIp(ip) }),
      { expirationTtl: PASSWORD.otpMarkerTtlSeconds }
    );
  }

  await logLine(env, { at, phone: maskPhone(phone), ip: maskIp(ip), purpose, decision: 'verified' });
  return json({ status: 'verified', waitSeconds: 0, customToken }, 200, env);
}


export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const ip = req.headers.get('CF-Connecting-IP') || '0.0.0.0';

    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS(env) });
    if (req.method === 'GET' && url.pathname === '/staff/password/salt') {
      return handlePasswordSalt(req, env, url);
    }
    if (req.method !== 'POST') return json({ status: 'blocked', reason: 'method_not_allowed', waitSeconds: 0 }, 405, env);

    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGIN || 'https://prayagi-store-and-services.github.io';
    if (origin && origin !== allowed) {
      return json({ status: 'blocked', reason: 'bad_origin', waitSeconds: 0 }, 403, env);
    }

    if (url.pathname === '/staff/list') return handleStaffList(req, env);
    if (url.pathname === '/staff/check') return handleStaffCheck(req, env);
    if (url.pathname === '/staff/password/salt') return handlePasswordSalt(req, env, url);
    if (url.pathname === '/staff/password/state') return handlePasswordState(req, env);
    if (url.pathname === '/staff/password/set') return handlePasswordSet(req, env);
    if (url.pathname === '/staff/password/verify') return handlePasswordVerify(req, env);
    if (url.pathname === '/staff/password/change') return handlePasswordChange(req, env);
    if (url.pathname === '/staff/password/reset') return handlePasswordReset(req, env);
    if (url.pathname === '/otp/send') return handleSend(req, env, ip);
    if (url.pathname === '/notify/token') return handleNotifyToken(req, env, ip);
    if (url.pathname === '/otp/verify') return handleVerify(req, env, ip);
    return json({ status: 'blocked', reason: 'not_found', waitSeconds: 0 }, 404, env);
  },
};

// ---------------------------------------------------------------------------
// Token WhatsApp notification (owner order 25 Dec 2026)
// Staff makes a token -> the customer gets the already-approved template.
//   POST /notify/token  { name, service, when, tokenNumber, mobile }
// Fast2SMS "Send Template Message (Simple)": POST /dev/whatsapp with
// message_id + phone_number_id + numbers + variables_values (pipe joined).
// ---------------------------------------------------------------------------

async function handleNotifyToken(req, env, ip) {
  /* Auth sabse pehle: bina verified staff token ke koi message nahi jayega. */
  const authHeader = String(req.headers.get('Authorization') || '');
  const idToken = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  if (!idToken) return json({ status: 'blocked', reason: 'unauthorized' }, 401, env);
  const claims = await verifyFirebaseIdToken(env, idToken);
  if (!claims) return json({ status: 'blocked', reason: 'unauthorized' }, 401, env);
  const callerPhone = String(claims.verifiedMobile || claims.phone_number || '').replace(/\D/g, '').slice(-10);
  if (!callerPhone) return json({ status: 'blocked', reason: 'unauthorized' }, 401, env);

  const body = await readJson(req);
  // Do shapes chalte hain: site ka { to, templateName, variables:{...} } aur
  // seedha { mobile, name, service, when, tokenNumber }.
  const vars = (body && typeof body.variables === 'object' && body.variables) || {};
  const pick = (k) => String((body && body[k]) ?? vars[k] ?? '').trim();
  const phone = String(pick('mobile') || pick('to')).replace(/\D/g, '').slice(-10);

  /* Staff kisi bhi number ko bhej sakta hai; aam signed-in user sirf apne hi number ko. */
  if (!(await staffForPhone(env, callerPhone)) && phone !== callerPhone) {
    return json({ status: 'blocked', reason: 'forbidden_number' }, 403, env);
  }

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
