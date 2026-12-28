/* ==========================================================================
   Staff login — pure logic (koi DOM nahi, koi network nahi)
   UI (firebase/staff-login.js) yahi functions use karta hai, tests bhi.
   ========================================================================== */

export const OTP_LENGTH = 6;
export const TRIES_MAX = 5;              /* worker: verifyPhoneWindowMax = 5 */
export const TRIES_WINDOW_MS = 10 * 60 * 1000; /* worker: verifyWindowMinutes = 10 */
export const RESEND_SECONDS = 180;       /* 3 minute baad resend link */
export const OTP_VALIDITY_SECONDS = 600; /* 10 minute tak OTP valid */

/* Chaar login option. passkey abhi banaya nahi — config me false rehta hai. */
export const LOGIN_OPTIONS = Object.freeze([
  { id: 'otp', labelHi: 'मोबाइल OTP', labelEn: 'Mobile OTP', noteHi: 'WhatsApp OTP, कोई पासवर्ड नहीं', noteEn: 'WhatsApp OTP, no password' },
  { id: 'password', labelHi: 'ईमेल और पासवर्ड', labelEn: 'Email & password', noteHi: 'पासवर्ड के बाद OTP', noteEn: 'Password, then OTP' },
  { id: 'google', labelHi: 'Google', labelEn: 'Google', noteHi: 'पुराना तरीका', noteEn: 'Existing method' },
  { id: 'passkey', labelHi: 'पासकी', labelEn: 'Passkey', noteHi: 'जल्द आ रहा है', noteEn: 'Coming soon' }
]);

const DEFAULT_OPTIONS = Object.freeze({ otp: true, password: true, google: true, passkey: false });

/** Config file ko safe shape me badlo. Kuch bhi galat ho to login band (purana chalta rahe). */
export function normalizeConfig(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const opts = src.options && typeof src.options === 'object' ? src.options : {};
  const options = { ...DEFAULT_OPTIONS };
  for (const key of Object.keys(DEFAULT_OPTIONS)) {
    if (typeof opts[key] === 'boolean') options[key] = opts[key];
  }
  if (!options.otp && !options.password && !options.google) options.google = true; /* kabhi bhi login band na ho */
  return { enabled: src.enabled === true, options };
}

/** Kaunse option dikhne chahiye (order LOGIN_OPTIONS jaisa). */
export function enabledOptions(config) {
  const { options } = normalizeConfig(config);
  return LOGIN_OPTIONS.filter((o) => options[o.id]);
}

export function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '').slice(-10);
}

export function isValidPhone(value) {
  return /^[6-9][0-9]{9}$/.test(normalizePhone(value));
}

/** +91 92•• •••09 */
export function maskPhone(value) {
  const p = normalizePhone(value);
  if (p.length !== 10) return '';
  return `+91 ${p.slice(0, 2)}•• •••${p.slice(-2)}`;
}

/** 39 -> "00:39", 200 -> "03:20" */
export function formatCountdown(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

/* ---- tries (5 galat / 10 min) ------------------------------------------- */

export function freshTries(nowMs = Date.now()) {
  return { left: TRIES_MAX, windowStart: nowMs };
}

/** 10 minute window nikal gayi to tries phir se poore. */
export function triesAt(state, nowMs = Date.now()) {
  const prev = state && typeof state === 'object' ? state : {};
  const left = Number(prev.left);
  const start = Number(prev.windowStart);
  if (!Number.isFinite(left) || !Number.isFinite(start) || nowMs - start >= TRIES_WINDOW_MS) {
    return freshTries(nowMs);
  }
  return { left: Math.max(0, Math.min(TRIES_MAX, left)), windowStart: start };
}

export function noteWrongTry(state, nowMs = Date.now()) {
  const cur = triesAt(state, nowMs);
  return { left: Math.max(0, cur.left - 1), windowStart: cur.windowStart };
}

export function triesMessageHi(left) {
  const n = Math.max(0, Math.floor(Number(left) || 0));
  if (n <= 0) return 'कोशिशें पूरी — 10 मिनट बाद फिर कोशिश करें।';
  return `${n} कोशिश${n === 1 ? '' : 'ें'} बाकी`;
}

/* ---- OTP boxes ---------------------------------------------------------- */

/** "12345" -> ['1','2','3','4','5',''] */
export function digitBoxes(value, length = OTP_LENGTH) {
  const clean = String(value || '').replace(/\D/g, '').slice(0, length);
  const out = [];
  for (let i = 0; i < length; i += 1) out.push(clean[i] || '');
  return out;
}

export function cleanOtpInput(value, length = OTP_LENGTH) {
  return String(value || '').replace(/\D/g, '').slice(0, length);
}

/** 6 digit pure ho gaye -> khud verify (koi Verify button nahi). */
export function isAutoSubmitReady(value, length = OTP_LENGTH) {
  return cleanOtpInput(value, length).length === length;
}

/* ---- steps -------------------------------------------------------------- */

export const STEPS = Object.freeze(['choose', 'phone', 'preview', 'otp', 'password', 'password-set', 'done']);

/** /staff/check ka jawab -> agla step. */
export function resolveStaffCheck(result) {
  const status = String(result?.status || '');
  if (status === 'ok') {
    return {
      step: 'preview',
      name: String(result.name || ''),
      role: String(result.role || 'staff'),
      phone: normalizePhone(result.phone),
      id: String(result.id || ''),
    };
  }
  if (String(result?.reason || '') === 'not_staff') {
    return { step: 'phone', error: 'not_staff' };
  }
  return { step: 'phone', error: 'check_failed' };
}

/** /staff/password/verify ka jawab -> agla step. */
export function resolvePasswordVerify(result, tries, nowMs = Date.now()) {
  const status = String(result?.status || '');
  if (status === 'ok' && String(result?.next || '') === 'otp') return { step: 'otp', tries };
  const reason = String(result?.reason || '');
  if (reason === 'password_wrong') return { step: 'password', error: 'wrong', tries: noteWrongTry(tries, nowMs) };
  if (reason === 'password_blocked') return { step: 'password', error: 'blocked', waitSeconds: Number(result?.waitSeconds) || 0, tries };
  if (reason === 'password_not_set') return { step: 'password', error: 'not_set', tries };
  if (reason === 'not_configured') return { step: 'password', error: 'not_configured', tries };
  return { step: 'password', error: reason || 'failed', tries };
}

/** OTP verify ke jawab se UI ka state. */
export function resolveOtpVerify(result, tries, nowMs = Date.now()) {
  const status = String(result?.status || '');
  if (status === 'verified') {
    return { ok: true, customToken: String(result?.customToken || ''), tries: freshTries(nowMs) };
  }
  const reason = String(result?.reason || '');
  const waitSeconds = Number(result?.waitSeconds) || 0;
  const blocked = reason === 'phone_verify_blocked' || reason === 'ip_verify_blocked' || reason === 'phone_daily_verify';
  return {
    ok: false,
    reason: reason || 'failed',
    waitSeconds,
    tries: blocked ? { left: 0, windowStart: tries?.windowStart || nowMs } : noteWrongTry(tries, nowMs)
  };
}
