/* ==========================================================================
   फोटो + नाम + तारीख — do tool ek hi page par
     1) जन्म तिथि वाला : photo + naam + (DOB optional) + printed stamp
     2) सादा          : photo + naam + aaj ki tarikh + printed stamp
   Card: photo 35x45 mm sabse upar, uske neeche label+value centre me.
   Chaudai text ke hisaab se (min 47 mm, max 86 mm) — lamba naam kat ta nahi.
   Stamp output banate waqt ek baar banta hai aur usi output me bake rehta hai.
   ========================================================================== */
(function () {
  'use strict';

  var PXMM = 300 / 25.4;                    /* 300 dpi */
  var PAPER = { w: 210, h: 297 };
  var FONT = '"Noto Sans Devanagari","Nirmala UI",system-ui,-apple-system,Arial,sans-serif';

  var CARD = {
    padX: 6, padTop: 6, padBottom: 3,
    photoW: 35, photoH: 45,
    gapPhotoLabel: 3.2,
    gapLabelValue: 0.6,
    gapValueNext: 2.6,
    gapFoot: 4,
    minW: 47, maxW: 86
  };

  var state = {
    mode: 'dob',
    img: null,
    zoom: 1, ox: 0, oy: 0,
    stamp: '',            /* ek baar bana, dobara nahi badlega */
    sheet: null,          /* { canvas, paper } */
    card: null
  };

  var $ = function (id) { return document.getElementById(id); };
  function setStatus(msg, kind) {
    var el = $('pn-status');
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'pn-status' + (kind ? ' ' + kind : '');
  }
  function mm(v) { return v * PXMM; }
  function two(n) { return (n < 10 ? '0' : '') + n; }

  function todayText() {
    var d = new Date();
    return two(d.getDate()) + '-' + two(d.getMonth() + 1) + '-' + d.getFullYear();
  }

  /* Photo tools par TIME nahi - sirf date (DD MM YYYY) */
  function stampNow() {
    var d = new Date();
    return two(d.getDate()) + ' ' + two(d.getMonth() + 1) + ' ' + d.getFullYear();
  }

  function stampFullOld() {
    if (window.PrintBrand && window.PrintBrand.stampText) return window.PrintBrand.stampText();
    var d = new Date(), ms = d.getMilliseconds();
    return two(d.getDate()) + '-' + two(d.getMonth() + 1) + '-' + d.getFullYear() + ' ' +
      two(d.getHours()) + ':' + two(d.getMinutes()) + ':' + two(d.getSeconds()) + ':' +
      (ms < 100 ? (ms < 10 ? '00' : '0') : '') + ms;
  }

  /* ---------- photo crop ---------- */

  function cropTarget() {
    var c = $('pn-crop');
    if (!c) return null;
    c.width = Math.round(mm(CARD.photoW));
    c.height = Math.round(mm(CARD.photoH));
    return c;
  }

  function drawCrop() {
    var c = cropTarget();
    if (!c) return;
    var x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    if (!state.img) return;
    var iw = state.img.width, ih = state.img.height;
    var scale = Math.max(c.width / iw, c.height / ih) * state.zoom;
    var w = iw * scale, h = ih * scale;
    var dx = (c.width - w) / 2 + state.ox * c.width;
    var dy = (c.height - h) / 2 + state.oy * c.height;
    x.drawImage(state.img, dx, dy, w, h);
  }

  function loadFile(file) {
    if (!file) return;
    if (!/^image\//.test(file.type)) { setStatus('यह फ़ाइल फोटो नहीं है — JPG या PNG चुनिए।', 'err'); return; }
    var url = URL.createObjectURL(file);
    var img = new Image();
    img.onload = function () {
      URL.revokeObjectURL(url);
      state.img = img;
      state.zoom = 1; state.ox = 0; state.oy = 0;
      $('pn-cropbox').hidden = false;
      $('pn-zoom').value = '1';
      drawCrop();
      setStatus('फोटो लग गई — ज़ूम/खींचकर ठीक कीजिए, फिर “शीट बनाएँ”।');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      setStatus('यह फ़ाइल ब्राउज़र में नहीं खुल पाई।', 'err');
    };
    img.src = url;
  }

  function wireCrop() {
    var c = $('pn-crop');
    if (!c) return;
    var dragging = false, lastX = 0, lastY = 0;
    c.addEventListener('pointerdown', function (e) {
      dragging = true; lastX = e.clientX; lastY = e.clientY;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var r = c.getBoundingClientRect();
      state.ox += (e.clientX - lastX) / r.width;
      state.oy += (e.clientY - lastY) / r.height;
      lastX = e.clientX; lastY = e.clientY;
      drawCrop();
    });
    c.addEventListener('pointerup', function () { dragging = false; });
    c.addEventListener('pointercancel', function () { dragging = false; });

    $('pn-zoom').addEventListener('input', function () {
      state.zoom = parseFloat(this.value) || 1;
      drawCrop();
    });
    $('pn-reset').addEventListener('click', function () {
      state.zoom = 1; state.ox = 0; state.oy = 0;
      $('pn-zoom').value = '1';
      drawCrop();
    });
  }

  /* ---------- card ---------- */

  function measure(ctx, text, font) {
    ctx.font = font;
    return ctx.measureText(text).width;
  }

  function buildCard(name, datePair, stamp) {
    var probe = document.createElement('canvas').getContext('2d');
    var fName = '800 ' + Math.round(mm(4.2)) + 'px ' + FONT;
    var fDob = '800 ' + Math.round(mm(4.2)) + 'px ' + FONT;
    var fStamp = '500 ' + Math.round(mm(1.9)) + 'px ' + FONT;   /* ~5.4 pt - bahut chhoti, print me padhne layak */
    var fLabel = '700 ' + Math.round(mm(2.6)) + 'px ' + FONT;
    var fFoot = '500 ' + Math.round(mm(2.6)) + 'px ' + FONT;
    var footText = (window.PrintBrand ? window.PrintBrand.text : 'प्रयागी स्टोर एंड सर्विसेज · 9235939809');

    var widest = Math.max(
      measure(probe, name || '', fName),
      datePair ? measure(probe, datePair.value, fDob) : 0,
      measure(probe, stamp, fStamp),
      measure(probe, footText, fFoot),
      measure(probe, 'DATE OF BIRTH', fLabel),
      measure(probe, 'PRINTED', fLabel),
      measure(probe, 'NAME', fLabel),
      mm(CARD.photoW)
    );
    var wmm = Math.min(CARD.maxW, Math.max(CARD.minW, widest / PXMM + CARD.padX * 2));

    /* paint(ctx, canvas): layout karta hai aur neeche ka y lauta deta hai.
       Pehle khaali canvas par naap lete hain, phir asli height ke saath dobara. */
    function paint(x, cv) {
      x.fillStyle = '#fff';
      x.fillRect(0, 0, cv.width, cv.height);
      x.strokeStyle = '#b9cde0';
      x.lineWidth = Math.max(1, Math.round(mm(0.2)));
      x.strokeRect(x.lineWidth / 2, x.lineWidth / 2, cv.width - x.lineWidth, cv.height - x.lineWidth);

      var cx = cv.width / 2;
      var y = mm(CARD.padTop);
      var pw = Math.round(mm(CARD.photoW)), ph = Math.round(mm(CARD.photoH));
      var px = Math.round(cx - pw / 2);

      if (state.img) {
        var scale = Math.max(pw / state.img.width, ph / state.img.height) * state.zoom;
        var dw = state.img.width * scale, dh = state.img.height * scale;
        var dx = px + (pw - dw) / 2 + state.ox * pw;
        var dy = y + (ph - dh) / 2 + state.oy * ph;
        x.save();
        x.beginPath();
        x.rect(px, y, pw, ph);
        x.clip();
        x.drawImage(state.img, dx, dy, dw, dh);
        x.restore();
      } else {
        x.fillStyle = '#eef4f9';
        x.fillRect(px, y, pw, ph);
      }
      x.strokeStyle = '#b9cde0';
      x.lineWidth = Math.max(1, Math.round(mm(0.2)));
      x.strokeRect(px, y, pw, ph);
      y += ph;

      function label(text) {
        y += mm(CARD.gapPhotoLabel);
        x.fillStyle = '#7b8b9b';
        x.font = fLabel;
        x.textAlign = 'center';
        x.textBaseline = 'top';
        x.fillText(text, cx, y);
        y += mm(3.0) + mm(CARD.gapLabelValue);
      }
      function value(text, font, sizeMm) {
        x.fillStyle = '#0b1a26';
        x.font = font;
        x.textAlign = 'center';
        x.textBaseline = 'top';
        x.fillText(text, cx, y);
        y += mm(sizeMm);
      }

      label('NAME');
      value(name || '', fName, 4.6);

      if (datePair) {
        y += mm(CARD.gapValueNext);
        label(datePair.label);
        value(datePair.value, fDob, 4.6);
      }

      y += mm(CARD.gapValueNext);
      /* PRINTED — sirf date, bahut chhoti aur halki (sirf print pehchan ke liye) */
      x.fillStyle = '#9aa7b3';
      x.font = fStamp;
      x.textAlign = 'center';
      x.textBaseline = 'top';
      x.fillText(stamp, cx, y);
      y += mm(2.2);

      /* footer patti — card ke andar, sabse neeche */
      y += mm(CARD.gapFoot);
      x.strokeStyle = '#dfe7ef';
      x.lineWidth = Math.max(1, Math.round(mm(0.15)));
      x.beginPath();
      x.moveTo(mm(3), y);
      x.lineTo(cv.width - mm(3), y);
      x.stroke();
      y += mm(1.6);
      x.fillStyle = '#6b7280';
      x.font = fFoot;
      x.textAlign = 'center';
      x.textBaseline = 'top';
      x.fillText(footText, cx, y);
      y += mm(3.0);
      return y;
    }

    /* pass 1: naap */
    var probeCanvas = document.createElement('canvas');
    probeCanvas.width = Math.round(mm(wmm));
    probeCanvas.height = Math.round(mm(140));
    var endY = paint(probeCanvas.getContext('2d'), probeCanvas);

    /* pass 2: asli card */
    var cv = document.createElement('canvas');
    cv.width = Math.round(mm(wmm));
    cv.height = Math.ceil(endY + mm(CARD.padBottom));
    paint(cv.getContext('2d'), cv);
    return cv;
  }

  /* ---------- sheet ---------- */

  function buildSheet(cardCanvas, copies) {
    var sheet = document.createElement('canvas');
    sheet.width = Math.round(mm(PAPER.w));
    sheet.height = Math.round(mm(PAPER.h));
    var x = sheet.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, sheet.width, sheet.height);

    var margin = 8, gap = 4;
    var cw = cardCanvas.width / PXMM, ch = cardCanvas.height / PXMM;
    var cols = Math.max(1, Math.min(copies, Math.floor((PAPER.w - 2 * margin + gap) / (cw + gap))));
    var rows = Math.ceil(copies / cols);

    var totalW = cols * cw + (cols - 1) * gap;
    var startX = (PAPER.w - totalW) / 2;

    for (var i = 0; i < copies; i++) {
      var c = i % cols, r = Math.floor(i / cols);
      var px = mm(startX + c * (cw + gap));
      var py = mm(margin + r * (ch + gap));
      x.drawImage(cardCanvas, Math.round(px), Math.round(py));

      /* cut marks */
      x.strokeStyle = 'rgba(0,0,0,.45)';
      x.lineWidth = 1;
      var t = mm(2);
      var corners = [[px, py, 1, 1], [px + cardCanvas.width, py, -1, 1],
                     [px, py + cardCanvas.height, 1, -1], [px + cardCanvas.width, py + cardCanvas.height, -1, -1]];
      corners.forEach(function (k) {
        x.beginPath();
        x.moveTo(k[0] + k[2] * t, k[1]); x.lineTo(k[0], k[1]); x.lineTo(k[0], k[1] + k[3] * t);
        x.stroke();
      });
    }

    var stamped = window.PrintBrand
      ? window.PrintBrand.canvas(sheet, PAPER, { bottomMm: 1.8, kind: 'photo-name' })
      : sheet;
    return { canvas: stamped, paper: PAPER };
  }

  /* ---------- actions ---------- */

  function currentName() { return ($('pn-name').value || '').trim(); }

  function currentDob() {
    if (state.mode !== 'dob') return '';
    var v = ($('pn-dob').value || '').trim();
    if (!v) return '';
    var m = v.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/);
    if (!m) return null;
    var d = parseInt(m[1], 10), mo = parseInt(m[2], 10), y = m[3];
    if (d < 1 || d > 31 || mo < 1 || mo > 12) return null;
    return two(d) + '/' + two(mo) + '/' + y;
  }

  function build() {
    var name = currentName();
    if (!name) { setStatus('पहले नाम लिखिए।', 'err'); $('pn-name').focus(); return; }
    var dob = currentDob();
    if (dob === null) { setStatus('जन्म तिथि dd/mm/yyyy में लिखिए — या ख़ाली छोड़ दीजिए।', 'err'); $('pn-dob').focus(); return; }

    /* DOB wale tool me: DOB ho to hi uski line; saada tool me aaj ki tarikh */
    var datePair = { label: 'DATE', value: todayText() };
    if (state.mode === 'dob' && dob) datePair = { label: 'DATE OF BIRTH', value: dob };

    /* stamp ek baar — isi output ki pehchan */
    state.stamp = stampNow();
    var card = buildCard(name, datePair, state.stamp);
    state.card = card;
    var copies = parseInt($('pn-copies').value, 10) || 1;
    state.sheet = buildSheet(card, copies);

    var host = $('pn-preview');
    host.replaceChildren();
    var img = document.createElement('img');
    img.alt = 'बना हुआ कार्ड';
    img.style.width = '100%';
    img.style.maxWidth = '260px';
    img.src = card.toDataURL('image/png');
    host.appendChild(img);

    $('pn-jpg').disabled = false;
    $('pn-pdf').disabled = false;
    $('pn-print').disabled = false;
    setStatus('तैयार — ' + copies + ' कार्ड, stamp ' + state.stamp, 'ok');
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function toJpg() {
    if (!state.sheet) return;
    state.sheet.canvas.toBlob(function (b) {
      download(b, 'photo-name-a4-' + state.stamp.replace(/[^0-9]/g, '').slice(0, 14) + '.jpg');
    }, 'image/jpeg', 0.95);
  }

  async function toPdf() {
    if (!state.sheet) return;
    var PDFLib = window.PDFLib;
    if (!PDFLib) { setStatus('PDF लाइब्रेरी नहीं मिली — JPG डाउनलोड कीजिए।', 'err'); return; }
    setStatus('PDF बन रही है…');
    try {
      var pdf = await PDFLib.PDFDocument.create();
      var wPt = PAPER.w * 72 / 25.4, hPt = PAPER.h * 72 / 25.4;
      var page = pdf.addPage([wPt, hPt]);
      var dataUrl = state.sheet.canvas.toDataURL('image/png');
      var bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), function (c) { return c.charCodeAt(0); });
      var img = await pdf.embedPng(bytes);
      page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt });
      var blob = await pdf.save();
      download(new Blob([blob], { type: 'application/pdf' }), 'photo-name-a4-' + state.stamp.replace(/[^0-9]/g, '').slice(0, 14) + '.pdf');
      setStatus('PDF तैयार — 100% scale पर प्रिंट कीजिए।', 'ok');
    } catch (e) {
      setStatus('PDF नहीं बनी: ' + e.message, 'err');
    }
  }

  function doPrint() {
    if (!state.sheet) return;
    var area = $('pn-print-area');
    var style = $('pn-print-style');
    style.textContent = '@page { size: ' + PAPER.w + 'mm ' + PAPER.h + 'mm; margin: 0; }';
    area.innerHTML = '';
    var img = document.createElement('img');
    img.src = state.sheet.canvas.toDataURL('image/jpeg', 0.95);
    img.style.width = PAPER.w + 'mm';
    img.style.height = PAPER.h + 'mm';
    area.appendChild(img);
    window.print();
  }

  /* ---------- wire ---------- */

  function setMode(mode) {
    state.mode = mode;
    document.querySelectorAll('.pn-mode[data-mode]').forEach(function (b) {
      var on = b.getAttribute('data-mode') === mode;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    var f = $('pn-dob-field');
    if (f) f.hidden = mode !== 'dob';
    if (mode !== 'dob' && $('pn-dob')) $('pn-dob').value = '';
    /* mode badla to purana output khatam — naya stamp naya output */
    state.sheet = null;
    ['pn-jpg', 'pn-pdf', 'pn-print'].forEach(function (id) { var b = $(id); if (b) b.disabled = true; });
    var host = $('pn-preview');
    if (host) { host.replaceChildren(); var s = document.createElement('span'); s.className = 'pn-note'; s.textContent = 'अभी कुछ नहीं बना।'; host.appendChild(s); }
    setStatus(mode === 'dob' ? 'नाम और जन्म तिथि (चाहें तो) भरिए।' : 'नाम भरिए — तारीख़ आज की अपने आप।');
  }

  function init() {
    if (!$('pn-go')) return;
    $('pn-today').value = todayText();
    document.querySelectorAll('.pn-mode[data-mode]').forEach(function (b) {
      b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); });
    });
    $('pn-file').addEventListener('change', function () { loadFile(this.files && this.files[0]); });
    wireCrop();
    $('pn-go').addEventListener('click', build);
    $('pn-jpg').addEventListener('click', toJpg);
    $('pn-pdf').addEventListener('click', toPdf);
    $('pn-print').addEventListener('click', doPrint);
    $('pn-name').addEventListener('keydown', function (e) { if (e.key === 'Enter') build(); });
    setMode('dob');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
