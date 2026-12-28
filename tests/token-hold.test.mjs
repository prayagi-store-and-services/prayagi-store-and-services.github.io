/* Owner order 28 Dec 2026: 16:00 IST se pehle token number nahi dikhana. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_UNTIL_ISO, holdActive, holdText } from '../firebase/token-hold.js';

const UNTIL = Date.parse(HOLD_UNTIL_ISO);

test('16:00 se pehle hold chalu', () => {
  assert.equal(holdActive(UNTIL - 1), true);
  assert.equal(holdActive(Date.parse('2026-12-28T14:15:00+05:30')), true);
  assert.equal(holdActive(Date.parse('2026-12-28T09:00:00+05:30')), true);
});

test('16:00 par aur baad hold band - normal token', () => {
  assert.equal(holdActive(UNTIL), false);
  assert.equal(holdActive(UNTIL + 1), false);
  assert.equal(holdActive(Date.parse('2026-12-29T10:00:00+05:30')), false);
});

test('galat ya khaali time par hold nahi (normal booking chalti rahe)', () => {
  assert.equal(holdActive(UNTIL - 1, ''), false);
  assert.equal(holdActive(UNTIL - 1, 'kal 4 baje'), false);
});

test('hold text me 4:00 aur "apne aap" wali baat hai, dono bhasha me', () => {
  const hi = holdText('hi');
  assert.match(hi.badge, /नंबर ले लिया गया/);
  assert.match(hi.big, /4:00/);
  assert.match(hi.lead, /अपने आप/);
  const en = holdText('en');
  assert.match(en.big, /4:00/);
  assert.match(en.lead, /automatically/i);
});
