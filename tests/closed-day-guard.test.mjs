/* Owner order 31 Dec 2026: 1 Jan (New Year) par dukaan band hai aur us din
 * online token nahi banana chahiye — chahe Firestore closures ki read fail ho
 * jaye. Ye test link-config.json ke dayOverrides (slots: []) wale guard ko
 * pin karta hai, jo static file se aata hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isDayClosedByOverride, pickerDays } from '../firebase/domain.js';

const MAP = {
  '2026-12-31': { slots: [['11:00', '14:00'], ['16:30', '20:00']], note: '11:00 baje khulegi' },
  '2027-01-01': { slots: [], note: 'New Year — band' },
};

test('slots khaali = us din band', () => {
  assert.equal(isDayClosedByOverride('2027-01-01', MAP), true);
});

test('slots bhare hue = din khula', () => {
  assert.equal(isDayClosedByOverride('2026-12-31', MAP), false);
});

test('jo din map me nahi hai wo band nahi', () => {
  assert.equal(isDayClosedByOverride('2027-01-05', MAP), false);
});

test('khaali ya galat map par kuch band nahi hota', () => {
  assert.equal(isDayClosedByOverride('2027-01-01', null), false);
  assert.equal(isDayClosedByOverride('2027-01-01', undefined), false);
  assert.equal(isDayClosedByOverride('2027-01-01', 'closed'), false);
  assert.equal(isDayClosedByOverride('', MAP), false);
  assert.equal(isDayClosedByOverride('2027-01-01', { '2027-01-01': { note: 'x' } }), false);
  assert.equal(isDayClosedByOverride('2027-01-01', { '2027-01-01': { slots: 'khaali' } }), false);
});

test('asli link-config.json me 1 Jan band, 31 Dec khula', () => {
  const cfg = JSON.parse(readFileSync(new URL('../link/link-config.json', import.meta.url), 'utf8'));
  const map = cfg.dayOverrides || {};
  assert.equal(isDayClosedByOverride('2027-01-01', map), true, '1 Jan ke slots khaali hone chahiye');
  assert.equal(isDayClosedByOverride('2026-12-31', map), false, '31 Dec par slots hone chahiye');
});

test('dropdown band din (static map + closures) hata kar 5 khule din deta hai', () => {
  const from = new Date('2026-12-31T13:00:00Z'); /* 31 Dec 18:30 IST */
  const plain = pickerDays([], 5, from, 'hi', {});
  assert.deepEqual(plain.map((d) => d.ds), ['2026-12-31', '2027-01-01', '2027-01-02', '2027-01-04', '2027-01-05']);

  const guarded = pickerDays([{ date: '2027-01-02' }], 5, from, 'hi', MAP);
  assert.deepEqual(guarded.map((d) => d.ds), ['2026-12-31', '2027-01-04', '2027-01-05', '2027-01-06', '2027-01-07']);
  assert.equal(guarded.some((d) => d.ds === '2027-01-01'), false, '1 Jan dropdown me nahi aana chahiye');
  assert.equal(guarded.length, 5, 'band din hatne ke baad bhi 5 options');
});
