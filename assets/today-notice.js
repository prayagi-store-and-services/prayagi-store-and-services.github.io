(function () {
  'use strict';
  // Temporary notice. Shows only on the listed IST date, then stays hidden by itself.
  var NOTICE_DATE = '2026-12-28';
  var today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  if (today !== NOTICE_DATE) return;
  function show() {
    var host = document.querySelector('main') || document.body;
    var n = document.createElement('div');
    n.id = 'today-timing-notice';
    n.setAttribute('role', 'status');
    n.style.cssText = 'margin:0;padding:12px 16px;background:#fff4d6;color:#5a3d00;border-bottom:2px solid #e0b340;font-weight:700;text-align:center;font-size:16px;line-height:1.5';
    n.textContent = 'सूचना: आज (28 दिसंबर 2026) दुकान बंद हो रही है। कल सामान्य समय (9:30–2:00, 4:30–8:00) पर खुलेगी। असुविधा के लिए खेद है।';
    host.insertBefore(n, host.firstChild);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
