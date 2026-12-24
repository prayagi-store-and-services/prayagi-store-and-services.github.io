/* Custom form: apna matter paste karke usi e-stamp size me print-ready nikalna.
   A4 default, top blank default 194 mm (e-stamp line ke neeche se shuru),
   page 1 par top blank, page 2 se normal margin. */
/* Branding strip: business doc tools par default ON, custom form par default OFF.
   Custom form ke liye koi localStorage yaad nahi rakha jata. */
window.docBrandOn = function () {
  var t = document.getElementById('brand-toggle');
  return !t || t.checked;
};
window.cfBrandOn = function () {
  var t = document.getElementById('cf-brand');
  return !!(t && t.checked);
};

(function () {
  var $ = function (s) { return document.querySelector(s); };
  var MARGIN = { top: 25.4, bottom: 25.4, left: 31.75, right: 25.4 };

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  /* sirf A4 - e-stamp aaj A4 hi hota hai */
  function paperMM() { return { w: 210, h: 297 }; }

  function paragraphs(text) {
    return String(text).replace(/\r/g, '').split(/\n{2,}/).map(function (block) {
      var lines = block.split('\n').map(function (l) { return esc(l); });
      return '<p>' + lines.join('<br>') + '</p>';
    }).join('');
  }

  /* text ki height naapne ke liye chhupa hua box (mm me) */
  function measure(text, fs, lh, top) {
    var pm = paperMM();
    var usableW = pm.w - MARGIN.left - MARGIN.right;
    var box = document.createElement('div');
    box.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;' +
      'width:' + usableW + 'mm;font-family:"Noto Sans Devanagari","Nirmala UI",system-ui,sans-serif;' +
      'font-size:' + fs + 'pt;line-height:' + lh + ';';
    box.innerHTML = paragraphs(text);
    document.body.appendChild(box);
    var hMM = box.getBoundingClientRect().height * 25.4 / 96;
    box.remove();
    return hMM;
  }

  function build() {
    var ta = $('#cf-text'), st = $('#cf-status'), pv = $('#cf-preview');
    var paper = 'A4';
    var top = Number($('#cf-top') && $('#cf-top').value);
    if (!isFinite(top) || top < 0) top = 194;
    var fs = Number($('#cf-size') && $('#cf-size').value);
    if (!isFinite(fs) || fs < 8 || fs > 20) fs = 14;
    var lh = ($('#cf-lh') && $('#cf-lh').value) === '1.0' ? '1.0' : '1.5';
    var text = (ta && ta.value || '').trim();
    if (!text) { st.textContent = 'पहले अपना मैटर ऊपर बॉक्स में लिखें या पेस्ट करें'; st.className = 'status err'; return; }

    var pm = paperMM();
    var extraTop = Math.max(0, top - MARGIN.top);          /* sirf page 1 par */
    var usableH = pm.h - MARGIN.top - MARGIN.bottom;
    var textH = measure(text, fs, lh, top);
    var pages = Math.max(1, Math.ceil((textH + extraTop) / usableH));

    var body = paragraphs(text) +
      '<p class="cf-note" style="margin-top:14px;font-size:9pt;color:#6b7280;">\u092f\u0939 \u092b\u093c\u0949\u0930\u094d\u092e \u0938\u093e\u092e\u093e\u0928\u094d\u092f \u0909\u092a\u092f\u094b\u0917 \u0915\u0947 \u0932\u093f\u090f \u0939\u0948 \u2014 \u0928\u094d\u092f\u093e\u092f\u093e\u0932\u092f \u092e\u0947\u0902 \u0926\u093e\u0916\u093f\u0932 \u0915\u0930\u0928\u0947 \u0915\u0947 \u0932\u093f\u090f \u0928\u0939\u0940\u0902\u0964</p>';
    pv.innerHTML = '<div class="cf-page" style="font-size:' + fs + 'pt;line-height:' + lh + ';padding-top:' + top + 'mm">' + body + '</div>';
    var printBtn = $('#cf-print');
    if (printBtn) printBtn.disabled = false;

    window.__cfLast = { html: body, paper: paper, top: top, fs: fs, lh: lh };

    if (pages === 1) {
      st.textContent = 'तैयार — पूरा मैटर पेज 1 पर, ऊपर ' + top + ' mm खाली (e-stamp के लिए)';
      st.className = 'status ok';
    } else {
      st.textContent = 'तैयार — मैटर पेज 1 में पूरा नहीं आ रहा, ' + pages + ' पेज बनेंगे (पेज 2 से सामान्य मार्जिन, वहाँ कोई खाली जगह नहीं)';
      st.className = 'status ok';
    }
  }

  function printCustom() {
    var cfg = window.__cfLast;
    var area = document.getElementById('print-area');
    var style = document.getElementById('print-style');
    if (!cfg || !area || !style) return;
    var extra = Math.max(0, cfg.top - MARGIN.top);
    style.textContent =
      '@page { size: A4; margin: ' + MARGIN.top + 'mm ' + MARGIN.right + 'mm ' + MARGIN.bottom + 'mm ' + MARGIN.left + 'mm; }\n' +
      '@media print { .cf-page { padding: 0 !important; padding-top: ' + extra + 'mm !important; font-size: ' + cfg.fs + 'pt !important; line-height: ' + cfg.lh + ' !important; width: auto !important; max-width: none !important; box-shadow: none !important; border-radius: 0 !important; } }\n' +
      '.cf-page { background: #fff; color: #111; width: 100%; max-width: 780px; margin: 0 auto; padding: 24px 26px; border-radius: 6px; box-shadow: var(--shadow-s); font-family: "Noto Sans Devanagari", "Nirmala UI", system-ui, sans-serif; }\n' +
      '.cf-page p { margin: 0 0 8px; }\n@media print { .doc-foot, .cf-foot { position: fixed; bottom: 3mm; left: 0; right: 0; text-align: center; font-family: system-ui, -apple-system, Arial, sans-serif; font-size: 8pt; letter-spacing: .06em; color: #6b7280; border-top: 0.3pt solid #d1d5db; padding-top: 1.6mm; background: #fff; } }';
    area.innerHTML = '<div class="cf-page" style="font-size:' + cfg.fs + 'pt;line-height:' + cfg.lh + ';padding-top:' + cfg.top + 'mm">' + cfg.html + '</div>';
    if (window.cfBrandOn ? window.cfBrandOn() : false) {
      area.insertAdjacentHTML('beforeend', '<div class="cf-foot">PRAYAGI STORE AND SERVICES</div>');
    }
    window.print();
  }

  var go = $('#cf-go');
  if (go) go.addEventListener('click', build);
  var pb = $('#cf-print');
  if (pb) pb.addEventListener('click', printCustom);
})();
