/* ==========================================================================
   Prayagi Store & Services — CSC tools page
   Har tool browser me hi chalta hai: koi file server par nahi jati.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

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
    return isFinite(v) && v > 0 ? v : fallback;
  }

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
    var dw = iw * scale;
    var dh = ih * scale;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, w, h);
    ctx.clip();
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    ctx.restore();
  }

  function toJpegBlob(canvas, quality) {
    return new Promise(function (resolve) { canvas.toBlob(resolve, 'image/jpeg', quality); });
  }

  /* target KB ke andar laao: pehle quality, phir halka chhota karke */
  function compressToTarget(canvas, maxBytes) {
    var current = canvas;
    var pass, i, lo, hi, mid, blob, best;
    return (async function () {
      for (pass = 0; pass < 14; pass++) {
        lo = 0.35; hi = 0.95; best = null;
        for (i = 0; i < 7; i++) {
          mid = (lo + hi) / 2;
          blob = await toJpegBlob(current, mid);
          if (!blob) break;
          if (blob.size <= maxBytes) { best = blob; lo = mid; } else { hi = mid; }
        }
        if (best) return { blob: best, canvas: current };
        var nc = whiteCanvas(current.width * 0.88, current.height * 0.88);
        nc.getContext('2d').drawImage(current, 0, 0, nc.width, nc.height);
        current = nc;
      }
      blob = await toJpegBlob(current, 0.3);
      return { blob: blob, canvas: current };
    })();
  }

  /* min-max KB range me laao. Jo bana wahi sach batata hai. */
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
      if (!res) {
        return { blob: await toJpegBlob(cur, 0.3), canvas: cur, note: 'अधिकतम साइज़ के अंदर नहीं आ पाई' };
      }
      if (minB && res.blob.size < minB) {
        for (var s = 0; s < 8; s++) {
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

  function trimWhite(canvas, pad) {
    var ctx = canvas.getContext('2d');
    var w = canvas.width, h = canvas.height;
    var data;
    try { data = ctx.getImageData(0, 0, w, h).data; } catch (e) { return canvas; }
    var minX = w, minY = h, maxX = -1, maxY = -1;
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        var i = (y * w + x) * 4;
        if (data[i + 3] < 20) continue;
        var lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
        if (lum < 235) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < 0) return canvas;
    pad = pad || 3;
    minX = Math.max(0, minX - pad); minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad); maxY = Math.min(h - 1, maxY + pad);
    var cw = maxX - minX + 1, ch = maxY - minY + 1;
    var out = whiteCanvas(cw, ch);
    out.getContext('2d').drawImage(canvas, minX, minY, cw, ch, 0, 0, cw, ch);
    return out;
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

  function clear(el) { while (el && el.firstChild) el.removeChild(el.firstChild); }

  function outRow(dl, label, value, big) {
    var row = document.createElement('div');
    if (big) row.className = 'big';
    var dt = document.createElement('dt');
    dt.textContent = label;
    var dd = document.createElement('dd');
    dd.textContent = value;
    row.appendChild(dt); row.appendChild(dd);
    dl.appendChild(row);
  }

  function inr(n) {
    return '₹' + (Math.round(n * 100) / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  }

  /* ---------- routing: hash se tool khulta hai ---------- */

  function route() {
    var id = (location.hash || '').replace('#', '');
    var opened = false;
    $$('[data-tool]').forEach(function (el) {
      var on = el.id === id;
      el.classList.toggle('is-open', on);
      if (on) opened = true;
    });
    if (opened) {
      var el = document.getElementById(id);
      /* sticky header ki asli height ke hisaab se offset, taaki heading header ke neeche na chhupe */
      var head = document.querySelector('.site-head');
      var off = (head ? Math.round(head.getBoundingClientRect().height) : 64) + 16;
      var top = el.getBoundingClientRect().top + window.pageYOffset - off;
      window.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
    }
  }

  window.addEventListener('hashchange', route);

  /* ---------- preset chips ---------- */

  function wirePresets(hostSel, map) {
    var host = $(hostSel);
    if (!host) return;
    host.addEventListener('click', function (ev) {
      var chip = ev.target.closest('.chip');
      if (!chip) return;
      if (chip.dataset.w) $(map.w).value = chip.dataset.w;
      if (chip.dataset.h) $(map.h).value = chip.dataset.h;
      if (chip.dataset.kb) $(map.kb).value = chip.dataset.kb;
      if (map.min) $(map.min).value = chip.dataset.min || '';
      setStatus($(map.status), 'साइज़ सेट हो गया — अब "' + map.verb + '" दबाएँ', '');
    });
  }

  /* ======================================================================
     1. photo resize
     ====================================================================== */

  function initPhotoResize() {
    var go = $('#pr-go');
    if (!go) return;
    wirePresets('#pr-presets', { w: '#pr-w', h: '#pr-h', kb: '#pr-kb', min: '#pr-min', status: '#pr-status', verb: 'रीसाइज़ करें' });

    go.addEventListener('click', async function () {
      var file = ($('#pr-file').files || [])[0];
      var st = $('#pr-status');
      if (!file) { setStatus(st, 'पहले फ़ोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['image'], empty: 'पहले फ़ोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var w = Math.round(num('#pr-w', 132));
      var h = Math.round(num('#pr-h', 170));
      var kb = num('#pr-kb', 50);
      var minKb = num('#pr-min', 0);
      var fit = $('#pr-fit').value;
      setStatus(st, 'बन रही है…');
      clear($('#pr-preview')); clear($('#pr-results'));
      try {
        var img = await loadImage(file);
        var canvas = whiteCanvas(w, h);
        drawFit(canvas.getContext('2d'), img, 0, 0, w, h, fit);
        var out = await compressToRange(canvas, minKb, kb);
        var name = baseName(file.name) + '-' + out.canvas.width + 'x' + out.canvas.height + '.jpg';
        var below = minKb > 0 && out.blob.size < minKb * 1024;
        addPreview($('#pr-preview'), out.canvas.toDataURL('image/jpeg', 0.9),
          out.canvas.width + ' × ' + out.canvas.height + ' px · ' + fmtBytes(out.blob.size));
        addResult($('#pr-results'), out.blob, name, below ? 'न्यूनतम से कम' : '');
        if (below) {
          setStatus(st, 'इस फ़ोटो से ' + minKb + '-' + kb + ' KB की रेंज नहीं बन पाई — सिर्फ़ ' + fmtBytes(out.blob.size) + ' बना, वही दिया है', 'err');
        } else {
          setStatus(st, 'तैयार — ' + out.canvas.width + '×' + out.canvas.height + ', ' + fmtBytes(out.blob.size) + (out.note ? ' · ' + out.note : ''), 'ok');
        }
      } catch (err) {
        setStatus(st, err.message || 'कुछ गड़बड़ हुई', 'err');
      }
    });
  }

  /* ======================================================================
     2. signature / thumb resizer
     ====================================================================== */

  function initSignResize() {
    var go = $('#sr-go');
    if (!go) return;
    wirePresets('#sr-presets', { w: '#sr-w', h: '#sr-h', kb: '#sr-kb', min: '#sr-min', status: '#sr-status', verb: 'साइज़ करें' });

    go.addEventListener('click', async function () {
      var file = ($('#sr-file').files || [])[0];
      var st = $('#sr-status');
      if (!file) { setStatus(st, 'पहले साइन या अंगूठे की फ़ोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['image'], empty: 'पहले साइन या अंगूठे की फ़ोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var w = Math.round(num('#sr-w', 140));
      var h = Math.round(num('#sr-h', 60));
      var kb = num('#sr-kb', 20);
      var minKb = num('#sr-min', 0);
      var trim = $('#sr-trim').value === '1';
      setStatus(st, 'बन रही है…');
      clear($('#sr-preview')); clear($('#sr-results'));
      try {
        var img = await loadImage(file);
        var src = whiteCanvas(img.naturalWidth || img.width, img.naturalHeight || img.height);
        src.getContext('2d').drawImage(img, 0, 0, src.width, src.height);
        if (trim) src = trimWhite(src, 4);
        var canvas = whiteCanvas(w, h);
        drawFit(canvas.getContext('2d'), src, 0, 0, w, h, 'contain');
        var out = await compressToRange(canvas, minKb, kb);
        var name = baseName(file.name) + '-sign-' + out.canvas.width + 'x' + out.canvas.height + '.jpg';
        var below = minKb > 0 && out.blob.size < minKb * 1024;
        addPreview($('#sr-preview'), out.canvas.toDataURL('image/jpeg', 0.9),
          out.canvas.width + ' × ' + out.canvas.height + ' px · ' + fmtBytes(out.blob.size));
        addResult($('#sr-results'), out.blob, name, below ? 'न्यूनतम से कम' : '');
        if (below) {
          setStatus(st, 'इस साइन से ' + minKb + '-' + kb + ' KB की रेंज नहीं बन पाई — सिर्फ़ ' + fmtBytes(out.blob.size) + ' बना, वही दिया है', 'err');
        } else {
          setStatus(st, 'तैयार — ' + out.canvas.width + '×' + out.canvas.height + ', ' + fmtBytes(out.blob.size) + (out.note ? ' · ' + out.note : ''), 'ok');
        }
      } catch (err) {
        setStatus(st, err.message || 'कुछ गड़बड़ हुई', 'err');
      }
    });
  }

  /* ======================================================================
     3. photo + signature joiner
     ====================================================================== */

  function initPhotoSign() {
    var go = $('#ps-go');
    if (!go) return;
    wirePresets('#ps-presets', { w: '#ps-w', h: '#ps-h', kb: '#ps-kb', min: '#ps-min', status: '#ps-status', verb: 'जोड़ें' });

    go.addEventListener('click', async function () {
      var pf = ($('#ps-photo').files || [])[0];
      var sf = ($('#ps-sign').files || [])[0];
      var st = $('#ps-status');
      if (!pf || !sf) { setStatus(st, 'फ़ोटो और सिग्नेचर दोनों चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(pf, { allow: ['image'], empty: 'फ़ोटो और सिग्नेचर दोनों चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      if (!(await UploadGuard.checkFile(sf, { allow: ['image'], empty: 'फ़ोटो और सिग्नेचर दोनों चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      var W = Math.round(num('#ps-w', 200));
      var H = Math.round(num('#ps-h', 280));
      var kb = num('#ps-kb', 50);
      var minKb = num('#ps-min', 0);
      var border = $('#ps-border').value === '1';
      setStatus(st, 'जोड़ रहे हैं…');
      clear($('#ps-preview')); clear($('#ps-results'));
      try {
        var photo = await loadImage(pf);
        var sign = await loadImage(sf);
        var canvas = whiteCanvas(W, H);
        var ctx = canvas.getContext('2d');
        var pad = border ? Math.max(2, Math.round(W * 0.012)) : 0;
        var signH = Math.round(H * 0.27);
        var photoH = H - signH - pad * 2;
        drawFit(ctx, photo, pad, pad, W - pad * 2, photoH - pad, 'cover');
        if (border) {
          ctx.strokeStyle = '#1b1b1b';
          ctx.lineWidth = Math.max(1, Math.round(W / 200));
          ctx.strokeRect(pad, pad, W - pad * 2, photoH - pad);
          ctx.beginPath();
          ctx.moveTo(pad, photoH);
          ctx.lineTo(W - pad, photoH);
          ctx.stroke();
          ctx.strokeRect(pad, photoH, W - pad * 2, H - photoH - pad);
        }
        drawFit(ctx, sign, pad + 2, photoH + pad, W - pad * 2 - 4, signH - pad * 2, 'contain');
        var out = await compressToRange(canvas, minKb, kb);
        var name = baseName(pf.name) + '-photo-sign.jpg';
        var below = minKb > 0 && out.blob.size < minKb * 1024;
        addPreview($('#ps-preview'), out.canvas.toDataURL('image/jpeg', 0.9),
          out.canvas.width + ' × ' + out.canvas.height + ' px · ' + fmtBytes(out.blob.size));
        addResult($('#ps-results'), out.blob, name, below ? 'न्यूनतम से कम' : '');
        if (below) {
          setStatus(st, 'इस फ़ोटो से ' + minKb + '-' + kb + ' KB की रेंज नहीं बन पाई — सिर्फ़ ' + fmtBytes(out.blob.size) + ' बना, वही दिया है', 'err');
        } else {
          setStatus(st, 'तैयार — ' + fmtBytes(out.blob.size) + (out.note ? ' · ' + out.note : ''), 'ok');
        }
      } catch (err) {
        setStatus(st, err.message || 'कुछ गड़बड़ हुई', 'err');
      }
    });
  }

  /* ======================================================================
     4. images -> PDF
     ====================================================================== */

  var PAGE_SIZES = { a4: [595.28, 841.89], a5: [419.53, 595.28] };

  async function imagesToPdf(files, sizeKey, marginMm, minKB, maxKB, statusEl) {
    if (!window.PDFLib) throw new Error('PDF लाइब्रेरी नहीं खुली — पेज एक बार रीलोड करें');
    var PDFDocument = window.PDFLib.PDFDocument;
    var margin = (marginMm || 0) * 72 / 25.4;
    var imgs = [];
    for (var i = 0; i < files.length; i++) {
      if (statusEl) setStatus(statusEl, 'फ़ाइल ' + (i + 1) + ' / ' + files.length + ' पढ़ी जा रही है…');
      imgs.push(await loadImage(files[i]));
    }

    async function build(quality, scale) {
      var pdf = await PDFDocument.create();
      for (var j = 0; j < imgs.length; j++) {
        var img = imgs[j];
        var iw = img.naturalWidth || img.width;
        var ih = img.naturalHeight || img.height;
        var cw = Math.max(1, Math.round(iw * scale));
        var ch = Math.max(1, Math.round(ih * scale));
        var canvas = whiteCanvas(cw, ch);
        canvas.getContext('2d').drawImage(img, 0, 0, cw, ch);
        var blob = await toJpegBlob(canvas, quality);
        if (!blob) throw new Error('फ़ोटो पढ़ी नहीं जा सकी: ' + files[j].name);
        var emb = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        var pw, ph;
        if (sizeKey === 'full') { pw = cw; ph = ch; }
        else {
          var size = PAGE_SIZES[sizeKey] || PAGE_SIZES.a4;
          pw = size[0]; ph = size[1];
        }
        var page = pdf.addPage([pw, ph]);
        var availW = pw - margin * 2;
        var availH = ph - margin * 2;
        var k = Math.min(availW / cw, availH / ch);
        var dw = cw * k, dh = ch * k;
        page.drawImage(emb, { x: (pw - dw) / 2, y: (ph - dh) / 2, width: dw, height: dh });
      }
      return pdf.save();
    }

    /* (scale, quality) — pehle quality ghatata hai, phir naap badhata hai */
    var tries = [
      [1, 0.95], [1, 0.9], [1, 0.85], [1, 0.75], [1, 0.65], [1, 0.55], [1, 0.45],
      [1.6, 0.95], [1.6, 0.85], [1.6, 0.75],
      [2.2, 0.9], [2.2, 0.8], [3, 0.9], [3, 0.8]
    ];
    var bestUnderMax = null, largest = null, lastBytes = null;
    for (var t = 0; t < tries.length; t++) {
      if (statusEl) setStatus(statusEl, 'PDF बन रही है… (कोशिश ' + (t + 1) + ')');
      var bytes = await build(tries[t][1], tries[t][0]);
      lastBytes = bytes;
      var kb = bytes.length / 1024;
      if (!largest || kb > largest.length / 1024) largest = bytes;
      if (maxKB > 0 && kb > maxKB) continue;
      bestUnderMax = bytes;
      if (minKB > 0 && kb < minKB) continue;
      return { bytes: bytes, note: '', kb: kb };
    }
    var pick = bestUnderMax || largest || lastBytes;
    var pickKb = pick.length / 1024;
    var note = '';
    if (minKB > 0 && pickKb < minKB) note = 'न्यूनतम ' + minKB + ' KB तक नहीं पहुँच पाई';
    if (maxKB > 0 && pickKb > maxKB) note = 'अधिकतम ' + maxKB + ' KB से नीचे नहीं आ पाई';
    return { bytes: pick, note: note, kb: pickKb };
  }

  function initImgPdf() {
    var go = $('#ip-go');
    if (!go) return;
    var presets = $('#ip-presets');
    if (presets) {
      presets.addEventListener('click', function (ev) {
        var chip = ev.target.closest('.chip');
        if (!chip) return;
        $('#ip-min').value = chip.dataset.min || '';
        $('#ip-max').value = chip.dataset.max || '';
        setStatus($('#ip-status'), 'सीमा सेट हो गई — अब "PDF बनाएँ" दबाएँ', '');
      });
    }
    go.addEventListener('click', async function () {
      var files = Array.prototype.slice.call($('#ip-files').files || []);
      var st = $('#ip-status');
      if (!files.length) { setStatus(st, 'पहले फ़ोटो चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFiles(files, { allow: ['image'], empty: 'पहले फ़ोटो चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      clear($('#ip-results'));
      try {
        var minKb = num('#ip-min', 0);
        var maxKb = num('#ip-max', 0);
        var out = await imagesToPdf(files, $('#ip-size').value, num('#ip-margin', 8), minKb, maxKb, st);
        var blob = new Blob([out.bytes], { type: 'application/pdf' });
        addResult($('#ip-results'), blob, 'photos-' + files.length + '-pages.pdf', files.length + ' पेज');
        if (out.note) {
          setStatus(st, out.note + ' — जो बना वही दिया (' + fmtBytes(blob.size) + ')', 'err');
        } else {
          setStatus(st, 'PDF तैयार — ' + files.length + ' पेज, ' + fmtBytes(blob.size), 'ok');
        }
      } catch (err) {
        setStatus(st, err.message || 'PDF नहीं बनी', 'err');
      }
    });
  }

  /* ======================================================================
     5. PDF merge
     ====================================================================== */

  function initPdfMerge() {
    var go = $('#pm-go');
    if (!go) return;
    go.addEventListener('click', async function () {
      var files = Array.prototype.slice.call($('#pm-files').files || []);
      var st = $('#pm-status');
      if (files.length < 2) { setStatus(st, 'कम से कम दो PDF चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFiles(files, { allow: ['pdf'], empty: 'कम से कम दो PDF चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      clear($('#pm-results'));
      setStatus(st, 'जोड़ रहे हैं…');
      try {
        if (!window.PDFLib) throw new Error('PDF लाइब्रेरी नहीं खुली — पेज एक बार रीलोड करें');
        var PDFDocument = window.PDFLib.PDFDocument;
        var out = await PDFDocument.create();
        var total = 0;
        for (var i = 0; i < files.length; i++) {
          var src = await PDFDocument.load(await files[i].arrayBuffer(), { ignoreEncryption: true });
          var pages = await out.copyPages(src, src.getPageIndices());
          pages.forEach(function (p) { out.addPage(p); });
          total += pages.length;
        }
        var bytes = await out.save();
        var blob = new Blob([bytes], { type: 'application/pdf' });
        addResult($('#pm-results'), blob, 'merged-' + files.length + '-files.pdf', total + ' पेज');
        setStatus(st, 'तैयार — ' + total + ' पेज, ' + fmtBytes(blob.size), 'ok');
      } catch (err) {
        setStatus(st, 'PDF नहीं जुड़ी: ' + (err.message || err), 'err');
      }
    });
  }

  /* ======================================================================
     6. PDF split
     ====================================================================== */

  function parseRanges(text, pageCount) {
    var groups = [];
    String(text || '').split(',').forEach(function (part) {
      var p = part.trim();
      if (!p) return;
      var m = p.match(/^(\d+)\s*-\s*(\d+)$/);
      if (m) {
        var a = parseInt(m[1], 10), b = parseInt(m[2], 10);
        if (a > b) { var t = a; a = b; b = t; }
        groups.push([a, b]);
      } else if (/^\d+$/.test(p)) {
        groups.push([parseInt(p, 10), parseInt(p, 10)]);
      }
    });
    var out = [];
    groups.forEach(function (g) {
      var a = Math.max(1, g[0]);
      var b = Math.min(pageCount, g[1]);
      if (a <= b) out.push([a, b]);
    });
    return out;
  }

  function initPdfSplit() {
    var go = $('#pf-go');
    if (!go) return;
    go.addEventListener('click', async function () {
      var file = ($('#pf-file').files || [])[0];
      var st = $('#pf-status');
      if (!file) { setStatus(st, 'पहले PDF चुनें', 'err'); return; }
      if (!(await UploadGuard.checkFile(file, { allow: ['pdf'], empty: 'पहले PDF चुनें' }, function (m) { setStatus(st, m, 'err'); }))) return;
      clear($('#pf-results'));
      setStatus(st, 'काट रहे हैं…');
      try {
        if (!window.PDFLib) throw new Error('PDF लाइब्रेरी नहीं खुली — पेज एक बार रीलोड करें');
        var PDFDocument = window.PDFLib.PDFDocument;
        var src = await PDFDocument.load(await file.arrayBuffer(), { ignoreEncryption: true });
        var count = src.getPageCount();
        var spec = $('#pf-range').value.trim();
        var groups = spec ? parseRanges(spec, count) : [];
        if (spec && !groups.length) { setStatus(st, 'पेज नंबर ठीक नहीं हैं (जैसे 1-3, 5)', 'err'); return; }
        if (!groups.length) {
          for (var p = 1; p <= count; p++) groups.push([p, p]);
        }
        var base = baseName(file.name);
        for (var i = 0; i < groups.length; i++) {
          var out = await PDFDocument.create();
          var idx = [];
          for (var pg = groups[i][0]; pg <= groups[i][1]; pg++) idx.push(pg - 1);
          var pages = await out.copyPages(src, idx);
          pages.forEach(function (x) { out.addPage(x); });
          var bytes = await out.save();
          var blob = new Blob([bytes], { type: 'application/pdf' });
          var label = groups[i][0] === groups[i][1] ? 'page-' + groups[i][0] : 'page-' + groups[i][0] + '-' + groups[i][1];
          addResult($('#pf-results'), blob, base + '-' + label + '.pdf');
        }
        setStatus(st, 'तैयार — ' + groups.length + ' फ़ाइल (' + count + ' पेज की PDF से)', 'ok');
      } catch (err) {
        setStatus(st, 'PDF नहीं कटी: ' + (err.message || err), 'err');
      }
    });
  }

  /* ======================================================================
     7. QR code
     ====================================================================== */

  function initQr() {
    var go = $('#qr-go');
    if (!go) return;
    var type = $('#qr-type');
    function sync() {
      $('#qr-plain').hidden = type.value !== 'text';
      $('#qr-upi').hidden = type.value !== 'upi';
      $('#qr-tel').hidden = type.value !== 'tel';
    }
    type.addEventListener('change', sync);
    sync();

    function payload() {
      if (type.value === 'upi') {
        var vpa = $('#qr-vpa').value.trim();
        if (!vpa) throw new Error('UPI ID लिखें');
        var q = 'pa=' + encodeURIComponent(vpa);
        var nm = $('#qr-name').value.trim();
        if (nm) q += '&pn=' + encodeURIComponent(nm);
        var amt = parseFloat($('#qr-amount').value);
        if (isFinite(amt) && amt > 0) q += '&am=' + amt.toFixed(2);
        q += '&cu=INR';
        return 'upi://pay?' + q;
      }
      if (type.value === 'tel') {
        var ph = $('#qr-phone').value.replace(/[^\d+]/g, '');
        if (!ph) throw new Error('फ़ोन नंबर लिखें');
        return 'tel:' + ph;
      }
      var txt = $('#qr-text').value.trim();
      if (!txt) throw new Error('टेक्स्ट या लिंक लिखें');
      return txt;
    }

    go.addEventListener('click', async function () {
      var st = $('#qr-status');
      clear($('#qr-preview')); clear($('#qr-results'));
      var text;
      try { text = payload(); } catch (e) { setStatus(st, e.message, 'err'); return; }
      if (!window.QRCode) { setStatus(st, 'QR लाइब्रेरी नहीं खुली — पेज एक बार रीलोड करें', 'err'); return; }
      var size = Math.round(num('#qr-size', 400));
      try {
        var canvas = document.createElement('canvas');
        await window.QRCode.toCanvas(canvas, text, { width: size, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#12365c', light: '#ffffff' } });
        var blob = await new Promise(function (r) { canvas.toBlob(r, 'image/png'); });
        addPreview($('#qr-preview'), canvas.toDataURL('image/png'), size + ' × ' + size + ' px');
        addResult($('#qr-results'), blob, 'qr-code.png');
        setStatus(st, 'QR तैयार — ' + fmtBytes(blob.size), 'ok');
      } catch (err) {
        setStatus(st, 'QR नहीं बना: ' + (err.message || err), 'err');
      }
    });
  }

  /* ======================================================================
     8. age / date
     ====================================================================== */

  var MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  var DAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

  function parseDateInput(v) {
    if (!v) return null;
    var p = v.split('-').map(Number);
    if (p.length !== 3) return null;
    var d = new Date(p[0], p[1] - 1, p[2]);
    return isNaN(d.getTime()) ? null : d;
  }

  function ymdDiff(from, to) {
    var y = to.getFullYear() - from.getFullYear();
    var m = to.getMonth() - from.getMonth();
    var d = to.getDate() - from.getDate();
    if (d < 0) {
      m -= 1;
      d += new Date(to.getFullYear(), to.getMonth(), 0).getDate();
    }
    if (m < 0) { y -= 1; m += 12; }
    return { y: y, m: m, d: d };
  }

  function initAge() {
    var go = $('#ag-go');
    if (!go) return;
    var today = new Date();
    $('#ag-on').value = today.toISOString().slice(0, 10);

    go.addEventListener('click', function () {
      var dob = parseDateInput($('#ag-dob').value);
      var on = parseDateInput($('#ag-on').value) || today;
      var st = $('#ag-status');
      var out = $('#ag-out');
      clear(out);
      if (!dob) { setStatus(st, 'जन्म तिथि चुनें', 'err'); return; }
      if (dob > on) { setStatus(st, 'जन्म तिथि आज से आगे की नहीं हो सकती', 'err'); return; }
      var diff = ymdDiff(dob, on);
      var days = Math.round((on - dob) / 86400000);
      outRow(out, 'उम्र', diff.y + ' साल ' + diff.m + ' महीने ' + diff.d + ' दिन', true);
      outRow(out, 'कुल दिन', days.toLocaleString('en-IN'));
      outRow(out, 'कुल महीने', (diff.y * 12 + diff.m).toLocaleString('en-IN') + ' महीने ' + diff.d + ' दिन');
      outRow(out, 'जन्म का दिन', DAYS[dob.getDay()] + ', ' + dob.getDate() + ' ' + MONTHS[dob.getMonth()] + ' ' + dob.getFullYear());
      var next = new Date(on.getFullYear(), dob.getMonth(), dob.getDate());
      if (next < on) next = new Date(on.getFullYear() + 1, dob.getMonth(), dob.getDate());
      var toNext = Math.round((next - on) / 86400000);
      outRow(out, 'अगला जन्मदिन', toNext === 0 ? 'आज है 🎉' : toNext + ' दिन बाद (' + next.getDate() + ' ' + MONTHS[next.getMonth()] + ' ' + next.getFullYear() + ')');
      setStatus(st, '', '');
    });

    var dtGo = $('#dt-go');
    dtGo.addEventListener('click', function () {
      var a = parseDateInput($('#dt-from').value);
      var b = parseDateInput($('#dt-to').value);
      var st = $('#dt-status');
      var out = $('#dt-out');
      clear(out);
      if (!a || !b) { setStatus(st, 'दोनों तारीखें चुनें', 'err'); return; }
      if (a > b) { var t = a; a = b; b = t; }
      var diff = ymdDiff(a, b);
      outRow(out, 'अंतर', diff.y + ' साल ' + diff.m + ' महीने ' + diff.d + ' दिन', true);
      outRow(out, 'कुल दिन', Math.round((b - a) / 86400000).toLocaleString('en-IN'));
      outRow(out, 'कुल हफ़्ते', Math.floor((b - a) / 604800000).toLocaleString('en-IN'));
      var workdays = 0;
      for (var d = new Date(a); d < b; d.setDate(d.getDate() + 1)) {
        if (d.getDay() !== 0) workdays++;
      }
      outRow(out, 'रविवार छोड़कर दिन', workdays.toLocaleString('en-IN'));
      setStatus(st, '', '');
    });
  }

  /* ======================================================================
     9. GST
     ====================================================================== */

  function initGst() {
    var go = $('#gs-go');
    if (!go) return;
    go.addEventListener('click', function () {
      var amt = parseFloat($('#gs-amount').value);
      var rate = parseFloat($('#gs-rate').value);
      var mode = $('#gs-mode').value;
      var st = $('#gs-status');
      var out = $('#gs-out');
      clear(out);
      if (!isFinite(amt) || amt <= 0) { setStatus(st, 'रकम लिखें', 'err'); return; }
      var base, gst, total;
      if (mode === 'add') {
        base = amt; gst = amt * rate / 100; total = base + gst;
      } else {
        total = amt; base = amt / (1 + rate / 100); gst = total - base;
      }
      outRow(out, 'GST के बिना रकम', inr(base));
      outRow(out, 'GST (' + rate + '%)', inr(gst));
      outRow(out, 'CGST (' + (rate / 2) + '%)', inr(gst / 2));
      outRow(out, 'SGST (' + (rate / 2) + '%)', inr(gst / 2));
      outRow(out, mode === 'add' ? 'कुल (GST सहित)' : 'GST के साथ रकम', inr(total), true);
      setStatus(st, '', '');
    });
  }

  /* ======================================================================
     10. marks / percentage
     ====================================================================== */

  function initMarks() {
    var go = $('#mk-go');
    if (!go) return;
    go.addEventListener('click', function () {
      var obt = parseFloat($('#mk-obt').value);
      var total = parseFloat($('#mk-total').value);
      var st = $('#mk-status');
      var out = $('#mk-out');
      clear(out);
      if (!isFinite(obt) || !isFinite(total) || total <= 0) { setStatus(st, 'मिले नंबर और कुल नंबर दोनों लिखें', 'err'); return; }
      if (obt > total) { setStatus(st, 'मिले नंबर कुल नंबर से ज़्यादा नहीं हो सकते', 'err'); return; }
      var pct = obt / total * 100;
      var grade = pct >= 90 ? 'A1 (उत्कृष्ट)' : pct >= 80 ? 'A2' : pct >= 70 ? 'B1' : pct >= 60 ? 'B2' : pct >= 50 ? 'C1' : pct >= 40 ? 'C2' : pct >= 33 ? 'D' : 'E (फेल)';
      outRow(out, 'प्रतिशत', pct.toFixed(2) + '%', true);
      outRow(out, 'ग्रेड (अंदाज़ा)', grade);
      outRow(out, 'बाकी नंबर', (total - obt).toLocaleString('en-IN'));
      setStatus(st, '', '');
    });

    var cg = $('#cg-go');
    cg.addEventListener('click', function () {
      var v = parseFloat($('#cg-value').value);
      var scale = parseFloat($('#cg-scale').value);
      var st = $('#cg-status');
      var out = $('#cg-out');
      clear(out);
      if (!isFinite(v) || v < 0) { setStatus(st, 'CGPA लिखें', 'err'); return; }
      if (v > scale) { setStatus(st, 'CGPA ' + scale + ' से ज़्यादा नहीं हो सकता', 'err'); return; }
      var pct = scale === 10 ? v * 9.5 : v / scale * 100;
      outRow(out, 'प्रतिशत', pct.toFixed(2) + '%', true);
      outRow(out, 'फ़ॉर्मूला', scale === 10 ? 'CGPA × 9.5' : 'CGPA ÷ ' + scale + ' × 100');
      setStatus(st, '', '');
    });
  }

  /* ======================================================================
     11. EMI
     ====================================================================== */

  function initEmi() {
    var go = $('#em-go');
    if (!go) return;
    go.addEventListener('click', function () {
      var p = parseFloat($('#em-p').value);
      var annual = parseFloat($('#em-r').value);
      var years = parseFloat($('#em-n').value);
      var st = $('#em-status');
      var out = $('#em-out');
      clear(out);
      if (!isFinite(p) || p <= 0) { setStatus(st, 'लोन रकम लिखें', 'err'); return; }
      if (!isFinite(annual) || annual < 0) { setStatus(st, 'ब्याज दर लिखें', 'err'); return; }
      if (!isFinite(years) || years <= 0) { setStatus(st, 'समय (साल) लिखें', 'err'); return; }
      var n = Math.round(years * 12);
      var r = annual / 12 / 100;
      var emi = r === 0 ? p / n : p * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1);
      var totalPay = emi * n;
      outRow(out, 'मासिक EMI', inr(emi), true);
      outRow(out, 'कुल भुगतान', inr(totalPay));
      outRow(out, 'कुल ब्याज', inr(totalPay - p));
      outRow(out, 'किस्तों की संख्या', n + ' महीने');
      setStatus(st, '', '');
    });
  }

  /* ---------- start ---------- */

  function boot() {
    initPhotoResize();
    initSignResize();
    initPhotoSign();
    initImgPdf();
    initPdfMerge();
    initPdfSplit();
    initQr();
    initAge();
    initGst();
    initMarks();
    initEmi();
    route();
    var yr = $('#yr');
    if (yr) yr.textContent = new Date().getFullYear();
    var toggle = $('.nav-toggle');
    if (toggle) {
      toggle.addEventListener('click', function () {
        var nav = $('#site-nav');
        var open = nav.classList.toggle('is-open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
