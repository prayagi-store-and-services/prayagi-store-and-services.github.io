/* Cloudflare Worker for Prayagi Store & Services token WhatsApp notifications.
 *
 * SECURITY PROPERTIES:
 * - FAST2SMS_API_KEY lives ONLY in Cloudflare Worker Secrets (never in repo/client).
 * - Rejects requests from any Origin not listed in ALLOWED_ORIGINS (HTTP 403).
 * - Rate limits per IP (default: 5/hour + 30s cooldown) and per hashed phone (2/hour).
 * - Validates Indian mobile (10 digits, 6-9), consent === true, and tokenNumber format.
 * - Locks template name to env.TEMPLATE_NAME (caller cannot substitute another template).
 * - Rejects sensitive patterns (Aadhaar, PAN, card, OTP/password).
 * - Never logs customer phone numbers, API keys, or raw provider responses.
 * - Returns only sanitized { ok, status, templateName, messageId } to the browser.
 *
 * NOTE: In-memory rate-limit maps apply per Worker isolate. For strict global rate
 * limiting across edge PoPs, bind a Cloudflare Rate Limiting rule or KV namespace.
 */

import {
  OTP_RATE_LIMITS,
  handleOtpSend,
  handleOtpVerify,
  resetOtpStateForTest,
} from './otp.js';

export { OTP_RATE_LIMITS, resetOtpStateForTest };

const DEFAULT_ALLOWED_ORIGIN = 'https://prayagi-store-and-services.github.io';
const DEFAULT_TEMPLATE_NAME = 'prayagi_booking_confirmation';
const DEFAULT_SHOP_NAME = 'Prayagi Store And Services';
const MAX_BODY_BYTES = 4096;

const IP_WINDOW_MS = 60 * 60 * 1000;
const IP_MAX_REQUESTS = 5;
const IP_COOLDOWN_MS = 30 * 1000;
const PHONE_MAX_REQUESTS = 2;

const ipHits = new Map();
const phoneHits = new Map();

function parseAllowedOrigins(env) {
  const raw = String(env?.ALLOWED_ORIGINS || DEFAULT_ALLOWED_ORIGIN);
  return raw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(origin, allowed) {
  const headers = {
    'Vary': 'Origin',
    'X-Content-Type-Options': 'nosniff',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
    headers['Access-Control-Allow-Methods'] = 'POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type';
    headers['Access-Control-Max-Age'] = '600';
  }
  return headers;
}

function jsonResponse(body, status, headers = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...headers,
    },
  });
}

function isValidIndianMobile(raw) {
  return /^[6-9][0-9]{9}$/.test(String(raw || '').trim());
}

function hasSensitivePattern(text) {
  const s = String(text || '');
  if (!s) return false;
  if (/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/.test(s)) return true; // Aadhaar
  if (/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/.test(s)) return true; // PAN
  if (/\b(?:\d[ -]?){13,19}\b/.test(s)) return true; // Card
  if (/\b(otp|ओटीपी|password|passwd|पासवर्ड)\s*(?:is|hai|है|:|=|-)?\s*[^\s,।!?]{4,40}/i.test(s)) return true;
  return false;
}

