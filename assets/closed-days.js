/* Band din (holiday) front-end gate.
 * Owner ke band din link/link-config.json ke dayOverrides me `slots: []` se aate hain.
 * Yahan do kaam hote hain:
 *   1) booking form: us din ki request submit hone se pehle ruk jati hai.
 *   2) availability card: us din "बंद" likha dikhta hai.
 * Date ke saath hi lagu hota hai, isliye agle din kuch karna nahi padta.
 */
(function () {
  'use strict';

  var TZ_OFFSET_MIN = 330;

  function istToday() {
    var d = new Date(Date.now() + TZ_OFFSET_MIN * 60000);
    return d.toISOString().slice(0, 10);
  }

  function load() {
    return fetch('/link/link-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function closedSet(cfg) {
    var out = {};
    var ov = (cfg && cfg.dayOverrides) || {};
    Object.keys(ov).forEach(function (date) {
      var day = ov[date];
      if (day && Array.isArray(day.slots) && day.slots.length === 0) out[date] = true;
    });
    return out;
  }

  function say(text) {
    var el = document.getElementById('book-status');
    if (!el) { window.alert(text); return; }
    el.textContent = text;
    el.setAttribute('role', 'alert');
  }

  function hookForm(closed) {
    var form = document.getElementById('booking-form');
    if (!form) return;
    form.addEventListener('submit', function (e) {
      var dateInput = document.getElementById('pref-date');
      var date = dateInput ? dateInput.value : '';
      if (date && closed[date]) {
        e.preventDefault();
        e.stopImmediatePropagation();
        say('इस दिन दुकान बंद है (' + date + ') — कृपया दूसरी तारीख चुनें।');
        if (dateInput) dateInput.focus();
      }
    }, true);
  }

  function ddmm(date) { return date.slice(8, 10) + '/' + date.slice(5, 7); }

  function paintCalendar(closed, delayed, notes) {
    var box = document.getElementById('availability-days');
    if (!box) return;
    var cards = box.querySelectorAll('.avail-day');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var head = card.querySelector('strong');
      var status = card.querySelector('span:not(.closed-day-tag)');
      if (!head) continue;
      var label = (head.textContent || '').trim().slice(0, 5); /* DD/MM */
      var iso = null;
      Object.keys(closed).concat(Object.keys(delayed)).forEach(function (d) {
        if (ddmm(d) === label) iso = iso || d;
      });
      if (!iso) continue;
      if (closed[iso]) {
        card.classList.add('is-closed');
        if (status) status.textContent = notes[iso] || 'बंद / Closed';
      } else if (delayed[iso] && status) {
        status.textContent = delayed[iso] + ' से खुला / Opens ' + delayed[iso];
      }
    }
  }

  function markCalendar(cfg) {
    var ov = (cfg && cfg.dayOverrides) || {};
    var closed = {}, delayed = {}, notes = {};
    Object.keys(ov).forEach(function (date) {
      var day = ov[date];
      if (!day || !Array.isArray(day.slots)) return;
      if (day.slots.length === 0) { closed[date] = true; if (day.note) notes[date] = day.note; return; }
      var first = day.slots[0] && day.slots[0][0];
      if (first && first > '09:30') { delayed[date] = first; if (day.note) notes[date] = day.note; }
    });
    if (!Object.keys(closed).length && !Object.keys(delayed).length) return;
    var box = document.getElementById('availability-days');
    if (!box) return;
    var run = function () { paintCalendar(closed, delayed, notes); };
    run();
    new MutationObserver(run).observe(box, { childList: true, subtree: true });
  }

  function init() {
    load().then(function (cfg) {
      var closed = closedSet(cfg);
      if (!Object.keys(closed).length) return;
      hookForm(closed);
      markCalendar(cfg);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
