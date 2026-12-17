/* Token announcement for the shop PC. Opens once in the morning, stays open.
 * It polls the token register (public board endpoint) and speaks each event once:
 *   - a token marked Done  -> "टोकन नंबर N, <नाम>"
 *   - a token marked Cancelled -> "टोकन नंबर N कैंसिल"
 * Nothing is spoken twice: every event is remembered in localStorage, and the
 * first load only records what is already there, so a reload never repeats old
 * announcements. No paid TTS and no extra device: the browser speaks.
 */
(function () {
  'use strict';
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var SESSION = (location.hash.match(/t=([^&]+)/) || [])[1] || '';
  var POLL_MS = 5000;
  var DEMO = /(\?|&)demo=1/.test(location.search);
  var $ = function (id) { return document.getElementById(id); };

  var seen = {};
  var known = {};
  var primed = false;
  var queue = [];
  var speaking = false;
  var lastState = null;

  function loadSeen() {
    try { seen = JSON.parse(localStorage.getItem('announced') || '{}'); } catch (e) { seen = {}; }
  }
  function saveSeen() {
    try { localStorage.setItem('announced', JSON.stringify(seen)); } catch (e) {}
  }
  function dayKey() { return new Date().toISOString().slice(0, 10); }

  function log(line) {
    var ol = $('log');
    var li = document.createElement('li');
    li.textContent = line;
    ol.insertBefore(li, ol.firstChild);
    while (ol.children.length > 6) ol.removeChild(ol.lastChild);
  }

  function show(num, name, cancelled) {
    $('bigNum').textContent = num === null ? '—' : num;
    $('bigName').textContent = name || '\u00a0';
    document.body.classList.toggle('cancelled', !!cancelled);
  }

  function pickVoice() {
    if (!window.speechSynthesis) return null;
    var vs = window.speechSynthesis.getVoices() || [];
    var hi = vs.filter(function (v) { return /hi[-_]IN/i.test(v.lang) || /hindi/i.test(v.name); })[0];
    return hi || null;
  }

  function refreshVoiceLabel() {
    var hi = pickVoice();
    var el = $('voice');
    if (!window.speechSynthesis) {
      el.textContent = 'इस ब्राउज़र में आवाज़ नहीं है / This browser cannot speak';
      el.className = 'voice warn';
      return null;
    }
    if (hi) { el.textContent = 'आवाज़: ' + hi.name + ' (हिंदी)'; el.className = 'voice'; }
    else { el.textContent = 'हिंदी आवाज़ नहीं मिली - डिफ़ॉल्ट आवाज़ से बोलेगा / No Hindi voice, using the default voice'; el.className = 'voice warn'; }
    return hi;
  }

  function speak(text, num, name, cancelled) {
    queue.push({ text: text, num: num, name: name, cancelled: cancelled });
    pump();
  }

  function pump() {
    if (speaking || !queue.length) return;
    var job = queue.shift();
    speaking = true;
    show(job.num, job.name, job.cancelled);
    log(job.text);
    var done = function () { speaking = false; $('speaking').hidden = true; setTimeout(pump, 700); };
    if (!window.speechSynthesis) { done(); return; }
    try {
      var u = new SpeechSynthesisUtterance(job.text);
      var hi = pickVoice();
      if (hi) u.voice = hi;
      u.lang = hi ? hi.lang : 'hi-IN';
      u.rate = 0.95;
      u.onend = done;
      u.onerror = done;
      $('speaking').hidden = false;
      window.speechSynthesis.speak(u);
      setTimeout(function () { if (speaking) done(); }, 6000);   // never get stuck
    } catch (e) { done(); }
  }

  function firstName(full) {
    var p = String(full || '').trim().split(/\s+/).filter(function (x) { return x; });
    return p.length ? p[0] : '';
  }
  function initial(full) {
    var f = firstName(full);
    return f ? f.charAt(0) + '.' : '';
  }

  /* A customer cancelled their own token: the token page wrote that in the
     Events tab with the first name, so the shop hears "टोकन नंबर 4, अमित, रद्द".
     A counter cancel has no name and keeps the short wording. */
  function cancelWording(t) {
    return fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ action: 'events', token: SESSION, since: 0 }), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var hit = ((d && d.events) || []).filter(function (e) { return e.token === t.n && e.kind === 'cancelled' && e.name; }).pop();
        if (hit) return { text: 'टोकन नंबर ' + t.n + ', ' + hit.name + ', रद्द', name: hit.name };
        return { text: 'टोकन नंबर ' + t.n + ' कैंसिल', name: t.name };
      })
      .catch(function () { return { text: 'टोकन नंबर ' + t.n + ' कैंसिल', name: t.name }; });
  }

  function handle(data) {
    var tokens = ((data && data.entries) || []).map(function (e) {
      return { n: e.token, name: e.name, status: e.status || 'waiting', type: e.type || '' };
    });
    var first = !primed;
    tokens.forEach(function (t) {
      var k = dayKey() + ':' + t.n;
      // a token the counter issued while this page was open
      if (!first && !known[t.n] && t.type === 'staff' && !seen['i:' + k]) {
        seen['i:' + k] = 1;
        speak('टोकन नंबर ' + t.n + ', ' + initial(t.name), t.n, initial(t.name), false);
      }
      if (t.status === 'noshow' && !seen['n:' + k]) {
        seen['n:' + k] = 1;
        if (!first) speak('टोकन नंबर ' + t.n + ', नहीं आया', t.n, t.name, true);
        else log('(पहले से) टोकन ' + t.n + ' नहीं आया');
      }
      if (t.status === 'cancelled' && !seen['c:' + k]) {
        seen['c:' + k] = 1;
        if (!first) {
          cancelWording(t).then(function (w) { speak(w.text, t.n, w.name, true); });
        } else log('(पहले से) टोकन ' + t.n + ' कैंसिल');
      }
      if (t.status === 'done' && !seen['d:' + k]) {
        seen['d:' + k] = 1;
        var next = tokens.filter(function (x) { return x.status === 'waiting' && x.n > t.n; })
                         .sort(function (a, b) { return a.n - b.n; })[0];
        if (!first) {
          // the token that was just completed is announced first, then the next one waiting
          speak('टोकन नंबर ' + t.n + ' पूरा हो गया', t.n, initial(t.name), false);
          if (next) speak('टोकन नंबर ' + next.n + ', ' + initial(next.name), next.n, initial(next.name), false);
        } else log('(पहले से) टोकन ' + t.n + ' पूरा');
      }
    });
    tokens.forEach(function (t) { known[t.n] = 1; });
    if (first) {
      primed = true;
      saveSeen();
      var w = tokens.filter(function (x) { return x.status === 'waiting'; }).sort(function (a, b) { return a.n - b.n; })[0];
      if (w) show(w.n, w.name, false);
    }
    $('source').textContent = data && data.updated_ist ? ('अंतिम जाँच ' + data.updated_ist) : '';
  }

  /* The panel session can end (8-hour limit, a sleeping shop PC, or the page
     opened without the panel). Announcements must not go silent when that
     happens, so the page falls back to the public board: it has the token
     number, the short name and the status, and needs no login. Only the
     customer-cancel wording needs the session; in fallback it uses the short
     "टोकन N कैंसिल" line. */
  var publicMode = false;
  function banner(msg) { $('source').textContent = msg; }

  function publicPoll() {
    fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ action: 'board' }), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        var entries = (d.tokens || []).map(function (t) {
          return { token: t.n, name: t.name, status: t.status, type: 'staff' };
        });
        handle({ entries: entries, updated_ist: d.updated });
      })
      .catch(function () { banner('कनेक्ट नहीं हो रहा / not connected'); });
  }

  function poll() {
    if (publicMode) { publicPoll(); return; }
    if (!SESSION) {
      publicMode = true;
      banner('पैनल के बिना खुला है - फिर भी टोकन बोलेंगे / no panel login, announcements still work');
      publicPoll();
      return;
    }
    fetch(ENDPOINT, { method: 'POST', body: JSON.stringify({ action: 'listTokens', token: SESSION }), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (d && d.relogin) {
          publicMode = true;
          banner('लॉगिन खत्म - पैनल से दोबारा खोलें. टोकन फिर भी बोलेंगे / session ended, reopen from the panel');
          publicPoll();
          return;
        }
        handle(d);
      })
      .catch(function () { banner('कनेक्ट नहीं हो रहा / not connected'); });
  }

  function clock() {
    var d = new Date();
    $('clock').textContent = ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  $('test').onclick = function () { speak('टोकन नंबर 27, सीमा देवी', 27, 'सीमा देवी', false); };

  loadSeen();
  clock(); setInterval(clock, 20000);
  refreshVoiceLabel();
  if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = refreshVoiceLabel;

  if (DEMO) {
    $('source').textContent = 'डेमो / demo data';
    show(4, 'G. Verma', false);
    log('टोकन नंबर 4, G. Verma');
    log('टोकन नंबर 2 कैंसिल');
    log('टोकन नंबर 1, Gudiya');
    primed = true;
  } else {
    poll();
    setInterval(poll, POLL_MS);
  }
})();
