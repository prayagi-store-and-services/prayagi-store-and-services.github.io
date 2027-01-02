/* 29 Dec 2026 owner report: status panel par sirf "स्टेटस सेव नहीं हुआ" dikhta
 * tha, pata nahi chalta tha kaunsa step toota. Ye test error-to-line mapping
 * pin karta hai, taaki agli baar wajah saaf dikhe. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { statusErrorText } from '../firebase/shop-status-errors.js';

test('sign-in nahi hai to sign-in ki line', () => {
  assert.match(statusErrorText(new Error('Staff sign-in required')), /साइन-इन/);
});

test('claim missing par server/staff-list wali line', () => {
  const line = statusErrorText(new Error('Staff OTP claim missing'));
  assert.match(line, /claim/);
  assert.match(line, /स्टाफ सूची|सर्वर/);
});

test('permission-denied par rules publish wali line', () => {
  const err = Object.assign(new Error('Missing or insufficient permissions'), { code: 'permission-denied' });
  assert.match(statusErrorText(err), /rules|नियम/);
});

test('network aur session ki alag lines', () => {
  assert.match(statusErrorText(Object.assign(new Error('x'), { code: 'unavailable' })), /नेटवर्क/);
  assert.match(statusErrorText(Object.assign(new Error('x'), { code: 'unauthenticated' })), /साइन इन/);
});

test('anjaan error par generic line, crash nahi', () => {
  assert.match(statusErrorText(new Error('kuch bhi')), /दोबारा कोशिश/);
  assert.match(statusErrorText(undefined), /दोबारा कोशिश/);
  assert.match(statusErrorText(null), /दोबारा कोशिश/);
});

test('panel catch me statusErrorText use hota hai', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync('token/shop-status-panel.js', 'utf8');
  assert.ok(src.includes('feedback.textContent = statusErrorText(err)'), 'panel mapper use nahi karta');
  assert.ok(src.includes("from '../firebase/shop-status-errors.js'"), 'panel mapper import nahi karta');
  assert.ok(!src.includes("feedback.textContent = 'स्टेटस सेव नहीं हुआ, दोबारा कोशिश करें।';"), 'purani generic line bachi hui hai');
});
