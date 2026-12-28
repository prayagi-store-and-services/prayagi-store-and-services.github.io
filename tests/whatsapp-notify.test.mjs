import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WHATSAPP_CONFIG } from '../firebase/whatsapp-config.js';
import {
  buildWhatsappTemplatePayload,
  containsSensitiveData,
  evaluateInitialWhatsappState,
  isValidIndianMobile,
  sanitizeProviderMessageId,
  sendTokenWhatsappNotification,
} from '../firebase/whatsapp-notify.js';
import {
  makeGuestTokenDocId,
  makeTokenDocId,
  validateTokenInput,
} from '../firebase/domain.js';
import {
  handleRequest,
  resetWorkerRateLimitsForTest,
} from '../workers/whatsapp-notify/worker.js';

const MOCK_ENV = {
  FAST2SMS_API_KEY: 'test-only-placeholder-key',
  FAST2SMS_MESSAGE_ID: '999',
  FAST2SMS_PHONE_NUMBER_ID: '555000111222',
  ALLOWED_ORIGINS: 'https://prayagi-store-and-services.github.io',
  TEMPLATE_NAME: 'prayagi_booking_confirmation',
  TEMPLATE_VARIABLE_ORDER: 'tokenNumber,shopName,counterLine',
};

test('central config leaves endpointUrl empty, holds zero secrets, and locks approved template', () => {
  assert.equal(WHATSAPP_CONFIG.endpointUrl, '');
  assert.equal(WHATSAPP_CONFIG.senderName, 'Prayagi Store And Services');
  assert.equal(WHATSAPP_CONFIG.senderNumber, '+1555-975-8669');
  assert.equal(WHATSAPP_CONFIG.templateName, 'prayagi_booking_confirmation');

  const cfgSource = fs.readFileSync('firebase/whatsapp-config.js', 'utf8');
  assert.equal(/api[_-]?key\s*[:=]\s*['"][^'"]+['"]/i.test(cfgSource), false);
});

test('Indian mobile validation and sensitive-data detection', () => {
  assert.equal(isValidIndianMobile('9876543210'), true);
  assert.equal(isValidIndianMobile('6000000000'), true);
  assert.equal(isValidIndianMobile('79999 88888'), true);
  assert.equal(isValidIndianMobile('5876543210'), false);
  assert.equal(isValidIndianMobile('98765'), false);
  assert.equal(isValidIndianMobile(''), false);
  assert.equal(isValidIndianMobile('abcdefghij'), false);

  assert.equal(containsSensitiveData('1234 5678 9012'), true);
  assert.equal(containsSensitiveData('ABCDE1234F'), true);
  assert.equal(containsSensitiveData('OTP 482910'), true);
  assert.equal(containsSensitiveData('#12 Prayagi Store And Services'), false);
  assert.equal(sanitizeProviderMessageId('req_123:abc<script>'), 'req_123:abcscript');
});

test('domain validateTokenInput requires Indian mobile by default and supports optional mobile for staff walk-ins', () => {
  assert.equal(validateTokenInput({ name: 'Ramesh', mobile: '', serviceId: '01', date: '2026-12-24' }).ok, false);
  assert.equal(validateTokenInput({ name: 'Ramesh', mobile: '', serviceId: '01', date: '2026-12-24' }, { allowEmptyMobile: true }).ok, true);
  assert.equal(validateTokenInput({ name: 'Ramesh', mobile: '5876543210', serviceId: '01', date: '2026-12-24' }).ok, false);
  assert.equal(validateTokenInput({ name: 'Ramesh', mobile: '1234', serviceId: '01', date: '2026-12-24' }).ok, false);
  const g1 = makeGuestTokenDocId('2026-12-24');
  const g2 = makeGuestTokenDocId('2026-12-24');
  assert.match(g1, /^2026-12-24_g_[a-zA-Z0-9]+$/);
  assert.notEqual(g1, g2);
  assert.equal(makeTokenDocId('2026-12-24', '9876543210'), '2026-12-24_9876543210');
});

test('empty endpoint, missing mobile, invalid mobile, and no consent skip gracefully with clear reason', () => {
  const noEp = evaluateInitialWhatsappState({
    mobile: '9876543210',
    consent: true,
    config: { ...WHATSAPP_CONFIG, endpointUrl: '' },
    nowIso: '2026-12-24T10:00:00.000Z',
  });
  assert.equal(noEp.shouldSend, false);
  assert.equal(noEp.record.whatsappStatus, 'not_configured');

  const noMob = evaluateInitialWhatsappState({
    mobile: '',
    consent: true,
    config: { ...WHATSAPP_CONFIG, endpointUrl: 'https://example.workers.dev' },
  });
  assert.equal(noMob.shouldSend, false);
  assert.equal(noMob.record.whatsappStatus, 'not_configured');
  assert.match(noMob.record.whatsappReason, /not provided/i);

  const badMob = evaluateInitialWhatsappState({
    mobile: '5123456789',
    consent: true,
    config: { ...WHATSAPP_CONFIG, endpointUrl: 'https://example.workers.dev' },
  });
  assert.equal(badMob.shouldSend, false);
  assert.equal(badMob.record.whatsappStatus, 'failed');
  assert.match(badMob.record.whatsappReason, /6-9/);

  const noConsent = evaluateInitialWhatsappState({
    mobile: '9876543210',
    consent: false,
    config: { ...WHATSAPP_CONFIG, endpointUrl: 'https://example.workers.dev' },
  });
  assert.equal(noConsent.shouldSend, false);
  assert.equal(noConsent.record.whatsappStatus, 'not_configured');
  assert.match(noConsent.record.whatsappReason, /consent/i);
});

