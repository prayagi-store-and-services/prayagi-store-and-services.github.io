/* ==========================================================================
   Prayagi Store & Services — document templates (batch 2)
   Resume, affidavit, agreement, bank application, salary slip, invoice,
   job application. Sab browser me: form bharo, A4 doc banao, print/PDF.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  function nl2br(s) { return esc(s).replace(/\n/g, '<br>'); }
  function val(sel) { var el = $(sel); return el ? el.value.trim() : ''; }
  function setStatus(el, msg, kind) {
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }
  function inr(n) {
    if (!isFinite(n)) n = 0;
    return '₹' + n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }
  function today() {
    var d = new Date();
    var m = String(d.getMonth() + 1).padStart(2, '0');
    var day = String(d.getDate()).padStart(2, '0');
    return d.getFullYear() + '-' + m + '-' + day;
  }
  function dateHindi(iso) {
    if (!iso) return '';
    var p = iso.split('-');
    if (p.length !== 3) return iso;
    return p[2] + '-' + p[1] + '-' + p[0];
  }

  /* ---------- print ---------- */

  var lastDoc = null;

  function printDoc(html) {
    var area = document.getElementById('print-area');
    var style = document.getElementById('print-style');
    if (!area || !style) return;
    style.textContent = '@page { size: A4; margin: 0; }';
    area.innerHTML = '<div class="doc-page">' + html + '</div>';
    window.print();
  }

  function showDoc(previewSel, printBtnSel, html, statusSel) {
    var host = $(previewSel);
    if (host) host.innerHTML = '<div class="doc-page">' + html + '</div>';
    lastDoc = html;
    var b = $(printBtnSel);
    if (b) b.disabled = false;
    setStatus($(statusSel), 'तैयार — नीचे प्रिंट या PDF सेव करें', 'ok');
  }

  function wireDocPrint(btnSel) {
    var b = $(btnSel);
    if (b) b.addEventListener('click', function () { if (lastDoc) printDoc(lastDoc); });
  }

  /* ---------- chhote building blocks ---------- */

  function head(title, sub) {
    return '<div class="doc-head"><h1>' + esc(title) + '</h1>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>';
  }

  function rowsTable(rows) {
    var out = '<table class="doc-table">';
    rows.forEach(function (r) {
      out += '<tr><th>' + esc(r[0]) + '</th><td>' + (r[2] ? r[1] : esc(r[1])) + '</td></tr>';
    });
    out += '</table>';
    return out;
  }

  function bullets(text) {
    var lines = String(text || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) return '';
    return '<ul class="doc-list">' + lines.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join('') + '</ul>';
  }

  /* ======================================================================
     Resume / CV
     ====================================================================== */

  function initResume() {
    var go = $('#rs-go');
    if (!go) return;
    wireDocPrint('#rs-print');

    go.addEventListener('click', function () {
      var st = $('#rs-status');
      var name = val('#rs-name');
      if (!name) { setStatus(st, 'नाम लिखें', 'err'); return; }
      var h = '<div class="doc-head"><h1>' + esc(name) + '</h1><p>' + esc(val('#rs-role')) + '</p></div>';
      var facts = [];
      if (val('#rs-father')) facts.push(['पिता का नाम', val('#rs-father')]);
      if (val('#rs-dob')) facts.push(['जन्म तिथि', dateHindi(val('#rs-dob'))]);
      if (val('#rs-phone')) facts.push(['मोबाइल', val('#rs-phone')]);
      if (val('#rs-email')) facts.push(['ईमेल', val('#rs-email')]);
      if (val('#rs-address')) facts.push(['पता', nl2br(val('#rs-address')), true]);
      if (facts.length) h += '<h2>व्यक्तिगत जानकारी</h2>' + rowsTable(facts);

      if (val('#rs-objective')) h += '<h2>उद्देश्य</h2><p>' + nl2br(val('#rs-objective')) + '</p>';
      if (val('#rs-edu')) h += '<h2>शिक्षा</h2>' + bullets(val('#rs-edu'));
      if (val('#rs-exp')) h += '<h2>अनुभव</h2>' + bullets(val('#rs-exp'));
      if (val('#rs-skills')) h += '<h2>कौशल</h2>' + bullets(val('#rs-skills'));
      if (val('#rs-lang')) h += '<h2>भाषाएँ</h2>' + bullets(val('#rs-lang'));
      h += '<p class="doc-sign">स्थान: ' + esc(val('#rs-place') || '__________') + ' &nbsp;&nbsp; दिनांक: ' + esc(dateHindi(val('#rs-date') || today())) + '<br><br>हस्ताक्षर: ' + esc(name) + '</p>';
      showDoc('#rs-preview', '#rs-print', h, '#rs-status');
    });
  }

  /* ======================================================================
     Affidavit
     ====================================================================== */

  function initAffidavit() {
    var go = $('#af-go');
    if (!go) return;
    wireDocPrint('#af-print');

    go.addEventListener('click', function () {
      var st = $('#af-status');
      var name = val('#af-name');
      if (!name) { setStatus(st, 'नाम लिखें', 'err'); return; }
      var h = head('शपथ पत्र', '(Affidavit)');
      h += '<p>मैं, <b>' + esc(name) + '</b>';
      if (val('#af-father')) h += ', पुत्र/पुत्री श्री ' + esc(val('#af-father'));
      if (val('#af-age')) h += ', आयु ' + esc(val('#af-age')) + ' वर्ष';
      if (val('#af-address')) h += ', निवासी ' + nl2br(val('#af-address'));
      h += ', शपथपूर्वक निम्नलिखित बयान देता/देती हूँ:</p>';
      var points = String(val('#af-points') || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      h += '<ol class="doc-list">' + points.map(function (p) { return '<li>' + esc(p) + '</li>'; }).join('') + '</ol>';
      h += '<p>उपरोक्त बयान मेरी जानकारी और विश्वास के अनुसार सत्य हैं। इसमें कुछ भी छिपाया नहीं गया है। यदि कुछ असत्य पाया जाए तो इसके लिए मैं स्वयं उत्तरदायी रहूँगा/रहूँगी।</p>';
      h += '<p class="doc-sign">स्थान: ' + esc(val('#af-place') || '__________') + '<br>दिनांक: ' + esc(dateHindi(val('#af-date') || today())) + '</p>';
      h += '<p class="doc-sign2">शपथकर्ता: ' + esc(name) + '<br><br>हस्ताक्षर: ______________________</p>';
      h += '<p class="doc-note">यह एक सामान्य सैंपल फ़ॉर्मेट है, कानूनी सलाह नहीं। नोटरी या अधिवक्ता से जाँच कराकर ही इस्तेमाल करें।</p>';
      showDoc('#af-preview', '#af-print', h, '#af-status');
    });
  }

  /* ======================================================================
     Agreement
     ====================================================================== */

  function initAgreement() {
    var go = $('#ag-go');
    if (!go) return;
    wireDocPrint('#ag-print');

    go.addEventListener('click', function () {
      var st = $('#ag-status');
      var a = val('#ag-first');
      var b = val('#ag-second');
      if (!a || !b) { setStatus(st, 'दोनों पक्षों के नाम लिखें', 'err'); return; }
      var type = val('#ag-type') || 'समझौता';
      var h = head(type + ' पत्र', '(Agreement)');
      h += '<p>यह ' + esc(type) + ' दिनांक ' + esc(dateHindi(val('#ag-date') || today())) + ' को निम्नलिखित पक्षों के बीच हुआ:</p>';
      h += rowsTable([
        ['प्रथम पक्ष', esc(a) + (val('#ag-first-addr') ? '<br>' + nl2br(val('#ag-first-addr')) : ''), true],
        ['द्वितीय पक्ष', esc(b) + (val('#ag-second-addr') ? '<br>' + nl2br(val('#ag-second-addr')) : ''), true]
      ]);
      if (val('#ag-subject')) h += '<h2>विषय</h2><p>' + nl2br(val('#ag-subject')) + '</p>';
      if (val('#ag-amount')) h += '<h2>राशि</h2><p>' + esc(val('#ag-amount')) + '</p>';
      if (val('#ag-period')) h += '<h2>अवधि</h2><p>' + nl2br(val('#ag-period')) + '</p>';
      var terms = String(val('#ag-terms') || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (terms.length) h += '<h2>शर्तें</h2><ol class="doc-list">' + terms.map(function (t) { return '<li>' + esc(t) + '</li>'; }).join('') + '</ol>';
      h += '<p>दोनों पक्ष उपरोक्त शर्तों से सहमत हैं और इसके दो प्रतियाँ बनाई गई हैं।</p>';
      h += '<div class="doc-signrow"><div>प्रथम पक्ष<br><br><br>हस्ताक्षर: ____________<br>' + esc(a) + '</div><div>द्वितीय पक्ष<br><br><br>हस्ताक्षर: ____________<br>' + esc(b) + '</div></div>';
      if (val('#ag-witness')) h += '<p class="doc-sign">गवाह: ' + esc(val('#ag-witness')) + '</p>';
      h += '<p class="doc-note">यह एक सामान्य सैंपल फ़ॉर्मेट है, कानूनी सलाह नहीं। रजिस्ट्री या अधिवक्ता की सलाह के बाद ही इस्तेमाल करें।</p>';
      showDoc('#ag-preview', '#ag-print', h, '#ag-status');
    });
  }

  /* ======================================================================
     Bank application
     ====================================================================== */

  function initBankApp() {
    var go = $('#bk-go');
    if (!go) return;
    wireDocPrint('#bk-print');

    go.addEventListener('click', function () {
      var st = $('#bk-status');
      var name = val('#bk-name');
      if (!name) { setStatus(st, 'नाम लिखें', 'err'); return; }
      var h = '<p class="doc-right">सेवा में,<br>शाखा प्रबंधक<br>' + esc(val('#bk-bank') || '__________') + ' बैंक<br>' + esc(val('#bk-branch') || '__________') + ' शाखा</p>';
      h += '<p><b>विषय:</b> ' + esc(val('#bk-subject') || 'आवेदन') + '</p>';
      h += '<p>महोदय/महोदया,</p>';
      h += '<p>निवेदन है कि मैं <b>' + esc(name) + '</b>';
      if (val('#bk-father')) h += ', पुत्र/पुत्री श्री ' + esc(val('#bk-father'));
      if (val('#bk-account')) h += ', खाता संख्या <b>' + esc(val('#bk-account')) + '</b>';
      if (val('#bk-address')) h += ', निवासी ' + nl2br(val('#bk-address'));
      h += ' आपके बैंक का ग्राहक हूँ।</p>';
      h += '<p>' + nl2br(val('#bk-body') || '') + '</p>';
      if (val('#bk-enclosure')) h += '<p><b>संलग्न:</b> ' + nl2br(val('#bk-enclosure')) + '</p>';
      h += '<p>कृपया मेरा यह निवेदन स्वीकार करने की कृपा करें।</p>';
      h += '<p class="doc-sign">भवदीय<br>' + esc(name) + '<br>' + esc(val('#bk-phone')) + '<br>दिनांक: ' + esc(dateHindi(val('#bk-date') || today())) + '</p>';
      showDoc('#bk-preview', '#bk-print', h, '#bk-status');
    });
  }

  /* ======================================================================
     Salary slip
     ====================================================================== */

  function initSalarySlip() {
    var go = $('#sl-go');
    if (!go) return;
    wireDocPrint('#sl-print');

    go.addEventListener('click', function () {
      var st = $('#sl-status');
      var emp = val('#sl-emp');
      if (!emp) { setStatus(st, 'कर्मचारी का नाम लिखें', 'err'); return; }
      var basic = parseFloat(val('#sl-basic')) || 0;
      var hra = parseFloat(val('#sl-hra')) || 0;
      var allow = parseFloat(val('#sl-allow')) || 0;
      var pf = parseFloat(val('#sl-pf')) || 0;
      var tds = parseFloat(val('#sl-tds')) || 0;
      var other = parseFloat(val('#sl-other')) || 0;
      var gross = basic + hra + allow;
      var deduct = pf + tds + other;
      var net = gross - deduct;
      var h = head(val('#sl-company') || 'वेतन पर्ची', 'Salary Slip — ' + (val('#sl-month') || ''));
      h += rowsTable([
        ['कर्मचारी का नाम', emp],
        ['पद', val('#sl-designation') || '—'],
        ['कर्मचारी कोड', val('#sl-code') || '—'],
        ['माह', val('#sl-month') || '—']
      ]);
      h += '<h2>कमाई</h2><table class="doc-table doc-table-num">';
      h += '<tr><th>मूल वेतन</th><td>' + inr(basic) + '</td></tr>';
      h += '<tr><th>HRA</th><td>' + inr(hra) + '</td></tr>';
      h += '<tr><th>अन्य भत्ते</th><td>' + inr(allow) + '</td></tr>';
      h += '<tr class="doc-total"><th>कुल कमाई</th><td>' + inr(gross) + '</td></tr></table>';
      h += '<h2>कटौती</h2><table class="doc-table doc-table-num">';
      h += '<tr><th>PF</th><td>' + inr(pf) + '</td></tr>';
      h += '<tr><th>TDS</th><td>' + inr(tds) + '</td></tr>';
      h += '<tr><th>अन्य कटौती</th><td>' + inr(other) + '</td></tr>';
      h += '<tr class="doc-total"><th>कुल कटौती</th><td>' + inr(deduct) + '</td></tr></table>';
      h += '<p class="doc-net">हाथ में मिलने वाला वेतन (Net Pay): <b>' + inr(net) + '</b></p>';
      h += '<p class="doc-note">यह गणना सिर्फ़ आपके भरे आँकड़ों से बनी है। PF, TDS और अन्य नियम कंपनी और सरकार के हिसाब से अलग हो सकते हैं — इसे आधिकारिक वेतन पर्ची न मानें।</p>';
      showDoc('#sl-preview', '#sl-print', h, '#sl-status');
    });
  }

  /* ======================================================================
     Invoice
     ====================================================================== */

  function parseItems(text) {
    /* har line: naam | qty | rate */
    return String(text || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var p = l.split('|').map(function (x) { return x.trim(); });
      var qty = parseFloat(p[1]) || 0;
      var rate = parseFloat(p[2]) || 0;
      return { name: p[0] || '—', qty: qty, rate: rate, amount: qty * rate };
    });
  }

  function initInvoice() {
    var go = $('#iv-go');
    if (!go) return;
    wireDocPrint('#iv-print');

    go.addEventListener('click', function () {
      var st = $('#iv-status');
      var seller = val('#iv-seller');
      var buyer = val('#iv-buyer');
      var items = parseItems(val('#iv-items'));
      if (!seller || !buyer) { setStatus(st, 'दुकान और ग्राहक दोनों का नाम लिखें', 'err'); return; }
      if (!items.length) { setStatus(st, 'कम से कम एक वस्तु लिखें (नाम | संख्या | दर)', 'err'); return; }
      var sub = items.reduce(function (s, it) { return s + it.amount; }, 0);
      var gstRate = parseFloat(val('#iv-gst')) || 0;
      var gst = sub * gstRate / 100;
      var total = sub + gst;
      var h = head('बिल / इनवॉइस', 'Invoice No: ' + (val('#iv-no') || '—') + ' · दिनांक: ' + dateHindi(val('#iv-date') || today()));
      h += '<div class="doc-signrow"><div><b>विक्रेता</b><br>' + nl2br(seller) + (val('#iv-seller-addr') ? '<br>' + nl2br(val('#iv-seller-addr')) : '') + '</div>';
      h += '<div><b>ग्राहक</b><br>' + nl2br(buyer) + (val('#iv-buyer-addr') ? '<br>' + nl2br(val('#iv-buyer-addr')) : '') + '</div></div>';
      h += '<table class="doc-table doc-items"><tr><th>वस्तु</th><th>संख्या</th><th>दर</th><th>रकम</th></tr>';
      items.forEach(function (it) {
        h += '<tr><td>' + esc(it.name) + '</td><td>' + it.qty + '</td><td>' + inr(it.rate) + '</td><td>' + inr(it.amount) + '</td></tr>';
      });
      h += '</table>';
      h += '<table class="doc-table doc-table-num">';
      h += '<tr><th>कुल (GST के बिना)</th><td>' + inr(sub) + '</td></tr>';
      if (gstRate) h += '<tr><th>GST (' + gstRate + '%)</th><td>' + inr(gst) + '</td></tr>';
      h += '<tr class="doc-total"><th>कुल राशि</th><td>' + inr(total) + '</td></tr></table>';
      if (val('#iv-note')) h += '<p>' + nl2br(val('#iv-note')) + '</p>';
      h += '<p class="doc-sign">हस्ताक्षर: ____________</p>';
      h += '<p class="doc-note">यह बिल आपके भरे आँकड़ों से बना है। GST दर और नियम अपने हिसाब से जाँच लें।</p>';
      showDoc('#iv-preview', '#iv-print', h, '#iv-status');
    });
  }

  /* ======================================================================
     Job application (prarthna patra)
     ====================================================================== */

  function initJobApp() {
    var go = $('#ja-go');
    if (!go) return;
    wireDocPrint('#ja-print');

    go.addEventListener('click', function () {
      var st = $('#ja-status');
      var name = val('#ja-name');
      if (!name) { setStatus(st, 'अपना नाम लिखें', 'err'); return; }
      var to = val('#ja-to') || 'प्रबंधक महोदय';
      var h = '<p class="doc-right">सेवा में,<br>' + nl2br(to) + '<br>' + nl2br(val('#ja-org') || '') + '</p>';
      h += '<p><b>विषय:</b> ' + esc(val('#ja-post') ? ('पद ' + val('#ja-post') + ' हेतु आवेदन') : 'नौकरी हेतु आवेदन') + '</p>';
      h += '<p>महोदय/महोदया,</p>';
      h += '<p>सविनय निवेदन है कि मैं <b>' + esc(name) + '</b>';
      if (val('#ja-father')) h += ', पुत्र/पुत्री श्री ' + esc(val('#ja-father'));
      if (val('#ja-qual')) h += ', शिक्षा ' + esc(val('#ja-qual'));
      if (val('#ja-address')) h += ', निवासी ' + nl2br(val('#ja-address'));
      h += ' आपके संस्थान में ' + esc(val('#ja-post') || 'इस पद') + ' के लिए आवेदन कर रहा/रही हूँ।</p>';
      h += '<p>' + nl2br(val('#ja-body') || '') + '</p>';
      if (val('#ja-exp')) h += '<p><b>अनुभव:</b> ' + nl2br(val('#ja-exp')) + '</p>';
      h += '<p>आशा है आप मेरे आवेदन पर विचार करेंगे। आवश्यकता होने पर मैं अपने दस्तावेज़ और साक्षात्कार के लिए उपस्थित रहूँगा/रहूँगी।</p>';
      h += '<p class="doc-sign">भवदीय<br>' + esc(name) + '<br>' + esc(val('#ja-phone')) + '<br>दिनांक: ' + esc(dateHindi(val('#ja-date') || today())) + '</p>';
      h += '<p class="doc-note">संलग्न: ' + esc(val('#ja-attach') || 'शैक्षणिक प्रमाण पत्र, अनुभव पत्र (यदि हो)') + '</p>';
      showDoc('#ja-preview', '#ja-print', h, '#ja-status');
    });
  }

  function boot() {
    var t = $('#rs-date'); if (t && !t.value) t.value = today();
    ['#af-date', '#ag-date', '#bk-date', '#iv-date', '#ja-date'].forEach(function (s) {
      var el = $(s); if (el && !el.value) el.value = today();
    });
    initResume();
    initAffidavit();
    initAgreement();
    initBankApp();
    initSalarySlip();
    initInvoice();
    initJobApp();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
