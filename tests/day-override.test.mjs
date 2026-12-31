/* Owner order 28 Dec 2026: dukaan band hone par site/booking pages par wahi
 * manual override dikhe (link/link-config.json). Ye test us override ki
 * date-scoping aur isShopOpenNow par uske asar ko pin karta hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DEFAULT_SITE_CONTENT, dayOverrideState, formatIstDate, isShopOpenNow } from '../firebase/domain.js';

const TODAY = '2026-12-28';
/* Monday 28 Dec 2026, 18:55 IST = 13:25Z (normal schedule me khuli hoti hai) */
const EVENING = new Date('2026-12-28T13:25:00Z');

test('aaj ke liye closed override', () => {
  assert.equal(dayOverrideState({ state: 'closed', date: TODAY }, TODAY), 'closed');
  assert.equal(dayOverrideState({ state: 'open', date: TODAY }, TODAY), 'open');
});

test('doosre din ka override aaj nahi lagta', () => {
  assert.equal(dayOverrideState({ state: 'closed', date: '2026-12-27' }, TODAY), null);
  assert.equal(dayOverrideState({ state: 'closed', date: '2026-12-29' }, TODAY), null);
});

test('bina date ka override har din lagta hai, auto kabhi nahi', () => {
  assert.equal(dayOverrideState({ state: 'closed', date: '' }, TODAY), 'closed');
  assert.equal(dayOverrideState({ state: 'auto', date: TODAY }, TODAY), null);
  assert.equal(dayOverrideState({ state: 'closed' }, TODAY), 'closed');
});

test('khaali ya galat override kuch nahi karta', () => {
  assert.equal(dayOverrideState(null, TODAY), null);
  assert.equal(dayOverrideState(undefined, TODAY), null);
  assert.equal(dayOverrideState({}, TODAY), null);
  assert.equal(dayOverrideState({ state: 'chhutti', date: TODAY }, TODAY), null);
  assert.equal(dayOverrideState('closed', TODAY), null);
});

test('override closed -> shop band, chahe schedule khula kehta ho', () => {
  const before = isShopOpenNow(DEFAULT_SITE_CONTENT, EVENING);
  assert.equal(before.open, true, 'shaam 6:55 par schedule khula hai');
  const after = isShopOpenNow(DEFAULT_SITE_CONTENT, EVENING, { state: 'closed', date: TODAY });
  assert.equal(after.open, false);
  assert.equal(after.reason, 'override');
});

test('override open -> Sunday par bhi khula, bina closesAt jhoot ke', () => {
  const sunday = new Date('2026-12-27T06:00:00Z'); /* 11:30 IST Sunday */
  assert.equal(isShopOpenNow(DEFAULT_SITE_CONTENT, sunday).open, false);
  const forced = isShopOpenNow(DEFAULT_SITE_CONTENT, sunday, { state: 'open', date: '2026-12-27' });
  assert.equal(forced.open, true);
  assert.equal(forced.closesAt, '');
});

test('purana override agle din khud hat jata hai', () => {
  const nextDay = new Date('2026-12-29T05:00:00Z'); /* 10:30 IST Tuesday */
  const open = isShopOpenNow(DEFAULT_SITE_CONTENT, nextDay, { state: 'closed', date: TODAY });
  assert.equal(open.open, true, 'kal normal schedule wapas');
});

test('override na ho to sab pehle jaisa', () => {
  assert.equal(isShopOpenNow(DEFAULT_SITE_CONTENT, EVENING, null).open, true);
  assert.equal(formatIstDate(EVENING), TODAY);
});

test('token page: override closed par online token band + wahi message', () => {
  const src = readFileSync(new URL('../token/token.js', import.meta.url), 'utf8');
  assert.match(src, /if \(dayIsClosed\(data\.date\)\)/, 'submit se pehle gate');
  assert.match(src, /function dayIsClosed\(/, 'override + dayOverrides + closures, ek hi guard');
  assert.match(src, /function paintDayClosure/, 'button band karne wala paint');
  assert.match(src, /setMsg\('msg', tr\('errQueueClosed'\)/, 'band hone par saaf message');
});
