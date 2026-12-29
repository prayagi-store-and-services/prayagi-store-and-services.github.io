/* Pure browser-and-Node-safe client helper for server-rate-limited OTP flows.
 *
 * IMPORTANT:
 * - This module only provides UX (input check, disabled button countdown, plain Hindi text).
 * - REAL rate limiting lives strictly on the server (Cloudflare Worker /otp/send & /otp/verify).
 * - Never shows raw errors, stack traces, server details, phone numbers, or OTPs.
 * - Never uses innerHTML; writes plain text via textContent only.
 */
import { OTP_CONFIG, OTP_GLOBAL_CAP_MESSAGE_HI } from './otp-config.js';

const INDIAN_MOBILE_RE = /^[6-9][0-9]{9}$/;
const OTP6_RE = /^[0-9]{6}$/;

function cleanWaitSeconds(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.ceil(n);
}

function formatWaitDurationHi(seconds) {
  const s = cleanWaitSeconds(seconds);
  if (s <= 0) return '';
  if (s < 120) return `${s} second`;
  const mins = Math.ceil(s / 60);
  if (mins < 120) return `${mins} minute`;
  const hrs = Math.ceil(mins / 60);
  return `${hrs} ghante`;
}

export function formatOtpReasonHi(reason, waitSeconds = 0) {
  const waitText = formatWaitDurationHi(waitSeconds);
  switch (String(reason || '')) {
    case 'global_cap':
      return OTP_GLOBAL_CAP_MESSAGE_HI;
    case 'phone_cooldown':
      return waitText
        ? `Kripya ${waitText} baad OTP dobara bhejein.`
        : 'Kripya thodi der baad OTP dobara bhejein.';
    case 'phone_window':
      return waitText
        ? `Is number par abhi seema puri ho gayi hai. ${waitText} baad koshish karein.`
        : 'Is number par abhi seema puri ho gayi hai. Thodi der baad koshish karein.';
    case 'phone_daily':
      return waitText
        ? `Is number par aaj OTP ki seema puri ho gayi hai. ${waitText} baad koshish karein.`
        : 'Is number par aaj OTP ki seema puri ho gayi hai. Kal dobara koshish karein.';
    case 'phone_verify_blocked':
      return waitText
        ? `5 galat koshish ke baad yeh number ${waitText} ke liye roka gaya hai.`
        : '5 galat koshish ke baad yeh number 30 minute ke liye roka gaya hai.';
    case 'ip_window':
    case 'ip_daily':
      return waitText
        ? `Aapke network se bahut koshish ho chuki hai. ${waitText} baad koshish karein.`
        : 'Aapke network se bahut koshish ho chuki hai. Thodi der baad koshish karein.';
    case 'invalid_otp':
      return 'OTP galat ya samapt ho chuka hai. Kripya dobara jaanchein.';
    case 'invalid_input':
      return 'Kripya 10 ank ka sahi mobile number (6 se 9 se shuru) daalein.';
    case 'not_staff':
      return 'Yeh number staff list me nahi hai. Dukaan ke maalik se number judwaayein.';
    case 'not_configured':
      return 'WhatsApp OTP abhi chalu nahi hai. Kripya Google login ya counter ka upyog karein.';
    case 'provider_failed':
      return 'OTP bhejne me dikkat aayi. Kripya thodi der baad dobara koshish karein.';
    default:
      return waitText
        ? `Abhi OTP nahi bheja ja sakta. ${waitText} baad koshish karein.`
        : 'Abhi OTP nahi bheja ja sakta. Kripya thodi der baad koshish karein.';
  }
}

function safeId(raw) {
  return String(raw || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 40);
}

async function postJsonWithTimeout(fetchImpl, url, payload, timeoutMs) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      ...(controller ? { signal: controller.signal } : {}),
    });
    const data = await res.json().catch(() => null);
    return { res, data };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function resolveEndpoint(config, pathKey) {
  const base = String(config?.endpointUrl || '').trim().replace(/\/+$/, '');
  if (!base) return '';
  const suffix = String(config?.[pathKey] || '');
  return `${base}${suffix}`;
}

