/* Pure, browser-and-Node-safe helper for token WhatsApp notifications.
 *
 * Privacy & reliability guarantees:
 * - Never logs customer mobile numbers, API keys, or raw provider responses.
 * - Never blocks or fails token creation; always returns a structured status object.
 * - Never retries permanent client errors (4xx); retries transient errors at most once.
 * - Validates Indian mobile numbers strictly (10 digits starting with 6-9).
 */

import { WHATSAPP_CONFIG } from './whatsapp-config.js';

export const WHATSAPP_STATUSES = Object.freeze([
  'not_configured',
  'queued',
  'sent',
  'failed',
]);

export function normalizeIndianMobile(raw) {
  const cleaned = String(raw || '').trim().replace(/[\s\-()]/g, '');
  return cleaned;
}

export function isValidIndianMobile(raw) {
  const cleaned = normalizeIndianMobile(raw);
  return /^[6-9][0-9]{9}$/.test(cleaned);
}

export function containsSensitiveData(raw) {
  const text = String(raw || '');
  if (!text) return false;
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(text)) return true; // Aadhaar
  if (/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/.test(text)) return true; // PAN
  if (/\b(?:\d[ -]?){13,19}\b/.test(text)) return true; // Payment card
  if (/\b(otp|ओटीपी|password|passwd|पासवर्ड)\s*(?:is|hai|है|:|=|-)?\s*[^\s,।!?]{4,40}/i.test(text)) {
    return true;
  }
  return false;
}