test('payload carries only the four approved variables (no prices, promises, or links)', () => {
  const built = buildWhatsappTemplatePayload({
    tokenNumber: 12,
    mobile: '9876543210',
    consent: true,
    lang: 'en',
    name: 'Ramesh Kumar',
    service: 'Ujjwala connection',
    when: '2026-12-26 10:30 IST',
  });
  assert.equal(built.ok, true);
  assert.deepEqual(Object.keys(built.payload.variables), ['name', 'service', 'when', 'tokenNumber']);
  assert.equal(built.payload.variables.tokenNumber, '#12');
  assert.equal(built.payload.variables.name, 'Ramesh Kumar');
  assert.equal(built.payload.variables.service, 'Ujjwala connection');
  assert.equal(built.payload.variables.when, '2026-12-26 10:30 IST');
  const joined = Object.values(built.payload.variables).join(' ');
  assert.equal(/₹|rs\.?|http|guarantee/i.test(joined), false);
});

test('sendTokenWhatsappNotification sends cleanly, retries transient 5xx once, never retries 4xx', async () => {
  const cfg = { ...WHATSAPP_CONFIG, endpointUrl: 'https://mock.workers.dev', retryDelayMs: 0 };

  // Success path
  let calls = 0;
  const okRes = await sendTokenWhatsappNotification({
    tokenNumber: 7,
    mobile: '9876543210',
    consent: true,
    lang: 'en',
    config: cfg,
    fetchImpl: async () => {
      calls += 1;
      return new Response(JSON.stringify({ ok: true, status: 'sent', messageId: 'msg_007', secretLeak: 'ignored' }), { status: 200 });
    },
    sleepImpl: async () => {},
  });
  assert.equal(calls, 1);
  assert.equal(okRes.whatsappStatus, 'sent');
  assert.equal(okRes.whatsappMessageId, 'msg_007');
  assert.equal(okRes.whatsappTemplate, 'prayagi_booking_confirmation');
  assert.equal('secretLeak' in okRes, false);

  // 500 followed by 200 -> retries exactly once
  calls = 0;
  const retryOk = await sendTokenWhatsappNotification({
    tokenNumber: 8,
    mobile: '9876543210',
    consent: true,
    config: cfg,
    fetchImpl: async () => {
      calls += 1;
      if (calls === 1) return new Response('err', { status: 500 });
      return new Response(JSON.stringify({ ok: true, status: 'queued', messageId: 'msg_008' }), { status: 200 });
    },
    sleepImpl: async () => {},
  });
  assert.equal(calls, 2);
  assert.equal(retryOk.whatsappStatus, 'queued');

  // Persistent 500 -> max 1 retry (2 total calls), returns failed
  calls = 0;
  const retryFail = await sendTokenWhatsappNotification({
    tokenNumber: 9,
    mobile: '9876543210',
    consent: true,
    config: cfg,
    fetchImpl: async () => {
      calls += 1;
      return new Response('err', { status: 503 });
    },
    sleepImpl: async () => {},
  });
  assert.equal(calls, 2);
  assert.equal(retryFail.whatsappStatus, 'failed');

  // 403 -> zero retries
  calls = 0;
  const forbidden = await sendTokenWhatsappNotification({
    tokenNumber: 10,
    mobile: '9876543210',
    consent: true,
    config: cfg,
    fetchImpl: async () => {
      calls += 1;
      return new Response(JSON.stringify({ ok: false, error: 'Origin rejected' }), { status: 403 });
    },
    sleepImpl: async () => {},
  });
  assert.equal(calls, 1);
  assert.equal(forbidden.whatsappStatus, 'failed');
});

