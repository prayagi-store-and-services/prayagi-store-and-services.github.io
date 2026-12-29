/* Kanooni dastavez (Affidavit) — ABHI SIRF UI PREVIEW (Phase 1).
   Yahan sirf do cheezein chalti hain: type card ka chunav aur state ka note.
   Asli draft banana (field se Hindi praroop), state->rule data, satyapan/notary
   block aur print/PDF Phase 2 me jode jayenge. */
(function () {
  var types = document.getElementById('af-types');
  if (types) {
    types.addEventListener('click', function (e) {
      var btn = e.target && e.target.closest ? e.target.closest('.af-type') : null;
      if (!btn || !types.contains(btn)) return;
      var all = types.querySelectorAll('.af-type');
      for (var i = 0; i < all.length; i++) {
        all[i].setAttribute('aria-pressed', all[i] === btn ? 'true' : 'false');
      }
    });
  }

  /* State -> rule: abhi sirf UP ka pata hai. Baaki har state par dono option
     dikhte hain aur ek line rehti hai ki apne rajya ka niyam office se confirm karein.
     (Poora state data Phase 2 me.) */
  var sel = document.getElementById('af-state');
  var note = document.getElementById('af-state-note');
  if (sel && note) {
    sel.addEventListener('change', function () {
      var other = sel.value !== 'उत्तर प्रदेश';
      note.textContent = other
        ? 'आपके राज्य का नियम हमारे पास दर्ज नहीं है — इसलिए e-stamp और स्टाम्प पेपर दोनों दिख रहे हैं। अपने राज्य का नियम अपने CSC / संबंधित कार्यालय से confirm करें।'
        : 'उत्तर प्रदेश: e-stamp और फ़िज़िकल स्टाम्प पेपर — दोनों चलते हैं, e-stamp डिफ़ॉल्ट।';
      note.classList.toggle('is-warn', other);
    });
  }

  /* ---------- print (Phase 2 ka base) ----------
     Spec BILKUL wahi hai jo /tools/ ke custom form (@#custom-form, custom-form.js) me hai:
     @page A4, margin 25.4 / 25.4 / 25.4 / 31.75 mm, aur page 1 par padding-top = 194 - 25.4 = 168.6 mm.
     Is liye paper ke top se pehla text 25.4 + 168.6 = 194 mm par shuru hota hai.
     Page 2 se normal margin (padding sirf page 1 par lagti hai). */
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
    '.af-page .af-line{color:#555}';

  function afBuildPrint() {
    var src = document.querySelector('.af-doc');
    var area = document.getElementById('print-area');
    var style = document.getElementById('print-style');
    if (!src || !area || !style) return false;
    /* e-stamp ki jagah par print me kuch nahi chhapta - pehle band hata do */
    var body = src.innerHTML.replace(/<div class="af-estamp">[\s\S]*?<\/div>/, '');
    var extra = Math.max(0, AF_GAP_MM - AF_MARGIN.top);
    style.textContent =
      '@page { size: A4; margin: ' + AF_MARGIN.top + 'mm ' + AF_MARGIN.right + 'mm ' + AF_MARGIN.bottom + 'mm ' + AF_MARGIN.left + 'mm; }\n' +
      AF_PRINT_CSS + '\n' +
      '@media print { .af-page { padding: 0 !important; padding-top: ' + extra + 'mm !important; } }';
    area.innerHTML = '<div class="af-page">' + body + '</div>';
    window.__afPrintInfo = { gapMM: AF_GAP_MM, pageMarginTopMM: AF_MARGIN.top, paddingTopMM: extra };
    return true;
  }
  window.__afBuildPrint = afBuildPrint;

  var pb = document.getElementById('af-print');
  if (pb) pb.addEventListener('click', function () {
    if (!afBuildPrint()) return;
    var st = document.getElementById('af-print-status');
    if (st) {
      st.textContent = 'A4 प्रिंट खुल रहा है — पेज 1 पर ऊपर 194 mm ई-स्टाम्प के लिए खाली, उसके बाद प्रारूप शुरू।';
      st.className = 'status ok';
    }
    window.print();
  });
})();
