/* ==========================================================================
   Prayagi Store & Services — print / sheet tools (batch 1)
   ID card, passport photo sheet, 4x6 print, stamp, photo+name, name stickers.
   Sab kuch browser me: koi file server par nahi jati.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var PXMM = 300 / 25.4;                 /* 300 dpi par 1 mm = 11.81 px */
  var PAPER = {
    a4: { w: 210, h: 297, label: 'A4' },
    p4x6: { w: 101.6, h: 152.4, label: '4 × 6 इंच' }
  };
  var FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans Devanagari", "Nirmala UI", Arial, sans-serif';

  /* ---------- chhote helpers ---------- */

  function fmtBytes(n) {
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
  }

  function setStatus(el, msg, kind) {
    if (!el) return;
    el.textContent = msg || '';
    el.className = 'status' + (kind ? ' ' + kind : '');
  }

  function num(id, fallback) {
    var v = parseFloat(($(id) || {}).value);
    return isFinite(v) ? v : fallback;
  }

  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  function makeCanvas(w, h) {
    var c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    return c;
  }

  function whiteCanvas(w, h) {
    var c = makeCanvas(w, h);
    var x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    return c;
  }

  function loadImage(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('यह फ़ाइल ब्राउज़र में नहीं खुल पाई (' + file.name + ')'));
      };
      img.src = url;
    });
  }

  function drawFit(ctx, img, x, y, w, h, mode) {
    var iw = img.naturalWidth || img.width;
    var ih = img.naturalHeight || img.height;
    if (!iw || !ih) return;
    var scale = mode === 'contain' ? Math.min(w / iw, h / ih) : Math.max(w / iw, h / ih);
    var dw = iw * scale, dh = ih * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function toJpegBlob(canvas, q) {
    return new Promise(function (r) { canvas.toBlob(r, 'image/jpeg', q); });
  }

  function compressToTarget(canvas, maxBytes) {
    var cur = canvas;
    return (async function () {
      for (var pass = 0; pass < 12; pass++) {
        var lo = 0.35, hi = 0.95, best = null;
        for (var i = 0; i < 7; i++) {
          var mid = (lo + hi) / 2;
          var blob = await toJpegBlob(cur, mid);
          if (!blob) break;
          if (blob.size <= maxBytes) { best = blob; lo = mid; } else { hi = mid; }
        }
        if (best) return { blob: best, canvas: cur };
        var nc = whiteCanvas(cur.width * 0.88, cur.height * 0.88);
        nc.getContext('2d').drawImage(cur, 0, 0, nc.width, nc.height);
        cur = nc;
      }
      return { blob: await toJpegBlob(cur, 0.3), canvas: cur };
    })();
  }

  /* min-max KB range (image tools ke liye) */
  function compressToRange(canvas, minKB, maxKB) {
    var minB = minKB > 0 ? Math.round(minKB * 1024) : 0;
    var maxB = maxKB > 0 ? Math.round(maxKB * 1024) : 0;

    function bestAt(c, cap) {
      return (async function () {
        if (!cap) {
          var b0 = await toJpegBlob(c, 0.95);
          return b0 ? { blob: b0 } : null;
        }
        var lo = 0.3, hi = 1.0, best = null;
        for (var i = 0; i < 8; i++) {
          var q = (lo + hi) / 2;
          var blob = await toJpegBlob(c, q);
          if (!blob) break;
          if (blob.size <= cap) { best = { blob: blob }; lo = q; } else { hi = q; }
        }
        return best;
      })();
    }

    return (async function () {
      var cur = canvas;
      var res = await bestAt(cur, maxB);
      var note = '';
      if (!res) {
        for (var k = 0; k < 12; k++) {
          var nc = whiteCanvas(cur.width * 0.88, cur.height * 0.88);
          nc.getContext('2d').drawImage(cur, 0, 0, nc.width, nc.height);
          cur = nc;
          res = await bestAt(cur, maxB);
          if (res) break;
        }
      }
      if (!res) return { blob: await toJpegBlob(cur, 0.3), canvas: cur, note: 'अधिकतम साइज़ के अंदर नहीं आ पाई' };
      if (minB && res.blob.size < minB) {
        for (var st = 0; st < 8; st++) {
          var nw = Math.round(cur.width * 1.18), nh = Math.round(cur.height * 1.18);
          if (nw > 4000 || nh > 4000) break;
          var big = whiteCanvas(nw, nh);
          var bx = big.getContext('2d');
          bx.imageSmoothingQuality = 'high';
          bx.drawImage(cur, 0, 0, nw, nh);
          cur = big;
          var r2 = await bestAt(cur, maxB);
          if (!r2) break;
          res = r2;
          if (res.blob.size >= minB) {
            note = 'न्यूनतम साइज़ पाने के लिए फ़ोटो थोड़ी बड़ी की गई (' + cur.width + '×' + cur.height + ' px)';
            break;
          }
        }
      }
      return { blob: res.blob, canvas: cur, note: note };
    })();
  }

  function download(blob, name) {
    var a = document.createElement('a');
    var url = URL.createObjectURL(blob);
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 8000);
  }

  function baseName(name) {
    return String(name || 'file').replace(/\.[^.]+$/, '').replace(/[^\w\u0900-\u097F-]+/g, '-');
  }

  function addPreview(host, src, caption) {
    var fig = document.createElement('figure');
    var img = document.createElement('img');
    img.src = src;
    img.alt = caption || '';
    var cap = document.createElement('figcaption');
    cap.textContent = caption || '';
    fig.appendChild(img); fig.appendChild(cap);
    host.appendChild(fig);
  }

  function addResult(listEl, blob, name, note) {
    var li = document.createElement('li');
    var nm = document.createElement('span');
    nm.className = 'rl-name';
    nm.textContent = name;
    var sz = document.createElement('span');
    sz.className = 'rl-size';
    sz.textContent = fmtBytes(blob.size) + (note ? ' · ' + note : '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-teal btn-sm';
    btn.textContent = 'डाउनलोड';
    btn.addEventListener('click', function () { download(blob, name); });
    li.appendChild(nm); li.appendChild(sz); li.appendChild(btn);
    listEl.appendChild(li);
  }

  /* ---------- sheet helpers ---------- */

  function newSheet(paper) {
    var c = whiteCanvas(paper.w * PXMM, paper.h * PXMM);
    return { canvas: c, ctx: c.getContext('2d'), paper: paper };
  }

  function cutMarks(sheet, x, y, w, h, lenMM) {
    var x0 = x * PXMM, y0 = y * PXMM, ww = w * PXMM, hh = h * PXMM;
    var L = (lenMM || 2.5) * PXMM;
    var o = 1.2 * PXMM;
    var ctx = sheet.ctx;
    ctx.strokeStyle = '#b0b0b0';
    ctx.lineWidth = Math.max(1, Math.round(PXMM * 0.15));
    ctx.beginPath();
    /* corners: 8 chhote nishan */
    ctx.moveTo(x0 - o, y0 - o); ctx.lineTo(x0 - o - L, y0 - o);
    ctx.moveTo(x0 - o, y0 - o); ctx.lineTo(x0 - o, y0 - o - L);
    ctx.moveTo(x0 + ww + o, y0 - o); ctx.lineTo(x0 + ww + o + L, y0 - o);
    ctx.moveTo(x0 + ww + o, y0 - o); ctx.lineTo(x0 + ww + o, y0 - o - L);
    ctx.moveTo(x0 - o, y0 + hh + o); ctx.lineTo(x0 - o - L, y0 + hh + o);
    ctx.moveTo(x0 - o, y0 + hh + o); ctx.lineTo(x0 - o, y0 + hh + o + L);
    ctx.moveTo(x0 + ww + o, y0 + hh + o); ctx.lineTo(x0 + ww + o + L, y0 + hh + o);
    ctx.moveTo(x0 + ww + o, y0 + hh + o); ctx.lineTo(x0 + ww + o, y0 + hh + o + L);
    ctx.stroke();
  }

  function cardBorder(sheet, x, y, w, h) {
    var ctx = sheet.ctx;
    ctx.strokeStyle = '#9aa7b4';
    ctx.lineWidth = Math.max(1, Math.round(PXMM * 0.2));
    ctx.strokeRect(x * PXMM, y * PXMM, w * PXMM, h * PXMM);
  }

  function fitText(ctx, text, maxPx, startPx, weight, family) {
    var size = startPx;
    do {
      ctx.font = (weight || '700') + ' ' + size + 'px ' + (family || FONT);
      if (ctx.measureText(text).width <= maxPx || size <= 8) break;
      size -= 1;
    } while (size > 8);
    return size;
  }

  /* ---------- print ---------- */

  var jobs = {};

  function armPrint(btnSel, canvas, paper, kind) {
    jobs[btnSel] = { canvas: canvas, paper: paper, kind: kind || 'sheet' };
    var b = $(btnSel);
    if (b) b.disabled = false;
  }

  function doPrint(btnSel) {
    var job = jobs[btnSel];
    if (!job) return;
    var area = document.getElementById('print-area');
    var style = document.getElementById('print-style');
    if (!area || !style) return;
    style.textContent = '@page { size: ' + job.paper.w + 'mm ' + job.paper.h + 'mm; margin: 0; }';
    area.innerHTML = '';
    /* Brand patti page ke bottom margin me - card ka size nahi badalta */
    var sheet = window.PrintBrand ? window.PrintBrand.canvas(job.canvas, job.paper, { bottomMm: 1.8, kind: job.kind }) : job.canvas;
    var img = document.createElement('img');
    img.src = sheet.toDataURL('image/jpeg', 0.95);
    img.style.width = job.paper.w + 'mm';
    img.style.height = job.paper.h + 'mm';
    img.alt = '';
    area.appendChild(img);
    window.print();
  }

  function wirePrint(btnSel) {
    var b = $(btnSel);
    if (b) b.addEventListener('click', function () { doPrint(btnSel); });
  }

  /* ======================================================================
     12. ID card print
     ====================================================================== */

  function initIdCard() {
    var go = $('#ic-go');
    if (!go) return;
    wirePrint('#ic-print');

    go.addEventListener('click', async function () {
      var st = $('#ic-status');
      var frontF = ($('#ic-front').files || [])[0];
      var backF = ($('#ic-back').files || [])[0];
      if (!frontF) { setStatus(st, 'पहले कार्ड का सामने वाला हिस्सा चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(frontF, { allow: ['image'], empty: 'पहले कार्ड का सामने वाला हिस्सा चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      if (backF && !(await UploadGuard.checkFile(backF, { allow: ['image'] }, function (m) { setStatus(st, m, 'err'); }))) return;
      var dims = ($('#ic-size').value || '85.6x54').split('x');
      var cw = parseFloat(dims[0]), ch = parseFloat(dims[1]);
      var paper = PAPER[$('#ic-paper').value] || PAPER.a4;
      var copies = parseInt($('#ic-copies').value, 10) || 1;
      var marks = $('#ic-cut').value === '1';
      setStatus(st, 'शीट बन रही है…');
      clear($('#ic-preview')); clear($('#ic-results'));
      $('#ic-print').disabled = true;
      try {
        var front = await loadImage(frontF);
        var back = backF ? await loadImage(backF) : null;
        var margin = 6, gap = 4;
        var cols = Math.max(0, Math.floor((paper.w - 2 * margin + gap) / (cw + gap)));
        var rows = Math.max(0, Math.floor((paper.h - 2 * margin + gap) / (ch + gap)));
        var slots = cols * rows;
        var want = back ? copies * 2 : copies;
        if (slots < 1) throw new Error('इस पेपर पर इतना बड़ा कार्ड नहीं आएगा');
        var placed = Math.min(want, slots);
        var sheet = newSheet(paper);
        var i, x, y;
        for (i = 0; i < placed; i++) {
          var col = i % cols, row = Math.floor(i / cols);
          x = margin + col * (cw + gap);
          y = margin + row * (ch + gap);
          var img = back ? (i % 2 === 0 ? front : back) : front;
          drawFit(sheet.ctx, img, x * PXMM, y * PXMM, cw * PXMM, ch * PXMM, 'cover');
          cardBorder(sheet, x, y, cw, ch);
          if (marks) cutMarks(sheet, x, y, cw, ch, 2.5);
        }
        var blob = await toJpegBlob(sheet.canvas, 0.95);
        addPreview($('#ic-preview'), sheet.canvas.toDataURL('image/jpeg', 0.85),
          placed + ' कार्ड · ' + paper.label + ' · हर कार्ड ' + cw + ' × ' + ch + ' mm');
        addResult($('#ic-results'), blob, 'id-cards-' + cw + 'x' + ch + 'mm.jpg',
          placed + ' कार्ड · ' + paper.label);
        armPrint('#ic-print', sheet.canvas, paper, 'id-card-sheet');
        var msg = 'तैयार — ' + placed + ' कार्ड, ' + paper.label + ' पर';
        if (placed < want) msg += ' (माँगे ' + want + ' थे, इस पेपर पर इतने ही आए)';
        setStatus(st, msg, 'ok');
      } catch (err) {
        setStatus(st, err.message || 'शीट नहीं बनी', 'err');
      }
    });
  }

  /* ======================================================================
     13. passport photo sheet
     ====================================================================== */

  function initPhotoSheet() {
    var go = $('#ph-go');
    if (!go) return;
    wirePrint('#ph-print');

    go.addEventListener('click', async function () {
      var st = $('#ph-status');
      var file = ($('#ph-file').files || [])[0];
      if (!file) { setStatus(st, 'पहले फोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['image'], empty: 'पहले फोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var dims = ($('#ph-size').value || '35x45').split('x');
      var cw = parseFloat(dims[0]), ch = parseFloat(dims[1]);
      var paper = PAPER[$('#ph-paper').value] || PAPER.a4;
      var gap = Math.max(0, num('#ph-gap', 3));
      var line = $('#ph-line').value === '1';
      var wantCopies = parseInt(($('#ph-copies') || {}).value, 10) || 0;
      setStatus(st, 'शीट बन रही है…');
      clear($('#ph-preview')); clear($('#ph-results'));
      $('#ph-print').disabled = true;
      try {
        var img = await loadImage(file);
        var margin = 5;
        var cols = Math.max(0, Math.floor((paper.w - 2 * margin + gap) / (cw + gap)));
        var rows = Math.max(0, Math.floor((paper.h - 2 * margin + gap) / (ch + gap)));
        var fits = cols * rows;
        if (!fits) throw new Error('इस पेपर पर इतनी बड़ी फोटो नहीं आएगी');
        var count = wantCopies ? Math.min(wantCopies, fits) : fits;
        var sheet = newSheet(paper);
        for (var i = 0; i < count; i++) {
          var r = Math.floor(i / cols);
          var c = i % cols;
          var x = margin + c * (cw + gap);
          var y = margin + r * (ch + gap);
          drawFit(sheet.ctx, img, x * PXMM, y * PXMM, cw * PXMM, ch * PXMM, 'cover');
          if (line) cardBorder(sheet, x, y, cw, ch);
        }
        var blob = await toJpegBlob(sheet.canvas, 0.95);
        addPreview($('#ph-preview'), sheet.canvas.toDataURL('image/jpeg', 0.85),
          count + ' फोटो · ' + cw + ' × ' + ch + ' mm · ' + paper.label);
        addResult($('#ph-results'), blob, 'photo-sheet-' + cw + 'x' + ch + 'mm.jpg',
          count + ' फोटो · ' + paper.label);
        armPrint('#ph-print', sheet.canvas, paper, 'photo-sheet');
        var msg = 'तैयार — ' + count + ' फोटो';
        if (count < fits) msg += ' (शीट पर ' + fits + ' बैठती हैं)';
        setStatus(st, msg, 'ok');
      } catch (err) {
        setStatus(st, err.message || 'शीट नहीं बनी', 'err');
      }
    });
  }

  /* ======================================================================
     14. 4x6 photo print
     ====================================================================== */

  function initPhoto4x6() {
    var go = $('#p6-go');
    if (!go) return;
    wirePrint('#p6-print');

    go.addEventListener('click', async function () {
      var st = $('#p6-status');
      var file = ($('#p6-file').files || [])[0];
      if (!file) { setStatus(st, 'पहले फोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['image'], empty: 'पहले फोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var layout = parseInt($('#p6-layout').value, 10) || 1;
      var border = $('#p6-border').value === '1';
      setStatus(st, 'बन रहा है…');
      clear($('#p6-preview')); clear($('#p6-results'));
      $('#p6-print').disabled = true;
      try {
        var img = await loadImage(file);
        var paper = PAPER.p4x6;
        var sheet = newSheet(paper);
        var b = border ? 1.5 : 0;
        var cells;
        if (layout === 1) cells = [[0, 0, 101.6, 152.4]];
        else if (layout === 2) cells = [[0, 0, 101.6, 76.2], [0, 76.2, 101.6, 76.2]];
        else cells = [
          [0, 0, 50.8, 76.2], [50.8, 0, 50.8, 76.2],
          [0, 76.2, 50.8, 76.2], [50.8, 76.2, 50.8, 76.2]
        ];
        cells.forEach(function (cell) {
          var x = cell[0], y = cell[1], w = cell[2], h = cell[3];
          drawFit(sheet.ctx, img, (x + b) * PXMM, (y + b) * PXMM, (w - 2 * b) * PXMM, (h - 2 * b) * PXMM, 'cover');
        });
        var blob = await toJpegBlob(sheet.canvas, 0.95);
        addPreview($('#p6-preview'), sheet.canvas.toDataURL('image/jpeg', 0.85),
          '4 × 6 इंच · ' + cells.length + ' फोटो');
        addResult($('#p6-results'), blob, 'photo-4x6-' + cells.length + '.jpg', '4 × 6 इंच');
        armPrint('#p6-print', sheet.canvas, paper, 'photo-4x6');
        setStatus(st, 'तैयार — 4 × 6 इंच, ' + cells.length + ' फोटो', 'ok');
      } catch (err) {
        setStatus(st, err.message || 'नहीं बना', 'err');
      }
    });
  }

  /* ======================================================================
     15. stamp maker
     ====================================================================== */

  function initStamp() {
    var go = $('#st-go');
    if (!go) return;

    go.addEventListener('click', function () {
      var st = $('#st-status');
      var l1 = ($('#st-l1').value || '').trim();
      var l2 = ($('#st-l2').value || '').trim();
      var l3 = ($('#st-l3').value || '').trim();
      if (!l1 && !l2) { setStatus(st, 'कम से कम एक लाइन लिखें', 'err'); return; }
      var shape = $('#st-shape').value;
      var sizeMM = Math.min(90, Math.max(25, num('#st-size', 40)));
      var color = $('#st-color').value || '#12365c';
      clear($('#st-preview')); clear($('#st-results'));

      var wMM = shape === 'circle' ? sizeMM : sizeMM * 1.6;
      var hMM = sizeMM;
      var c = makeCanvas(wMM * PXMM, hMM * PXMM);
      var ctx = c.getContext('2d');
      ctx.clearRect(0, 0, c.width, c.height);
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      var lw = Math.max(2, sizeMM * 0.09 * PXMM);

      var pad;
      if (shape === 'circle') {
        var r = (sizeMM * PXMM) / 2 - lw;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.arc(c.width / 2, c.height / 2, r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = Math.max(1, lw * 0.4);
        ctx.beginPath();
        ctx.arc(c.width / 2, c.height / 2, r - lw * 1.6, 0, Math.PI * 2);
        ctx.stroke();
        pad = c.width * 0.16;
      } else {
        var x0 = lw, y0 = lw, ww = c.width - lw * 2, hh = c.height - lw * 2;
        ctx.lineWidth = lw;
        ctx.strokeRect(x0, y0, ww, hh);
        ctx.lineWidth = Math.max(1, lw * 0.4);
        ctx.strokeRect(x0 + lw * 1.5, y0 + lw * 1.5, ww - lw * 3, hh - lw * 3);
        pad = c.width * 0.1;
      }

      var maxW = c.width - pad * 2;
      var cx = c.width / 2;
      var lines = [];
      if (l1) lines.push({ text: l1, weight: '800', base: 0.15 });
      if (l2) lines.push({ text: l2, weight: '600', base: 0.07 });
      if (l3) lines.push({ text: l3, weight: '700', base: 0.07 });
      var y = c.height * 0.34;
      lines.forEach(function (ln, idx) {
        var start = c.height * (idx === 0 ? 0.13 : ln.base);
        var fs = fitText(ctx, ln.text, maxW, Math.round(c.height * start), ln.weight);
        ctx.font = ln.weight + ' ' + fs + 'px ' + FONT;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(ln.text, cx, y);
        y += Math.max(fs * 1.25, c.height * 0.11);
      });

      var url = c.toDataURL('image/png');
      addPreview($('#st-preview'), url, shape === 'circle' ? 'गोल मुहर · ' + sizeMM + ' mm' : 'चौकोर मुहर · ' + Math.round(wMM) + ' × ' + Math.round(hMM) + ' mm');
      c.toBlob(function (blob) {
        if (!blob) { setStatus(st, 'PNG नहीं बनी', 'err'); return; }
        addResult($('#st-results'), blob, 'stamp-' + Math.round(wMM) + 'x' + Math.round(hMM) + 'mm.png', 'पारदर्शी PNG');
        setStatus(st, 'तैयार — ' + Math.round(wMM) + ' × ' + Math.round(hMM) + ' mm PNG', 'ok');
      }, 'image/png');
    });
  }

  /* ======================================================================
     16. photo with name and date
     ====================================================================== */

  function initPhotoName() {
    var go = $('#pn-go');
    if (!go) return;

    go.addEventListener('click', async function () {
      var st = $('#pn-status');
      var file = ($('#pn-file').files || [])[0];
      if (!file) { setStatus(st, 'पहले फोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['image'], empty: 'पहले फोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var W = Math.round(num('#pn-w', 400));
      var kb = num('#pn-kb', 50);
      var minKb = num('#pn-min', 0);
      var nm = ($('#pn-name').value || '').trim().toUpperCase();
      var dt = ($('#pn-date').value || '').trim();
      setStatus(st, 'बन रही है…');
      clear($('#pn-preview')); clear($('#pn-results'));
      try {
        var img = await loadImage(file);
        var photoH = Math.round(W * 1.25);
        var stripH = Math.round(W * 0.19);
        var c = whiteCanvas(W, photoH + stripH);
        var ctx = c.getContext('2d');
        drawFit(ctx, img, 0, 0, W, photoH, 'cover');
        ctx.strokeStyle = '#1b1b1b';
        ctx.lineWidth = Math.max(1, Math.round(W / 300));
        ctx.strokeRect(0.5, 0.5, W - 1, photoH + stripH - 1);
        ctx.beginPath();
        ctx.moveTo(0, photoH);
        ctx.lineTo(W, photoH);
        ctx.stroke();
        ctx.fillStyle = '#111';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        var lineY = photoH + stripH * (dt ? 0.34 : 0.5);
        if (nm) {
          var fs1 = fitText(ctx, nm, W * 0.9, Math.round(stripH * (dt ? 0.42 : 0.5)), '800');
          ctx.font = '800 ' + fs1 + 'px ' + FONT;
          ctx.fillText(nm, W / 2, lineY);
        }
        if (dt) {
          var fs2 = fitText(ctx, dt, W * 0.9, Math.round(stripH * 0.34), '600');
          ctx.font = '600 ' + fs2 + 'px ' + FONT;
          ctx.fillText(dt, W / 2, photoH + stripH * 0.72);
        }
        var out = await compressToRange(c, minKb, kb);
        var name = baseName(file.name) + '-name.jpg';
        var below = minKb > 0 && out.blob.size < minKb * 1024;
        addPreview($('#pn-preview'), out.canvas.toDataURL('image/jpeg', 0.9),
          out.canvas.width + ' × ' + out.canvas.height + ' px · ' + fmtBytes(out.blob.size));
        addResult($('#pn-results'), out.blob, name, below ? 'न्यूनतम से कम' : '');
        if (below) {
          setStatus(st, 'इस फ़ोटो से ' + minKb + '-' + kb + ' KB की रेंज नहीं बन पाई — सिर्फ़ ' + fmtBytes(out.blob.size) + ' बना, वही दिया है', 'err');
        } else {
          setStatus(st, 'तैयार — ' + out.canvas.width + '×' + out.canvas.height + ', ' + fmtBytes(out.blob.size) + (out.note ? ' · ' + out.note : ''), 'ok');
        }
      } catch (err) {
        setStatus(st, err.message || 'नहीं बनी', 'err');
      }
    });
  }

  /* ======================================================================
     17. name stickers
     ====================================================================== */

  function initNameSticker() {
    var go = $('#ns-go');
    if (!go) return;
    wirePrint('#ns-print');

    go.addEventListener('click', async function () {
      var st = $('#ns-status');
      var raw = ($('#ns-names').value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
      if (!raw.length) { setStatus(st, 'कम से कम एक नाम लिखें', 'err'); return; }
      var copies = parseInt($('#ns-copies').value, 10) || 1;
      var cls = ($('#ns-class').value || '').trim();
      var style = $('#ns-style').value;
      setStatus(st, 'शीट बन रही है…');
      clear($('#ns-preview')); clear($('#ns-results'));
      $('#ns-print').disabled = true;
      try {
        var paper = PAPER.a4;
        var margin = 8, gap = 4;
        var cellW = 60, cellH = 22;
        var cols = Math.max(1, Math.floor((paper.w - 2 * margin + gap) / (cellW + gap)));
        var rows = Math.max(1, Math.floor((paper.h - 2 * margin + gap) / (cellH + gap)));
        var slots = cols * rows;
        var want = [];
        raw.forEach(function (n) {
          for (var i = 0; i < copies; i++) want.push(n);
        });
        var sheet = newSheet(paper);
        var placed = Math.min(want.length, slots);
        for (var i = 0; i < placed; i++) {
          var col = i % cols, row = Math.floor(i / cols);
          var x = margin + col * (cellW + gap);
          var y = margin + row * (cellH + gap);
          var ctx = sheet.ctx;
          if (style === 'box') {
            ctx.strokeStyle = '#12365c';
            ctx.lineWidth = Math.max(1, Math.round(PXMM * 0.25));
            ctx.strokeRect(x * PXMM, y * PXMM, cellW * PXMM, cellH * PXMM);
          } else {
            ctx.strokeStyle = '#9aa7b4';
            ctx.lineWidth = Math.max(1, Math.round(PXMM * 0.15));
            ctx.beginPath();
            ctx.moveTo(x * PXMM, (y + cellH) * PXMM);
            ctx.lineTo((x + cellW) * PXMM, (y + cellH) * PXMM);
            ctx.stroke();
          }
          ctx.fillStyle = '#12365c';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          var nameY = cls ? y + cellH * 0.38 : y + cellH * 0.5;
          var fs = fitText(ctx, want[i], (cellW - 6) * PXMM, Math.round(cellH * 0.42 * PXMM), '800');
          ctx.font = '800 ' + fs + 'px ' + FONT;
          ctx.fillText(want[i], (x + cellW / 2) * PXMM, nameY * PXMM);
          if (cls) {
            ctx.fillStyle = '#526477';
            var fs2 = fitText(ctx, cls, (cellW - 6) * PXMM, Math.round(cellH * 0.26 * PXMM), '600');
            ctx.font = '600 ' + fs2 + 'px ' + FONT;
            ctx.fillText(cls, (x + cellW / 2) * PXMM, (y + cellH * 0.72) * PXMM);
          }
        }
        var blob = await toJpegBlob(sheet.canvas, 0.95);
        addPreview($('#ns-preview'), sheet.canvas.toDataURL('image/jpeg', 0.85),
          placed + ' स्टिकर · A4');
        addResult($('#ns-results'), blob, 'name-stickers-a4.jpg', placed + ' स्टिकर');
        armPrint('#ns-print', sheet.canvas, paper, 'name-stickers');
        var msg = 'तैयार — ' + placed + ' स्टिकर, A4 पर';
        if (placed < want.length) msg += ' (कुल ' + want.length + ' चाहिए थे, एक शीट पर इतने आए)';
        setStatus(st, msg, 'ok');
      } catch (err) {
        setStatus(st, err.message || 'शीट नहीं बनी', 'err');
      }
    });
  }

  function boot() {
    // ID card now lives in id-card.js (crop, margin, gap, brightness)
    initPhotoSheet();
    initPhoto4x6();
    initStamp();
    initPhotoName();
    initNameSticker();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
