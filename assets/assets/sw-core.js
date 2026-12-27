/* Shared service-worker helpers (Prayagi site).
 *
 * Kaam: deploy ke baad purani file maangne par safed screen na aaye.
 * Ye file classic script hai — service worker ise importScripts() se leta hai,
 * aur tests ise Node me padh kar chalate hain (tests/sw-core.test.mjs).
 *
 * Do cheezein:
 *  1. cacheVersion() — cache ka naam roz khud badalta hai (manual bump bhoolne
 *     ki galti khatam).
 *  2. shouldReload() — reload guard: ek reload ke baad 10 second tak doosra
 *     reload nahi, warna loop ban jata hai (4 second me 245 reload wala case).
 */
(function (root) {
  'use strict';

  var RELOAD_GAP_MS = 10000;      // do reload ke beech kam se kam 10 second
  var RELOAD_MARK = '/__prayagi_reload_at';
  var RELOAD_CACHE = 'prayagi-reload-guard';

  /* Local date ka YYYY-MM-DD — cache bucket isi se banta hai, isliye deploy ke
   * baad pehli visit par hi purana bucket chhoot jata hai. */
  function dateKey(now) {
    var d = now instanceof Date ? now : new Date(now || Date.now());
    var p = function (n) { return String(n).padStart(2, '0'); };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }

  /* Cache ka naam: prefix + din. Ek din me same, agle din naya. */
  function cacheVersion(prefix, now) {
    return String(prefix || 'cache') + '-' + dateKey(now);
  }

  /* Reload karne dena chahiye? lastMs = pichhle reload ka timestamp (0 = kabhi nahi). */
  function shouldReload(nowMs, lastMs, gapMs) {
    var gap = typeof gapMs === 'number' ? gapMs : RELOAD_GAP_MS;
    if (!lastMs) return true;
    return (nowMs - lastMs) >= gap;
  }

  /* Sirf script/style load fail hone par reload karte hain — image ya font ke
   * liye safed screen nahi aati, isliye unpar reload nahi. */
  function isShellAsset(pathOrUrl) {
    var s = String(pathOrUrl || '');
    var q = s.split('?')[0].split('#')[0];
    return /\.(js|mjs|css)$/i.test(q);
  }

  /* Navigation (HTML) request? Uske liye network-first chalta hai. */
  function isNavigationRequest(req) {
    if (!req) return false;
    if (req.mode === 'navigate') return true;
    var accept = (req.headers && req.headers.get && req.headers.get('accept')) || '';
    return accept.indexOf('text/html') !== -1;
  }

  var api = {
    RELOAD_GAP_MS: RELOAD_GAP_MS,
    RELOAD_MARK: RELOAD_MARK,
    RELOAD_CACHE: RELOAD_CACHE,
    dateKey: dateKey,
    cacheVersion: cacheVersion,
    shouldReload: shouldReload,
    isShellAsset: isShellAsset,
    isNavigationRequest: isNavigationRequest
  };

  root.SWCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