/* Staff login me number server (worker /staff/list) se aata hai, isliye client
   staffId bhejta hai aur phone bhejna zaroori nahi. Staff id ka shape:
   worker s_<12 hex> deta hai. */
const STAFF_ID_RE = /^s_[a-z0-9]{6,40}$/i;

export async function requestOtpGuarded({
  phone,
  staffId,
  purpose,
  config = OTP_CONFIG,
  fetchImpl = globalThis.fetch,
}) {
  const cleanPhone = String(phone || '').trim();
  const cleanStaffId = String(staffId || '').trim();
  const cleanPurpose = String(purpose || '').trim();
  const allowed = Array.isArray(config?.allowedPurposes)
    ? config.allowedPurposes
    : ['login', 'token', 'appointment'];

  const staffLogin = cleanPurpose === 'login' && STAFF_ID_RE.test(cleanStaffId);
  if ((!staffLogin && !INDIAN_MOBILE_RE.test(cleanPhone)) || !allowed.includes(cleanPurpose)) {
    return {
      status: 'blocked',
      reason: 'invalid_input',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('invalid_input', 0),
    };
  }

  const endpoint = resolveEndpoint(config, 'sendPath');
  if (!endpoint || typeof fetchImpl !== 'function') {
    return {
      status: 'blocked',
      reason: 'not_configured',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('not_configured', 0),
    };
  }

  const timeoutMs = Number(config?.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 6000;
  try {
    const { res, data } = await postJsonWithTimeout(
      fetchImpl,
      endpoint,
      staffLogin
        ? { purpose: cleanPurpose, staffId: cleanStaffId }
        : { phone: cleanPhone, purpose: cleanPurpose },
      timeoutMs
    );
    const requestId = safeId(data?.requestId);
    const waitSeconds = cleanWaitSeconds(data?.waitSeconds);

    if (res.ok && data?.status === 'allowed') {
      const cooldown = waitSeconds || Number(config?.defaultCooldownSeconds) || 60;
      return {
        status: 'allowed',
        reason: '',
        waitSeconds: cooldown,
        requestId,
        message: `OTP bhejne ki koshish ki gayi. Agla OTP ${cooldown} second baad mang sakte hain.`,
      };
    }

    const reason = String(data?.reason || (res.status === 429 ? 'phone_cooldown' : 'provider_failed'));
    return {
      status: 'blocked',
      reason,
      waitSeconds,
      requestId,
      message: formatOtpReasonHi(reason, waitSeconds),
    };
  } catch {
    return {
      status: 'blocked',
      reason: 'provider_failed',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('provider_failed', 0),
    };
  }
}

export async function verifyOtpGuarded({
  phone,
  staffId,
  purpose,
  otp,
  config = OTP_CONFIG,
  fetchImpl = globalThis.fetch,
}) {
  const cleanPhone = String(phone || '').trim();
  const cleanStaffId = String(staffId || '').trim();
  const cleanPurpose = String(purpose || '').trim();
  const cleanOtp = String(otp || '').trim();
  const allowed = Array.isArray(config?.allowedPurposes)
    ? config.allowedPurposes
    : ['login', 'token', 'appointment'];

  const staffLogin = cleanPurpose === 'login' && STAFF_ID_RE.test(cleanStaffId);
  if ((!staffLogin && !INDIAN_MOBILE_RE.test(cleanPhone)) || !allowed.includes(cleanPurpose)) {
    return {
      status: 'blocked',
      reason: 'invalid_input',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('invalid_input', 0),
    };
  }
  if (!OTP6_RE.test(cleanOtp)) {
    return {
      status: 'blocked',
      reason: 'invalid_otp',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('invalid_otp', 0),
    };
  }

  const endpoint = resolveEndpoint(config, 'verifyPath');
  if (!endpoint || typeof fetchImpl !== 'function') {
    return {
      status: 'blocked',
      reason: 'not_configured',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('not_configured', 0),
    };
  }

  const timeoutMs = Number(config?.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 6000;
  try {
    const { res, data } = await postJsonWithTimeout(
      fetchImpl,
      endpoint,
      staffLogin
        ? { purpose: cleanPurpose, staffId: cleanStaffId, otp: cleanOtp }
        : { phone: cleanPhone, purpose: cleanPurpose, otp: cleanOtp },
      timeoutMs
    );
    const requestId = safeId(data?.requestId);
    const waitSeconds = cleanWaitSeconds(data?.waitSeconds);

    if (res.ok && data?.status === 'verified') {
      const customToken = typeof data?.customToken === 'string' ? data.customToken.trim() : '';
      return {
        status: 'verified',
        reason: '',
        waitSeconds: 0,
        requestId,
        customToken,
        message: 'OTP sahi hai.',
      };
    }

    const reason = String(data?.reason || 'invalid_otp');
    return {
      status: 'blocked',
      reason,
      waitSeconds,
      requestId,
      message: formatOtpReasonHi(reason, waitSeconds),
    };
  } catch {
    return {
      status: 'blocked',
      reason: 'provider_failed',
      waitSeconds: 0,
      requestId: '',
      message: formatOtpReasonHi('provider_failed', 0),
    };
  }
}

/**
 * Reusable UI countdown controller for any OTP button on /customer/, /token/, or homepage.
 * Keeps the button disabled with a live second countdown during server cooldowns/blocks,
 * and shows plain Hindi text via textContent only.
 */
export function attachOtpButtonGuard({
  buttonEl,
  statusEl = null,
  idleLabel = '',
  cooldownLabelFn = (sec) => `${sec}s baad dobara bhejein`,
  setIntervalImpl = globalThis.setInterval,
  clearIntervalImpl = globalThis.clearInterval,
  onExpire = null,
}) {
  const defaultLabel = idleLabel || (buttonEl ? String(buttonEl.textContent || '') : '');
  let remaining = 0;
  let timer = null;

  function stopTimer() {
    if (timer !== null && typeof clearIntervalImpl === 'function') {
      clearIntervalImpl(timer);
      timer = null;
    }
  }

  function render() {
    if (!buttonEl) return;
    if (remaining > 0) {
      buttonEl.disabled = true;
      buttonEl.textContent = cooldownLabelFn(remaining);
    } else {
      buttonEl.disabled = false;
      buttonEl.textContent = defaultLabel;
    }
  }

  function setStatus(message, isError = false) {
    if (!statusEl) return;
    statusEl.textContent = String(message || '');
    if (typeof statusEl.setAttribute === 'function') {
      statusEl.setAttribute('role', isError ? 'alert' : 'status');
    }
  }

  function startCooldown(seconds, message = '', isError = false) {
    stopTimer();
    remaining = cleanWaitSeconds(seconds);
    if (message) setStatus(message, isError);
    render();
    if (remaining > 0 && typeof setIntervalImpl === 'function') {
      timer = setIntervalImpl(() => {
        remaining = Math.max(0, remaining - 1);
        render();
        if (remaining === 0) {
          stopTimer();
          if (typeof onExpire === 'function') onExpire();
        }
      }, 1000);
    }
  }

  function applyResult(result) {
    if (!result) return;
    const isBlocked = result.status === 'blocked';
    if (result.waitSeconds > 0) {
      startCooldown(result.waitSeconds, result.message, isBlocked);
    } else {
      setStatus(result.message, isBlocked);
      render();
    }
  }

  function getRemaining() {
    return remaining;
  }

  function destroy() {
    stopTimer();
  }

  return { startCooldown, applyResult, setStatus, getRemaining, destroy };
}