test('Cloudflare Worker enforces Origin allowlist, validation, template lock, rate limit, and sanitized response', async () => {
  resetWorkerRateLimitsForTest();

  // Bad origin -> 403
  const badOrigin = await handleRequest(
    new Request('https://worker.test/', {
      method: 'POST',
      headers: { Origin: 'https://evil.example', 'Content-Type': 'application/json' },
      body: '{}',
    }),
    MOCK_ENV
  );
  assert.equal(badOrigin.status, 403);

  // Valid OPTIONS preflight -> 204
  const preflight = await handleRequest(
    new Request('https://worker.test/', {
      method: 'OPTIONS',
      headers: { Origin: 'https://prayagi-store-and-services.github.io' },
    }),
    MOCK_ENV
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'), 'https://prayagi-store-and-services.github.io');

  // Wrong template name -> 400
  const badTpl = await handleRequest(
    new Request('https://worker.test/', {
      method: 'POST',
      headers: { Origin: 'https://prayagi-store-and-services.github.io', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        to: '9876543210',
        templateName: 'unauthorized_promo_template',
        variables: { tokenNumber: '#5', shopName: 'Prayagi Store And Services', counterLine: 'Counter' },
      }),
    }),
    MOCK_ENV
  );
  assert.equal(badTpl.status, 400);

  // Happy path calling mocked Fast2SMS
  let capturedUrl = '';
  let capturedAuth = '';
  const ok = await handleRequest(
    new Request('https://worker.test/', {
      method: 'POST',
      headers: {
        Origin: 'https://prayagi-store-and-services.github.io',
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.10',
      },
      body: JSON.stringify({
        to: '9876543210',
        templateName: 'prayagi_booking_confirmation',
        variables: {
          tokenNumber: '#14',
          shopName: 'Prayagi Store And Services',
          counterLine: 'This token is for the counter.',
        },
      }),
    }),
    MOCK_ENV,
    async (url, opts) => {
      capturedUrl = url;
      capturedAuth = opts?.headers?.Authorization || '';
      return new Response(JSON.stringify({ return: true, request_id: 'f2s_abc123', rawSecret: 'hide-me' }), { status: 200 });
    },
    () => 100000
  );
  assert.equal(ok.status, 200);
  const okBody = await ok.json();
  assert.deepEqual(okBody, {
    ok: true,
    status: 'sent',
    templateName: 'prayagi_booking_confirmation',
    messageId: 'f2s_abc123',
  });
  assert.equal(capturedAuth, MOCK_ENV.FAST2SMS_API_KEY);
  assert.match(capturedUrl, /fast2sms\.com\/dev\/whatsapp/);
  assert.match(capturedUrl, /message_id=999/);
  assert.match(capturedUrl, /phone_number_id=555000111222/);

  // Immediate repeat from same IP -> 429 cooldown
  const rapid = await handleRequest(
    new Request('https://worker.test/', {
      method: 'POST',
      headers: {
        Origin: 'https://prayagi-store-and-services.github.io',
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.10',
      },
      body: JSON.stringify({
        to: '9876543211',
        templateName: 'prayagi_booking_confirmation',
        variables: { tokenNumber: '#15', shopName: 'Prayagi Store And Services', counterLine: 'Counter' },
      }),
    }),
    MOCK_ENV,
    async () => new Response('{}', { status: 200 }),
    () => 105000
  );
  assert.equal(rapid.status, 429);

  // Appointment booking payload (kind: 'booking') works cleanly on the same Worker & template
  const bkOk = await handleRequest(
    new Request('https://worker.test/', {
      method: 'POST',
      headers: {
        Origin: 'https://prayagi-store-and-services.github.io',
        'Content-Type': 'application/json',
        'CF-Connecting-IP': '203.0.113.20',
      },
      body: JSON.stringify({
        kind: 'booking',
        to: '9876543212',
        templateName: 'prayagi_booking_confirmation',
        variables: {
          tokenNumber: '2026-12-26 10:30',
          shopName: 'Prayagi Store And Services',
          counterLine: 'Appointment request saved; confirmation comes by email too.',
        },
      }),
    }),
    MOCK_ENV,
    async () => new Response(JSON.stringify({ return: true, request_id: 'f2s_bk_1' }), { status: 200 }),
    () => 110000
  );
  assert.equal(bkOk.status, 200);
  const bkBody = await bkOk.json();
  assert.equal(bkBody.ok, true);
  assert.equal(bkBody.messageId, 'f2s_bk_1');
});

test('appointment booking WhatsApp helper builds clean payload and records status safely', async () => {
  const { buildBookingWhatsappPayload, sendBookingWhatsappNotification } = await import('../firebase/whatsapp-notify.js');
  const built = buildBookingWhatsappPayload({
    bookingId: 'bk_2026-12-26_123',
    date: '2026-12-26',
    time: '10:30',
    mobile: '9876543210',
    consent: true,
    lang: 'en',
  });
  assert.equal(built.ok, true);
  assert.equal(built.payload.kind, 'booking');
  assert.equal(built.payload.variables.tokenNumber, '2026-12-26 10:30');
  assert.match(built.payload.variables.counterLine, /email/i);

  const res = await sendBookingWhatsappNotification({
    bookingId: 'bk_2026-12-26_123',
    date: '2026-12-26',
    time: '10:30',
    mobile: '9876543210',
    consent: true,
    lang: 'hi',
    config: { ...WHATSAPP_CONFIG, endpointUrl: 'https://mock.workers.dev', retryDelayMs: 0 },
    fetchImpl: async () => new Response(JSON.stringify({ ok: true, status: 'sent', messageId: 'bk_msg_1' }), { status: 200 }),
    sleepImpl: async () => {},
  });
  assert.equal(res.whatsappStatus, 'sent');
  assert.equal(res.whatsappMessageId, 'bk_msg_1');
});