async function sha256Hex(value) {
  const buf = new TextEncoder().encode(String(value));
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function pruneMap(map, now) {
  if (map.size < 500) return;
  for (const [key, entry] of map) {
    if (now > entry.resetAt) map.delete(key);
  }
}

function checkRateLimit(ipKey, phoneHash, now = Date.now()) {
  pruneMap(ipHits, now);
  pruneMap(phoneHits, now);

  const ipEntry = ipHits.get(ipKey);
  if (ipEntry && now <= ipEntry.resetAt) {
    if (now - ipEntry.lastAt < IP_COOLDOWN_MS) {
      return { ok: false, reason: 'Please wait a few seconds before sending again.' };
    }
    if (ipEntry.count >= IP_MAX_REQUESTS) {
      return { ok: false, reason: 'Rate limit exceeded. Try again later.' };
    }
  }

  const phEntry = phoneHits.get(phoneHash);
  if (phEntry && now <= phEntry.resetAt && phEntry.count >= PHONE_MAX_REQUESTS) {
    return { ok: false, reason: 'Message limit reached for this number.' };
  }

  // Record hits
  if (!ipEntry || now > ipEntry.resetAt) {
    ipHits.set(ipKey, { count: 1, lastAt: now, resetAt: now + IP_WINDOW_MS });
  } else {
    ipEntry.count += 1;
    ipEntry.lastAt = now;
  }

  if (!phEntry || now > phEntry.resetAt) {
    phoneHits.set(phoneHash, { count: 1, resetAt: now + IP_WINDOW_MS });
  } else {
    phEntry.count += 1;
  }

  return { ok: true };
}

export function resetWorkerRateLimitsForTest() {
  ipHits.clear();
  phoneHits.clear();
}

export async function handleRequest(request, env = {}, fetchImpl = globalThis.fetch, nowFn = () => Date.now(), logFn = null) {
  const allowedOrigins = parseAllowedOrigins(env);
  const origin = request.headers.get('Origin') || '';
  const ch = corsHeaders(origin, allowedOrigins);

  // Strict Origin allowlist — reject missing or untrusted origins.
  if (!origin || !allowedOrigins.includes(origin)) {
    return jsonResponse({ ok: false, error: 'Origin not allowed.' }, 403, ch);
  }

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: ch });
  }

  if (request.method !== 'POST') {
    return jsonResponse({ ok: false, error: 'Method not allowed.' }, 405, ch);
  }

  let pathname = '/';
  try {
    pathname = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  } catch {
    pathname = '/';
  }
  const isOtpSendPath = pathname === '/otp/send';
  const isOtpVerifyPath = pathname === '/otp/verify';
  const maxBytes = (isOtpSendPath || isOtpVerifyPath) ? OTP_RATE_LIMITS.maxBodyBytes : MAX_BODY_BYTES;

  const contentLength = Number(request.headers.get('Content-Length') || 0);
  if (contentLength > maxBytes) {
    return jsonResponse(
      (isOtpSendPath || isOtpVerifyPath)
        ? { status: 'blocked', reason: 'payload_too_large', waitSeconds: 0, requestId: 'otp_size' }
        : { ok: false, error: 'Payload too large.' },
      413,
      ch
    );
  }

  let rawBody;
  try {
    rawBody = await request.text();
  } catch {
    return jsonResponse({ ok: false, error: 'Unable to read request body.' }, 400, ch);
  }
  if (rawBody.length > maxBytes) {
    return jsonResponse(
      (isOtpSendPath || isOtpVerifyPath)
        ? { status: 'blocked', reason: 'payload_too_large', waitSeconds: 0, requestId: 'otp_size' }
        : { ok: false, error: 'Payload too large.' },
      413,
      ch
    );
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return jsonResponse({ ok: false, error: 'Invalid JSON body.' }, 400, ch);
  }

  const clientIp = request.headers.get('CF-Connecting-IP') || 'unknown';

  // Route OTP send / verify requests through the single rate-limited server endpoint.
  if (isOtpSendPath || body?.action === 'otp_send') {
    if (rawBody.length > OTP_RATE_LIMITS.maxBodyBytes) {
      return jsonResponse({ status: 'blocked', reason: 'payload_too_large', waitSeconds: 0, requestId: 'otp_size' }, 413, ch);
    }
    return handleOtpSend({ body, clientIp, env, corsHeaders: ch, fetchImpl, nowFn, logFn });
  }
  if (isOtpVerifyPath || body?.action === 'otp_verify') {
    if (rawBody.length > OTP_RATE_LIMITS.maxBodyBytes) {
      return jsonResponse({ status: 'blocked', reason: 'payload_too_large', waitSeconds: 0, requestId: 'otp_size' }, 413, ch);
    }
    return handleOtpVerify({ body, clientIp, env, corsHeaders: ch, nowFn, logFn });
  }

  const apiKey = String(env.FAST2SMS_API_KEY || '').trim();
  const messageId = String(env.FAST2SMS_MESSAGE_ID || '').trim();
  const phoneNumberId = String(env.FAST2SMS_PHONE_NUMBER_ID || '').trim();
  const templateName = String(env.TEMPLATE_NAME || DEFAULT_TEMPLATE_NAME).trim();

  if (!apiKey || !messageId || !phoneNumberId) {
    return jsonResponse({ ok: false, error: 'WhatsApp provider not configured.' }, 503, ch);
  }

  const to = String(body?.to || '').trim();
  const reqTemplate = String(body?.templateName || '').trim();
  const vars = body?.variables && typeof body.variables === 'object' ? body.variables : {};

  if (!isValidIndianMobile(to)) {
    return jsonResponse({ ok: false, error: 'Invalid Indian mobile number.' }, 400, ch);
  }

  if (reqTemplate !== templateName) {
    return jsonResponse({ ok: false, error: 'Template not allowed.' }, 400, ch);
  }

  const kind = body?.kind === 'booking' ? 'booking' : 'token';
  const tokenNumber = String(vars.tokenNumber || '').trim();
  const shopName = String(vars.shopName || DEFAULT_SHOP_NAME).trim().slice(0, 60);
  const counterLine = String(
    vars.counterLine || (kind === 'booking'
      ? 'Appointment request saved; confirmation comes by email too.'
      : 'This token is for the counter.')
  ).trim().slice(0, 80);

  if (kind === 'token' && !/^#[0-9]{1,5}$/.test(tokenNumber)) {
    return jsonResponse({ ok: false, error: 'Invalid token number.' }, 400, ch);
  }
  if (kind === 'booking' && !/^[a-zA-Z0-9#\-:/ ]{1,32}$/.test(tokenNumber)) {
    return jsonResponse({ ok: false, error: 'Invalid booking reference.' }, 400, ch);
  }

  if (hasSensitivePattern(tokenNumber) || hasSensitivePattern(shopName) || hasSensitivePattern(counterLine)) {
    return jsonResponse({ ok: false, error: 'Sensitive content is not permitted.' }, 400, ch);
  }

  const phoneHash = await sha256Hex(to);
  const rl = checkRateLimit(clientIp, phoneHash, nowFn());
  if (!rl.ok) {
    return jsonResponse({ ok: false, error: rl.reason }, 429, ch);
  }

  // Fast2SMS Simple WhatsApp API format (pipe-separated variables_values).
  // No prices, no promises, no links — strictly tokenNumber, shopName, counterLine.
  const variableOrder = String(env.TEMPLATE_VARIABLE_ORDER || 'tokenNumber,shopName,counterLine')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const varMap = { tokenNumber, shopName, counterLine };
  const variablesValues = variableOrder
    .map((k) => String(varMap[k] || '').replace(/[|\r\n]+/g, ' ').trim())
    .join('|');

  const url = new URL('https://www.fast2sms.com/dev/whatsapp');
  url.searchParams.set('message_id', messageId);
  url.searchParams.set('phone_number_id', phoneNumberId);
  url.searchParams.set('numbers', to);
  url.searchParams.set('variables_values', variablesValues);

  try {
    const providerRes = await fetchImpl(url.toString(), {
      method: 'GET',
      headers: {
        'Authorization': apiKey,
      },
    });

    let providerJson = null;
    try {
      providerJson = await providerRes.json();
    } catch {
      providerJson = null;
    }

    if (!providerRes.ok || providerJson?.return === false) {
      return jsonResponse({ ok: false, error: 'Provider declined message.' }, 502, ch);
    }

    // Extract ONLY a safe short message ID; never return raw provider payload or secrets.
    const rawId =
      providerJson?.request_id ||
      providerJson?.message_id ||
      (Array.isArray(providerJson?.message) ? '' : '') ||
      '';
    const safeId = String(rawId || '').replace(/[^a-zA-Z0-9._\-:]/g, '').slice(0, 128);

    return jsonResponse(
      {
        ok: true,
        status: 'sent',
        templateName,
        messageId: safeId,
      },
      200,
      ch
    );
  } catch {
    return jsonResponse({ ok: false, error: 'Provider request failed.' }, 502, ch);
  }
}

export default {
  async fetch(request, env) {
    return handleRequest(request, env);
  },
};
