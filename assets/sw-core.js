/* Shared service-worker helpers (Prayagi site).
 *
 * Kaam: deploy ke baad purani file maangne par safed screen na aaye.
 * Ye file classic script hai — service worker ise importScripts() se leta hai,
 * aur tests ise Node me padh kar chalate hain (tests/sw-core.test.mjs).
 *
 * Teen cheezein:
 *  1. cacheVersion() — cache ka naam din ke hisaab se banta hai. Sach ye hai ki
 *     naya naam tabhi lagta hai jab sw.js khud update hota hai (browser naya SW
 *     tabhi chalata hai) — isliye ye "har roz naya cache" ka wada nahi karta,
 *     sirf manual bump bhoolne ki galti khatam karta hai.
 *  2. shouldReload() — do reload ke beech kam se kam 10 second.
 *  3. readReloadState/reloadAllowed/nextReloadState — din ka quota: ek din me
 *     kul 2 reload, uske baad koi reload nahi (warna gayab file par page har
 *     10 second me refresh hota rehta hai). Quota khatam hone par fallbackBody()
 *     cache ya chhota "phir se load karein" page deta hai — safed screen nahi.
 */
(function (root) {
  'use strict';

  var RELOAD_GAP_MS = 10000;      // do reload ke beech kam se kam 10 second
  var RELOAD_MAX_PER_DAY = 2;     // ek din me kul itne reload, uske baad nahi
  var RELOAD_MARK = '/__prayagi_reload_at';
  var RELOAD_STATE_MARK = '/__prayagi_reload_state';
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

  /* Purana state (JSON) padho. Din badal gaya to count 0 se shuru — quota
   * roz reset hota hai. Kharab/khali data par bhi safe default. */
  function readReloadState(raw, today) {
    var st = {};
    try { st = JSON.parse(String(raw || '{}')) || {}; } catch (e) { st = {}; }
    var count = Number(st.count) || 0;
    if (String(st.day || '') !== String(today || '')) count = 0;
    return { day: String(today || ''), count: count, last: Number(st.last) || 0 };
  }

  /* Ab reload karne dena chahiye? Do shart: 10 second ka gap, aur din ka quota. */
  function reloadAllowed(nowMs, state, gapMs, maxPerDay) {
    var gap = typeof gapMs === 'number' ? gapMs : RELOAD_GAP_MS;
    var max = typeof maxPerDay === 'number' ? maxPerDay : RELOAD_MAX_PER_DAY;
    var st = state || {};
    if ((Number(st.count) || 0) >= max) return false;
    if (st.last && (nowMs - Number(st.last)) < gap) return false;
    return true;
  }

  /* Reload hone ke baad ka naya state (count +1). */
  function nextReloadState(nowMs, state) {
    var st = state || {};
    return { day: String(st.day || ''), count: (Number(st.count) || 0) + 1, last: nowMs };
  }

  /* Quota khatam hone par page ko kya dena hai: safed screen kabhi nahi. */
  function fallbackKind(pathOrUrl) {
    var q = String(pathOrUrl || '').split('?')[0].split('#')[0];
    if (/\.css$/i.test(q)) return 'css';
    if (/\.m?js$/i.test(q)) return 'js';
    return 'html';
  }

  function fallbackBody(kind) {
    if (kind === 'html') {
      return {
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
          + '<title>फिर से लोड करें</title>'
          + '<div style="font:16px system-ui,sans-serif;padding:28px;text-align:center;color:#0b2c55">'
          + '<p style="margin:0 0 14px">पेज की एक फ़ाइल नहीं मिल रही — नीचे बटन दबाकर फिर से लोड करें।</p>'
          + '<p style="margin:0"><a href="" style="display:inline-block;padding:11px 20px;background:#103a70;color:#fff;'
          + 'border-radius:10px;text-decoration:none;font-weight:700">फिर से लोड करें</a></p></div>'
      };
    }
    if (kind === 'css') return { status: 200, contentType: 'text/css; charset=utf-8', body: '' };
    return { status: 200, contentType: 'application/javascript; charset=utf-8', body: '' };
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
    RELOAD_MAX_PER_DAY: RELOAD_MAX_PER_DAY,
    RELOAD_MARK: RELOAD_MARK,
    RELOAD_STATE_MARK: RELOAD_STATE_MARK,
    RELOAD_CACHE: RELOAD_CACHE,
    dateKey: dateKey,
    cacheVersion: cacheVersion,
    shouldReload: shouldReload,
    readReloadState: readReloadState,
    reloadAllowed: reloadAllowed,
    nextReloadState: nextReloadState,
    fallbackKind: fallbackKind,
    fallbackBody: fallbackBody,
    isShellAsset: isShellAsset,
    isNavigationRequest: isNavigationRequest
  };

  root.SWCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
