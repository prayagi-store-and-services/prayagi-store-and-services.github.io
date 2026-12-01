(function () {
  'use strict';
  // Temporary event banner (Prayagi Shakti Utsav 2026).
  // Visible from 1 Dec 2026 00:00 IST until 5 Dec 2026 14:00 IST (event end), then removes itself.
  var START = Date.UTC(2026, 11, 0, 18, 30, 0);          // 1 Dec 2026 00:00 IST
  var REG_CLOSE = Date.UTC(2026, 11, 4, 18, 30, 0);      // 5 Dec 2026 00:00 IST (4 Dec midnight)
  var EVENT_START = Date.UTC(2026, 11, 5, 4, 0, 0);      // 5 Dec 2026 09:30 IST
  var END = Date.UTC(2026, 11, 5, 8, 30, 0);             // 5 Dec 2026 14:00 IST
  if (Date.now() < START || Date.now() >= END) return;

  function line(parent, text, bold) {
    var p = document.createElement('p');
    p.style.cssText = 'margin:4px 0;' + (bold ? 'font-weight:800;' : '');
    p.textContent = text;
    parent.appendChild(p);
    return p;
  }
  function pad(v) { return v < 10 ? '0' + v : '' + v; }
  function fmt(ms) {
    var s = Math.floor(ms / 1000);
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return d + ' दिन ' + pad(h) + ':' + pad(m) + ':' + pad(s);
  }
  function timer(parent, label, target, doneText) {
    var box = document.createElement('p');
    box.style.cssText = 'margin:6px 0;padding:8px 10px;background:#fff;border:2px solid #c2185b;border-radius:10px;font-weight:800;font-size:18px';
    var l = document.createElement('span'); l.textContent = label + ' ';
    var v = document.createElement('span'); v.style.cssText = 'font-variant-numeric:tabular-nums;color:#c2185b';
    box.appendChild(l); box.appendChild(v); parent.appendChild(box);
    return function () {
      var left = target - Date.now();
      if (left <= 0) { l.textContent = ''; v.textContent = doneText; v.style.color = '#5b1238'; }
      else v.textContent = fmt(left);
    };
  }
  function show() {
    var host = document.querySelector('main') || document.body;
    var n = document.createElement('section');
    n.id = 'event-shakti-utsav';
    n.setAttribute('aria-label', 'Prayagi Shakti Utsav 2026');
    n.style.cssText = 'margin:0;padding:14px 16px;background:#fde9f1;color:#5b1238;border-bottom:3px solid #c2185b;text-align:center;font-size:16px;line-height:1.5';
    line(n, 'प्रयागी शक्ति उत्सव 2026: महिलाओं के लिए विशेष सेवा कार्यक्रम', true);
    line(n, 'शनिवार, 5 दिसंबर 2026 · सुबह 9:30 से दोपहर 2:00 बजे तक · प्रयागी स्टोर एंड सर्विसेज, नैनी', false);
    line(n, 'PAN कार्ड ₹107 · आय + जाति + निवास (तीनों) ₹90 · पासपोर्ट सेवा ₹2,600', true);
    line(n, 'निःशुल्क सेवाएँ: वोटर ID रजिस्ट्रेशन · वोटर ID सुधार · बिज़नेस रजिस्ट्रेशन · रिज़्यूमे / बायोडाटा बनवाना', true);
    line(n, 'ये सेवाएं बिल्कुल निःशुल्क - केवल महिलाओं के लिए (आधार/ID में महिला होना आवश्यक)', true);
    line(n, 'प्रवेश केवल पहले से रजिस्ट्रेशन करने पर। बिना रजिस्ट्रेशन प्रवेश नहीं।', true);
    var regLine = line(n, 'रजिस्ट्रेशन 1 दिसंबर सुबह 10:30 बजे से शुरू हो चुके हैं। रजिस्ट्रेशन 4 दिसंबर 2026 रात 12:00 बजे (मध्यरात्रि) पूरी तरह बंद हो जाएंगे। जल्द से जल्द रजिस्ट्रेशन करें।', true);
    line(n, 'अपॉइंटमेंट बुकिंग केवल रजिस्ट्रेशन अवधि (1 से 4 दिसंबर) में ही मिलेगी।', false);
    var ticks = [
      timer(n, 'रजिस्ट्रेशन बंद होने में:', REG_CLOSE, 'रजिस्ट्रेशन बंद हो चुके हैं'),
      timer(n, 'इवेंट शुरू होने में:', EVENT_START, 'इवेंट शुरू हो चुका है')
    ];
    var p = document.createElement('p');
    p.style.margin = '8px 0 0';
    var a = document.createElement('a');
    a.href = 'https://luma.com/q1n9k7k2';
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.textContent = 'रजिस्टर करें / Register';
    a.style.cssText = 'display:inline-block;padding:10px 18px;background:#c2185b;color:#fff;border-radius:10px;font-weight:800;text-decoration:none;min-height:44px;line-height:24px;box-sizing:border-box';
    p.appendChild(a);
    n.appendChild(p);
    host.insertBefore(n, host.firstChild);
    function tick() {
      if (Date.now() >= END) { clearInterval(iv); if (n.parentNode) n.parentNode.removeChild(n); return; }
      if (Date.now() >= REG_CLOSE) {
        regLine.textContent = 'रजिस्ट्रेशन बंद हो चुके हैं। बिना रजिस्ट्रेशन प्रवेश नहीं।';
        p.style.display = 'none';
      }
      for (var i = 0; i < ticks.length; i++) ticks[i]();
    }
    var iv = setInterval(tick, 1000);
    tick();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
