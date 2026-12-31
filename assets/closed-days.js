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

  var MONTHS_HI = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

  function labelsFor(closed) {
    return Object.keys(closed).map(function (date) {
      var d = new Date(date + 'T00:00:00Z');
      return Number(date.slice(8)) + ' ' + MONTHS_HI[d.getUTCMonth()];
    });
  }

  function markCalendar(closed) {
    var box = document.getElementById('availability-days');
    if (!box) return;
    var labels = labelsFor(closed);
    var paint = function () {
      var cells = box.querySelectorAll('.avail-day');
      for (var i = 0; i < cells.length; i++) {
        var c = cells[i];
        var text = c.textContent || '';
        var hit = labels.some(function (l) { return text.indexOf(l) !== -1; });
        if (!hit || c.querySelector('.closed-day-tag')) continue;
        c.classList.add('is-closed');
        var tag = document.createElement('span');
        tag.className = 'closed-day-tag';
        tag.textContent = 'बंद';
        tag.style.cssText = 'display:block;font-size:11px;font-weight:800;color:#b3261e';
        c.appendChild(tag);
      }
    };
    paint();
    new MutationObserver(paint).observe(box, { childList: true, subtree: true });
  }

  function init() {
    load().then(function (cfg) {
      var closed = closedSet(cfg);
      if (!Object.keys(closed).length) return;
      hookForm(closed);
      markCalendar(closed);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
