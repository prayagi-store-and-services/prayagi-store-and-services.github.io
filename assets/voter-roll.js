/* Offline voter-roll search for the document finder card.
 *
 * The roll data (2027 draft roll, AC 260 Karchhana, parts 1-10) is a set of
 * JSON files served by this site. They are fetched once, cached in memory and
 * every search then runs in the browser - no query ever leaves the device.
 * Matching rules live in voter-roll-core.js so the tests can run them. */
(function () {
  'use strict';

  var C = window.VoterRollCore;
  var card = document.getElementById('voter-roll');
  if (!C || !card) return;

  var q = document.getElementById('vr-q');
  var ageNum = document.getElementById('vr-age-num');
  var dob = document.getElementById('vr-dob');
  var ageBox = document.getElementById('vr-age');
  var partSel = document.getElementById('vr-part');
  var status = document.getElementById('vr-status');
  var results = document.getElementById('vr-results');
  var chips = card.querySelectorAll('.vr-chip');
  if (!q || !partSel || !status || !results) return;

  var DATA = 'assets/voter-data/';
  var index = null;
  var loaded = {};      // part -> rows
  var loading = {};     // part -> promise
  var mode = 'name';
  var timer = null;
  var seq = 0;

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function num(n) { return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }

  function loadPart(n) {
    if (loaded[n]) return Promise.resolve(loaded[n]);
    if (loading[n]) return loading[n];
    loading[n] = fetch(DATA + 'roll-' + n + '.json')
      .then(function (r) { if (!r.ok) throw new Error('roll ' + n); return r.json(); })
      .then(function (rows) {
        rows.forEach(function (r) { r.part = n; });
        loaded[n] = rows;
        delete loading[n];
        return rows;
      });
    return loading[n];
  }

  function wantedParts() {
    var p = partSel.value ? parseInt(partSel.value, 10) : 0;
    if (p) return [p];
    if (!index) return [];
    return index.parts.map(function (x) { return x.part; });
  }

  function loadAll() {
    var parts = wantedParts();
    if (!parts.length) return Promise.reject(new Error('no index'));
    return Promise.all(parts.map(loadPart)).then(function (list) {
      var rows = [];
      list.forEach(function (r) { rows = rows.concat(r); });
      return rows;
    });
  }

  function setStatus(text) { status.innerHTML = text; }

  function relLabel(t) { return C.relLabel(t); }

  function rowHtml(item) {
    var r = item.row;
    var bits = [];
    if (r.r) bits.push(relLabel(r.t) + ': ' + esc(r.r));
    if (r.a) bits.push('उम्र ' + r.a);
    bits.push('भाग ' + r.part + ', क्रम ' + r.s);
    if (r.e) bits.push('EPIC ' + esc(r.e));
    return '<li class="vr-row vr-' + item.kind + '">' +
      '<span class="vr-name">' + esc(r.n) + '</span>' +
      '<span class="vr-roman">' + esc(r.nr) + '</span>' +
      '<span class="vr-meta">' + bits.join(' · ') + '</span>' +
      '</li>';
  }

  function render(list, note) {
    if (!list.length) {
      results.innerHTML = '';
      setStatus(note || 'कोई नाम नहीं मिला। नाम की जगह उम्र या EPIC से भी खोज सकते हैं — या दुकान पर आइए, सूची में देख देंगे।');
      return;
    }
    var exact = list.some(function (x) { return x.kind === 'exact'; });
    var head = exact ? 'सटीक मिलान' : 'सबसे क़रीबी नतीजे';
    var shown = list.slice(0, 20);
    setStatus('<b>' + head + '</b> · ' + num(shown.length) + ' नतीजे' + (note ? ' · ' + note : ''));
    results.innerHTML = '<ul class="vr-list">' + shown.map(rowHtml).join('') + '</ul>';
  }

  function run() {
    if (!index) return;
    var my = ++seq;
    var text = (q.value || '').trim();
    var ageVal = ageNum ? (ageNum.value || '').trim() : '';
    var dobVal = dob ? (dob.value || '').trim() : '';

    if (mode === 'name' || mode === 'rel') {
      if (C.key(text).length < 2) { results.innerHTML = ''; setStatus('कम से कम दो अक्षर लिखिए।'); return; }
    } else if (mode === 'epic') {
      if (C.normEpic(text).length < 5) { results.innerHTML = ''; setStatus('EPIC नंबर लिखिए, जैसे AFF7491624।'); return; }
    } else {
      var a = ageVal ? parseInt(C.digits(ageVal), 10) : null;
      if ((a == null || isNaN(a)) && dobVal && C.ageFromDob(dobVal) == null) {
        results.innerHTML = ''; setStatus('उम्र (जैसे 45) या जन्म तिथि (dd/mm/yyyy) दीजिए।'); return;
      }
      if (a == null || isNaN(a)) { if (!dobVal) { results.innerHTML = ''; setStatus('उम्र या जन्म तिथि दीजिए।'); return; } }
    }

    setStatus('डेटा लोड हो रहा है…');
    loadAll().then(function (rows) {
      if (my !== seq) return;
      var list = C.search(rows, { mode: mode, text: text, age: ageVal, dob: dobVal, part: partSel.value });
      if (mode === 'age') {
        var age = parseInt(C.digits(ageVal), 10);
        if (isNaN(age)) age = C.ageFromDob(dobVal);
        render(list, 'उम्र ' + age + ' · ±2 साल के भी दिखाए गए हैं');
      } else {
        render(list, '');
      }
    }).catch(function () {
      if (my !== seq) return;
      setStatus('डेटा लोड नहीं हो सका। इंटरनेट जाँचकर दोबारा कोशिश कीजिए।');
    });
  }

  function debounced() { clearTimeout(timer); timer = setTimeout(run, 260); }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      chips.forEach(function (c) { c.classList.remove('is-on'); c.setAttribute('aria-pressed', 'false'); });
      chip.classList.add('is-on'); chip.setAttribute('aria-pressed', 'true');
      mode = chip.getAttribute('data-mode');
      var isAge = mode === 'age';
      if (ageBox) ageBox.hidden = !isAge;
      q.hidden = isAge;
      q.placeholder = mode === 'epic' ? 'EPIC नंबर, जैसे AFF7491624'
        : (mode === 'rel' ? 'पिता/पति का नाम — हिंदी या English' : 'Name in Hindi or English');
      results.innerHTML = '';
      setStatus('');
      if (isAge) { ageNum.focus(); } else { q.focus(); }
      if ((q.value || '').trim() || (ageNum && ageNum.value) || (dob && dob.value)) run();
    });
  });

  [q, ageNum, dob].forEach(function (el) {
    if (!el) return;
    el.addEventListener('input', debounced);
  });
  partSel.addEventListener('change', run);

  fetch(DATA + 'index.json').then(function (r) { return r.json(); }).then(function (ix) {
    index = ix;
    var opts = ['<option value="">सभी भाग (1–10)</option>'];
    ix.parts.forEach(function (p) {
      opts.push('<option value="' + p.part + '">भाग ' + p.part + ' — ' + num(p.count) + ' नाम</option>');
    });
    partSel.innerHTML = opts.join('');
    var meta = document.getElementById('vr-meta');
    if (meta) meta.textContent = 'कुल ' + num(ix.total) + ' नाम · ' + ix.parts.length + ' भाग · नामावली ' + ix.roll;
  }).catch(function () {
    var meta = document.getElementById('vr-meta');
    if (meta) meta.textContent = 'डेटा की सूची लोड नहीं हो सकी।';
  });
})();
