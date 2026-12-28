import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OTP_LENGTH,
  RESEND_SECONDS,
  TRIES_MAX,
  TRIES_WINDOW_MS,
  cleanOtpInput,
  digitBoxes,
  enabledOptions,
  formatCountdown,
  freshTries,
  isAutoSubmitReady,
  isValidPhone,
  maskPhone,
  normalizeConfig,
  normalizePhone,
  noteWrongTry,
  resolveOtpVerify,
  resolvePasswordVerify,
  resolveStaffCheck,
  triesAt,
  triesMessageHi,
} from '../firebase/staff-login-flow.js';

test('config: flag off => login disabled, purana Google chalta rahe', () => {
  assert.equal(normalizeConfig({ enabled: false }).enabled, false);
  assert.equal(normalizeConfig({}).enabled, false);
  assert.equal(normalizeConfig(null).enabled, false);
});

test('config: options default + passkey off', () => {
  const c = normalizeConfig({ enabled: true });
  assert.deepEqual(c.options, { otp: true, password: true, google: true, passkey: false });
  assert.deepEqual(enabledOptions(c).map((o) => o.id), ['otp', 'password', 'google']);
});

test('config: sab option band kar dein to Google bacha rehta hai', () => {
  const c = normalizeConfig({ enabled: true, options: { otp: false, password: false, google: false } });
  assert.equal(c.options.google, true);
  assert.deepEqual(enabledOptions(c).map((o) => o.id), ['google']);
});

test('phone: normalize, validate, mask', () => {
  assert.equal(normalizePhone('+91 92359-39809'), '9235939809');
  assert.equal(isValidPhone('9235939809'), true);
  assert.equal(isValidPhone('5235939809'), false);
  assert.equal(isValidPhone('92359'), false);
  assert.equal(maskPhone('9235939809'), '+91 92•• •••09');
  assert.equal(maskPhone('123'), '');
});

test('otp: boxes, paste clean, auto-submit sirf 6 digit par', () => {
  assert.equal(OTP_LENGTH, 6);
  assert.deepEqual(digitBoxes('12345'), ['1', '2', '3', '4', '5', '']);
  assert.deepEqual(digitBoxes('12ab34'), ['1', '2', '3', '4', '', '']);
  assert.equal(cleanOtpInput('12 34-567'), '123456');
  assert.equal(isAutoSubmitReady('12345'), false);
  assert.equal(isAutoSubmitReady('123456'), true);
  assert.equal(isAutoSubmitReady('1234567'), true);
});

test('resend countdown text', () => {
  assert.equal(RESEND_SECONDS, 180);
  assert.equal(formatCountdown(180), '03:00');
  assert.equal(formatCountdown(39), '00:39');
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(-5), '00:00');
});

test('tries: 5 se shuru, galat par kam, 10 min baad phir poore', () => {
  const t0 = 1_700_000_000_000;
  const start = freshTries(t0);
  assert.equal(start.left, TRIES_MAX);
  const w1 = noteWrongTry(start, t0 + 1000);
  assert.equal(w1.left, 4);
  assert.equal(w1.windowStart, t0);
  const w2 = noteWrongTry(w1, t0 + 2000);
  assert.equal(w2.left, 3);
  const later = triesAt(w2, t0 + TRIES_WINDOW_MS);
  assert.equal(later.left, TRIES_MAX);
  assert.equal(later.windowStart, t0 + TRIES_WINDOW_MS);
});

test('tries: message + zero par lock', () => {
  assert.equal(triesMessageHi(3), '3 कोशिशें बाकी');
  assert.equal(triesMessageHi(1), '1 कोशिश बाकी');
  assert.match(triesMessageHi(0), /10 मिनट/);
});

test('/staff/check jawab se step', () => {
  assert.deepEqual(resolveStaffCheck({ status: 'ok', id: 's_6fde8b74722a', name: 'Prayagi Deepak', role: 'admin', phone: '9336557781' }),
    { step: 'preview', name: 'Prayagi Deepak', role: 'admin', phone: '9336557781', id: 's_6fde8b74722a' });
  /* Purana worker id nahi deta: tab bhi preview khule, OTP phone se jaye. */
  assert.deepEqual(resolveStaffCheck({ status: 'ok', name: 'Prayagi Deepak', role: 'admin', phone: '9336557781' }),
    { step: 'preview', name: 'Prayagi Deepak', role: 'admin', phone: '9336557781', id: '' });
  assert.deepEqual(resolveStaffCheck({ status: 'blocked', reason: 'not_staff' }), { step: 'phone', error: 'not_staff' });
  assert.deepEqual(resolveStaffCheck({ status: 'blocked', reason: 'network' }), { step: 'phone', error: 'check_failed' });
});

test('password verify jawab: sahi par OTP step, galat par tries kam', () => {
  const t0 = 1_700_000_000_000;
  const ok = resolvePasswordVerify({ status: 'ok', next: 'otp' }, freshTries(t0), t0 + 1000);
  assert.equal(ok.step, 'otp');
  const bad = resolvePasswordVerify({ status: 'blocked', reason: 'password_wrong' }, freshTries(t0), t0 + 1000);
  assert.equal(bad.step, 'password');
  assert.equal(bad.error, 'wrong');
  assert.equal(bad.tries.left, 4);
  const notSet = resolvePasswordVerify({ status: 'blocked', reason: 'password_not_set' }, freshTries(t0), t0 + 1000);
  assert.equal(notSet.error, 'not_set');
  const blocked = resolvePasswordVerify({ status: 'blocked', reason: 'password_blocked', waitSeconds: 600 }, freshTries(t0), t0 + 1000);
  assert.equal(blocked.error, 'blocked');
  assert.equal(blocked.waitSeconds, 600);
});

test('OTP verify: sahi par token + tries reset, galat par tries kam', () => {
  const t0 = 1_700_000_000_000;
  const ok = resolveOtpVerify({ status: 'verified', customToken: 'tok' }, { left: 2, windowStart: t0 }, t0 + 1000);
  assert.equal(ok.ok, true);
  assert.equal(ok.customToken, 'tok');
  assert.equal(ok.tries.left, TRIES_MAX);
  const bad = resolveOtpVerify({ status: 'blocked', reason: 'otp_invalid' }, { left: 2, windowStart: t0 }, t0 + 1000);
  assert.equal(bad.ok, false);
  assert.equal(bad.tries.left, 1);
  const locked = resolveOtpVerify({ status: 'blocked', reason: 'phone_verify_blocked', waitSeconds: 600 }, { left: 2, windowStart: t0 }, t0 + 1000);
  assert.equal(locked.tries.left, 0);
  assert.equal(locked.waitSeconds, 600);
});
