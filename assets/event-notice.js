(function () {
  'use strict';
  // Temporary event banner. Shows 1 Dec to 5 Dec 2026 (IST) and hides itself after that.
  var FIRST = '2026-12-01', LAST = '2026-12-05';
  var today = new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
  if (today < FIRST || today > LAST) return;
  function line(parent, text, bold) {
    var p = document.createElement('p');
    p.style.cssText = 'margin:4px 0;' + (bold ? 'font-weight:800;' : '');
    p.textContent = text;
    parent.appendChild(p);
    return p;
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', show); else show();
})();
