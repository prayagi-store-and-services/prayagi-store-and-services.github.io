/* CM कमल योजना पेज — लाइव काउंटडाउन और पेज का अपने आप बंद होना
 * ------------------------------------------------------------------
 * सारी सेटिंग नीचे CMK_CONFIG में है। कुछ भी बदलना हो तो सिर्फ यहीं बदलें।
 *
 * तारीखें (भारतीय समय, IST):
 *   WINDOW_CLOSE   केंद्र के शिविर का आखिरी पल (इसके बाद पेज बंद दिखाता है)।
 *                  यह सरकारी अंतिम तिथि नहीं है — पोर्टल पर कोई अंतिम तिथि घोषित नहीं है।
 *                  पहला टाइमर हर दिन का है: वह आज की रात 12 बजे (IST) पर खत्म होता है
 *                  और तारीख बदलते ही अगले दिन का नया टाइमर शुरू हो जाता है।
 *                  आखिरी दिन यह WINDOW_CLOSE पर ही रुकता है।
 *   CAMP_START     21 दिसंबर का शिविर शुरू होने का पल
 *
 * सत्यापन गेट (डिफ़ॉल्ट: false):
 *   DATES_VERIFIED   true  -> काउंटडाउन के आंकड़े दिखेंगे और तारीख निकलने पर पेज
 *                             अपने आप "आवेदन समाप्त" हो जाएगा।
 *                    false -> कोई आंकड़ा नहीं छपेगा; पेज सिर्फ पुष्टि की गई बात
 *                             (पंजीकरण 15 दिसंबर 2026, 11:30 पूर्वाह्न से शुरू)
 *                             दिखाएगा और बाकी तारीखों के लिए आधिकारिक पोर्टल पर
 *                             पुष्टि करने को कहेगा। अपने आप बंद होना भी बंद रहेगा।
 *
 * हाथ से बंद करने और फिर से खोलने के दो स्विच:
 *   FORCE_CLOSED   true -> पेज अभी "आवेदन समाप्त" दिखे, तारीख का इंतज़ार नहीं।
 *   FORCE_OPEN     true -> तारीख निकल जाने के बाद भी पेज खुला दिखे।
 *   (दोनों false और DATES_VERIFIED true हो तो पेज तारीख से अपने आप बंद होगा।)
 *
 * टोकन पेज इस फाइल से नहीं बंद होता। वह अलग Apps Script पेज है और हमेशा चालू रहता है।
 */
