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
    if (mode === 'epic') return !!f.epic.value.trim();
    var ageVal = ageMode === 'age' ? f.age.value.trim() : '';
    var dobVal = ageMode === 'dob' && f.dob ? f.dob.value.trim() : '';
    return !!(f.name.value.trim() || f.rel.value.trim() || ageVal || dobVal);
  }

  function run() {
    if (!index) return;
    var my = ++seq;
    if (!filled()) {
      results.innerHTML = '';
      setStatus(mode === 'epic' ? 'EPIC नंबर लिखिए — जैसे AFF7491624।'
        : 'कोई भी खाना भरिए — नाम, पिता/पति का नाम, उम्र या जन्म तिथि। जितने ज़्यादा खाने भरेंगे, नतीजा उतना पक्का होगा।');
      return;
    }
    if (mode === 'epic' && !C.epicKind(f.epic.value).ok) {
      results.innerHTML = '';
      setStatus('EPIC number theek se likhiye — letters aur numbers dono hote hain। जैसे AFF7491624 या UP/56/276/0405630।');
      return;
    }
    var q = mode === 'epic'
      ? { epic: f.epic.value }
      : { name: f.name.value, rel: f.rel.value,
          age: ageMode === 'age' ? f.age.value : '',
          dob: ageMode === 'dob' && f.dob ? f.dob.value : '',
          part: partSel.value };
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

  var epicHint = document.getElementById('vr-epic-hint');

  function updateEpicHint() {
    if (!epicHint) return;
    var raw = (f.epic.value || '').trim();
    if (!raw) { epicHint.textContent = ''; epicHint.className = 'vr-epic-hint'; return; }
    var k = C.epicKind(raw);
    if (k.ok) {
      epicHint.textContent = '✓ ठीक लग रहा है (' + (k.kind === 'series' ? 'सीरीज़' : 'सामान्य') + ' EPIC)';
      epicHint.className = 'vr-epic-hint is-ok';
    } else {
      epicHint.textContent = 'check karo — EPIC में letters और numbers दोनों होते हैं';
      epicHint.className = 'vr-epic-hint is-bad';
    }
  }

  function debounced() { clearTimeout(timer); timer = setTimeout(run, 280); }

  [f.name, f.rel, f.age, f.dob, f.epic].forEach(function (el) {
    if (!el) return;
    el.addEventListener('input', function () { if (el === f.epic) updateEpicHint(); debounced(); });
  });
  partSel.addEventListener('change', run);

  if (reset) {
    reset.addEventListener('click', function () {
      [f.name, f.rel, f.age, f.dob, f.epic].forEach(function (el) { if (el) el.value = ''; });
      partSel.value = '';
      results.innerHTML = '';
      setStatus(mode === 'epic' ? 'EPIC खाली कर दिया।' : 'सब खाली कर दिया। कोई भी खाना भरकर खोजिए।');
      (mode === 'epic' ? f.epic : f.name).focus();
    });
  }

  var modeSel = document.getElementById('vr-mode');
  var ageModeSel = document.getElementById('vr-age-mode');
  var boxName = document.getElementById('vr-mode-name');
  var boxEpic = document.getElementById('vr-mode-epic');
  var ageBox = document.getElementById('vr-age-box');
  var dobBox = document.getElementById('vr-dob-box');
  var mode = 'name';
  var ageMode = 'age';

  function clearFields(list) {
    list.forEach(function (el) { if (el) el.value = ''; });
  }

  function applyMode() {
    mode = modeSel && modeSel.value === 'epic' ? 'epic' : 'name';
    var isEpic = mode === 'epic';
    if (boxName) boxName.hidden = isEpic;
    if (boxEpic) boxEpic.hidden = !isEpic;
    if (isEpic) {
      // values from the name form must never leak into an EPIC search
      clearFields([f.name, f.rel, f.age, f.dob]);
      if (partSel) partSel.value = '';
    } else {
      clearFields([f.epic]);
    }
    results.innerHTML = '';
    setStatus(isEpic ? 'EPIC नंबर लिखिए — जैसे AFF7491624।'
      : 'कोई भी खाना भरिए — नाम, पिता/पति का नाम, और उम्र या जन्म तिथि (कोई एक)।');
    (isEpic ? f.epic : f.name).focus();
  }

  function applyAgeMode(shouldFocus) {
    ageMode = ageModeSel && ageModeSel.value === 'dob' ? 'dob' : 'age';
    if (ageBox) ageBox.hidden = ageMode !== 'age';
    if (dobBox) dobBox.hidden = ageMode !== 'dob';
    // only one of the two is ever filled
    // focus sirf user ke change par — init par focus karne se page apne aap
    // is form tak scroll ho jata tha (QA 29 Dec, HIGH #1)
    if (ageMode === 'dob') { if (f.age) f.age.value = ''; if (shouldFocus && f.dob) f.dob.focus(); }
    else { if (f.dob) f.dob.value = ''; if (shouldFocus && f.age) f.age.focus(); }
    if (filled()) run(); else { results.innerHTML = ''; }
  }

  if (modeSel) modeSel.addEventListener('change', applyMode);
  if (ageModeSel) ageModeSel.addEventListener('change', function () { applyAgeMode(true); });
  applyAgeMode(false);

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
