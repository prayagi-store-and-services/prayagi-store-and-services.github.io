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
      '@media print { .lf-page { width: 210mm; min-height: 297mm; padding: 22mm 22mm 15mm 30mm; box-sizing: border-box; font-size: 13.5pt; line-height: 1.45; } .lf-sign { display: flex; gap: 8mm; margin-top: 14px; } .lf-sign p { flex: 1 1 0; margin: 0; font-size: 12pt; } .lf-sign .lf-right { text-align: right; } .lf-note { font-size: 9.5pt; margin-top: 12px; } }';
    /* Kanooni forms ke print/PDF me branding patti nahi - sirf online preview me. */
    area.innerHTML = '<div class="lf-page">' + html + '</div>';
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

  /* ---------- jamanaat (bail) - dhaara 480 BNSS, pehle 437 CrPC ---------- */
  function bailHTML(fill) {
    var p = fill ? {
      court: val('#lb-court'), caseNo: val('#lb-case'), cnr: val('#lb-cnr'),
      applicant: val('#lb-accused'), opposite: val('#lb-opposite'),
      place: val('#lb-place'), date: val('#lb-date'), counsel: val('#lb-counsel'), enrol: val('#lb-enrol')
    } : {};
    var fir = fill ? val('#lb-fir') : '';
    var ps = fill ? val('#lb-ps') : '';
    var sections = fill ? val('#lb-sections') : '';
    var arrest = fill ? val('#lb-arrest') : '';
    var grounds = fill ? val('#lb-grounds') : '';
    var h = causeTitle(p);
    h += '<h1 class="lf-head">आवेदन पत्र — जमानत हेतु</h1>';
    h += '<p class="lf-ref">(धारा 480 BNSS, पूर्व में धारा 437 CrPC)</p>';
    h += '<table class="lf-table">' +
      '<tr><th>प्राथमिकी संख्या</th><td>' + blank(fir, '________________') + '</td></tr>' +
      '<tr><th>थाना</th><td>' + blank(ps, '________________') + '</td></tr>' +
      '<tr><th>धाराएँ</th><td>' + blank(sections, '________________') + '</td></tr>' +
      '<tr><th>गिरफ़्तारी की तिथि</th><td>' + (arrest ? dateHindi(arrest) : '<span class="lf-blank">__/__/____</span>') + '</td></tr>' +
      '</table>';
    h += '<p>महोदय,</p>';
    h += '<p>सविनय निवेदन है कि उपरोक्त मुकदमे में आवेदक अभियुक्त है और वह निम्न आधारों पर जमानत का अधिकारी है:</p>';
    h += fill
      ? '<ol class="lf-list">' + (grounds ? grounds.split('\n').filter(Boolean).map(function (l) { return '<li>' + nl2br(l) + '</li>'; }).join('') : '<li><span class="lf-blank">आधार लिखें</span></li>') + '</ol>'
      : '<ol class="lf-list"><li><span class="lf-blank">आधार 1</span></li><li><span class="lf-blank">आधार 2</span></li><li><span class="lf-blank">आधार 3</span></li></ol>';
    h += '<p>आवेदक किसी अन्य मामले में दोषसिद्ध नहीं है, न ही उसका कोई आपराधिक इतिहास है <span class="lf-blank">(यदि लागू हो तो हटा दें)</span>। आवेदक विवेचना में सहयोग करेगा और न्यायालय के आदेश का पालन करेगा।</p>';
    h += '<p>अतः श्रीमान जी से प्रार्थना है कि आवेदक को उचित शर्तों पर जमानत पर रिहा करने की कृपा करें।</p>';
    h += signBlock(p);
    h += '<p class="lf-verify">सत्यापन: मैं घोषित करता/करती हूँ कि उपरोक्त तथ्य मेरी जानकारी एवं विश्वास के अनुसार सत्य हैं।</p>';
    h += disclaimer();
    return h;
  }

  /* ---------- agrim jamanaat (anticipatory bail) - dhaara 482 BNSS, pehle 438 CrPC ---------- */
  function anticipatoryHTML(fill) {
    var p = fill ? {
      court: val('#ab-court'), caseNo: val('#ab-case'), cnr: val('#ab-cnr'),
      applicant: val('#ab-accused'), opposite: val('#ab-opposite'),
      place: val('#ab-place'), date: val('#ab-date'), counsel: val('#ab-counsel'), enrol: val('#ab-enrol')
    } : {};
    var fir = fill ? val('#ab-fir') : '';
    var ps = fill ? val('#ab-ps') : '';
    var sections = fill ? val('#ab-sections') : '';
    var grounds = fill ? val('#ab-grounds') : '';
    var h = causeTitle(p);
    h += '<h1 class="lf-head">आवेदन पत्र — अग्रिम जमानत हेतु</h1>';
    h += '<p class="lf-ref">(धारा 482 BNSS, पूर्व में धारा 438 CrPC)</p>';
    h += '<table class="lf-table">' +
      '<tr><th>प्राथमिकी संख्या</th><td>' + blank(fir, '________________') + '</td></tr>' +
      '<tr><th>थाना</th><td>' + blank(ps, '________________') + '</td></tr>' +
      '<tr><th>धाराएँ</th><td>' + blank(sections, '________________') + '</td></tr>' +
      '</table>';
    h += '<p>महोदय,</p>';
    h += '<p>सविनय निवेदन है कि आवेदक को उपरोक्त प्रकरण में गिरफ़्तारी की आशंका है और वह निम्न आधारों पर अग्रिम जमानत का अधिकारी है:</p>';
    h += fill
      ? '<ol class="lf-list">' + (grounds ? grounds.split('\n').filter(Boolean).map(function (l) { return '<li>' + nl2br(l) + '</li>'; }).join('') : '<li><span class="lf-blank">आधार लिखें</span></li>') + '</ol>'
      : '<ol class="lf-list"><li><span class="lf-blank">आधार 1</span></li><li><span class="lf-blank">आधार 2</span></li><li><span class="lf-blank">आधार 3</span></li></ol>';
    h += '<p>आवेदक विवेचना में पूरा सहयोग करेगा, साक्ष्य से छेड़छाड़ नहीं करेगा और न्यायालय के आदेश का पालन करेगा।</p>';
    h += '<p>अतः श्रीमान जी से प्रार्थना है कि गिरफ़्तारी की स्थिति में आवेदक को उचित शर्तों पर अग्रिम जमानत देने की कृपा करें।</p>';
    h += signBlock(p);
    h += '<p class="lf-verify">सत्यापन: मैं घोषित करता/करती हूँ कि उपरोक्त तथ्य मेरी जानकारी एवं विश्वास के अनुसार सत्य हैं।</p>';
    h += disclaimer();
    return h;
  }

  /* ---------- maintenance (bharan-poshan) ---------- */
  function maintenanceHTML(fill) {
    var p = fill ? {
      court: val('#mt-court'), caseNo: val('#mt-case'), cnr: val('#mt-cnr'),
      applicant: val('#mt-applicant'), opposite: val('#mt-opposite'),
      place: val('#mt-place'), date: val('#mt-date'), counsel: val('#mt-counsel'), enrol: val('#mt-enrol')
    } : {};
    var rel = fill ? val('#mt-relation') : '';
    var mdate = fill ? val('#mt-marriage') : '';
    var kids = fill ? val('#mt-children') : '';
    var income = fill ? val('#mt-income') : '';
    var amount = fill ? val('#mt-amount') : '';
    var grounds = fill ? val('#mt-grounds') : '';
    var h = causeTitle(p);
    h += '<h1 class="lf-head">आवेदन पत्र — भरण-पोषण हेतु</h1>';
    h += '<p class="lf-ref">(धारा 144 BNSS, पूर्व में धारा 125 CrPC)</p>';
    h += '<table class="lf-table">' +
      '<tr><th>आवेदक का संबंध</th><td>' + blank(rel, '________________') + '</td></tr>' +
      '<tr><th>विवाह की तिथि</th><td>' + blank(mdate, '________________') + '</td></tr>' +
      '<tr><th>बच्चों की संख्या</th><td>' + blank(kids, '________________') + '</td></tr>' +
      '<tr><th>विपक्षी की आय</th><td>' + blank(income, '________________') + '</td></tr>' +
      '</table>';
    h += '<p>महोदय,</p>';
    h += '<p>सविनय निवेदन है कि आवेदक विपक्षी का/की ' + blank(rel, '__________') + ' है और अपना तथा आश्रित बच्चों का खर्च उठाने में स्वयं असमर्थ है। विपक्षी पर्याप्त साधन रखते हुए भी भरण-पोषण नहीं दे रहे हैं:</p>';
    h += fill
      ? '<ol class="lf-list">' + (grounds ? grounds.split('\n').filter(Boolean).map(function (l) { return '<li>' + nl2br(l) + '</li>'; }).join('') : '<li><span class="lf-blank">आधार लिखें</span></li>') + '</ol>'
      : '<ol class="lf-list"><li><span class="lf-blank">आधार 1</span></li><li><span class="lf-blank">आधार 2</span></li><li><span class="lf-blank">आधार 3</span></li></ol>';
    h += '<p>अतः श्रीमान जी से प्रार्थना है कि विपक्षी से आवेदक एवं आश्रित बच्चों के लिए प्रतिमाह ' + blank(amount, '__________') + ' रुपये भरण-पोषण के रूप में देने का आदेश पारित करने की कृपा करें।</p>';
    h += signBlock(p);
    h += '<p class="lf-verify">सत्यापन: मैं घोषित करता/करती हूँ कि उपरोक्त तथ्य मेरी जानकारी एवं विश्वास के अनुसार सत्य हैं।</p>';
    h += disclaimer();
    return h;
  }

  function wire() {
    var forms = [
      { pre: 'hz', build: hajirmafiHTML, need: '#lf-applicant' },
      { pre: 'lb', build: bailHTML, need: '#lb-accused' },
      { pre: 'ab', build: anticipatoryHTML, need: '#ab-accused' },
      { pre: 'mt', build: maintenanceHTML, need: '#mt-applicant' }
    ];
    forms.forEach(function (f) {
      var go = $('#lf-' + f.pre + '-go');
      if (go) go.addEventListener('click', function () {
        var st = $('#lf-' + f.pre + '-status');
        if (!val(f.need)) { if (st) { st.textContent = 'नाम लिखें'; st.className = 'status err'; } return; }
        show('#lf-' + f.pre + '-preview', f.build(true), '#lf-' + f.pre + '-status');
        var pb = $('#lf-' + f.pre + '-print'); if (pb) pb.disabled = false;
      });
      var blankBtn = $('#lf-' + f.pre + '-blank');
      if (blankBtn) blankBtn.addEventListener('click', function () {
        show('#lf-' + f.pre + '-preview', f.build(false), '#lf-' + f.pre + '-status');
        var pb = $('#lf-' + f.pre + '-print'); if (pb) pb.disabled = false;
        var st = $('#lf-' + f.pre + '-status');
        if (st) { st.textContent = 'खाली प्रारूप तैयार — प्रिंट लें और हाथ से भरें'; st.className = 'status ok'; }
      });
      var pb = $('#lf-' + f.pre + '-print');
      if (pb) pb.addEventListener('click', function () { if (lastDoc) printDoc(lastDoc); });
    });
    ['#lf-date', '#lb-date', '#ab-date', '#mt-date'].forEach(function (sel) {
      var dt = $(sel);
      if (dt && !dt.value) dt.value = today();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire); else wire();
})();