(function () {
  'use strict';

  var CMK_CONFIG = {
    WINDOW_CLOSE: '2026-12-22T23:59:59+05:30',
    CAMP_START: '2026-12-21T00:00:00+05:30',
    DATES_VERIFIED: false,  // no official last date found on cmkamal.up.gov.in (checked 21 Dec 2026)
    FORCE_CLOSED: false,
    FORCE_OPEN: false
  };

  var closeMs = Date.parse(CMK_CONFIG.WINDOW_CLOSE);
  var campMs = Date.parse(CMK_CONFIG.CAMP_START);

  var el = {
    root: document.documentElement,
    state: document.getElementById('cmk-state'),
    left: document.getElementById('cmk-left'),
    leftMeta: document.getElementById('cmk-left-meta'),
    camp: document.getElementById('cmk-camp'),
    campLbl: document.getElementById('cmk-camp-lbl'),
    campMeta: document.getElementById('cmk-camp-meta'),
    verify: document.getElementById('cmk-verify')
  };
  if (!el.left || !el.camp) return;

  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  // अगली भारतीय आधी रात (IST) का पल। हर दिन टाइमर इसी पर खत्म होकर नया शुरू होता है।
  var IST_OFFSET = 330 * 60 * 1000;
  var DAY_MS = 86400000;
  function nextIstMidnight(now) {
    return Math.floor((now + IST_OFFSET) / DAY_MS + 1) * DAY_MS - IST_OFFSET;
  }

  function split(ms) {
    var s = Math.max(0, Math.floor(ms / 1000));
    var d = Math.floor(s / 86400); s -= d * 86400;
    var h = Math.floor(s / 3600); s -= h * 3600;
    var m = Math.floor(s / 60); s -= m * 60;
    return { d: d, h: h, m: m, s: s, totalMin: Math.floor(Math.max(0, ms) / 60000) };
  }

  function units(p) {
    return '<span class="u"><b>' + p.d + '</b><i>दिन</i></span>' +
      '<span class="u"><b>' + pad2(p.h) + '</b><i>घंटे</i></span>' +
      '<span class="u"><b>' + pad2(p.m) + '</b><i>मिनट</i></span>' +
      '<span class="u"><b>' + pad2(p.s) + '</b><i>सेकंड</i></span>';
  }

  function unitsShort(p) {
    return '<span class="u"><b>' + pad2(p.h + p.d * 24) + '</b><i>घंटे</i></span>' +
      '<span class="u"><b>' + pad2(p.m) + '</b><i>मिनट</i></span>' +
      '<span class="u"><b>' + pad2(p.s) + '</b><i>सेकंड</i></span>';
  }

  function minutes(p) {
    return '<span class="u big"><b>' + p.totalMin.toLocaleString('en-IN') + '</b><i>मिनट बचे</i></span>' +
      '<span class="u small"><b>' + p.d + ' दिन ' + pad2(p.h) + ':' + pad2(p.m) + ':' + pad2(p.s) + '</b></span>';
  }

  function isClosed(now) {
    if (CMK_CONFIG.FORCE_OPEN) return false;
    if (CMK_CONFIG.FORCE_CLOSED) return true;
    if (!CMK_CONFIG.DATES_VERIFIED) return false;
    return now >= closeMs;
  }

  function paint() {
    var now = Date.now();
    var closed = isClosed(now);
    var verified = !!CMK_CONFIG.DATES_VERIFIED;

    if (el.root.classList.contains('cmk-closed') !== closed) {
      el.root.classList.toggle('cmk-closed', closed);
    }
    if (el.root.classList.contains('cmk-verified') !== verified) {
      el.root.classList.toggle('cmk-verified', verified);
    }
    if (closed) return;

    if (el.state) {
      el.state.textContent = verified ? 'आवेदन चालू है' : 'आवेदन चालू है — 15 दिसंबर 2026, 11:30 पूर्वाह्न से शुरू';
    }

    if (verified) {
      var dayEnd = Math.min(nextIstMidnight(now), closeMs);
      var leftP = split(dayEnd - now);
      el.left.innerHTML = leftP.d > 0 ? units(leftP) : unitsShort(leftP);
      el.leftMeta.textContent = 'आज रात 12:00 बजे तक · केंद्र पर फॉर्म भरने का आखिरी दिन';

      if (now < campMs) {
        el.campLbl.textContent = '21 दिसंबर का शिविर शुरू होने में';
        el.camp.innerHTML = units(split(campMs - now));
        el.campMeta.textContent = 'केंद्र का शिविर 21–22 दिसंबर 2026; शिविर का समय केंद्र पर पूछें।';
      } else {
        el.campLbl.textContent = 'आवेदन के लिए बचा समय';
        el.camp.innerHTML = minutes(split(closeMs - now));
        el.campMeta.textContent = '22 दिसंबर 2026 तक केंद्र पर फॉर्म भरने की सुविधा';
      }
      if (el.verify) el.verify.hidden = true;
    } else {
      el.left.innerHTML = '<span class="noverify">पोर्टल पर पुष्टि करें</span>';
      el.leftMeta.textContent = 'आवेदन चालू हैं (15 दिसंबर 2026 से)। पोर्टल पर कोई सरकारी अंतिम तिथि घोषित नहीं है।';
      el.campLbl.textContent = '21 दिसंबर का शिविर';
      el.camp.innerHTML = '<span class="noverify">पोर्टल पर पुष्टि करें</span>';
      el.campMeta.textContent = 'केंद्र का शिविर 21–22 दिसंबर 2026; समय केंद्र पर पूछें।';
      if (el.verify) el.verify.hidden = false;
    }
  }

  paint();
  window.setInterval(paint, 1000);
})();
