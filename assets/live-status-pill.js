/* ==========================================================================
   Prayagi Store & Services — live status island
   Top-center pill: dukaan khuli hai ya band, aaj ka time, agla khulne/band
   hone ka waqt. Sab kuch Asia/Kolkata me — visitor ke device timezone se
   koi lena-dena nahi.

   Dukaan ka samay (owner-confirmed):
     Somwar-Shanivar  09:30-14:00  aur  16:30-20:00
     Ravivar          band
   ========================================================================== */
(function () {
  'use strict';

  var TZ = 'Asia/Kolkata';
  var SLOTS = [
    { open: 9 * 60 + 30, close: 14 * 60 },
    { open: 16 * 60 + 30, close: 20 * 60 }
  ];
  var HOURS_LINE = 'सोम–शनि 9:30–2:00 · 4:30–8:00 · रविवार बंद';

  /* ---- Asia/Kolkata ka abhi ka waqt -------------------------------- */
  var fmt;
  try {
    fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ,
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false
    });
  } catch (e) {
    fmt = null;
  }

  var DAYS = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

  function istNow() {
    var d = new Date();
    if (!fmt) {
      /* Intl na ho to device ka local waqt (aakhri rasta) */
      return { day: d.getDay(), minutes: d.getHours() * 60 + d.getMinutes(), clock: clock12(d.getHours(), d.getMinutes()) };
    }
    var parts = fmt.formatToParts(d);
    var wd = 'Mon', hh = 0, mm = 0;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.type === 'weekday') wd = p.value;
      else if (p.type === 'hour') hh = parseInt(p.value, 10) % 24;
      else if (p.type === 'minute') mm = parseInt(p.value, 10);
    }
    return { day: DAYS[wd] != null ? DAYS[wd] : 1, minutes: hh * 60 + mm, clock: clock12(hh, mm) };
  }

  function clock12(h, m) {
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + (m < 10 ? '0' : '') + m + ' ' + suffix;
  }

  function hm(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    var suffix = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ':' + (m < 10 ? '0' : '') + m;
  }

  /* ---- abhi ka status ---------------------------------------------- */
  function state() {
    var now = istNow();
    var day = now.day;
    var m = now.minutes;

    if (day === 0) {
      return {
        mode: 'closed',
        label: 'अभी बंद है',
        next: 'सोमवार 9:30 बजे खुलेगी',
        clock: now.clock
      };
    }

    if (m < SLOTS[0].open) {
      return { mode: 'closed', label: 'अभी बंद है', next: 'आज 9:30 बजे खुलेगी', clock: now.clock };
    }
    if (m < SLOTS[0].close) {
      return { mode: 'open', label: 'अभी खुली है', next: hm(SLOTS[0].close) + ' बजे तक', clock: now.clock };
    }
    if (m < SLOTS[1].open) {
      return { mode: 'break', label: 'लंच ब्रेक', next: hm(SLOTS[1].open) + ' बजे खुलेगी', clock: now.clock };
    }
    if (m < SLOTS[1].close) {
      return { mode: 'open', label: 'अभी खुली है', next: hm(SLOTS[1].close) + ' बजे तक', clock: now.clock };
    }
    /* Saturday raat ke baad seedha Somwar */
    var tomorrow = day === 6 ? 'सोमवार' : 'कल';
    return { mode: 'closed', label: 'अभी बंद है', next: tomorrow + ' 9:30 बजे खुलेगी', clock: now.clock };
  }

  /* ---- DOM ---------------------------------------------------------- */
  var pill, labelEl, clockEl, nextEl, hintEl;

  function build() {
    pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'ps-island';
    pill.id = 'ps-island';
    pill.setAttribute('aria-expanded', 'false');

    var row = document.createElement('span');
    row.className = 'ps-island__row';

    var dot = document.createElement('span');
    dot.className = 'ps-island__dot';
    dot.setAttribute('aria-hidden', 'true');

    labelEl = document.createElement('span');
    labelEl.className = 'ps-island__label';

    row.appendChild(dot);
    row.appendChild(labelEl);

    var body = document.createElement('span');
    body.className = 'ps-island__body';

    var meta = document.createElement('span');
    meta.className = 'ps-island__meta';

    clockEl = document.createElement('span');
    nextEl = document.createElement('span');

    meta.appendChild(clockEl);
    meta.appendChild(nextEl);

    hintEl = document.createElement('span');
    hintEl.className = 'ps-island__hint';
    hintEl.style.display = 'block';
    hintEl.textContent = HOURS_LINE;

    body.appendChild(meta);
    body.appendChild(hintEl);

    pill.appendChild(row);
    pill.appendChild(body);

    document.body.appendChild(pill);
    document.documentElement.classList.add('ps-island-on');

    pill.addEventListener('click', function (ev) {
      ev.preventDefault();
      toggle();
    });

    pill.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
    });

    if (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      pill.addEventListener('mouseenter', function () { open(); });
      pill.addEventListener('mouseleave', function () { if (!pinned) close(); });
    }

    document.addEventListener('keydown', function (ev) {
      if (ev.key === 'Escape') close();
    });

    document.addEventListener('click', function (ev) {
      if (!pill.contains(ev.target)) close();
    });
  }

  var pinned = false;

  function open() {
    if (!pill) return;
    pill.setAttribute('aria-expanded', 'true');
    document.documentElement.classList.add('ps-island-open');
    paint();
  }

  function close() {
    if (!pill) return;
    pinned = false;
    pill.setAttribute('aria-expanded', 'false');
    document.documentElement.classList.remove('ps-island-open');
    paint();
  }

  function toggle() {
    if (!pill) return;
    /* Hover ne khola ho to pehla click use pin karta hai, band nahi */
    if (pinned) {
      pinned = false;
      close();
    } else {
      pinned = true;
      open();
    }
  }

  /* ---- paint -------------------------------------------------------- */
  function paint() {
    if (!pill) return;
    var s = state();

    pill.classList.toggle('ps-island--closed', s.mode === 'closed');
    pill.classList.toggle('ps-island--break', s.mode === 'break');

    labelEl.textContent = s.label;
    clockEl.textContent = 'अभी: ' + s.clock + ' IST';
    nextEl.textContent = s.mode === 'open' ? s.next : ('अगला समय: ' + s.next);

    var isOpen = pill.getAttribute('aria-expanded') === 'true';
    pill.setAttribute(
      'aria-label',
      'दुकान का स्थिति: ' + s.label + ', ' + s.next + '. ' +
      (isOpen ? 'बंद करने के लिए एंटर दबाएँ।' : 'विस्तार के लिए खोलें।')
    );
  }

  /* ---- schedule: har 30 second par ------------------------------- */
  function tick() {
    paint();
    var delay = 30000 - (Date.now() % 30000);
    window.setTimeout(tick, delay + 50);
  }

  function start() {
    build();
    paint();
    if (location.hash === '#island-open') {
      /* Deep-link: seedha khula hua dikhao, bina animation ke */
      pill.classList.add('ps-island--instant');
      open();
    }
    tick();
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) paint();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
