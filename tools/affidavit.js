/* Kanooni dastavez (Affidavit) — /tools/ ke andar.
   User ki di hui jaankari se Hindi me shapath patra banata hai aur A4 par
   print/PDF nikalta hai. Print spec BILKUL wahi hai jo custom form
   (@#custom-form, custom-form.js) me hai: @page A4, margin 25.4/25.4/25.4/31.75 mm,
   aur page 1 par padding-top = 194 - 25.4 = 168.6 mm (paper ke top se pehla text 194 mm).
   Koi court/case/party ki detail nahi - sirf aam nagrik ke affidavit.
   Koi legal salah nahi. */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  };
  var val = function (id) { var el = $(id); return el ? String(el.value || '').trim() : ''; };

  var TYPE_SUB = {
    name: 'नाम सुधार हेतु',
    same: 'एक ही व्यक्ति हेतु',
    dob: 'जन्मतिथि सुधार हेतु',
    addr: 'पते हेतु',
    lost: 'खोए दस्तावेज़ हेतु'
  };
  var PURPOSE_HINT = {
    name: 'बैंक में नाम सुधार',
    same: 'स्कूल/बैंक में नाम एक जैसा कराने के लिए',
    dob: 'आधार में जन्मतिथि सुधार',
    addr: 'बैंक में पता बदलवाने के लिए',
    lost: 'मार्कशीट की डुप्लीकेट कॉपी के लिए'
  };
  var TYPE_LABEL = { name: 'नाम सुधार', same: 'एक ही व्यक्ति', dob: 'जन्मतिथि', addr: 'पता', lost: 'खोया दस्तावेज़' };

  var state = { type: 'name', lastHtml: null };

  function hiDate(iso) {
    if (!iso) return '';
    var p = String(iso).split('-');
    if (p.length !== 3) return iso;
    return p[2] + '-' + p[1] + '-' + p[0];
  }
  function gv(g) {
    var f = g === 'f';
    return {
      kah: f ? 'कहती' : 'कहता',
      de: f ? 'दे रही' : 'दे रहा',
      sat: f ? 'करती' : 'करता',
      rah: f ? 'रहती' : 'रहता',
      jana: f ? 'जाती' : 'जाता'
    };
  }

  /* ---------- required fields ---------- */
  var COMMON = [
    ['af-name', 'आपका नाम'],
    ['af-father', 'पिता / पति का नाम'],
    ['af-age', 'उम्र'],
    ['af-addr', 'पूरा पता'],
    ['af-purpose', 'उद्देश्य'],
    ['af-place', 'स्थान'],
    ['af-date', 'दिनांक']
  ];
  var EXTRA = {
    name: [['af-wrong-name', 'दस्तावेज़ में लिखा नाम'], ['af-name-doc', 'किस दस्तावेज़ में']],
    same: [['af-same-name1', 'पहले दस्तावेज़ में नाम'], ['af-same-doc1', 'पहला दस्तावेज़'],
      ['af-same-name2', 'दूसरे दस्तावेज़ में नाम'], ['af-same-doc2', 'दूसरा दस्तावेज़']],
    dob: [['af-correct-dob', 'सही जन्मतिथि'], ['af-wrong-dob', 'दस्तावेज़ में दर्ज जन्मतिथि'], ['af-dob-doc', 'किस दस्तावेज़ में']],
    addr: [['af-old-addr', 'दस्तावेज़ में दर्ज पुराना पता'], ['af-addr-doc', 'किस दस्तावेज़ में']],
    lost: [['af-lost-doc', 'कौन सा दस्तावेज़ खोया']]
  };

  function missing() {
    var need = COMMON.concat(EXTRA[state.type] || []);
    var out = [];
    for (var i = 0; i < need.length; i++) {
      if (!val(need[i][0])) out.push(need[i][1]);
    }
    return out;
  }

  /* ---------- statements: k = apni jaankari, b = vishwas ---------- */
  function statements() {
    var n = val('af-name');
    var g = gv(val('af-gender') || 'm');
    var purpose = val('af-purpose');
    var k = [];
    var b = null;

    if (state.type === 'name') {
      var wrong = val('af-wrong-name'), doc = val('af-name-doc');
      k.push('मेरा नाम ' + n + ' है और मैं इसी नाम से जाना ' + g.jana + ' हूँ।');
      k.push('मेरे ' + doc + ' में मेरा नाम “' + wrong + '” लिखा है, जबकि सही नाम “' + n + '” है। दोनों मेरा ही नाम है और यह केवल वर्तनी (spelling) की भूल है।');
      k.push('आगे के सभी दस्तावेज़ों में मेरा नाम “' + n + '” ही लिखा जाए।');
      k.push('यह शपथ पत्र ' + purpose + ' के लिए ' + g.de + ' हूँ।');
      b = 'मेरे विश्वास के अनुसार मेरे किसी अन्य दस्तावेज़ में मेरा नाम इससे अलग नहीं है।';
    } else if (state.type === 'same') {
      var n1 = val('af-same-name1'), d1 = val('af-same-doc1'), n2 = val('af-same-name2'), d2 = val('af-same-doc2');
      k.push('मेरा नाम ' + n + ' है।');
      k.push('मेरे ' + d1 + ' में मेरा नाम “' + n1 + '” दर्ज है और मेरे ' + d2 + ' में मेरा नाम “' + n2 + '” दर्ज है।');
      k.push('ये दोनों दस्तावेज़ मेरे ही हैं और इनमें दर्ज व्यक्ति मैं ही हूँ; नाम की वर्तनी अलग होने से व्यक्ति अलग नहीं होता।');
      k.push('यह शपथ पत्र ' + purpose + ' के लिए ' + g.de + ' हूँ।');
      b = 'मेरे विश्वास के अनुसार मेरा इनके अलावा कोई और नाम नहीं है जिससे मैं दस्तावेज़ों में जाना ' + g.jana + ' हूँ।';
    } else if (state.type === 'dob') {
      var cd = hiDate(val('af-correct-dob')), wd = hiDate(val('af-wrong-dob')), dd = val('af-dob-doc');
      k.push('मेरी जन्मतिथि ' + cd + ' है।');
      k.push('मेरे ' + dd + ' में मेरी जन्मतिथि ' + wd + ' अंकित है, जो गलत है। मेरी सही जन्मतिथि ' + cd + ' है।');
      k.push('आगे के सभी दस्तावेज़ों में मेरी जन्मतिथि ' + cd + ' ही दर्ज की जाए।');
      k.push('यह शपथ पत्र ' + purpose + ' के लिए ' + g.de + ' हूँ।');
      b = 'मेरे विश्वास के अनुसार मेरे अन्य दस्तावेज़ों में मेरी जन्मतिथि ' + cd + ' ही दर्ज है।';
    } else if (state.type === 'addr') {
      var oa = val('af-old-addr'), ad = val('af-addr-doc');
      k.push('मैं ' + val('af-addr') + ' पर ' + g.rah + ' हूँ।');
      k.push('मेरे ' + ad + ' में मेरा पता “' + oa + '” दर्ज है, जो अब बदल चुका है। मेरा वर्तमान पता ' + val('af-addr') + ' है।');
      k.push('यह शपथ पत्र ' + purpose + ' के लिए ' + g.de + ' हूँ।');
      b = 'मेरे विश्वास के अनुसार मेरे सभी दस्तावेज़ों में मेरा वर्तमान पता ' + val('af-addr') + ' ही दर्ज है।';
    } else {
      var ld = val('af-lost-doc'), lw = val('af-lost-when');
      k.push('मेरा ' + ld + ' खो गया है।' + (lw ? ' यह ' + lw + ' खोया।' : ''));
      k.push('मैंने उसे काफ़ी खोजा, पर वह नहीं मिला।');
      k.push('यह शपथ पत्र ' + purpose + ' के लिए ' + g.de + ' हूँ।');
      b = 'मेरे विश्वास के अनुसार खोया हुआ दस्तावेज़ अब किसी अन्य व्यक्ति के पास नहीं है।';
    }
    return { k: k, b: b };
  }

  function buildDoc() {
    var n = val('af-name'), f = val('af-father'), rel = val('af-rel') || 'पुत्र';
    var g = gv(val('af-gender') || 'm');
    var age = val('af-age'), dob = hiDate(val('af-dob'));
    var addr = val('af-addr'), place = val('af-place'), date = hiDate(val('af-date')), idno = val('af-idno');

    var s = statements();
    var kCount = s.k.length;
    var opening = 'मैं, ' + esc(n) + ', ' + esc(rel) + ' श्री ' + esc(f) + ', उम्र ' + esc(age) + ' वर्ष' +
      (dob ? ', जन्मतिथि ' + esc(dob) : '') + ', निवासी ' + esc(addr) + ', शपथपूर्वक ' + g.kah + ' हूँ कि:';

    var verify = 'मैं, ' + esc(n) + ', शपथपूर्वक सत्यापित ' + g.sat + ' हूँ कि ऊपर के कथन 1 से ' + kCount +
      ' मेरी अपनी जानकारी के अनुसार सही हैं' +
      (s.b ? ', और कथन ' + (kCount + 1) + ' मेरे विश्वास के अनुसार सही है।' : '।') +
      ' यह शपथ पत्र मेरी अपनी इच्छा से दिया गया है।';

    var list = s.k.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') +
      (s.b ? '<li>' + esc(s.b) + '</li>' : '');

    return '<h1>शपथ पत्र</h1>' +
      '<p class="af-sub2">(' + esc(TYPE_SUB[state.type]) + ')</p>' +
      '<p>' + opening + '</p>' +
      '<ol>' + list + '</ol>' +
      '<div class="af-verify"><h2>सत्यापन</h2><p>' + verify + '</p></div>' +
      '<div class="af-sign">' +
        '<div>स्थान: ' + esc(place) + '<br>दिनांक: ' + esc(date) + '</div>' +
        '<div class="af-r">शपथकर्ता के हस्ताक्षर<br><span class="af-line">______________________</span><br>(' + esc(n) + ')</div>' +
      '</div>' +
      '<div class="af-notary"><b>नोटरी / शपथ आयुक्त के लिए</b>' +
        'मेरे सामने शपथ ली गई। &nbsp; दिनांक: <span class="af-line">____________</span><br>' +
        'शपथ आयुक्त / नोटरी पब्लिक — सील व पंजीकरण संख्या: <span class="af-line">____________</span>' +
        (idno ? '<br>पहचान: ' + esc(idno) : '') +
      '</div>';
  }

  var BAND = '<div class="af-estamp"><b>ई-स्टाम्प के लिए खाली जगह</b>पेज 1 पर ऊपर 194 mm खाली रहता है — e-stamp हो या सादा स्टाम्प पेपर, वहाँ कुछ नहीं छपता (प्रीव्यू में छोटा दिखाया गया है)</div>';

  function show(html) {
    var pv = $('af-preview');
    if (!pv) return;
    pv.innerHTML = '<span class="af-sample-tag">प्रारूप — ' + esc(TYPE_LABEL[state.type]) + '</span>' +
      '<div class="af-doc">' + BAND + html + '</div>';
    state.lastHtml = html;
    var pb = $('af-print');
    if (pb) pb.disabled = false;
  }

  function setStatus(msg, kind) {
    var st = $('af-print-status');
    if (!st) return;
    st.textContent = msg || '';
    st.className = 'status' + (kind ? ' ' + kind : '');
  }

  function run(showErrors) {
    var miss = missing();
    if (miss.length) {
      if (showErrors) setStatus('ये जानकारी भरें: ' + miss.join(', '), 'err');
      return false;
    }
    show(buildDoc());
    setStatus('प्रारूप तैयार — नीचे देखें, फिर “प्रिंट / PDF सेव करें” दबाएँ।', 'ok');
    return true;
  }

  /* ---------- print (spec custom form jaisa hi) ---------- */
  var AF_GAP_MM = 194;
  var AF_MARGIN = { top: 25.4, right: 25.4, bottom: 25.4, left: 31.75 };
  var AF_PRINT_CSS =
    '.af-page{background:#fff;color:#111;font-family:"Noto Sans Devanagari","Nirmala UI",system-ui,sans-serif;font-size:12pt;line-height:1.6}' +
    '.af-page h1{font-size:17pt;text-align:center;margin:0 0 2pt;font-weight:800;color:#111}' +
    '.af-page .af-sub2{text-align:center;font-size:11pt;margin:0 0 12pt}' +
    '.af-page p{margin:0 0 8pt}' +
    '.af-page ol{margin:0 0 8pt 16pt;padding:0}' +
    '.af-page ol li{margin:0 0 5pt}' +
    '.af-page .af-verify{border-top:1px solid #999;margin-top:12pt;padding-top:8pt}' +
    '.af-page .af-verify h2{font-size:12pt;margin:0 0 5pt;letter-spacing:.04em;color:#111}' +
    '.af-page .af-sign{display:grid;grid-template-columns:1fr 1fr;gap:12pt;margin-top:14pt;font-size:11pt}' +
    '.af-page .af-sign .af-r{text-align:right}' +
    '.af-page .af-notary{border:1px solid #999;border-radius:4pt;padding:8pt 10pt;margin-top:14pt;font-size:10.5pt;color:#111}' +
    '.af-page .af-notary b{display:block;margin-bottom:3pt;font-size:11pt}' +
    '.af-page .af-line{color:#555}' +
    '.af-page ol li,.af-page .af-verify,.af-page .af-sign,.af-page .af-notary{break-inside:avoid;page-break-inside:avoid}' +
    '.af-page h1,.af-page .af-sub2{break-after:avoid;page-break-after:avoid}';

  function buildPrint() {
    if (!state.lastHtml) return false;
    var area = $('print-area'), style = $('print-style');
    if (!area || !style) return false;
    var extra = Math.max(0, AF_GAP_MM - AF_MARGIN.top);
    style.textContent =
      '@page { size: A4; margin: ' + AF_MARGIN.top + 'mm ' + AF_MARGIN.right + 'mm ' + AF_MARGIN.bottom + 'mm ' + AF_MARGIN.left + 'mm; }\n' +
      AF_PRINT_CSS + '\n' +
      '@media print { .af-page { padding: 0 !important; padding-top: ' + extra + 'mm !important; } }';
    area.innerHTML = '<div class="af-page">' + state.lastHtml + '</div>';
    window.__afPrintInfo = { gapMM: AF_GAP_MM, pageMarginTopMM: AF_MARGIN.top, paddingTopMM: extra };
    return true;
  }
  window.__afBuildPrint = buildPrint;

  /* ---------- wiring ---------- */
  function setType(t) {
    state.type = t;
    var cards = document.querySelectorAll('.af-type');
    for (var i = 0; i < cards.length; i++) {
      cards[i].setAttribute('aria-pressed', cards[i].getAttribute('data-af-type') === t ? 'true' : 'false');
    }
    var groups = document.querySelectorAll('.af-extra');
    for (var j = 0; j < groups.length; j++) {
      groups[j].classList.toggle('is-on', groups[j].getAttribute('data-af-for') === t);
    }
    var p = $('af-purpose');
    if (p) p.placeholder = PURPOSE_HINT[t] || 'किस काम के लिए';
  }

  var types = $('af-types');
  if (types) {
    types.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.af-type') : null;
      if (!btn) return;
      setType(btn.getAttribute('data-af-type'));
      if (state.lastHtml) run(false);
    });
  }

  /* gender se sambandh ka default (badal sakte hain) */
  var gen = $('af-gender');
  if (gen) {
    gen.addEventListener('change', function () {
      var rel = $('af-rel');
      if (!rel) return;
      if (gen.value === 'f' && rel.value === 'पुत्र') rel.value = 'पुत्री';
      if (gen.value === 'm' && rel.value === 'पुत्री') rel.value = 'पुत्र';
    });
  }

  /* state -> rule (abhi sirf UP ka data) */
  var sel = $('af-state'), note = $('af-state-note');
  if (sel && note) {
    sel.addEventListener('change', function () {
      var other = sel.value !== 'उत्तर प्रदेश';
      note.textContent = other
        ? 'आपके राज्य का नियम हमारे पास दर्ज नहीं है — इसलिए e-stamp और स्टाम्प पेपर दोनों दिख रहे हैं। अपने राज्य का नियम अपने CSC / संबंधित कार्यालय से confirm करें।'
        : 'उत्तर प्रदेश: e-stamp और फ़िज़िकल स्टाम्प पेपर — दोनों चलते हैं, e-stamp डिफ़ॉल्ट।';
      note.classList.toggle('is-warn', other);
    });
  }

  var go = $('af-go');
  if (go) go.addEventListener('click', function () { run(true); });

  var pb = $('af-print');
  if (pb) pb.addEventListener('click', function () {
    if (!state.lastHtml) { run(true); if (!state.lastHtml) return; }
    if (!buildPrint()) return;
    setStatus('A4 प्रिंट खुल रहा है — पेज 1 पर ऊपर 194 mm ई-स्टाम्प के लिए खाली, उसके बाद प्रारूप।', 'ok');
    window.print();
  });

  /* live: form bharne par draft apne aap bhi ban jaye (button bhi chalta hai) */
  var zone = document.getElementById('affidavit');
  if (zone) {
    var t = null;
    var onEdit = function (e) {
      if (e.target && (e.target.id === 'af-state' || e.target.name === 'af-stamp')) return;
      clearTimeout(t);
      t = setTimeout(function () { run(false); }, 350);
    };
    zone.addEventListener('input', onEdit);
    zone.addEventListener('change', onEdit);
  }

  setType('name');
  var dEl = $('af-date');
  if (dEl && !dEl.value) {
    var d = new Date();
    var p2 = function (x) { return (x < 10 ? '0' : '') + x; };
    dEl.value = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  }
})();
