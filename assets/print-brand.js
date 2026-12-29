/* ==========================================================================
   Prayagi Store & Services — output footer (brand patti)
   Har print/PDF output ke neeche ek chhoti grey patti:
     प्रयागी स्टोर एंड सर्विसेज · 9235939809
   Card/photo ke upar nahi chadti: page ke bottom margin ke andar rehti hai.
   Text aur exceptions dono ek hi jagah — naya legal form aaye to neeche
   FOOTER_OFF array me ek line jodiye, bas.
   ========================================================================== */
(function () {
  'use strict';

  var TEXT = 'प्रयागी स्टोर एंड सर्विसेज · 9235939809';
  var GREY = '#6b7280';
  var FAMILY = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif';

  /* Yahan jine outputs hain unke neeche patti NAHI lagti.
     Naya legal form jodein to uski key yahan ek line me daal dein. */
  var FOOTER_OFF = [
    'custom-form',              /* apne banaye custom forms */
    'affidavit',                /* shapath patra / kanooni dastavez */
    'legal-form:hazir-mafi',    /* हाजिर माफी */
    'legal-form:jamanat',       /* जमानत आवेदन */
    'legal-form:agrim-jamanat', /* अग्रिम जमानत */
    'page:privacy',             /* site ke legal pages */
    'page:terms',
    'page:disclaimer'
  ];

  /* Jahan print ka din aur waqt bhi chhapega (photo/ID card ke output) */
  var STAMP_KINDS = [
    'photo-sheet',        /* passport photo sheet */
    'photo-4x6',
    'id-card-sheet',
    'photo-name-date',    /* photo + naam + tarikh (DOB wala) */
    'photo-name-simple'
  ];

  function on(kind) {
    return FOOTER_OFF.indexOf(String(kind || '')) === -1;
  }

  function stampOn(kind) {
    return STAMP_KINDS.indexOf(String(kind || '')) !== -1;
  }

  /* DD MM YYYY HH:MM:SS:ms — print ke waqt ka asli time, user badal nahi sakta.
     Milliseconds isliye ki do print kabhi ek jaise na lagein. */
  function stampText(d) {
    var t = d || new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    var ms = t.getMilliseconds();
    return p(t.getDate()) + ' ' + p(t.getMonth() + 1) + ' ' + t.getFullYear() +
      ' ' + p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds()) +
      ':' + (ms < 100 ? (ms < 10 ? '00' : '0') : '') + ms;
  }

  function line(kind) {
    return TEXT + (stampOn(kind) ? ' · ' + stampText() : '');
  }

  /* DOM outputs (resume, document setup) ke liye */
  function html(kind) {
    return on(kind) ? '<div class="print-brand">' + line(kind) + '</div>' : '';
  }

  /* In styles ko print stylesheet me jodna hai — screen par patti nahi dikhti */
  function css() {
    return '.print-brand{display:none}' +
      '@media print{.print-brand{display:block;position:fixed;left:0;right:0;bottom:2.5mm;' +
      'text-align:center;font-family:' + FAMILY + ';font-size:7.5pt;line-height:1;' +
      'letter-spacing:.02em;color:' + GREY + ';background:#fff;padding-top:1mm}}';
  }

  /* Canvas sheets (ID card, photo sheet, 4x6, stickers) ke liye.
     Canvas ki copy par patti likhi jati hai — card ka size ya jagah nahi badalti. */
  function canvas(src, paper, opts) {
    var o = opts || {};
    if (!src || !paper || !paper.w) return src;
    if (o.kind && !on(o.kind)) return src;

    var c = document.createElement('canvas');
    c.width = src.width;
    c.height = src.height;
    var x = c.getContext('2d');
    x.drawImage(src, 0, 0);

    var pxPerMm = src.width / paper.w;
    var pt = o.pt || 7.5;
    var size = Math.max(7, Math.round(pt * pxPerMm * 25.4 / 72));
    var bottomMm = (o.bottomMm != null) ? o.bottomMm : 1.8;

    x.fillStyle = GREY;
    x.textAlign = 'center';
    x.textBaseline = 'alphabetic';
    x.font = '500 ' + size + 'px ' + FAMILY;
    x.fillText(line(o.kind), c.width / 2, c.height - bottomMm * pxPerMm);
    return c;
  }

  /* Ek hi jagah se patti jodne ka helper: pehle se lagi ho to dobara nahi lagti */
  function ensure(kind, host) {
    if (!on(kind)) return false;
    var h = host || document.body;
    if (!h) return false;
    for (var i = 0; i < h.children.length; i++) {
      if (h.children[i].className && String(h.children[i].className).indexOf('print-brand') !== -1) return true;
    }
    h.insertAdjacentHTML('beforeend', '<div class="print-brand">' + line(kind) + '</div>');
    return true;
  }

  /* Styles khud hi daal dete hain - har page me alag se likhne ki zarurat nahi */
  if (typeof document !== 'undefined' && document.head && !document.querySelector('style[data-print-brand]')) {
    var st = document.createElement('style');
    st.setAttribute('data-print-brand', '');
    st.textContent = css();
    document.head.appendChild(st);
  }

  window.PrintBrand = {
    text: TEXT,
    stampText: stampText,
    stampOn: stampOn,
    line: line,
    ensure: ensure,
    offList: FOOTER_OFF,
    on: on,
    html: html,
    css: css,
    canvas: canvas
  };
})();
