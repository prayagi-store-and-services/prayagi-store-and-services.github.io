/* Resume / CV builder - the page.
 *
 * One document is drawn once and used twice: the A4 sheets in the preview
 * are the same nodes that go to the printer, so what the customer sees is
 * what the PDF holds. Content is measured in real pixels and packed into
 * sheets here; ResumeModel only decides what the blocks are.
 *
 * Files never leave the browser: the photo is read with UploadGuard (real
 * type from the bytes, fresh name, drawn again through a canvas) and the
 * result is a data URL inside the page. The draft lives in localStorage.
 */
(function () {
  'use strict';

  var M = window.ResumeModel;
  var U = window.UploadGuard;
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  var DRAFT_KEY = 'prayagi.resume.v1';

  var state = {
    lang: 'both',
    accent: 'navy',
    photo: '',
    wide: false
  };

  var pagesEl, stageEl, emptyEl, countEl, measurePage, measureInner, printRoot;
  var pageW = 0, pageH = 0, contH = 0;
  var renderTimer = null, saveTimer = null;

  /* ------------------------------------------------------------------ form */

  function eduRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'rb-row';
    row.innerHTML =
      '<button class="rb-del" type="button" data-del>हटाएँ</button>' +
      '<div class="rb-field"><label>परीक्षा / डिग्री</label><input type="text" data-k="exam" placeholder="हाई स्कूल / इंटरमीडिएट / B.A."></div>' +
      '<div class="rb-field"><label>बोर्ड / संस्थान</label><input type="text" data-k="board" placeholder="UP बोर्ड, प्रयागराज"></div>' +
      '<div class="rb-2">' +
      '<div class="rb-field"><label>वर्ष</label><input type="text" data-k="year" placeholder="2018"></div>' +
      '<div class="rb-field"><label>प्रतिशत / ग्रेड</label><input type="text" data-k="marks" placeholder="78%"></div>' +
      '</div>';
    fill(row, data);
    return row;
  }

  function expRow(data) {
    data = data || {};
    var row = document.createElement('div');
    row.className = 'rb-row';
    row.innerHTML =
      '<button class="rb-del" type="button" data-del>हटाएँ</button>' +
      '<div class="rb-field"><label>पद</label><input type="text" data-k="role" placeholder="Computer Operator"></div>' +
      '<div class="rb-field"><label>कंपनी / दुकान</label><input type="text" data-k="org" placeholder="ABC कंप्यूटर, प्रयागराज"></div>' +
      '<div class="rb-2">' +
      '<div class="rb-field"><label>से (साल)</label><input type="text" data-k="from" placeholder="2021"></div>' +
      '<div class="rb-field"><label>तक (खाली = अब तक)</label><input type="text" data-k="to" placeholder="2023"></div>' +
      '</div>' +
      '<div class="rb-field"><label>काम क्या किया <span class="hint">(एक-एक लाइन में)</span></label><textarea data-k="details" placeholder="डेटा एंट्री और दस्तावेज़ तैयार करना&#10;ग्राहकों से फ़ोन पर बात करना"></textarea></div>';
    fill(row, data);
    return row;
  }

  function fill(row, data) {
    $$('[data-k]', row).forEach(function (el) { el.value = data[el.getAttribute('data-k')] || ''; });
  }

  function readRow(row) {
    var out = {};
    $$('[data-k]', row).forEach(function (el) { out[el.getAttribute('data-k')] = el.value; });
    return out;
  }

  function rowsOf(container) {
    return $$('.rb-row', container).map(readRow);
  }

  function collect() {
    return {
      name: $('#f-name').value,
      role: $('#f-role').value,
      phone: $('#f-phone').value,
      email: $('#f-email').value,
      father: $('#f-father').value,
      dob: $('#f-dob').value,
      city: $('#f-city').value,
      address: $('#f-address').value,
      objective: $('#f-objective').value,
      education: rowsOf($('#edu-rows')),
      experience: rowsOf($('#exp-rows')),
      skills: $('#f-skills').value,
      languages: $('#f-languages').value,
      achievements: $('#f-achievements').value,
      place: $('#f-place').value,
      date: $('#f-date').value,
      declaration: $('#f-decl').checked,
      brand: $('#f-brand').checked,
      lang: state.lang,
      accent: state.accent,
      photo: state.photo
    };
  }

  function apply(d) {
    if (!d) return;
    ['name', 'role', 'phone', 'email', 'father', 'dob', 'city', 'address', 'objective',
      'skills', 'languages', 'achievements', 'place', 'date'].forEach(function (k) {
      var el = $('#f-' + k);
      if (el && typeof d[k] === 'string') el.value = d[k];
    });
    if (typeof d.declaration === 'boolean') $('#f-decl').checked = d.declaration;
    if (typeof d.brand === 'boolean') $('#f-brand').checked = d.brand;
    if (M.LANGS.indexOf(d.lang) > -1) setSeg('#rb-lang', 'lang', d.lang);
    if (d.accent) setSeg('#rb-accent', 'accent', d.accent);
    if (d.photo && M.photoSrc(d.photo)) setPhoto(d.photo);

    $('#edu-rows').innerHTML = '';
    (d.education && d.education.length ? d.education : [{}]).forEach(function (r) {
      $('#edu-rows').appendChild(eduRow(r));
    });
    $('#exp-rows').innerHTML = '';
    (d.experience || []).forEach(function (r) {
      $('#exp-rows').appendChild(expRow(r));
    });
  }

  function setSeg(sel, key, value) {
    state[key] = value;
    $$('button', $(sel)).forEach(function (b) {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-' + key) === value));
    });
  }

  /* --------------------------------------------------------------- the page */

  function buildMeasurePage() {
    measurePage = document.createElement('div');
    measurePage.className = 'page';
    measurePage.setAttribute('aria-hidden', 'true');
    measurePage.style.cssText = 'position:absolute;left:-10000px;top:0;visibility:hidden;';
    measureInner = document.createElement('div');
    measureInner.className = 'page-inner';
    var foot = document.createElement('div');
    foot.className = 'page-foot';
    foot.innerHTML = '<span>1</span><span>1 / 1</span>';
    measurePage.appendChild(measureInner);
    measurePage.appendChild(foot);
    document.body.appendChild(measurePage);
    pageW = measurePage.offsetWidth;
    pageH = measurePage.offsetHeight;
  }

  /* Heights of every block, measured once in the real sheet width. Each
   * block's height is the distance to the next block's top, so margins that
   * collapse between neighbours are counted exactly once. */
  function measureBlocks(blocks) {
    measureInner.innerHTML = '';
    var els = blocks.map(function (b) {
      var el = document.createElement('div');
      el.className = 'b ' + (b.cls || '');
      el.innerHTML = b.html;
      measureInner.appendChild(el);
      return el;
    });
    var rects = els.map(function (el) { return el.getBoundingClientRect(); });
    var heights = els.map(function (el, i) {
      if (i < els.length - 1) return Math.max(0, rects[i + 1].top - rects[i].top);
      var mb = parseFloat(getComputedStyle(el).marginBottom || '0') || 0;
      return rects[i].height + mb;
    });
    /* the continuation line a page-start block carries, measured on its own */
    measureInner.innerHTML = '<h2 class="cv-h cont">' + M.esc('जारी') + '</h2>';
    var probe = measureInner.firstChild;
    contH = probe ? probe.getBoundingClientRect().height + 2 : 0;
    measureInner.innerHTML = '';
    return heights;
  }

  function render() {
    var data = collect();
    var blocks = M.buildUnits(data, { lang: state.lang });

    emptyEl.hidden = !!M.trim(data.name);
    if (!M.trim(data.name)) {
      pagesEl.innerHTML = '';
      printRoot.innerHTML = '';
      countEl.textContent = 'A4';
      return;
    }

    var avail = measureInner.clientHeight || (pageH - 200);
    var heights = measureBlocks(blocks);
    blocks.forEach(function (b, i) { b._h = heights[i]; });

    var pages = M.packPages(blocks, avail, function (b, atStart) {
      return b._h + (atStart && b.cont ? contH : 0);
    });

    var t = M.headings(state.lang);
    pagesEl.innerHTML = '';

    pages.forEach(function (pageBlocks, pi) {
      var page = document.createElement('div');
      page.className = 'page';
      page.setAttribute('data-accent', state.accent);

      var inner = document.createElement('div');
      inner.className = 'page-inner';
      if (pi > 0 && pageBlocks[0].cont) {
        var cont = document.createElement('h2');
        cont.className = 'cv-h cont';
        cont.textContent = (pageBlocks[0].title || '') + ' · ' + t.continued;
        inner.appendChild(cont);
      }
      pageBlocks.forEach(function (b) {
        var el = document.createElement('div');
        el.className = 'b ' + (b.cls || '');
        el.innerHTML = b.html;
        inner.appendChild(el);
      });

      var foot = document.createElement('div');
      foot.className = 'page-foot';
      var brand = data.brand ? 'तैयार: Prayagi Store &amp; Services · 92359 39809' : '';
      foot.innerHTML = '<span class="brand">' + brand + '</span><span>' +
        (pi + 1) + ' / ' + pages.length + '</span>';

      page.appendChild(inner);
      page.appendChild(foot);

      var wrap = document.createElement('div');
      wrap.className = 'rb-page-wrap';
      wrap.appendChild(page);
      pagesEl.appendChild(wrap);
    });

    countEl.textContent = 'A4 · ' + pages.length + ' पेज';
    scalePages();
    /* the printer copy is kept in step with the screen, so a print that never
       fires beforeprint (some browsers, some mobile shells) still prints the
       same sheets the customer is looking at */
    preparePrint();
  }

  function scalePages() {
    if (!pagesEl || !stageEl) return;
    var wraps = $$('.rb-page-wrap', pagesEl);
    if (!wraps.length) return;
    if (!pageW) { pageW = 793.7; pageH = 1122.5; }
    var pad = 24;
    var room = Math.max(160, stageEl.clientWidth - pad);
    var k = state.wide ? 1 : Math.min(1, room / pageW);
    wraps.forEach(function (w) {
      var page = w.firstChild;
      page.style.transformOrigin = 'top left';
      page.style.transform = k === 1 ? 'none' : 'scale(' + k + ')';
      w.style.width = (pageW * k) + 'px';
      w.style.height = (pageH * k) + 'px';
    });
  }

  function scheduleRender() {
    if (renderTimer) clearTimeout(renderTimer);
    renderTimer = setTimeout(function () { renderTimer = null; render(); }, 140);
  }

  function scheduleSave() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      saveTimer = null;
      try { localStorage.setItem(DRAFT_KEY, JSON.stringify(collect())); } catch (e) { /* full or blocked */ }
    }, 600);
  }

  function changed() {
    scheduleRender();
    scheduleSave();
  }

  /* ------------------------------------------------------------------ print */

  function preparePrint() {
    var pages = $$('.page', pagesEl);
    printRoot.innerHTML = '';
    pages.forEach(function (p) {
      var clone = p.cloneNode(true);
      clone.style.transform = '';
      printRoot.appendChild(clone);
    });
    return pages.length;
  }

  function doPrint() {
    var n = preparePrint();
    if (!n) {
      setStatus('पहले नाम और जानकारी भरें, फिर PDF बनेगी।', 'err');
      return;
    }
    setStatus('प्रिंट विंडो खुल रही है — “Save as PDF” चुनिए।', 'ok');
    setTimeout(function () { window.print(); }, 60);
  }

  function setStatus(text, kind) {
    var el = $('#rb-status');
    el.textContent = text;
    el.className = 'rb-status' + (kind ? ' ' + kind : '');
  }

  /* ------------------------------------------------------------------ photo */

  var crop = { img: null, zoom: 1, ox: 0, oy: 0, drag: null, url: '' };

  function openCropper(file) {
    var st = $('#rb-photo-status');
    st.textContent = '';
    st.className = 'rb-status';
    if (!U) { st.textContent = 'फ़ोटो की जाँच लोड नहीं हुई — पेज रीफ़्रेश करें।'; st.className = 'rb-status err'; return; }
    U.checkFile(file, { allow: ['image'] }, function (err) {
      st.textContent = err;
      st.className = 'rb-status err';
    }).then(function (ok) {
      if (!ok) return null;
      return U.reencodeImage(file, { maxDim: 1400, quality: 0.9 });
    }).then(function (blob) {
      if (!blob) return;
      if (crop.url) URL.revokeObjectURL(crop.url);
      crop.url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        crop.img = img;
        crop.zoom = 1;
        crop.ox = 0;
        crop.oy = 0;
        $('#crop-zoom').value = 1;
        $('#crop-modal').hidden = false;
        drawCrop();
      };
      img.onerror = function () {
        st.textContent = 'यह फ़ोटो खुल नहीं पाई — दूसरी चुनें।';
        st.className = 'rb-status err';
      };
      img.src = crop.url;
    });
  }

  function cropGeometry() {
    var cv = $('#crop-canvas');
    var CW = cv.width, CH = cv.height;
    var img = crop.img;
    if (!img) return null;
    var base = Math.max(CW / img.width, CH / img.height);
    var s = base * crop.zoom;
    var dw = img.width * s, dh = img.height * s;
    var maxX = Math.max(0, (dw - CW) / 2);
    var maxY = Math.max(0, (dh - CH) / 2);
    crop.ox = Math.min(maxX, Math.max(-maxX, crop.ox));
    crop.oy = Math.min(maxY, Math.max(-maxY, crop.oy));
    return { CW: CW, CH: CH, dw: dw, dh: dh, dx: (CW - dw) / 2 + crop.ox, dy: (CH - dh) / 2 + crop.oy };
  }

  function drawCrop() {
    var g = cropGeometry();
    if (!g) return;
    var cv = $('#crop-canvas');
    var ctx = cv.getContext('2d');
    ctx.fillStyle = '#eef3f8';
    ctx.fillRect(0, 0, g.CW, g.CH);
    ctx.drawImage(crop.img, g.dx, g.dy, g.dw, g.dh);
  }

  function saveCrop() {
    var g = cropGeometry();
    if (!g) return;
    var out = document.createElement('canvas');
    out.width = 360;
    out.height = 480;
    var k = out.width / g.CW;
    var ctx = out.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(crop.img, g.dx * k, g.dy * k, g.dw * k, g.dh * k);
    setPhoto(out.toDataURL('image/jpeg', 0.9));
    $('#crop-modal').hidden = true;
    changed();
    var st = $('#rb-photo-status');
    st.textContent = 'फ़ोटो लग गई।';
    st.className = 'rb-status ok';
  }

  function setPhoto(dataUrl) {
    state.photo = M.photoSrc(dataUrl) ? dataUrl : '';
    var prev = $('#rb-photo-prev');
    prev.innerHTML = state.photo ? '' : 'फ़ोटो<br>नहीं';
    if (state.photo) {
      var img = document.createElement('img');
      img.alt = 'रिज़्यूमे की फ़ोटो';
      img.src = state.photo;
      prev.appendChild(img);
    }
    $('#rb-photo-clear').hidden = !state.photo;
  }

  /* ------------------------------------------------------------------- init */

  function wire() {
    /* segmented controls */
    $('#rb-lang').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-lang]');
      if (!b) return;
      setSeg('#rb-lang', 'lang', b.getAttribute('data-lang'));
      changed();
    });
    $('#rb-accent').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-accent]');
      if (!b) return;
      setSeg('#rb-accent', 'accent', b.getAttribute('data-accent'));
      changed();
    });

    /* rows */
    $('#edu-add').addEventListener('click', function () {
      $('#edu-rows').appendChild(eduRow({}));
      changed();
    });
    $('#exp-add').addEventListener('click', function () {
      $('#exp-rows').appendChild(expRow({}));
      changed();
    });
    $('#rb-form').addEventListener('click', function (e) {
      var del = e.target.closest('[data-del]');
      if (!del) return;
      var row = del.closest('.rb-row');
      if (row) row.remove();
      changed();
    });

    /* typing anywhere in the form redraws the sheet */
    $('#rb-form').addEventListener('input', changed);
    $('#rb-form').addEventListener('change', changed);

    /* photo */
    $('#rb-photo-pick').addEventListener('click', function () { $('#rb-photo-file').click(); });
    $('#rb-photo-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) openCropper(f);
    });
    $('#rb-photo-clear').addEventListener('click', function () {
      setPhoto('');
      changed();
    });

    /* cropper */
    var cv = $('#crop-canvas');
    $('#crop-zoom').addEventListener('input', function (e) {
      crop.zoom = parseFloat(e.target.value) || 1;
      drawCrop();
    });
    cv.addEventListener('pointerdown', function (e) {
      crop.drag = { x: e.clientX, y: e.clientY, ox: crop.ox, oy: crop.oy };
      cv.setPointerCapture(e.pointerId);
    });
    cv.addEventListener('pointermove', function (e) {
      if (!crop.drag) return;
      var r = cv.getBoundingClientRect();
      var k = cv.width / r.width;
      crop.ox = crop.drag.ox + (e.clientX - crop.drag.x) * k;
      crop.oy = crop.drag.oy + (e.clientY - crop.drag.y) * k;
      drawCrop();
    });
    cv.addEventListener('pointerup', function () { crop.drag = null; });
    cv.addEventListener('pointercancel', function () { crop.drag = null; });
    $('#crop-save').addEventListener('click', saveCrop);
    $('#crop-cancel').addEventListener('click', function () { $('#crop-modal').hidden = true; });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !$('#crop-modal').hidden) $('#crop-modal').hidden = true;
    });

    /* print */
    $('#rb-pdf').addEventListener('click', doPrint);
    $('#rb-print').addEventListener('click', doPrint);
    $('#rb-bar-pdf').addEventListener('click', doPrint);
    window.addEventListener('beforeprint', preparePrint);

    /* zoom */
    $('#rb-zoom').addEventListener('click', function (e) {
      state.wide = !state.wide;
      e.target.classList.toggle('is-on', state.wide);
      e.target.textContent = state.wide ? 'फ़िट करें' : 'पूरा साइज़';
      stageEl.classList.toggle('is-wide', state.wide);
      scalePages();
    });

    /* reset */
    $('#rb-reset').addEventListener('click', function () {
      if (!window.confirm('ड्राफ़्ट और भरी हुई जानकारी मिट जाएगी। नया रिज़्यूमे शुरू करें?')) return;
      try { localStorage.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ }
      $('#rb-form').reset();
      $('#edu-rows').innerHTML = '';
      $('#edu-rows').appendChild(eduRow({}));
      $('#exp-rows').innerHTML = '';
      setPhoto('');
      setSeg('#rb-lang', 'lang', 'both');
      setSeg('#rb-accent', 'accent', 'navy');
      setDefaults();
      setStatus('ड्राफ़्ट साफ़ हो गया — नया रिज़्यूमे शुरू कीजिए।', 'ok');
      render();
    });

    window.addEventListener('resize', scalePages);
  }

  function setDefaults() {
    var d = new Date();
    var iso = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    if (!$('#f-date').value) $('#f-date').value = iso;
    if (!$('#f-place').value) $('#f-place').value = 'प्रयागराज';
  }

  function init() {
    pagesEl = $('#rb-pages');
    stageEl = $('#rb-stage');
    emptyEl = $('#rb-empty');
    countEl = $('#rb-count');
    printRoot = $('#rb-print-root');
    $('#yr').textContent = String(new Date().getFullYear());

    buildMeasurePage();
    wire();

    var draft = null;
    try { draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null'); } catch (e) { draft = null; }
    if (draft && typeof draft === 'object') {
      apply(draft);
      setStatus('पिछला ड्राफ़्ट लोड हुआ। नया शुरू करना हो तो “नया (ड्राफ़्ट साफ़ करें)” दबाएँ।', 'ok');
    } else {
      $('#edu-rows').appendChild(eduRow({}));
      setDefaults();
    }
    if (!$('#edu-rows').children.length) $('#edu-rows').appendChild(eduRow({}));

    render();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { render(); });
    }
    setTimeout(function () { if (!state.wide) scalePages(); }, 300);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
