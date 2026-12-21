/* Public token board: today's queue under the token section. No login.
 * The server sends only masked values (name "D\u2022\u2022\u2022", mobile "98\u2022\u2022\u2022\u2022\u2022\u202209").
 * This page displays them and never unmasks anything; if a value ever arrives
 * unmasked it is replaced with "\u2014" instead of being shown.
 * Add ?demo=1 to the page to see the layout with sample rows.
 */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var DEMO = /(\?|&)demo=1/.test(location.search);
  var box = document.getElementById('board-rows');
  if (!box) return;

  // The server already sends "R\u2022\u2022\u2022" and "98\u2022\u2022\u2022\u2022\u2022\u202209"; the page only
  // displays them. Nothing is masked in the browser, so the source holds no full data.
  // Guard: an unmasked value (a second word, or more than four digits) is never shown.
  function shown(value) { return String(value || ''); }
  function safeName(value) {
    var s = shown(value);
    if (/\s/.test(s.trim())) return '\u2014';
    if ((s.match(/[0-9]/g) || []).length > 4) return '\u2014';
    return s;
  }
  function safeMobile(value) {
    var s = shown(value);
    if ((s.match(/[0-9]/g) || []).length > 4) return '\u2014';
    return s;
  }

  var LABEL = { waiting: 'इंतज़ार / Waiting', progress: 'चल रहा / In progress', done: 'हो गया / Done', cancelled: 'रद्द / Cancelled', noshow: 'नहीं आया / No-show', paused: 'रुका / Paused' };

  function render(tokens, note) {
    box.textContent = '';
    if (!tokens.length) {
      var p = document.createElement('p');
      p.className = 'file-caption';
      p.textContent = 'अभी आज का कोई टोकन नहीं है।';
      box.appendChild(p);
    }
    tokens.forEach(function (t) {
      var row = document.createElement('div');
      row.className = 'board-row ' + (t.status || 'waiting');
      var n = document.createElement('span'); n.className = 'bn'; n.textContent = t.n;
      var nm = document.createElement('span'); nm.className = 'bname'; nm.textContent = safeName(t.name);
      var sv = document.createElement('span'); sv.className = 'bsvc'; sv.textContent = shown(t.service) || '—';
      var mb = document.createElement('span'); mb.className = 'bmob'; mb.textContent = safeMobile(t.mobile);
      var st = document.createElement('span'); st.className = 'bst'; st.textContent = LABEL[t.status] || t.status || '';
      row.appendChild(n); row.appendChild(nm); row.appendChild(sv); row.appendChild(mb); row.appendChild(st);
      box.appendChild(row);
    });
    var noteEl = document.getElementById('board-note');
    if (noteEl) noteEl.textContent = note || '';
  }

  if (DEMO) {
    // Demo rows carry the same masked shape the server sends: first letter only
    // for the name, 98••••••09 for the mobile, full service name.
    render([
      { n: 1, name: 'G\u2022\u2022\u2022', mobile: '98\u2022\u2022\u2022\u2022\u2022\u202209', service: 'Voter ID सेवा', status: 'done' },
      { n: 2, name: 'M\u2022\u2022\u2022', mobile: '99\u2022\u2022\u2022\u2022\u2022\u202217', service: 'अन्य / Other', status: 'noshow' },
      { n: 3, name: 'A\u2022\u2022\u2022', mobile: '97\u2022\u2022\u2022\u2022\u2022\u202241', service: 'PAN — नया', status: 'progress' },
      { n: 4, name: 'S\u2022\u2022\u2022', mobile: '91\u2022\u2022\u2022\u2022\u2022\u202208', service: 'CM कमल योजना', status: 'paused' },
      { n: 5, name: 'R\u2022\u2022\u2022', mobile: '88\u2022\u2022\u2022\u2022\u2022\u202253', service: 'Xerox — one side', status: 'waiting' }
    ], 'डेमो पंक्तियाँ / demo rows (masked values, as the server sends them)');
    return;
  }

  function load() {
    fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ action: 'board' }), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (d) { render(d.tokens || [], d.updated ? ('अंतिम जाँच ' + d.updated) : ''); })
      .catch(function () { render([], 'कतार अभी नहीं दिख रही। दुकान पर पूछें।'); });
  }
  load();
  // Live-ish queue: refresh every 30s while the tab is visible (no polling in background).
  setInterval(function () { if (!document.hidden) load(); }, 30000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) load(); });
})();
