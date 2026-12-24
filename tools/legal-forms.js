/* Kanooni forms: khali praroop (blank) aur online bharke print karne wala mode.
   Har form plain-paper draft layout hai - koi official form nahi, koi legal salah nahi. */
(function () {
  var $ = function (s) { return document.querySelector(s); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  var nl2br = function (s) { return esc(s).replace(/\n/g, '<br>'); };
  var val = function (sel) { var el = $(sel); return el ? el.value.trim() : ''; };
  var today = function () {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  };
  var dateHindi = function (iso) {
    if (!iso) return '__________';
    var d = new Date(iso + 'T00:00:00');
    if (isNaN(d)) return esc(iso);
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return p(d.getDate()) + '-' + p(d.getMonth() + 1) + '-' + d.getFullYear();
  };
  var blank = function (v, w) { return v ? esc(v) : '<span class="lf-blank">' + (w || '________________') + '</span>'; };

  var FOOT = 'PRAYAGI STORE AND SERVICES';
  var lastDoc = null;

  function printDoc(html) {
    var area = document.getElementById('print-area');
    var style = document.getElementById('print-style');
    if (!area || !style) return;
    style.textContent = '@page { size: A4; margin: 0; }\n' +
      '@media print { .lf-page { width: 210mm; min-height: 297mm; padding: 25.4mm 25.4mm 25.4mm 31.75mm; box-sizing: border-box; font-size: 14pt; line-height: 1.5; } .lf-foot { position: fixed; bottom: 3mm; left: 0; right: 0; text-align: center; font-family: system-ui, Arial, sans-serif; font-size: 8pt; letter-spacing: .06em; color: #6b7280; border-top: 0.3pt solid #d1d5db; padding-top: 1.6mm; background: #fff; } }';
    var brand = window.docBrandOn ? window.docBrandOn() : true;
    area.innerHTML = '<div class="lf-page">' + html + '</div>' + (brand ? '<div class="lf-foot">' + FOOT + '</div>' : '');
    window.print();
  }

  function show(previewSel, html, statusSel) {
    var host = $(previewSel);
    if (host) host.innerHTML = '<div class="lf-page" style="background:#fff;color:#111;max-width:780px;margin:0 auto;padding:26px;border-radius:6px;box-shadow:var(--shadow-s);font-size:13.5px;line-height:1.6">' + html + '</div>';
    lastDoc = html;
    var st = $(statusSel);
    if (st) { st.textContent = 'तैयार — नीचे प्रिंट या PDF सेव करें'; st.className = 'status ok'; }
  }

  function causeTitle(p) {
    return '<div class="lf-cause">' +
      '<p class="lf-court">' + blank(p.court, 'न्यायालय का नाम') + '</p>' +
      '<p>वाद / मुकदमा संख्या: ' + blank(p.caseNo, '__________') + (p.cnr ? ' &nbsp; CNR: ' + esc(p.cnr) : '') + '</p>' +
      '<table class="lf-table"><tr><th>आवेदक</th><td>' + blank(p.applicant, '________________') + '</td></tr>' +
      '<tr><th>विपक्षी</th><td>' + blank(p.opposite, '________________') + '</td></tr></table>' +
      '</div>';
  }

  function signBlock(p) {
    return '<div class="lf-sign"><p>स्थान: ' + blank(p.place, '__________') + '<br>दिनांक: ' + dateHindi(p.date || today()) + '</p>' +
      '<p class="lf-right">आवेदक: ' + blank(p.applicant, '________________') + '<br><br>हस्ताक्षर: ______________________</p>' +
      '<p>अधिवक्ता: ' + blank(p.counsel, '________________') + (p.enrol ? '<br>नामांकन संख्या: ' + esc(p.enrol) : '') + '</p></div>';
  }

  function disclaimer() {
    return '<p class="lf-note">यह केवल प्रारूप है — भरने से पहले अपने वकील से जाँच कराएँ।</p>';
  }

  /* ---------- hajirmafi (adjournment) ---------- */
  function hajirmafiHTML(fill) {
    var p = fill ? {
      court: val('#lf-court'), caseNo: val('#lf-case'), cnr: val('#lf-cnr'),
      applicant: val('#lf-applicant'), opposite: val('#lf-opposite'),
      place: val('#lf-place'), date: val('#lf-date'), counsel: val('#lf-counsel'), enrol: val('#lf-enrol')
    } : {};
    var reason = fill ? val('#lf-reason') : '';
    var nextDate = fill ? val('#lf-nextdate') : '';
    var h = causeTitle(p);
    h += '<h1 class="lf-head">आवेदन पत्र — स्थगन (हाजिरमाफी) हेतु</h1>';
    h += '<p class="lf-ref">(धारा 346 BNSS, पूर्व में धारा 309 CrPC / दीवानी में आदेश XVII नियम 1 सीपीसी)</p>';
    h += '<p>महोदय,</p>';
    h += '<p>सविनय निवेदन है कि उपरोक्त वाद/मुकदमे में आवेदक की ओर से निम्न कारणों से आज की तिथि पर उपस्थित नहीं हो सका / स्थगन आवश्यक है:</p>';
    h += fill
      ? '<ol class="lf-list">' + (reason ? reason.split('\n').filter(Boolean).map(function (l) { return '<li>' + nl2br(l) + '</li>'; }).join('') : '<li><span class="lf-blank">कारण लिखें</span></li>') + '</ol>'
      : '<ol class="lf-list"><li><span class="lf-blank">कारण 1</span></li><li><span class="lf-blank">कारण 2</span></li></ol>';
    h += '<p>अतः श्रीमान जी से प्रार्थना है कि आवेदक को आज की तिथि पर स्थगन देकर अगली तिथि ' +
      (nextDate ? '<b>' + dateHindi(nextDate) + '</b>' : '<span class="lf-blank">__/__/____</span>') +
      ' नियत करने की कृपा करें।</p>';
    h += signBlock(p);
    h += '<p class="lf-verify">सत्यापन: मैं घोषित करता/करती हूँ कि उपरोक्त तथ्य मेरी जानकारी एवं विश्वास के अनुसार सत्य हैं।</p>';
    h += disclaimer();
    return h;
  }

  function wire() {
    var go = $('#lf-hz-go');
    if (go) go.addEventListener('click', function () {
      var st = $('#lf-hz-status');
      if (!val('#lf-applicant')) { if (st) { st.textContent = 'आवेदक का नाम लिखें'; st.className = 'status err'; } return; }
      show('#lf-hz-preview', hajirmafiHTML(true), '#lf-hz-status');
      var pb = $('#lf-hz-print'); if (pb) pb.disabled = false;
    });
    var blankBtn = $('#lf-hz-blank');
    if (blankBtn) blankBtn.addEventListener('click', function () {
      show('#lf-hz-preview', hajirmafiHTML(false), '#lf-hz-status');
      var pb = $('#lf-hz-print'); if (pb) pb.disabled = false;
      var st = $('#lf-hz-status');
      if (st) { st.textContent = 'खाली प्रारूप तैयार — प्रिंट लें और हाथ से भरें'; st.className = 'status ok'; }
    });
    var pb = $('#lf-hz-print');
    if (pb) pb.addEventListener('click', function () { if (lastDoc) printDoc(lastDoc); });
    var dt = $('#lf-date');
    if (dt && !dt.value) dt.value = today();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
