(function () {
  'use strict';
  /* Temporary notices. Har notice sirf apni IST date par dikhta hai aur khud gayab ho jata hai.
     `until` (HH:MM) ho to us waqt ke baad bhi nahi dikhta, kyunki baat tab sach nahi rehti. */
  var NOTICES = [
    { date: '2026-12-31', until: '11:00', text: 'आज दुकान मेंटेनेंस के कारण 11:00 बजे खुलेगी' },
    { date: '2027-01-01', text: 'आज दुकान बंद है — हैप्पी न्यू ईयर' }
  ];

  var ist = new Date(Date.now() + 330 * 60000);
  var today = ist.toISOString().slice(0, 10);
  var minutes = ist.getUTCHours() * 60 + ist.getUTCMinutes();

  var notice = null;
  for (var i = 0; i < NOTICES.length; i++) {
    var n = NOTICES[i];
    if (n.date !== today) continue;
    if (n.until) {
      var parts = n.until.split(':');
      var untilMin = (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
      if (minutes >= untilMin) continue;
    }
    notice = n;
    break;
  }
  if (!notice) return;

  function show() {
    /* body ka pehla child: app/customer pages apna main har render par dobara
       banate hain, isliye notice main ke andar lagane par gayab ho jata tha. */
    var host = document.body;
    var n = document.createElement('div');
    n.id = 'today-timing-notice';
    n.setAttribute('role', 'status');
    n.style.cssText = 'margin:0;padding:12px 16px;background:#fff4d6;color:#5a3d00;border-bottom:2px solid #e0b340;font-weight:700;text-align:center;font-size:16px;line-height:1.5';
    n.textContent = notice.text;
    host.insertBefore(n, host.firstChild);
    /* Page apna content dobara paint kare to notice wapas laga do. */
    var guard = new MutationObserver(function () {
      if (!document.getElementById('today-timing-notice')) {
        host.insertBefore(n, host.firstChild);
      }
    });
    guard.observe(host, { childList: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
