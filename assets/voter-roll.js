/* Offline voter-roll search for the document finder card.
 *
 * The roll data (2027 draft roll, AC 260 Karchhana, parts 1-10) is a set of
 * JSON files served by this site. They are fetched once, cached in memory and
 * every search then runs in the browser - no query ever leaves the device.
 * Matching rules live in voter-roll-core.js so the tests can run them.
 *
 * One form, all fields at once: whatever is filled narrows the list (AND). */
(function () {
  'use strict';

  var C = window.VoterRollCore;
  var card = document.getElementById('voter-roll');
  if (!C || !card) return;

  var f = {
    name: document.getElementById('vr-name'),
    rel: document.getElementById('vr-rel'),
    age: document.getElementById('vr-age-num'),
    dob: document.getElementById('vr-dob'),
    epic: document.getElementById('vr-epic')
  };
  var partSel = document.getElementById('vr-part');
  var status = document.getElementById('vr-status');
  var results = document.getElementById('vr-results');
  var reset = document.getElementById('vr-reset');
  if (!f.name || !partSel || !status || !results) return;

  var DATA = 'assets/voter-data/';
  var index = null;
  var loaded = {};
  var loading = {};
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

  function setStatus(html) { status.innerHTML = html; }

  function relLabel(t) { return C.relLabel(t); }

  function badges(hit) {
    var b = [];
    if (hit.epic) b.push('EPIC ✓');
    if (hit.name) b.push('नाम ✓');
    if (hit.rel) b.push('पिता/पति ✓');
    if (hit.age === 'exact') b.push('उम्र ✓');
    else if (hit.age) b.push('उम्र ±' + hit.age.slice(2));
    return b.map(function (x) { return '<span class="vr-badge">' + x + '</span>'; }).join('');
  }

  function rowHtml(item) {
    var r = item.row;
    var bits = [];
    if (r.r) bits.push(relLabel(r.t) + ': ' + esc(r.r));
    if (r.a) bits.push('उम्र ' + r.a);
    bits.push('भाग ' + r.part + ', क्रम ' + r.s);
    if (r.e) bits.push('EPIC ' + esc(r.e));
    return '<li class="vr-row">' +
      '<span class="vr-name">' + esc(r.n) + '</span>' +
      '<span class="vr-roman">' + esc(r.nr) + '</span>' +
      '<span class="vr-meta">' + bits.join(' · ') + '</span>' +
      '<span class="vr-hits">' + badges(item.hit) + '</span>' +
      '</li>';
  }

  function filled() {
    return !!(f.name.value.trim() || f.rel.value.trim() || f.age.value.trim() ||
              (f.dob && f.dob.value.trim()) || f.epic.value.trim());
  }

  function run() {
    if (!index) return;
    var my = ++seq;
    if (!filled()) {
      results.innerHTML = '';
      setStatus('कोई भी खाना भरिए — नाम, पिता/पति का नाम, उम्र या जन्म तिथि, EPIC। जितने ज़्यादा खाने भरेंगे, नतीजा उतना पक्का होगा।');
      return;
    }
    var q = {
      name: f.name.value,
      rel: f.rel.value,
      age: f.age.value,
      dob: f.dob ? f.dob.value : '',
      epic: f.epic.value,
      part: partSel.value
    };
    setStatus('डेटा लोड हो रहा है…');
    loadAll().then(function (rows) {
      if (my !== seq) return;
      var res = C.search(rows, q);
      if (res.epicMiss) {
        results.innerHTML = '';
        setStatus('इस EPIC नंबर का कोई रिकॉर्ड नहीं मिला। EPIC दोबारा जाँचिए, या EPIC खाली करके नाम/उम्र से खोजिए।');
        return;
      }
      if (!res.list.length) {
        results.innerHTML = '';
        setStatus('इन खानों से कोई नाम नहीं मिला। एक खाना हटाकर देखिए, या दुकान पर आइए — सूची में देख देंगे।');
        return;
      }
      var shown = res.list.slice(0, 20);
      setStatus('<b>' + num(shown.length) + ' नतीजे</b>' + (res.list.length > shown.length ? ' (पहले ' + shown.length + ')' : ''));
      results.innerHTML = '<ul class="vr-list">' + shown.map(rowHtml).join('') + '</ul>';
    }).catch(function () {
      if (my !== seq) return;
      setStatus('डेटा लोड नहीं हो सका। इंटरनेट जाँचकर दोबारा कोशिश कीजिए।');
    });
  }

  function debounced() { clearTimeout(timer); timer = setTimeout(run, 280); }

  [f.name, f.rel, f.age, f.dob, f.epic].forEach(function (el) {
    if (!el) return;
    el.addEventListener('input', debounced);
  });
  partSel.addEventListener('change', run);

  if (reset) {
    reset.addEventListener('click', function () {
      [f.name, f.rel, f.age, f.dob, f.epic].forEach(function (el) { if (el) el.value = ''; });
      partSel.value = '';
      results.innerHTML = '';
      setStatus('सब खाली कर दिया। कोई भी खाना भरकर खोजिए।');
      f.name.focus();
    });
  }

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
