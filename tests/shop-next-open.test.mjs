/* 31 Dec 2026 raat ka bug: 1 Jan poora band hone par bhi pill aur /link/
 * "kal 9:30 baje khulegi" keh rahe the — kyunki next-opening sirf hafte ka
 * schedule dekhta tha. Ye test dayOverrides ko maan kar agla opening pin
 * karta hai. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const require = createRequire(import.meta.url);
const lib = require('../assets/shop-next-open.js');

const SCHEDULE = {
  days: [1, 2, 3, 4, 5, 6],
  slots: [['09:30', '14:00'], ['16:30', '20:00']],
  dayOverrides: {
    '2026-12-31': { slots: [['11:00', '14:00'], ['16:30', '20:00']], note: '11:00 बजे खुलेगी' },
    '2027-01-01': { slots: [], note: 'आज दुकान बंद है — हैप्पी न्यू ईयर' },
  },
};

/* 31 Dec 2026 (Thursday). info(offset) = us din ka {day, dateKey}. */
function infoFrom(base) {
  return (offset) => {
    const d = new Date(Date.UTC(base.y, base.m - 1, base.d) + offset * 86400000);
    const day = d.getUTCDay();
    const dateKey = d.toISOString().slice(0, 10);
    return { day, dateKey };
  };
}
const dec31 = infoFrom({ y: 2026, m: 12, d: 31 });

test('31 Dec raat (20:30) — agla opening 1 Jan ko chhod kar 2 Jan 9:30', () => {
  const next = lib.nextOpening(SCHEDULE, 20 * 60 + 30, dec31);
  assert.ok(next, 'next opening milna chahiye');
  assert.equal(next.offset, 2, 'offset 2 = 2 Jan');
  assert.equal(next.open, 9 * 60 + 30);
  assert.equal(next.dateKey, '2027-01-02');
});

test('31 Dec 10:00 — aaj ka 11:00 override slot hi agla opening hai', () => {
  const next = lib.nextOpening(SCHEDULE, 10 * 60, dec31);
  assert.equal(next.offset, 0);
  assert.equal(next.open, 11 * 60);
});

test('31 Dec 14:30 (lunch) — agla opening aaj 16:30', () => {
  const next = lib.nextOpening(SCHEDULE, 14 * 60 + 30, dec31);
  assert.equal(next.offset, 0);
  assert.equal(next.open, 16 * 60 + 30);
});

test('normal din (29 Dec) raat — kal 9:30', () => {
  const dec29 = infoFrom({ y: 2026, m: 12, d: 29 });
  const next = lib.nextOpening(SCHEDULE, 21 * 60, dec29);
  assert.equal(next.offset, 1);
  assert.equal(next.open, 9 * 60 + 30);
});

test('slotsForDate: closed override poora din band, khaali override bhi band', () => {
  assert.deepEqual(lib.slotsForDate(SCHEDULE, { day: 5, dateKey: '2027-01-01' }), []);
  assert.deepEqual(lib.slotsForDate(SCHEDULE, { day: 4, dateKey: '2026-12-31' }), [['11:00', '14:00'], ['16:30', '20:00']]);
  assert.deepEqual(lib.slotsForDate(SCHEDULE, { day: 6, dateKey: '2027-01-02' }), [['09:30', '14:00'], ['16:30', '20:00']]);
  assert.deepEqual(lib.slotsForDate(SCHEDULE, { day: 0, dateKey: '2027-01-03' }), [], 'ravivar band');
});

test('sab din band ho to nextOpening null (crash nahi)', () => {
  const closed = { days: [], slots: [], dayOverrides: {} };
  assert.equal(lib.nextOpening(closed, 600, dec31), null);
});

test('pill aur link page dono shop-next-open.js load karte hain, pill/link se pehle', () => {
  for (const [page, script] of [['index.html', 'assets/live-status-pill.js'], ['token/index.html', 'live-status-pill.js'], ['link/index.html', 'link.js']]) {
    const html = readFileSync(page, 'utf8');
    const libIdx = html.indexOf('shop-next-open.js');
    const ownIdx = html.indexOf(script);
    assert.ok(libIdx !== -1, `${page} me shop-next-open.js nahi hai`);
    assert.ok(ownIdx !== -1, `${page} me ${script} nahi hai`);
    assert.ok(libIdx < ownIdx, `${page} me shop-next-open.js pehle load hona chahiye`);
  }
  const pill = readFileSync('assets/live-status-pill.js', 'utf8');
  assert.ok(pill.includes('window.ShopNextOpen'), 'pill ShopNextOpen use nahi karta');
  assert.ok(pill.includes('nextOpeningText'), 'pill me nextOpeningText nahi');
  const link = readFileSync('link/link.js', 'utf8');
  assert.ok(link.includes('lib.nextOpening'), 'link.js ShopNextOpen.nextOpening use nahi karta');
  assert.ok(link.includes('slotsForDate'), 'link.js aaj ke override slots nahi leta');
});

test('link.js dayOverrides ko sc me merge karta hai (config me top-level hai)', () => {
  const link = readFileSync('link/link.js', 'utf8');
  assert.ok(link.includes('dayOverrides:cfg.dayOverrides'), 'link.js dayOverrides merge nahi karta');
  const cfg = JSON.parse(readFileSync('link/link-config.json', 'utf8'));
  assert.ok(cfg.dayOverrides && cfg.dayOverrides['2027-01-01'], 'config me 1 Jan override');
  assert.deepEqual(cfg.dayOverrides['2027-01-01'].slots, [], '1 Jan poora band');
  assert.ok(!('dayOverrides' in (cfg.schedule || {})), 'dayOverrides schedule ke andar nahi hai - isliye merge zaroori');
});
