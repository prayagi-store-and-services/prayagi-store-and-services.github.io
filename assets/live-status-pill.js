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

  /* ---- us din ka scheduled closing time (link-config.json se) -------
     link/link-config.json hi site ka schedule source hai: days + slots,
     aur per-day override ke liye dayOverrides. Kuch bhi hardcode nahi. */
  var schedule = { days: [1, 2, 3, 4, 5, 6], slots: SLOTS.map(function (s) { return [hm24(s.open), hm24(s.close)]; }), dayOverrides: {}, override: { state: 'auto', date: '' } };

  function hm24(minutes) {
    var h = Math.floor(minutes / 60), m = minutes % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  function toMin(text) {
    var parts = String(text || '').split(':');
    return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
  }

  function loadSchedule() {
    fetch('/link/link-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || typeof cfg !== 'object') return;
        if (Array.isArray(cfg.schedule && cfg.schedule.days)) schedule.days = cfg.schedule.days;
        if (Array.isArray(cfg.schedule && cfg.schedule.slots) && cfg.schedule.slots.length) schedule.slots = cfg.schedule.slots;
        if (cfg.dayOverrides && typeof cfg.dayOverrides === 'object') schedule.dayOverrides = cfg.dayOverrides;
        if (cfg.override && typeof cfg.override === 'object') schedule.override = cfg.override;
        paint();
      })
      .catch(function () {});
  }

  /* Aaj ke slots: per-day override pehle, warna normal schedule. */
  function todaySlots(istDay, dateKey) {
    var ov = schedule.dayOverrides && schedule.dayOverrides[dateKey];
    if (ov && Array.isArray(ov.slots)) return ov.slots;
    if (schedule.days.indexOf(istDay) === -1) return [];
    return schedule.slots;
  }

  /* Aaj ka closing minute (aakhri slot ka close). Band din par null. */
  function closingForToday(nowMs) {
    var ist = new Date(nowMs + 330 * 60000);
    var day = ist.getUTCDay();
    var key = ist.getUTCFullYear() + '-' +
      String(ist.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(ist.getUTCDate()).padStart(2, '0');
    var slots = todaySlots(day, key);
    if (!slots.length) return null;
    var last = slots[slots.length - 1];
    return toMin(last[1]);
  }

  /* ---- staff ka live status (Firestore, public read) ---------------- */
  /* Doc: shop_status/current { open, sessionStart, updatedBy, updatedAt }
     Doc na mile / 12 ghante se purana ho to purane fixed-hours logic par. */
  var shop = { state: 'unknown', at: 0, by: '', autoClosed: false };

  function parseShopDoc(doc) {
    var blank = { state: 'unknown', at: 0, by: '', autoClosed: false };
    if (!doc || !doc.fields) return blank;
    var f = doc.fields;
    var isOpen = !!(f.open && f.open.booleanValue === true);
    var updatedAt = Date.parse((f.updatedAt && f.updatedAt.timestampValue) || '') || 0;
    var by = (f.updatedBy && f.updatedBy.stringValue) || '';
    if (!updatedAt || Date.now() - updatedAt > 12 * 3600 * 1000) {
      return { state: 'stale', at: updatedAt, by: by, autoClosed: false };
    }
    if (!isOpen) return { state: 'closed', at: updatedAt, by: by, autoClosed: false };
    var ist = new Date(Date.now() + 330 * 60000);
    var minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();
    var closesAt = closingForToday(Date.now());
    /* Band din (Sunday / closure / override) par manual open: safety net 21:00. */
    var autoAt = closesAt == null ? 21 * 60 : closesAt + 60;
    if (minutes >= autoAt) return { state: 'closed', at: updatedAt, by: by, autoClosed: true };
    /* Scheduled closing nikal gayi par staff ne band nahi kiya: grace ke andar
       amber warning — status "khuli" hi rehta hai, par jhootha bharosa nahi. */
    if (closesAt != null && minutes >= closesAt) {
      return { state: 'open', at: updatedAt, by: by, autoClosed: false, warning: true, closesAt: closesAt };
    }
    return { state: 'open', at: updatedAt, by: by, autoClosed: false, warning: false, closesAt: closesAt };
  }

  function loadShopStatus() {
    /* Pehle gate: shop-status config. Rules deploy hone tak false rehta hai —
       tab Firestore ko call hi nahi karte (403 ka console error bhi nahi). */
    fetch('/firebase/shop-status-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (gate) {
        if (!gate || gate.enabled !== true) {
          shop = { state: 'unknown', at: 0, by: '', autoClosed: false };
          paint();
          return null;
        }
        return loadShopDoc();
      })
      .catch(function () {});
  }

  function loadShopDoc() {
    fetch('/firebase-applet-config.json', { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (cfg) {
        if (!cfg || !cfg.projectId || !cfg.apiKey) return null;
        var url =
          'https://firestore.googleapis.com/v1/projects/' + encodeURIComponent(cfg.projectId) +
          '/databases/(default)/documents/shop_status/current?key=' + encodeURIComponent(cfg.apiKey);
        return fetch(url, { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; });
      })
      .then(function (doc) {
        shop = parseShopDoc(doc);
        paint();
      })
      .catch(function () {
        shop = { state: 'unknown', at: 0, by: '', autoClosed: false };
      });
  }

  /* ---- abhi ka status ---------------------------------------------- */
  /* Aaj ke asli slots (dayOverrides pehle). Isi se "kab khulegi" ka text banta hai,
     taaki der se khulne wale din par bhi waqt sahi dikhe. */
  function todaySlotTimes() {
    var key = todayKey();
    var ist = new Date(Date.now() + 330 * 60000);
    var slots = todaySlots(ist.getUTCDay(), key);
    var out = [];
    for (var i = 0; i < slots.length; i++) {
      var s = slots[i];
      out.push({ open: toMin(s[0]), close: toMin(s[1]) });
    }
    return out;
  }

  /* Aage ka pehla opening — dayOverrides (band din) ko maan kar.
     shop-next-open.js load na ho to purana simple text hi rahega. */
  function dateInfoFor(offset) {
    var ist = new Date(Date.now() + 330 * 60000 + offset * 86400000);
    return {
      day: ist.getUTCDay(),
      dateKey: ist.getUTCFullYear() + '-' +
        String(ist.getUTCMonth() + 1).padStart(2, '0') + '-' +
        String(ist.getUTCDate()).padStart(2, '0')
    };
  }

  function dayWord(offset) {
    if (offset <= 0) return 'आज';
    if (offset === 1) return 'कल';
    if (offset === 2) return 'परसों';
    var names = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];
    return names[dateInfoFor(offset).day] || 'कल';
  }

  function nextOpeningText(nowMinutes) {
    var lib = typeof window !== 'undefined' ? window.ShopNextOpen : null;
    if (!lib || typeof lib.nextOpening !== 'function') {
      var fallbackDay = istNow().day;
      var normalFirst = toMin((schedule.slots[0] || ['09:30', '14:00'])[0]);
      return (fallbackDay === 0 || fallbackDay === 6 ? 'सोमवार' : 'कल') + ' ' + hm(normalFirst) + ' बजे खुलेगी';
    }
    var next = lib.nextOpening(schedule, nowMinutes, dateInfoFor);
    if (!next) return '';
    return dayWord(next.offset) + ' ' + hm(next.open) + ' बजे खुलेगी';
  }

  function fixedState() {
    var now = istNow();
    var day = now.day;
    var m = now.minutes;
    var today = todaySlotTimes();
    var normalFirstOpen = toMin((schedule.slots[0] || ['09:30', '14:00'])[0]);

    if (day === 0 || !today.length) {
      return {
        mode: 'closed',
        label: 'अभी बंद है',
        next: nextOpeningText(m),
        clock: now.clock
      };
    }

    var first = today[0];
    var last = today[today.length - 1];
    if (m < first.open) {
      var late = first.open > normalFirstOpen;
      return {
        mode: 'closed',
        label: 'अभी बंद है',
        next: (late ? 'मेंटेनेंस के कारण ' : 'आज ') + hm(first.open) + ' बजे खुलेगी',
        clock: now.clock
      };
    }
    if (m < first.close) {
      return { mode: 'open', label: 'अभी खुली है', next: hm(first.close) + ' बजे तक', clock: now.clock };
    }
    if (today[1] && m < today[1].open) {
      return { mode: 'break', label: 'लंच ब्रेक', next: hm(today[1].open) + ' बजे खुलेगी', clock: now.clock };
    }
    if (m < last.close) {
      return { mode: 'open', label: 'अभी खुली है', next: hm(last.close) + ' बजे तक', clock: now.clock };
    }
    return { mode: 'closed', label: 'अभी बंद है', next: nextOpeningText(m), clock: now.clock };
  }

  function todayKey() {
    var ist = new Date(Date.now() + 330 * 60000);
    return ist.getUTCFullYear() + '-' +
      String(ist.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(ist.getUTCDate()).padStart(2, '0');
  }

  function state() {
    var fixed = fixedState();
    /* Precedence: fresh staff status > static override > schedule. */
    var override = schedule.override || {};
    if (shop.state === 'open' && shop.warning) {
      return {
        mode: 'warn',
        label: 'समय बीत गया',
        next: 'समय ' + hm(shop.closesAt) + ' बजे तक का है · स्टाफ ने बंद नहीं किया · दुकान बंद हो सकती है',
        autoClose: hm(shop.closesAt + 60) + ' बजे खुद बंद हो जाएगी',
        clock: fixed.clock,
        src: 'staff'
      };
    }
    if (shop.state === 'open') {
      return { mode: 'open', label: 'अभी खुली है', next: 'स्टाफ ने खोला', clock: fixed.clock, src: 'staff' };
    }
    if (shop.state === 'closed') {
      return {
        mode: 'closed',
        label: 'अभी बंद है',
        next: (shop.autoClosed ? '9 बजे खुद बंद हुई' : 'स्टाफ ने बंद किया') + ' · ' + fixed.next,
        clock: fixed.clock,
        src: 'staff'
      };
    }
    if ((override.state === 'open' || override.state === 'closed') &&
        (!override.date || override.date === todayKey())) {
      return {
        mode: override.state,
        label: override.state === 'closed' ? 'अभी बंद है' : 'अभी खुली है',
        next: override.state === 'closed' ? 'आज दुकान बंद है' : 'आज दुकान खुली है',
        clock: fixed.clock,
        src: 'static-override'
      };
    }
    return fixed;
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

    /* Scroll par khula panel band ho jaye — content ke upar tairta na rahe. */
    window.addEventListener('scroll', function () {
      if (pill.getAttribute('aria-expanded') === 'true' && !pinned) close();
    }, { passive: true });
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
    pill.classList.toggle('ps-island--warn', s.mode === 'warn');

    labelEl.textContent = s.label;
    clockEl.textContent = 'अभी: ' + s.clock + ' IST';
    if (s.mode === 'warn') {
      /* Warning me "अगला समय" label galat lagta hai — seedha amber line. */
      nextEl.textContent = s.next;
      hintEl.textContent = s.autoClose || HOURS_LINE;
    } else {
      nextEl.textContent = s.mode === 'open' ? s.next : ('अगला समय: ' + s.next);
      hintEl.textContent = HOURS_LINE;
    }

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
    loadSchedule();
    loadShopStatus();
    window.setInterval(loadShopStatus, 60000);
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
