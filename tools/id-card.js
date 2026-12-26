/* ID card print - crop, margin, gap, paper, copies, brightness/contrast, exact PDF.
 * Everything runs in the browser; no file leaves the device. */
(function () {
  'use strict';

  var MM = 96 / 25.4;                     // CSS px per mm at 100%
  var PXMM = 300 / 25.4;                  // canvas px per mm (print quality)
  var PAPERS = {
    a4: { w: 210, h: 297, label: 'A4' },
    a3: { w: 297, h: 420, label: 'A3' },
    letter: { w: 215.9, h: 279.4, label: 'Letter' },
    p4x6: { w: 101.6, h: 152.4, label: '4 × 6 इंच' }
  };
  var SIZES = {
    '85.6x54': { w: 85.6, h: 54, label: 'आम ID / आधार 85.6 × 54 mm' },
    '85x55': { w: 85, h: 55, label: 'PAN 85 × 55 mm' },
    '78x48': { w: 78, h: 48, label: 'छोटा कार्ड 78 × 48 mm' }
  };

  function $(s) { return document.querySelector(s); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }

  function sideState() {
    return { img: null, zoom: 1, ox: 0, oy: 0, bright: 100, contrast: 100, name: '' };
  }

  function drawCrop(canvas, st, box) {
    var ctx = canvas.getContext('2d');
    var W = canvas.width, H = canvas.height;
    ctx.save();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, W, H);
    if (!st.img) { ctx.restore(); return; }
    var iw = st.img.naturalWidth, ih = st.img.naturalHeight;
    var scale = Math.max(W / iw, H / ih) * st.zoom;
    var dw = iw * scale, dh = ih * scale;
    var dx = (W - dw) / 2 + st.ox * (dw - W) / 2;
    var dy = (H - dh) / 2 + st.oy * (dh - H) / 2;
    ctx.filter = 'brightness(' + st.bright + '%) contrast(' + st.contrast + '%)';
    ctx.drawImage(st.img, dx, dy, dw, dh);
    ctx.filter = 'none';
    ctx.strokeStyle = 'rgba(18,54,92,.55)';
    ctx.lineWidth = Math.max(2, W / 300);
    ctx.strokeRect(1, 1, W - 2, H - 2);
    // centre guides
    ctx.strokeStyle = 'rgba(18,54,92,.18)';
    ctx.beginPath(); ctx.moveTo(W / 2, 0); ctx.lineTo(W / 2, H);
    ctx.moveTo(0, H / 2); ctx.lineTo(W, H / 2); ctx.stroke();
    ctx.restore();
  }

  function readFile(file) {
    return new Promise(function (res, rej) {
      var img = new Image();
      img.onload = function () { res(img); };
      img.onerror = function () { rej(new Error('यह तस्वीर नहीं खुल सकी')); };
      img.src = URL.createObjectURL(file);
    });
  }

  function buildSheet(opts) {
    var paper = PAPERS[opts.paper] || PAPERS.a4;
    var size = SIZES[opts.size] || SIZES['85.6x54'];
    var cw = size.w, ch = size.h;
    var margin = opts.margin, gap = opts.gap;
    var cols = Math.max(0, Math.floor((paper.w - 2 * margin + gap) / (cw + gap)));
    var rows = Math.max(0, Math.floor((paper.h - 2 * margin + gap) / (ch + gap)));
    var slots = cols * rows;
    var sets = opts.sets;
    var perSet = opts.back ? 2 : 1;
    var want = sets * perSet;
    var placed = Math.min(want, slots);
    var W = Math.round(paper.w * PXMM), H = Math.round(paper.h * PXMM);
    var canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    var ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);

    var st = { img: null };
    for (var i = 0; i < placed; i += 1) {
      var col = i % cols, row = Math.floor(i / cols);
      var x = margin + col * (cw + gap), y = margin + row * (ch + gap);
      var which = opts.back ? (i % 2 === 0 ? 'front' : 'back') : 'front';
      var src = which === 'front' ? opts.front : opts.back;
      // render that side into a temp card-sized canvas
      var tmp = document.createElement('canvas');
      tmp.width = Math.round(cw * PXMM); tmp.height = Math.round(ch * PXMM);
      drawCrop(tmp, src, tmp);
      if (opts.gray) {
        var tctx = tmp.getContext('2d');
        var id = tctx.getImageData(0, 0, tmp.width, tmp.height);
        for (var p = 0; p < id.data.length; p += 4) {
          var g = 0.299 * id.data[p] + 0.587 * id.data[p + 1] + 0.114 * id.data[p + 2];
          id.data[p] = id.data[p + 1] = id.data[p + 2] = g;
        }
        tctx.putImageData(id, 0, 0);
      }
      ctx.drawImage(tmp, Math.round(x * PXMM), Math.round(y * PXMM), tmp.width, tmp.height);
      ctx.strokeStyle = 'rgba(0,0,0,.35)';
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.round(x * PXMM) + 0.5, Math.round(y * PXMM) + 0.5, tmp.width, tmp.height);
      if (opts.marks) {
        ctx.strokeStyle = 'rgba(0,0,0,.55)';
        ctx.beginPath();
        var mx = 3 * PXMM, L = 2 * PXMM;
        var X = x * PXMM, Y = y * PXMM, WW = tmp.width, HH = tmp.height;
        [[X, Y, 1, 1], [X + WW, Y, -1, 1], [X, Y + HH, 1, -1], [X + WW, Y + HH, -1, -1]].forEach(function (c) {
          ctx.moveTo(c[0] + c[2] * mx, c[1]); ctx.lineTo(c[0] + c[2] * (mx + L), c[1]);
          ctx.moveTo(c[0], c[1] + c[3] * mx); ctx.lineTo(c[0], c[1] + c[3] * (mx + L));
        });
        ctx.stroke();
      }
    }
    return { canvas: canvas, paper: paper, size: size, placed: placed, want: want, cols: cols, rows: rows };
  }

  async function sheetPdf(canvas, paper) {
    var PDFLib = window.PDFLib;
    if (!PDFLib) throw new Error('PDF लाइब्रेरी नहीं मिली');
    var pdf = await PDFLib.PDFDocument.create();
    var wPt = paper.w * 72 / 25.4, hPt = paper.h * 72 / 25.4;
    var page = pdf.addPage([wPt, hPt]);
    /* Brand patti + print ka din/waqt - page ke bottom margin me */
    var stamped = window.PrintBrand ? window.PrintBrand.canvas(canvas, paper, { bottomMm: 1.8, kind: 'id-card-sheet' }) : canvas;
    var dataUrl = stamped.toDataURL('image/png');
    var bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), function (c) { return c.charCodeAt(0); });
    var img = await pdf.embedPng(bytes);
    page.drawImage(img, { x: 0, y: 0, width: wPt, height: hPt });
    var blob = await pdf.save();
    return new Blob([blob], { type: 'application/pdf' });
  }

  function download(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
  }

  function init() {
    var root = document.getElementById('id-card');
    if (!root) return;
    var state = { front: sideState(), back: sideState() };

    var out = {
      size: $('#ic-size'), paper: $('#ic-paper'), sets: $('#ic-sets'),
      margin: $('#ic-margin'), gap: $('#ic-gap'), marks: $('#ic-marks'),
      color: $('#ic-color'), status: $('#ic-status'), preview: $('#ic-preview'),
      go: $('#ic-go'), pdf: $('#ic-pdf'), png: $('#ic-png'), print: $('#ic-print')
    };
    if (!out.go) return;

    function redraw(side) {
      var st = state[side];
      var cv = document.getElementById('ic-cv-' + side);
      if (!cv) return;
      if (st.img) {
        var box = cv.parentElement.getBoundingClientRect();
        var ratio = 85.6 / 54;
        cv.width = 900;
        cv.height = Math.round(900 / ratio);
      }
      drawCrop(cv, st, cv);
      var z = document.getElementById('ic-zoom-' + side);
      if (z) z.value = st.zoom;
      var b = document.getElementById('ic-bright-' + side);
      var c = document.getElementById('ic-contrast-' + side);
      if (b) b.value = st.bright;
      if (c) c.value = st.contrast;
    }

    function wireSide(side) {
      var fileIn = document.getElementById('ic-' + side + '-file');
      var cv = document.getElementById('ic-cv-' + side);
      var zoom = document.getElementById('ic-zoom-' + side);
      var bright = document.getElementById('ic-bright-' + side);
      var contrast = document.getElementById('ic-contrast-' + side);
      var reset = document.getElementById('ic-' + side + '-reset');
      var clearBtn = document.getElementById('ic-' + side + '-clear');
      if (!fileIn || !cv) return;

      fileIn.addEventListener('change', function () {
        var f = (fileIn.files || [])[0];
        if (!f) return;
        if (window.UploadGuard && UploadGuard.checkFile) {
          UploadGuard.checkFile(f, { allow: ['image'], empty: 'तस्वीर चुनें' }, function (m) { out.status.textContent = m; });
        }
        readFile(f).then(function (img) {
          state[side].img = img;
          state[side].zoom = 1; state[side].ox = 0; state[side].oy = 0;
          state[side].bright = 100; state[side].contrast = 100;
          state[side].name = f.name || '';
          cv.hidden = false;
          var tools = document.getElementById('ic-' + side + '-tools');
          if (tools) tools.hidden = false;
          redraw(side);
          out.status.textContent = (side === 'front' ? 'सामने' : 'पीछे') + ' वाला हिस्सा लग गया — अब खींचकर सीधा कीजिए।';
        }).catch(function (e) { out.status.textContent = e.message; });
      });

      var drag = null;
      cv.addEventListener('pointerdown', function (e) {
        if (!state[side].img) return;
        drag = { x: e.clientX, y: e.clientY, ox: state[side].ox, oy: state[side].oy };
        cv.setPointerCapture(e.pointerId);
      });
      cv.addEventListener('pointermove', function (e) {
        if (!drag) return;
        var r = cv.getBoundingClientRect();
        state[side].ox = clamp(drag.ox + (e.clientX - drag.x) / (r.width / 2), -1, 1);
        state[side].oy = clamp(drag.oy + (e.clientY - drag.y) / (r.height / 2), -1, 1);
        redraw(side);
      });
      cv.addEventListener('pointerup', function () { drag = null; });
      cv.addEventListener('pointercancel', function () { drag = null; });

      if (zoom) zoom.addEventListener('input', function () { state[side].zoom = parseFloat(zoom.value) || 1; redraw(side); });
      if (bright) bright.addEventListener('input', function () { state[side].bright = parseInt(bright.value, 10) || 100; redraw(side); });
      if (contrast) contrast.addEventListener('input', function () { state[side].contrast = parseInt(contrast.value, 10) || 100; redraw(side); });
      if (reset) reset.addEventListener('click', function () {
        state[side].zoom = 1; state[side].ox = 0; state[side].oy = 0;
        state[side].bright = 100; state[side].contrast = 100;
        redraw(side);
      });
      if (clearBtn) clearBtn.addEventListener('click', function () {
        state[side] = sideState();
        fileIn.value = '';
        cv.hidden = true;
        var tools = document.getElementById('ic-' + side + '-tools');
        if (tools) tools.hidden = true;
      });
    }

    wireSide('front');
    wireSide('back');

    var lastSheet = null;

    out.go.addEventListener('click', function () {
      if (!state.front.img) { out.status.textContent = 'पहले सामने वाला हिस्सा चुनें।'; return; }
      var opts = {
        size: out.size.value, paper: out.paper.value,
        sets: parseInt(out.sets.value, 10) || 1,
        margin: parseFloat(out.margin.value) || 0,
        gap: parseFloat(out.gap.value) || 0,
        marks: out.marks.value === '1',
        gray: out.color.value === 'gray',
        front: state.front,
        back: state.back.img ? state.back : null
      };
      var sheet = buildSheet(opts);
      lastSheet = sheet;
      if (!sheet.placed) { out.status.textContent = 'इस पेपर पर इतना बड़ा कार्ड नहीं आएगा — margin या कार्ड साइज़ घटाइए।'; return; }
      var img = new Image();
      img.onload = function () {
        out.preview.innerHTML = '';
        img.alt = 'शीट का पूर्वावलोकन';
        img.style.width = '100%';
        img.style.maxWidth = '520px';
        img.style.border = '1px solid #c6d5e3';
        out.preview.appendChild(img);
        var note = document.createElement('p');
        note.className = 'sheet-note';
        note.textContent = sheet.placed + ' कार्ड · ' + sheet.paper.label + ' · ' + sheet.size.label +
          ' · margin ' + opts.margin + ' mm · gap ' + opts.gap + ' mm';
        out.preview.appendChild(note);
        out.status.textContent = 'तैयार — ' + sheet.placed + ' कार्ड' + (sheet.placed < sheet.want ? ' (माँगे ' + sheet.want + ' थे)' : '');
        [out.pdf, out.png, out.print].forEach(function (b) { if (b) b.disabled = false; });
      };
      img.src = sheet.canvas.toDataURL('image/jpeg', 0.9);
    });

    if (out.png) out.png.addEventListener('click', function () {
      if (!lastSheet) return;
      lastSheet.canvas.toBlob(function (b) { download(b, 'id-card-sheet.jpg'); }, 'image/jpeg', 0.95);
    });

    if (out.pdf) out.pdf.addEventListener('click', function () {
      if (!lastSheet) return;
      out.status.textContent = 'PDF बन रही है…';
      sheetPdf(lastSheet.canvas, lastSheet.paper).then(function (blob) {
        download(blob, 'id-card-' + lastSheet.paper.label.replace(/\s/g, '') + '.pdf');
        out.status.textContent = 'PDF तैयार — 100% scale पर प्रिंट कीजिए।';
      }).catch(function (e) { out.status.textContent = e.message; });
    });

    if (out.print) out.print.addEventListener('click', function () {
      if (!lastSheet) return;
      var w = window.open('', '_blank');
      if (!w) { out.status.textContent = 'पॉप-अप रोका गया — PDF डाउनलोड करके प्रिंट कीजिए।'; return; }
      w.document.write('<!doctype html><meta charset="utf-8"><title>ID card</title>' +
        '<style>@page{size:' + lastSheet.paper.w + 'mm ' + lastSheet.paper.h + 'mm;margin:0}' +
        'html,body{margin:0;padding:0}img{display:block;width:' + lastSheet.paper.w + 'mm;height:' + lastSheet.paper.h + 'mm}</style>' +
        '<img src="' + (window.PrintBrand ? window.PrintBrand.canvas(lastSheet.canvas, lastSheet.paper, { bottomMm: 1.8, kind: 'id-card-sheet' }) : lastSheet.canvas).toDataURL('image/jpeg', 0.95) + '">');
      w.document.close();
      w.focus();
      setTimeout(function () { w.print(); }, 400);
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