export function formatTokenLabel(tokenNumber) {
  const n = String(tokenNumber ?? '').replace(/^#/, '').trim();
  if (!/^[0-9]{1,5}$/.test(n)) return '';
  return `#${n}`;
}

export function sanitizeProviderMessageId(raw) {
  const val = String(raw || '').trim();
  if (!val) return '';
  return val.replace(/[^a-zA-Z0-9._\-:]/g, '').slice(0, 128);
}

export function buildWhatsappTemplatePayload({
  tokenNumber,
  mobile,
  consent,
  lang = 'hi',
  name = '',
  service = '',
  when = '',
  config = WHATSAPP_CONFIG,
}) {
  const to = normalizeIndianMobile(mobile);
  const tokLabel = formatTokenLabel(tokenNumber);
  const shopName = String(config?.senderName || 'Prayagi Store And Services').trim().slice(0, 60);
  const counterLine = lang === 'en'
    ? String(config?.counterLine || 'This token is for the counter.').slice(0, 80)
    : String(config?.counterLineHi || 'यह टोकन काउंटर पर दिखाने के लिए है।').slice(0, 80);

  if (!tokLabel) return { ok: false, reason: 'Invalid token number' };
  if (!consent) return { ok: false, reason: 'Customer consent not given' };
  if (!to) return { ok: false, reason: 'WhatsApp number not provided' };
  if (!isValidIndianMobile(to)) {
    return { ok: false, reason: 'Invalid Indian mobile number (10 digits starting with 6-9)' };
  }

  // Build ordered variables strictly from config (no prices, promises, or links).
  const valuesMap = {
    tokenNumber: tokLabel,
    shopName,
    counterLine,
    name: String(name || '').trim().slice(0, 60),
    service: String(service || '').trim().slice(0, 60),
    when: String(when || '').trim().slice(0, 60),
  };
  const keys = Array.isArray(config?.templateVariables) && config.templateVariables.length
    ? config.templateVariables
    : ['tokenNumber', 'shopName', 'counterLine'];

  const variables = {};
  for (const key of keys) {
    const val = String(valuesMap[key] ?? '').trim();
    if (containsSensitiveData(val)) {
      return { ok: false, reason: 'Blocked sensitive content in template variables' };
    }
    variables[key] = val;
  }

  return {
    ok: true,
    payload: {
      to,
      templateName: String(config?.templateName || '').trim(),
      variables,
    },
  };
}

/**
 * Evaluates whether a token can attempt WhatsApp sending BEFORE calling the endpoint,
 * so the initial Firestore token doc can be written immediately with the accurate status.
 */
export function evaluateInitialWhatsappState({
  mobile,
  consent,
  config = WHATSAPP_CONFIG,
  nowIso = new Date().toISOString(),
}) {
  const endpoint = String(config?.endpointUrl || '').trim();
  const templateName = String(config?.templateName || '').trim().slice(0, 80);
  const rawMobile = normalizeIndianMobile(mobile);

  if (!rawMobile) {
    return {
      shouldSend: false,
      record: {
        whatsappStatus: 'not_configured',
        whatsappTime: nowIso,
        whatsappTemplate: templateName,
        whatsappMessageId: '',
        whatsappReason: 'WhatsApp number not provided',
      },
    };
  }
  if (!isValidIndianMobile(rawMobile)) {
    return {
      shouldSend: false,
      record: {
        whatsappStatus: 'failed',
        whatsappTime: nowIso,
        whatsappTemplate: templateName,
        whatsappMessageId: '',
        whatsappReason: 'Invalid Indian mobile number (must be 10 digits starting with 6-9)',
      },
    };
  }
  if (!consent) {
    return {
      shouldSend: false,
      record: {
        whatsappStatus: 'not_configured',
        whatsappTime: nowIso,
        whatsappTemplate: templateName,
        whatsappMessageId: '',
        whatsappReason: 'Customer did not consent to WhatsApp message',
      },
    };
  }
  if (!endpoint) {
    return {
      shouldSend: false,
      record: {
        whatsappStatus: 'not_configured',
        whatsappTime: nowIso,
        whatsappTemplate: templateName,
        whatsappMessageId: '',
        whatsappReason: 'WhatsApp endpoint not configured',
      },
    };
  }
  if (!templateName) {
    return {
      shouldSend: false,
      record: {
        whatsappStatus: 'not_configured',
        whatsappTemplate: '',
        whatsappTime: nowIso,
        whatsappMessageId: '',
        whatsappReason: 'WhatsApp template not configured',
      },
    };
  }

  return {
    shouldSend: true,
    record: {
      whatsappStatus: 'queued',
      whatsappTime: nowIso,
      whatsappTemplate: templateName,
      whatsappMessageId: '',
      whatsappReason: 'Queued for WhatsApp notification',
    },
  };
}

function defaultSleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(fetchImpl, url, options, timeoutMs) {
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetchImpl(url, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Calls the configured Cloudflare Worker endpoint to send ONE template WhatsApp message.
 * Retries AT MOST ONCE on network error, timeout, or 5xx response.
 * Never throws and never logs the customer's phone number.
 */
export async function sendTokenWhatsappNotification({
  tokenNumber,
  mobile,
  consent,
  idToken = '',
  lang = 'hi',
  name = '',
  service = '',
  when = '',
  config = WHATSAPP_CONFIG,
  fetchImpl = globalThis.fetch,
  sleepImpl = defaultSleep,
  nowFn = () => new Date().toISOString(),
}) {
  const initial = evaluateInitialWhatsappState({
    mobile,
    consent,
    config,
    nowIso: nowFn(),
  });
  if (!initial.shouldSend) return initial.record;

  const built = buildWhatsappTemplatePayload({ tokenNumber, mobile, consent, lang, name, service, when, config });
  if (!built.ok) {
    return {
      whatsappStatus: 'failed',
      whatsappTime: nowFn(),
      whatsappTemplate: String(config?.templateName || '').slice(0, 80),
      whatsappMessageId: '',
      whatsappReason: built.reason.slice(0, 160),
    };
  }

  const baseUrl = String(config.endpointUrl).trim().replace(/\/+$/, '');
  const notifyPath = String(config.notifyPath || '').trim();
  const endpoint = baseUrl + (notifyPath.startsWith('/') ? notifyPath : (notifyPath ? '/' + notifyPath : ''));
  const timeoutMs = Number(config.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 6000;
  const retryDelayMs = Number(config.retryDelayMs) >= 0 ? Number(config.retryDelayMs) : 2500;
  const maxRetries = Math.min(Math.max(Number(config.maxRetries ?? 1), 0), 1);

  if (typeof fetchImpl !== 'function') {
    return {
      whatsappStatus: 'failed',
      whatsappTime: nowFn(),
      whatsappTemplate: built.payload.templateName.slice(0, 80),
      whatsappMessageId: '',
      whatsappReason: 'Fetch API unavailable',
    };
  }

  let lastReason = 'Notification endpoint unreachable';

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0 && retryDelayMs > 0) {
      await sleepImpl(retryDelayMs);
    }

    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        endpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
          },
          body: JSON.stringify(built.payload),
        },
        timeoutMs
      );

      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }

      if (res.ok && data && data.ok === true) {
        const status = data.status === 'queued' ? 'queued' : 'sent';
        const messageId = sanitizeProviderMessageId(data.messageId || '');
        return {
          whatsappStatus: status,
          whatsappTime: nowFn(),
          whatsappTemplate: built.payload.templateName.slice(0, 80),
          whatsappMessageId: messageId,
          whatsappReason: status === 'queued' ? 'Accepted and queued by provider' : 'Submitted to provider',
        };
      }

      // Do NOT retry permanent client errors (4xx).
      if (res.status >= 400 && res.status < 500) {
        const safeErr = typeof data?.error === 'string'
          ? data.error.replace(/\b[6-9]\d{9}\b/g, '[redacted]').slice(0, 140)
          : `Endpoint rejected request (HTTP ${res.status})`;
        return {
          whatsappStatus: 'failed',
          whatsappTime: nowFn(),
          whatsappTemplate: built.payload.templateName.slice(0, 80),
          whatsappMessageId: '',
          whatsappReason: safeErr,
        };
      }

      lastReason = `Endpoint error (HTTP ${res.status})`;
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      lastReason = isAbort ? 'Endpoint timed out' : 'Network error reaching endpoint';
    }
  }

  return {
    whatsappStatus: 'failed',
    whatsappTime: nowFn(),
    whatsappTemplate: built.payload.templateName.slice(0, 80),
    whatsappMessageId: '',
    whatsappReason: lastReason.slice(0, 160),
  };
}

