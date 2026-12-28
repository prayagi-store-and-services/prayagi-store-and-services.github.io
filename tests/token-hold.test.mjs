/* Owner order 28 Dec 2026: 16:00 IST se pehle token number nahi dikhana. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { HOLD_FROM_ISO, HOLD_UNTIL_ISO, createdInHoldWindow, holdActive, holdActiveServer, holdSendText, holdText, inHoldWindow, parseDateHeader, parseServerClock, timeMs } from '../firebase/token-hold.js';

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

test('HTTP Date header parse (server ka abhi)', () => {
  const ms = parseDateHeader('Mon, 28 Dec 2026 09:26:53 GMT');
  assert.equal(ms, Date.parse('2026-12-28T09:26:53Z'));
  assert.equal(parseDateHeader(''), 0);
  assert.equal(parseDateHeader('garbage'), 0);
});

test('16:00 ke baad: server 16:05 + purana queue stamp -> hold band, number turant dikhe', () => {
  const staleStamp = Date.parse('2026-12-28T15:40:00+05:30');   // queue ka purana updatedAt
  const serverNow = Date.parse('2026-12-28T16:05:00+05:30');     // asli abhi
  assert.equal(holdActiveServer(serverNow || staleStamp), false);
});

test('hold window ke token: 14:15-16:00 wale held, pehle wale nahi', () => {
  const now = Date.parse('2026-12-28T15:00:00+05:30');
  const from = Date.parse(HOLD_FROM_ISO);
  assert.equal(inHoldWindow(new Date(from + 60000), now), true);
  assert.equal(inHoldWindow(new Date(from - 60000), now), false);   // 14:15 se pehle - normal
  assert.equal(inHoldWindow(new Date(Date.parse('2026-12-28T16:30:00+05:30')), now), false);
  assert.equal(inHoldWindow(new Date(from + 60000), Date.parse('2026-12-28T16:01:00+05:30')), false); // hold khatam
});

test('Apps Script board jawab se server samay (IST)', () => {
  assert.equal(parseServerClock('2026-12-28', '03:05 PM'), Date.parse('2026-12-28T15:05:00+05:30'));
  assert.equal(parseServerClock('2026-12-28', '04:01 PM'), Date.parse('2026-12-28T16:01:00+05:30'));
  assert.equal(parseServerClock('2026-12-28', '12:30 AM'), Date.parse('2026-12-28T00:30:00+05:30'));
  assert.equal(parseServerClock('2026-12-28', '12:30 PM'), Date.parse('2026-12-28T12:30:00+05:30'));
  assert.equal(parseServerClock('', '03:05 PM'), 0);
  assert.equal(parseServerClock('2026-12-28', 'kal'), 0);
});

test('16:05 par: server clock se hold band', () => {
  const serverMs = parseServerClock('2026-12-28', '04:05 PM');
  assert.equal(holdActiveServer(serverMs), false);
  const beforeMs = parseServerClock('2026-12-28', '03:59 PM');
  assert.equal(holdActiveServer(beforeMs), true);
});

test('createdInHoldWindow: 16:00 ke baad bhi hold window ke token pehchane jate hain (WhatsApp button ke liye)', () => {
  const inWin = new Date(Date.parse('2026-12-28T15:30:00+05:30'));
  const before = new Date(Date.parse('2026-12-28T14:00:00+05:30'));
  assert.equal(createdInHoldWindow(inWin), true);
  assert.equal(createdInHoldWindow(before), false);
  assert.equal(createdInHoldWindow(null), false);
});

test('button summary: jhootha success nahi', () => {
  assert.equal(holdSendText({ sent: 8, failed: 0, skipped: 0 }), '8 bheje, 0 fail');
  assert.equal(holdSendText({ sent: 0, failed: 1, skipped: 0, firstReason: 'provider_failed' }), '0 bheje, 1 fail — wajah: provider_failed');
  assert.equal(holdSendText({ sent: 0, failed: 3, skipped: 0, firstReason: 'staff_session' }), '0 bheje, 3 fail — staff login/session check karein');
  assert.equal(holdSendText({ sent: 0, failed: 0, skipped: 4 }), '0 bheje — sab pehle ja chuke hain (4 skip)');
  assert.equal(holdSendText({ sent: 5, failed: 2, skipped: 3 }), '5 bheje, 2 fail, 3 skip (pehle ja chuke)');
  assert.equal(holdSendText({}), '0 bheje — bhejne layak kuch nahi mila');
});
