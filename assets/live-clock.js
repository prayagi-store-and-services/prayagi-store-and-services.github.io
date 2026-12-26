/* ==========================================================================
   Prayagi Store & Services — live clock (site-wide)
   Har page ke corner me chhoti patti:
     Asia/Kolkata · 26 12 2026 18:55:48:317
   Time zone visitor ke device ka (Intl se), milliseconds tak.
   Ek hi <span> ka textContent badalta hai — har frame par.
   Content ke upar nahi aata: pointer-events:none aur bottom corner me fixed.
   ========================================================================== */
(function () {
  'use strict';

  var ID = 'ps-live-clock';

  function zoneLabel() {
    var tz = '';
    try {
      tz = (window.Intl && Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
    } catch (e) { tz = ''; }
    /* Chrome purane naam lautata hai (Asia/Calcutta) - aaj ka naam dikhao */
    var ALIAS = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon' };
    if (tz && ALIAS[tz]) tz = ALIAS[tz];
    if (tz) return tz;
    /* Zone ka naam na mile to UTC offset: "UTC+05:30" */
    try {
      var off = -new Date().getTimezoneOffset();
      var sign = off < 0 ? '-' : '+';
      var a = Math.abs(off);
      var h = Math.floor(a / 60), m = a % 60;
      return 'UTC' + sign + (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    } catch (e2) { return 'UTC'; }
  }

  var ZONE = zoneLabel();

  function two(n) { return (n < 10 ? '0' : '') + n; }

  function fmt(d) {
    var ms = d.getMilliseconds();
    return ZONE + ' · ' +
      two(d.getDate()) + ' ' + two(d.getMonth() + 1) + ' ' + d.getFullYear() + ' ' +
      two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ':' +
      (ms < 100 ? (ms < 10 ? '00' : '0') : '') + ms;
  }

  function build() {
    var el = document.getElementById(ID);
    if (el) return el;
    el = document.createElement('span');
    el.id = ID;
    el.setAttribute('aria-hidden', 'true'); /* screen reader ke liye shor nahi */
    el.style.cssText = [
      'position:fixed', 'left:8px', 'bottom:6px', 'z-index:2147483000',
      'pointer-events:none', 'user-select:none', '-webkit-user-select:none',
      'font:500 10.5px/1.25 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace',
      'color:#5b6b7b', 'background:rgba(255,255,255,.82)',
      'border:1px solid rgba(13,43,69,.10)', 'border-radius:6px',
      'padding:2px 5px', 'letter-spacing:.01em', 'white-space:nowrap',
      'max-width:calc(100vw - 16px)', 'overflow:hidden', 'text-overflow:ellipsis',
      'box-shadow:0 1px 2px rgba(13,43,69,.06)'
    ].join(';');
    (document.body || document.documentElement).appendChild(el);
    return el;
  }

  var node = null;
  var last = '';

  function tick() {
    if (!node) return;
    var s = fmt(new Date());
    if (s !== last) { node.textContent = s; last = s; }
    window.requestAnimationFrame(tick);
  }

  function start() {
    if (node) return;
    node = build();
    node.textContent = fmt(new Date());
    window.requestAnimationFrame(tick);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();

  /* Print/PDF me clock nahi chhapta — sirf screen par */
  var st = document.createElement('style');
  st.textContent = '@media print{#' + ID + '{display:none !important}}';
  (document.head || document.documentElement).appendChild(st);
})();