export function formatBookingRefLabel(dateKey, timeKey, bookingId = '') {
  const dt = String(dateKey || '').trim();
  const tm = String(timeKey || '').trim();
  const combined = [dt, tm].filter(Boolean).join(' ').trim();
  const fallback = String(bookingId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 24);
  const raw = combined || fallback;
  return raw.replace(/[^a-zA-Z0-9#\-:/ ]/g, '').trim().slice(0, 32);
}

export function buildBookingWhatsappPayload({
  bookingId,
  date,
  time,
  mobile,
  consent,
  lang = 'hi',
  config = WHATSAPP_CONFIG,
}) {
  const to = normalizeIndianMobile(mobile);
  const refLabel = formatBookingRefLabel(date, time, bookingId);
  const shopName = String(config?.senderName || 'Prayagi Store And Services').trim().slice(0, 60);
  const counterLine = lang === 'en'
    ? String(config?.bookingCounterLine || 'Appointment request saved; confirmation comes by email too.').slice(0, 80)
    : String(config?.bookingCounterLineHi || 'अपॉइंटमेंट अनुरोध दर्ज हुआ; पुष्टि ईमेल पर भी भेजी जाएगी।').slice(0, 80);

  if (!refLabel) return { ok: false, reason: 'Invalid booking reference' };
  if (!consent) return { ok: false, reason: 'Customer consent not given' };
  if (!to) return { ok: false, reason: 'WhatsApp number not provided' };
  if (!isValidIndianMobile(to)) {
    return { ok: false, reason: 'Invalid Indian mobile number (10 digits starting with 6-9)' };
  }

  const valuesMap = {
    tokenNumber: refLabel,
    shopName,
    counterLine,
  };
  const bookingKeys = Array.isArray(config?.bookingTemplateVariables) && config.bookingTemplateVariables.length
    ? config.bookingTemplateVariables
    : ['tokenNumber', 'shopName', 'counterLine'];
  const keys = bookingKeys;

  const variables = {};
  for (const key of keys) {
    const val = String(valuesMap[key] ?? '').trim();
    if (containsSensitiveData(val)) {
      return { ok: false, reason: 'Blocked sensitive content in template variables' };
    }
    variables[key] = val;
  }

  return {
    ok: true,
    payload: {
      kind: 'booking',
      to,
      templateName: String(config?.templateName || '').trim(),
      variables,
    },
  };
}

export async function sendBookingWhatsappNotification({
  bookingId,
  date,
  time,
  mobile,
  consent,
  lang = 'hi',
  config = WHATSAPP_CONFIG,
  fetchImpl = globalThis.fetch,
  sleepImpl = defaultSleep,
  nowFn = () => new Date().toISOString(),
}) {
  const initial = evaluateInitialWhatsappState({
    mobile,
    consent,
    config,
    nowIso: nowFn(),
  });
  if (!initial.shouldSend) return initial.record;

  const built = buildBookingWhatsappPayload({ bookingId, date, time, mobile, consent, lang, config });
  if (!built.ok) {
    return {
      whatsappStatus: 'failed',
      whatsappTime: nowFn(),
      whatsappTemplate: String(config?.templateName || '').slice(0, 80),
      whatsappMessageId: '',
      whatsappReason: built.reason.slice(0, 160),
    };
  }

  const endpoint = String(config.endpointUrl).trim();
  const timeoutMs = Number(config.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 6000;
  const retryDelayMs = Number(config.retryDelayMs) >= 0 ? Number(config.retryDelayMs) : 2500;
  const maxRetries = Math.min(Math.max(Number(config.maxRetries ?? 1), 0), 1);

  if (typeof fetchImpl !== 'function') {
    return {
      whatsappStatus: 'failed',
      whatsappTime: nowFn(),
      whatsappTemplate: built.payload.templateName.slice(0, 80),
      whatsappMessageId: '',
      whatsappReason: 'Fetch API unavailable',
    };
  }

  let lastReason = 'Notification endpoint unreachable';
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0 && retryDelayMs > 0) {
      await sleepImpl(retryDelayMs);
    }
    try {
      const res = await fetchWithTimeout(
        fetchImpl,
        endpoint,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(built.payload),
        },
        timeoutMs
      );
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (res.ok && data && data.ok === true) {
        const status = data.status === 'queued' ? 'queued' : 'sent';
        const messageId = sanitizeProviderMessageId(data.messageId || '');
        return {
          whatsappStatus: status,
          whatsappTime: nowFn(),
          whatsappTemplate: built.payload.templateName.slice(0, 80),
          whatsappMessageId: messageId,
          whatsappReason: status === 'queued' ? 'Accepted and queued by provider' : 'Submitted to provider',
        };
      }
      if (res.status >= 400 && res.status < 500) {
        const safeErr = typeof data?.error === 'string'
          ? data.error.replace(/\b[6-9]\d{9}\b/g, '[redacted]').slice(0, 140)
          : `Endpoint rejected request (HTTP ${res.status})`;
        return {
          whatsappStatus: 'failed',
          whatsappTime: nowFn(),
          whatsappTemplate: built.payload.templateName.slice(0, 80),
          whatsappMessageId: '',
          whatsappReason: safeErr,
        };
      }
      lastReason = `Endpoint error (HTTP ${res.status})`;
    } catch (err) {
      const isAbort = err && err.name === 'AbortError';
      lastReason = isAbort ? 'Endpoint timed out' : 'Network error reaching endpoint';
    }
  }

  return {
    whatsappStatus: 'failed',
    whatsappTime: nowFn(),
    whatsappTemplate: built.payload.templateName.slice(0, 80),
    whatsappMessageId: '',
    whatsappReason: lastReason.slice(0, 160),
  };
}
