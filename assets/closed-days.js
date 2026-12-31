/* Band din (holiday) front-end gate.
 * Owner ke band din link/link-config.json ke dayOverrides me `slots: []` se aate hain,
 * aur der se khulne wala din `slots` ke pehle waqt se (jaise 11:00).
 * Do kaam:
 *   1) booking form: us din ki request submit hone se pehle ruk jati hai.
 *   2) availability card: band din par "बंद", der se khulne wale din par "11:00 से खुला".
 * Date ke saath hi lagu hota hai, isliye agle din kuch karna nahi padta.
 *
 * Dhyan: yahan koi MutationObserver nahi hai. Availability card apne script se banta hai,
 * isliye hum sirf kuch fixed waqt par dobara paint karte hain aur text badalne se pehle
 * compare karte hain — warna observer apne hi likhe text par loop me phans jata hai.
 */
(function () {
  'use strict';

  var TZ_OFFSET_MIN = 330;

  function load() {
    return fetch('/link/link-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  function readOverrides(cfg) {
    var ov = (cfg && cfg.dayOverrides) || {};
    var closed = {}, delayed = {}, notes = {};
    Object.keys(ov).forEach(function (date) {
      var day = ov[date];
      if (!day || !Array.isArray(day.slots)) return;
      if (day.slots.length === 0) {
        closed[date] = true;
        if (day.note) notes[date] = day.note;
        return;
      }
      var first = day.slots[0] && day.slots[0][0];
      if (first && first > '09:30') {
        delayed[date] = first;
        if (day.note) notes[date] = day.note;
      }
    });
    return { closed: closed, delayed: delayed, notes: notes };
  }

  function ddmm(date) { return date.slice(8, 10) + '/' + date.slice(5, 7); }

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

  /* Ek paint: sirf tab likhta hai jab text sach me badalna ho. */
  function paintOnce(state) {
    var box = document.getElementById('availability-days');
    if (!box) return;
    var cards = box.querySelectorAll('.avail-day');
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      var head = card.querySelector('strong');
      var status = card.querySelector('span');
      if (!head || !status) continue;
      var label = (head.textContent || '').trim().slice(0, 5);
      var iso = null;
      Object.keys(state.closed).forEach(function (d) { if (!iso && ddmm(d) === label) iso = d; });
      Object.keys(state.delayed).forEach(function (d) { if (!iso && ddmm(d) === label) iso = d; });
      if (!iso) continue;
      var want;
      if (state.closed[iso]) {
        want = state.notes[iso] || 'बंद / Closed';
        if (!card.classList.contains('is-closed')) card.classList.add('is-closed');
      } else {
        want = state.delayed[iso] + ' से खुला / Opens ' + state.delayed[iso];
      }
      if (status.textContent !== want) status.textContent = want;
    }
  }

  function init() {
    load().then(function (cfg) {
      var state = readOverrides(cfg);
      var any = Object.keys(state.closed).length + Object.keys(state.delayed).length;
      if (!any) return;
      hookForm(state.closed);
      /* Availability card Firestore se baad me aata hai (kabhi 8s se bhi late).
         Isliye pehle ek minute tak har second ek halka paint — koi observer nahi.
         paintOnce sirf tab likhta hai jab text sach me badalna ho, isliye ye sasta hai. */
      paintOnce(state);
      var tries = 0;
      var timer = setInterval(function () {
        paintOnce(state);
        if (++tries >= 60) clearInterval(timer);
      }, 1000);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
