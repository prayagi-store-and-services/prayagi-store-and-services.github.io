/* Prayagi Store & Services — homepage behaviour (2026 rebuild).
 * Everything here is progressive enhancement: the page works without it.
 * Loaded from /assets/home.js so the CSP needs no inline hashes.
 */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  /* ---------- opening hours ---------- */
  // Owner answers: Q23 = 3 (winter live, summer kept) and Q25 = 3 (no automatic
  // month switch; the owner flips the season from /admin/). Until the admin panel
  // exists, ACTIVE_SEASON is the single place to change it.
  var ACTIVE_SEASON = 'winter';
  var SEASONS = {
    winter: {
      label: 'शीतकालीन समय',
      slots: [
        { open: 9 * 60 + 30, close: 14 * 60, until: 'दोपहर 2:00' },
        { open: 16 * 60 + 30, close: 20 * 60, until: 'रात 8:00' }
      ],
      rows: [['सोम – शनि:', '9:30 – 2:00'], ['शाम:', '4:30 – 8:00']]
    },
    summer: {
      label: 'ग्रीष्मकालीन समय',
      slots: [
        { open: 9 * 60, close: 13 * 60, until: 'दोपहर 1:00' },
        { open: 17 * 60, close: 20 * 60, until: 'रात 8:00' }
      ],
      rows: [['सोम – शनि:', '9:00 – 1:00'], ['शाम:', '5:00 – 8:00']]
    }
  };
  function activeSeason() { return SEASONS[ACTIVE_SEASON] ? ACTIVE_SEASON : 'winter'; }

  function istNow() {
    var d = new Date(Date.now() + 330 * 60000);
    return { day: d.getUTCDay(), minutes: d.getUTCHours() * 60 + d.getUTCMinutes() };
  }
  function statusText() {
    var t = istNow(), season = SEASONS[activeSeason()];
    var openH = Math.floor(season.slots[0].open / 60);
    var openMin = season.slots[0].open % 60;
    var openLabel = openMin ? openH + ':' + (openMin < 10 ? '0' + openMin : openMin) : openH + ':00';
    if (t.day === 0) return { open: false, text: 'आज रविवार है — दुकान बंद रहेगी। सोमवार सुबह ' + openLabel + ' बजे खुलेगी।' };
    for (var i = 0; i < season.slots.length; i++) {
      if (t.minutes >= season.slots[i].open && t.minutes < season.slots[i].close) {
        return { open: true, text: 'अभी खुला है — ' + season.slots[i].until + ' तक।' };
      }
    }
    if (t.minutes < season.slots[0].open) return { open: false, text: 'अभी बंद है — आज सुबह ' + openLabel + ' बजे खुलेगी।' };
    if (t.minutes < season.slots[1].open) return { open: false, text: 'अभी दोपहर का विराम है — शाम ' + (season.slots[1].open / 60) + ' बजे खुलेगी।' };
    return { open: false, text: 'अभी बंद है — कल सुबह ' + openLabel + ' बजे खुलेगी।' };
  }
  function paintStatus() {
    /* Live status island (live-status-pill.js) hi schedule + overrides (holiday, der se khulna)
       ka asli source hai. Island maujood ho to usi ka status yahan mirror karo — apna alag
       hisaab mat lagao, warna do script ek doosre ko overwrite karte hain. */
    var island = document.querySelector('.ps-island');
    var islandLabel = island && island.querySelector('.ps-island__label');
    if (islandLabel) {
      var closed = island.classList.contains('ps-island--closed');
      ['open-now', 'open-now-2'].forEach(function (id) {
        var pill = document.getElementById(id);
        if (pill) { pill.classList.toggle('is-closed', closed); pill.classList.toggle('is-open', !closed); }
      });
      if (islandLabel) {
        ['open-now-text', 'open-now-text-2'].forEach(function (id) {
          var el = document.getElementById(id);
          if (el && el.textContent !== islandLabel.textContent) el.textContent = islandLabel.textContent;
        });
      }
      return;
    }
    var s = statusText();
    ['open-now', 'open-now-2'].forEach(function (id) {
      var pill = document.getElementById(id);
      if (pill) pill.classList.toggle('is-closed', !s.open);
    });
    ['open-now-text', 'open-now-text-2'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.textContent = s.text;
    });
  }
  function paintHours() {
    var key = activeSeason(), season = SEASONS[key];
    ['summer', 'winter'].forEach(function (k) {
      var card = document.getElementById('season-' + k);
      if (card) card.classList.toggle('is-active', k === key);
    });
    var strip = document.getElementById('strip-hours');
    if (strip) strip.textContent = 'सोम–शनि: ' + season.rows[0][1] + ' · ' + season.rows[1][1];
  }
  paintHours();
  paintStatus();
  setInterval(paintStatus, 60000);
  /* Island script baad me chalti hai: shuru ke ek minute tak jaldi-jaldi mirror karo,
     taaki chhota pill ek minute purana na dikhe. */
  var warm = 0;
  var warmTimer = setInterval(function () {
    paintStatus();
    if (++warm >= 12) clearInterval(warmTimer);
  }, 5000);

  /* ---------- announcements (date-gated, expire by themselves) ---------- */
  // Add an item here (or publish from /admin/) with from/to dates in IST: yyyy-mm-dd.
  var ANNOUNCEMENTS = [];
  function istDate() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }
  function liveAnnouncements() {
    var today = istDate();
    return ANNOUNCEMENTS.filter(function (a) {
      return (!a.from || a.from <= today) && (!a.to || a.to >= today);
    });
  }
  function paintAnnouncements() {
    var live = liveAnnouncements();
    var strip = document.getElementById('ts-notice');
    if (strip) {
      if (live.length) { strip.textContent = live[0].text; strip.hidden = false; }
      else strip.hidden = true;
    }
    var callout = $('.updates-panel .file-callout');
    if (callout && live.length) {
      callout.replaceChildren();
      var strong = document.createElement('span');
      strong.className = 'file-strong';
      strong.textContent = 'सूचना';
      callout.appendChild(strong);
      live.forEach(function (a) {
        var p = document.createElement('span');
        p.textContent = a.text;
        callout.appendChild(p);
      });
    }
  }
  paintAnnouncements();

  /* ---------- mobile navigation ---------- */
  var navToggle = $('.nav-toggle'), nav = $('#site-nav');
  if (navToggle && nav) {
    navToggle.addEventListener('click', function () {
      var open = navToggle.getAttribute('aria-expanded') === 'true';
      navToggle.setAttribute('aria-expanded', String(!open));
      nav.setAttribute('data-open', String(!open));
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        navToggle.setAttribute('aria-expanded', 'false');
        nav.setAttribute('data-open', 'false');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.getAttribute('data-open') === 'true') {
        navToggle.setAttribute('aria-expanded', 'false');
        nav.setAttribute('data-open', 'false');
        navToggle.focus();
      }
    });
  }

  /* ---------- service cards ---------- */
  var toggles = $$('.service-toggle');
  function closeAllServices() {
    toggles.forEach(function (b) {
      b.setAttribute('aria-expanded', 'false');
      var panel = document.getElementById(b.getAttribute('aria-controls'));
      if (panel) panel.hidden = true;
      var card = b.closest('.svc-card');
      if (card) card.removeAttribute('data-open');
      b.textContent = 'जानकारी देखें +';
    });
  }
  toggles.forEach(function (button) {
    button.addEventListener('click', function () {
      var open = button.getAttribute('aria-expanded') === 'true';
      closeAllServices();
      if (open) return;
      button.setAttribute('aria-expanded', 'true');
      var panel = document.getElementById(button.getAttribute('aria-controls'));
      if (panel) panel.hidden = false;
      var card = button.closest('.svc-card');
      if (card) card.setAttribute('data-open', 'true');
      button.textContent = 'बंद करें −';
    });
  });

  /* ---------- insurance document choice ---------- */
  var insChoice = $('[data-insurance-choice]');
  if (insChoice) {
    insChoice.addEventListener('change', function (e) {
      var value = e.currentTarget.value;
      var docs = $('[data-insurance-docs]'), prev = $('[data-previous-policy]');
      if (docs) docs.hidden = !value;
      if (prev) prev.hidden = value !== 'comprehensive';
    });
  }

  /* ---------- FAQ search ---------- */
  var faqData = (window.__faqData || []);
  var normalise = function (s) { return String(s).trim().toLowerCase().replace(/[?？।]/g, ''); };
  function greenLink(text) {
    var a = document.createElement('a');
    a.href = 'tel:+919235939809';
    a.className = 'phone-open';
    a.rel = 'noopener noreferrer';
    a.textContent = text;
    return a;
  }
  var faqForm = $('form[data-form="faq"]');
  if (faqForm) {
    faqForm.addEventListener('submit', function (e) {
      e.preventDefault();
      var q = faqForm.querySelector('input').value;
      var n = normalise(q);
      var match = faqData.find(function (f) {
        return [f.q].concat(f.aliases || []).some(function (a) { return normalise(a) === n; });
      });
      var panel = $('.faq-answer');
      if (!panel) return;
      panel.replaceChildren();
      var p = document.createElement('p');
      p.textContent = match ? match.a : 'यह जानकारी यहाँ उपलब्ध नहीं है। कृपया 92359 39809 पर कॉल करके पूछें।';
      panel.append(p, greenLink('कॉल करें · 92359 39809'));
      panel.hidden = false;
      panel.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
  }

  /* ---------- booking form ---------- */
  var chargeNotes = {
    'Voter ID सेवा': 'शुल्क: ₹50 प्रति application।',
    'PAN कार्ड सेवा': 'शुल्क: ₹150 (PAN apply)।',
    'रेल टिकट बुकिंग': 'शुल्क: ticket के MRP के अलावा ₹20 extra।',
    'बीमा सेवा': 'कोई extra charge नहीं।',
    'आयुष्मान सहायता': 'शुल्क की जानकारी दुकान पर पूछें।',
    'पासपोर्ट आवेदन सहायता': '₹3000 (सामान्य आवेदन, एक तय राशि, सरकारी फीस सहित)। दूसरे प्रकार के पासपोर्ट काम का शुल्क दुकान पर पूछें।',
    'वाहन प्रदूषण / PUC': 'Printed price के अलावा ₹10 अतिरिक्त।',
    'ड्राइविंग लाइसेंस व RTO': 'शुल्क: ₹50 से ₹200 तक (government fees अलग) — काम की जटिलता के अनुसार।',
    'अन्य': 'Online form भरने का शुल्क: ₹100 से ₹200 तक (form के अनुसार; government fees अलग)।',
    'Print out': 'Black & White ₹10 प्रति page; Front+Back ₹12 प्रति sheet (2 sheet = ₹24, 3 sheet = ₹36); एक तरफा print ₹10 प्रति page। Print करवाने के लिए document/PDF/photo दुकान पर लाएँ या email से भेजने की जानकारी 92359 39809 पर पूछें।',
    'Police Verification Application (UP)': 'शुल्क: ₹100।',
    'Caste Certificate': 'शुल्क: ₹100।',
    'Income Certificate': 'शुल्क: ₹100।',
    'Domicile Certificate': 'शुल्क: ₹100।',
    'Consulting': '₹200 / 30 मिनट — advance ₹50 अभी pay करें, बाकी ₹150 दुकान पर। नीचे UPI details देखें।'
  };
  var serviceSelect = document.getElementById('booking-service');
  var chargeNote = document.getElementById('charge-note');
  var consultingBox = document.getElementById('consulting-box');
  if (serviceSelect) {
    serviceSelect.addEventListener('change', function () {
      var note = chargeNotes[serviceSelect.value] || '';
      if (chargeNote) { chargeNote.textContent = note; chargeNote.hidden = !note; }
      if (consultingBox) consultingBox.hidden = serviceSelect.value !== 'Consulting';
    });
  }
  var bookingForm = document.getElementById('booking-form');
  if (bookingForm) {
    bookingForm.addEventListener('submit', function () {
      var dateField = document.getElementById('pref-date');
      var d = dateField ? dateField.value : '';
      if (d) {
        var parts = d.split('-');
        var y = bookingForm.querySelector('input[name="entry.2123927639_year"]');
        var m = bookingForm.querySelector('input[name="entry.2123927639_month"]');
        var day = bookingForm.querySelector('input[name="entry.2123927639_day"]');
        if (y) y.value = parts[0];
        if (m) m.value = parts[1];
        if (day) day.value = parts[2];
      }
      bookingForm.hidden = true;
      var done = document.getElementById('booking-done');
      if (done) done.hidden = false;
    });
  }

  /* ---------- gallery lightbox ---------- */
  var dialog = document.getElementById('lightbox');
  if (dialog && typeof dialog.showModal === 'function') {
    var lbImg = dialog.querySelector('img');
    var lbCap = dialog.querySelector('.lb-caption');
    $$('.gallery-item button').forEach(function (btn) {
      btn.addEventListener('click', function () {
        lbImg.src = btn.getAttribute('data-full');
        lbImg.alt = btn.querySelector('img').alt;
        lbCap.textContent = btn.getAttribute('data-caption') || '';
        dialog.showModal();
      });
    });
    var close = dialog.querySelector('.lb-close');
    if (close) close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
  }
})();
