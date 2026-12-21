/* New Year 2027 countdown — one shared file for every Prayagi / Netra site.
 *
 * Drop this in with:  <script src="assets/newyear-2027.js" defer></script>
 * It builds its own banner above the page content, so no markup change is needed.
 *
 * The remaining time is measured against a fixed timestamp
 * (2027-01-01T00:00:00+05:30). The visitor's device clock is corrected with the
 * server's Date header on the first load, so a phone with the wrong time still
 * shows the right countdown. After midnight it shows "Happy New Year 2027" for
 * two days, then removes itself.
 */
(function () {
  'use strict';
  var TARGET = Date.parse('2027-01-01T00:00:00+05:30');
  var GREET_UNTIL = TARGET + 2 * 86400000;   // greeting stays for two days
  var offset = 0;                            // serverNow - deviceNow, in ms
  var el = null, timer = null;

  function now() { return Date.now() + offset; }

  function syncClock() {
    // Same-origin HEAD request: only the Date header is used, no content is read.
    try {
      fetch(location.pathname + '?clock=' + Date.now(), { method: 'HEAD', cache: 'no-store' })
        .then(function (r) {
          var d = r.headers.get('date');
          if (d) {
            var server = Date.parse(d);
            if (!isNaN(server)) offset = server - Date.now();
          }
        })
        .catch(function () {});
    } catch (e) {}
  }

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  function build() {
    var bar = document.createElement('div');
    bar.id = 'ny2027';
    bar.setAttribute('role', 'status');
    bar.setAttribute('aria-live', 'polite');
    bar.innerHTML =
      '<div class="ny-wrap">' +
        '<span class="ny-title">नया साल 2027</span>' +
        '<span class="ny-sub">1 जनवरी 2027 · 00:00 IST</span>' +
        '<span class="ny-clock">' +
          '<span class="ny-cell"><b data-ny="d">00</b><i>दिन</i></span>' +
          '<span class="ny-cell"><b data-ny="h">00</b><i>घंटे</i></span>' +
          '<span class="ny-cell"><b data-ny="m">00</b><i>मिनट</i></span>' +
          '<span class="ny-cell"><b data-ny="s">00</b><i>सेकंड</i></span>' +
        '</span>' +
      '</div>';
    var host = document.body || document.documentElement;
    host.insertBefore(bar, host.firstChild);
    return bar;
  }

  function style() {
    var css = document.createElement('style');
    css.id = 'ny2027-style';
    css.textContent =
      '#ny2027{background:linear-gradient(90deg,#103766,#12365c 45%,#b45f00);color:#fff;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",Arial,sans-serif}' +
      '#ny2027 .ny-wrap{max-width:1240px;margin:0 auto;display:flex;align-items:center;gap:14px;flex-wrap:wrap;padding:7px 16px;font-size:13px}' +
      '#ny2027 .ny-title{font-weight:800;letter-spacing:.02em}' +
      '#ny2027 .ny-sub{opacity:.75;font-size:12px}' +
      '#ny2027 .ny-clock{margin-left:auto;display:flex;gap:6px}' +
      '#ny2027 .ny-cell{background:rgba(255,255,255,.14);border-radius:7px;padding:3px 8px;min-width:46px;text-align:center;display:inline-flex;flex-direction:column;line-height:1.1}' +
      '#ny2027 .ny-cell b{font-size:15px;font-variant-numeric:tabular-nums}' +
      '#ny2027 .ny-cell i{font-style:normal;font-size:10px;opacity:.8}' +
      '#ny2027.is-newyear .ny-clock{display:none}' +
      '@media(max-width:560px){#ny2027 .ny-wrap{gap:6px;padding:6px 12px}#ny2027 .ny-sub{display:none}#ny2027 .ny-clock{margin-left:0;width:100%;justify-content:space-between}#ny2027 .ny-cell{flex:1}}' +
      '@media(prefers-reduced-motion:reduce){#ny2027 *{transition:none!important}}';
    document.head.appendChild(css);
  }

  function tick() {
    var left = TARGET - now();
    if (left <= 0) {
      if (now() >= GREET_UNTIL) { if (el) el.remove(); if (timer) clearInterval(timer); return; }
      if (el && !el.classList.contains('is-newyear')) {
        el.classList.add('is-newyear');
        el.querySelector('.ny-title').textContent = '🎉 Happy New Year 2027';
        el.querySelector('.ny-sub').textContent = 'Prayagi Store & Services की ओर से शुभकामनाएँ';
      }
      return;
    }
    var s = Math.floor(left / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    var set = function (k, v) { var n = el && el.querySelector('[data-ny="' + k + '"]'); if (n) n.textContent = pad(v); };
    set('d', d); set('h', h); set('m', m); set('s', s);
  }

  function start() {
    style();
    el = build();
    tick();
    timer = setInterval(tick, 1000);
    syncClock();
    setInterval(syncClock, 3600000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
