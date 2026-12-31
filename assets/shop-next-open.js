/* ==========================================================================
   Agla khulne ka waqt — dayOverrides ko maan kar.

   Problem (31 Dec 2026, raat): 1 Jan poora band tha, par pill aur /link/ page
   "kal 9:30 baje khulegi" keh rahe the, kyunki "next opening" sirf hafte ka
   schedule dekhta tha aur closed-day override ko chhod deta tha.

   Ye chhota module dono jagah ek hi jawab deta hai. Classic script hai (pill
   aur link.js classic hain), isliye window.ShopNextOpen + module.exports dono.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else if (root) root.ShopNextOpen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var DAY_MS = 86400000;

  function toMin(hhmm) {
    var a = String(hhmm || '').split(':');
    var h = parseInt(a[0], 10);
    var m = parseInt(a[1], 10);
    if (isNaN(h) || isNaN(m)) return null;
    return h * 60 + m;
  }

  /* Us din ke slots: dayOverrides pehle (khaali array = poora din band). */
  function slotsForDate(schedule, info) {
    var sc = schedule || {};
    var overrides = sc.dayOverrides || {};
    var ov = info && info.dateKey ? overrides[info.dateKey] : null;
    if (ov && Array.isArray(ov.slots)) return ov.slots;
    var days = Array.isArray(sc.days) ? sc.days : [1, 2, 3, 4, 5, 6];
    if (days.indexOf(info ? info.day : 1) === -1) return [];
    return Array.isArray(sc.slots) ? sc.slots : [];
  }

  /* Aaj ke baad (ya aaj ke baaki waqt me) pehla opening.
     info(offset) -> {day, dateKey} caller deta hai, taaki timezone ka faisla
     ek hi jagah rahe. */
  function nextOpening(schedule, nowMin, info, maxDays) {
    var limit = maxDays || 15;
    for (var d = 0; d < limit; d++) {
      var dayInfo = info(d);
      var slots = slotsForDate(schedule, dayInfo);
      for (var i = 0; i < slots.length; i++) {
        var open = toMin(slots[i][0]);
        var close = toMin(slots[i][1]);
        if (open === null) continue;
        if (d === 0 && open <= nowMin) continue;
        return { offset: d, open: open, close: close, slots: slots, dateKey: dayInfo.dateKey };
      }
    }
    return null;
  }

  return { toMin: toMin, slotsForDate: slotsForDate, nextOpening: nextOpening };
});
