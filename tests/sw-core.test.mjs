/* Tests for the service-worker reload guard (reel DhDyKZdT1TG pattern).
 * Run: node --test tests/sw-core.test.mjs
 *
 * Do cheezein sabit karni hain:
 *  1. reload guard: 10 second ke andar doosra reload NAHI
 *  2. loop proof: 4 second me 245 (yahan 250) fail hone par bhi sirf EK reload
 *  3. cache naam roz khud badalta hai (manual bump ki zarurat nahi)
 *  4. chaaron sw.js wahi shared helper use karte hain
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);

function loadCore() {
  const src = readFileSync(new URL('assets/sw-core.js', root), 'utf8');
  const sandbox = { self: {}, Response: class {}, console };
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox);
  return sandbox.self.SWCore;
}

const SWCore = loadCore();

test('reload guard: pehla reload allowed', () => {
  assert.equal(SWCore.shouldReload(1_000_000, 0), true);
});

test('reload guard: 10 second ke andar doosra reload nahi', () => {
  const t0 = 1_000_000;
  assert.equal(SWCore.shouldReload(t0 + 4_000, t0), false);
  assert.equal(SWCore.shouldReload(t0 + 9_999, t0), false);
});

test('reload guard: 10 second poore hone par reload allowed', () => {
  const t0 = 1_000_000;
  assert.equal(SWCore.shouldReload(t0 + 10_000, t0), true);
  assert.equal(SWCore.shouldReload(t0 + 60_000, t0), true);
});

test('loop proof: 4 second me 250 fail -> sirf 1 reload (245 reload wala case)', () => {
  // Har 16ms par ek asset fail (250 baar = 4 second), guard waise hi chalta hai
  let last = 0;
  let reloads = 0;
  const start = 5_000_000;
  for (let i = 0; i < 250; i += 1) {
    const now = start + i * 16;
    if (SWCore.shouldReload(now, last)) {
      reloads += 1;
      last = now;
    }
  }
  assert.equal(reloads, 1, '4 second me ek hi reload hona chahiye');
});

test('loop proof: 30 second me lagataar fail -> har 10 second par ek, kul 3', () => {
  let last = 0;
  let reloads = 0;
  const start = 9_000_000;
  for (let i = 0; i < 300; i += 1) {          // 300 x 100ms = 30 second
    const now = start + i * 100;
    if (SWCore.shouldReload(now, last)) {
      reloads += 1;
      last = now;
    }
  }
  assert.ok(reloads >= 3 && reloads <= 4, `30 second me 3-4 reload, mile ${reloads}`);
});

test('cache naam: ek din me same, agle din naya (manual bump nahi)', () => {
  const a = SWCore.cacheVersion('ac260', new Date('2026-12-27T01:00:00'));
  const b = SWCore.cacheVersion('ac260', new Date('2026-12-27T23:59:00'));
  const c = SWCore.cacheVersion('ac260', new Date('2026-12-28T00:01:00'));
  assert.equal(a, b, 'ek hi din me cache naam same rehna chahiye');
  assert.notEqual(b, c, 'agle din cache naam badalna chahiye');
  assert.match(a, /^ac260-\d{4}-\d{2}-\d{2}$/);
});

test('dateKey local date deta hai', () => {
  assert.equal(SWCore.dateKey(new Date('2026-01-05T10:00:00')), '2026-01-05');
});

test('reload sirf js/css/mjs par, image/font par nahi', () => {
  assert.equal(SWCore.isShellAsset('/app/app.js'), true);
  assert.equal(SWCore.isShellAsset('/assets/site-2026.css'), true);
  assert.equal(SWCore.isShellAsset('/app/app.js?v=4'), true);
  assert.equal(SWCore.isShellAsset('/app/icons/icon-192.png'), false);
  assert.equal(SWCore.isShellAsset('/assets/fonts/x.woff2'), false);
  assert.equal(SWCore.isShellAsset('/app/'), false);
});

test('navigation detect hota hai', () => {
  assert.equal(SWCore.isNavigationRequest({ mode: 'navigate' }), true);
  assert.equal(SWCore.isNavigationRequest({ mode: 'cors', headers: { get: () => 'text/html,*/*' } }), true);
  assert.equal(SWCore.isNavigationRequest({ mode: 'cors', headers: { get: () => 'application/json' } }), false);
});

test('chaaron service worker shared helper use karte hain aur hardcoded version nahi', () => {
  const files = ['app/sw.js', 'house-number/sw.js', 'sir-list/sw.js', 'ac260/sw.js'];
  for (const f of files) {
    const src = readFileSync(new URL(f, root), 'utf8');
    assert.match(src, /importScripts\('\.\.\/assets\/sw-core\.js'\)/, `${f}: sw-core import chahiye`);
    assert.match(src, /SWCore\.cacheVersion\(/, `${f}: cache naam auto hona chahiye`);
    assert.match(src, /SWCore\.shouldReload\(/, `${f}: reload guard chahiye`);
    assert.match(src, /askClientsToReload/, `${f}: reload wiring chahiye`);
    assert.doesNotMatch(src, /var (CACHE|VERSION) = ['"][a-z0-9-]+-v\d+['"]/i, `${f}: hardcoded -vN version nahi hona chahiye`);
  }
});

test('sw-core me guard ka gap 10 second hai', () => {
  assert.equal(SWCore.RELOAD_GAP_MS, 10000);
});
