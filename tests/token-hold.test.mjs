/* Owner order 28 Dec 2026: 16:00 IST se pehle token number nahi dikhana. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_UNTIL_ISO, holdActive, holdActiveServer, holdText, timeMs } from '../firebase/token-hold.js';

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

test('server ke samay par hold: server stamp 16:00 se pehle to hold chalu', () => {
  const before = { toMillis: () => UNTIL - 60000 };
  const after = { toMillis: () => UNTIL + 60000 };
  assert.equal(holdActiveServer(before, UNTIL + 999999), true);   // device clock aage ho to bhi server maane
  assert.equal(holdActiveServer(after, UNTIL - 999999), false);   // device clock peeche ho to bhi server maane
});

test('server stamp na mile to device clock', () => {
  assert.equal(holdActiveServer(null, UNTIL - 1), true);
  assert.equal(holdActiveServer(undefined, UNTIL), false);
  assert.equal(holdActiveServer(0, UNTIL - 1), true);
});

test('timeMs: number, Date aur Firestore Timestamp', () => {
  assert.equal(timeMs(1000), 1000);
  assert.equal(timeMs(new Date(2000)), 2000);
  assert.equal(timeMs({ toMillis: () => 3000 }), 3000);
  assert.equal(timeMs({ toDate: () => new Date(4000) }), 4000);
  assert.equal(timeMs(null), 0);
  assert.equal(timeMs('kal'), 0);
});
