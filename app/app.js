/* Prayagi Store & Services — app shell (/app/).
 *
 * Owner's rule (23 Dec 2026): the app cannot be used without login. Every role
 * signs in with Google; the role and the section come from the staff record on
 * the server, never from a button the user presses in the app.
 *
 * The server decides everything that matters (role, geo-fence, what may be
 * posted). This file only renders. No key, no secret, no full customer data.
 */
(function () {
  'use strict';

  var BACKEND = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var CLIENT_ID = '101636656822-2a845qpmofd1jcu01n2sjgt3rdeni5g0.apps.googleusercontent.com';
  var TOKEN_PAGE = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec?src=website';
  var SHOP = { lat: 25.416653, lng: 81.878146 };
  var MAX_KM = 50;
  var KEY = 'papp';                 // sessionStorage: closing the app logs out
  var LANGKEY = 'plang';            // language choice: kept on the device

  var $ = function (id) { return document.getElementById(id); };
  var view = $('view'), tabs = $('tabs');
  var session = null;
  var services = [];                // from the server (same list as the token page)
  var tab = 'home';
  var feed = { items: null, filter: 'all', error: '' };

  /* ---------- small helpers ---------- */

  function esc(v) {
    return String(v === undefined || v === null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function el(tag, text, cls) {
    var e = document.createElement(tag);
    if (text !== undefined) e.textContent = text;
    if (cls) e.className = cls;
    return e;
  }
  function clear(node) { while (node.firstChild) node.removeChild(node.firstChild); }
  function busy(btn, label) {
    var old = btn.textContent, was = btn.disabled;
    btn.disabled = true; btn.textContent = label || '…';
    return function () { btn.disabled = was; btn.textContent = old; };
  }
  function api(action, payload) {
    var body = { action: action };
    for (var k in (payload || {})) body[k] = payload[k];
    if (session && session.token) body.token = session.token;
    return fetch(BACKEND, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'इंटरनेट नहीं मिला। दोबारा कोशिश करें।' }; })
      .then(function (r) {
        // data paints happen inside the caller's handlers; translate after them
        setTimeout(function () { if (window.PI18N) window.PI18N.apply(view); }, 0);
        return r;
      });
  }
  function saveSession(s) {
    session = s;
    try { sessionStorage.setItem(KEY, JSON.stringify(s)); } catch (e) {}
  }
  function dropSession() {
    session = null;
    try { sessionStorage.removeItem(KEY); } catch (e) {}
  }
  function loadSession() {
    try { session = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { session = null; }
    return session;
  }
  function can(staffSection) {
    if (!session) return false;
    if (session.role === 'admin') return true;
    return !!(session.sections && session.sections.indexOf(staffSection) !== -1);
  }

  /* ---------- shop open / closed (same rule as the website) ---------- */

  function shopState() {
    var now = new Date();
    var ist = new Date(now.getTime() + (330 + now.getTimezoneOffset()) * 60000);
    var day = ist.getDay(), m = ist.getHours() * 60 + ist.getMinutes();
    if (day === 0) return { open: false, text: 'रविवार बंद' };
    if ((m >= 570 && m < 840) || (m >= 990 && m < 1200)) return { open: true, text: 'अभी खुला' };
    return { open: false, text: 'अभी बंद' };
  }
  function paintState() {
    var s = shopState(), node = $('shop-state');
    node.textContent = s.text;
    node.className = 'state' + (s.open ? '' : ' closed');
    node.hidden = false;
  }

  /* ---------- language screen (comes before login) ---------- */

  function storedLang() {
    try { return localStorage.getItem(LANGKEY) || ''; } catch (e) { return ''; }
  }
  function saveLang(code) {
    try { localStorage.setItem(LANGKEY, code); } catch (e) {}
    if (window.PI18N) window.PI18N.set(code);
  }

  function renderLang(first) {
    tabs.hidden = true;
    clear(view);
    var picked = '';
    var box = el('div', undefined, 'gate');
    box.innerHTML =
      '<h1>अपनी भाषा चुनें</h1><p class="lead">Choose your preferred language</p>' +
      '<div class="lang-list" id="lang_list" role="radiogroup" aria-label="भाषा"></div>' +
      '<button class="btn" id="lang_go" disabled>आगे बढ़ें</button>' +
      '<p class="small" id="lang_hint">पहले भाषा चुनें।</p>';
    view.appendChild(box);
    var list = $('lang_list'), goBtn = $('lang_go');
    window.PI18N.langs.forEach(function (l) {
      var b = el('button', undefined, 'lang-btn');
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<b>' + esc(l.label) + '</b><span>' + esc(l.sub) + '</span><span class="check" aria-hidden="true">✓</span>';
      b.onclick = function () {
        picked = l.code;
        Array.prototype.forEach.call(list.children, function (c) { c.setAttribute('aria-pressed', 'false'); });
        b.setAttribute('aria-pressed', 'true');
        goBtn.disabled = false;
        $('lang_hint').textContent = '';
      };
      list.appendChild(b);
    });
    goBtn.onclick = function () { if (picked) chooseLang(picked, first); };
    window.PI18N.apply(view);
  }

  function chooseLang(code, first) {
    saveLang(code);
    if (session) api('appSetLang', { lang: code });
    if (!first && session) { go('account'); return; }
    if (session) { go('home'); return; }
    renderGate();
  }

  /* ---------- login gate ---------- */

  function renderGate(msg) {
    tabs.hidden = true;
    clear(view);
    var box = el('div', undefined, 'gate');
    box.innerHTML =
      '<h1>लॉगिन ज़रूरी है</h1>' +
      '<p class="lead">बिना लॉगिन ऐप नहीं खुलता। सब लोग Google से लॉगिन करते हैं — ग्राहक, स्टाफ, एडमिन। ' +
      'आपका section आपके रिकॉर्ड से तय होता है।</p>' +
      '<div class="card"><div id="gbtn" class="gbtn"></div>' +
      '<p class="small">Google से नाम, ईमेल और फोटो अपने आप आ जाते हैं। मोबाइल नंबर Google नहीं देता — ' +
      'वह पहली बार में एक बार डालना होता है।</p></div>' +
      '<p class="small" id="gmsg" role="status"></p>' +
      '<div class="card"><h2>स्टाफ हैं?</h2><p class="small">स्टाफ और एडमिन भी इसी Google लॉगिन से आते हैं; ' +
      'अनुमति आपके स्टाफ रिकॉर्ड से मिलती है। स्टाफ पैनल: <a href="../staff/">../staff/</a></p></div>';
    view.appendChild(box);
    if (msg) $('gmsg').textContent = msg;
    if (window.PI18N) window.PI18N.apply(view);
    startGoogle();
  }

  function startGoogle() {
    var box = $('gbtn');
    if (!box) return;
    if (!window.google || !window.google.accounts || !window.google.accounts.id) {
      box.innerHTML = '<p class="small">Google लॉगिन लोड नहीं हुआ। इंटरनेट जाँचें, फिर पेज दोबारा खोलें।</p>';
      return;
    }
    window.google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false });
    window.google.accounts.id.renderButton(box, { theme: 'outline', size: 'large', text: 'signin_with', locale: 'hi' });
  }

  function onCredential(resp) {
    var msg = $('gmsg');
    if (msg) msg.textContent = 'लॉगिन हो रहा है…';
    api('appLogin', { idtoken: resp.credential }).then(function (r) {
      if (!r || !r.ok) {
        var why = (r && r.error) || '';
        if (!why || why === 'unknown action') why = 'ऐप का सर्वर अभी तैयार नहीं है। दुकान से बताएँ।';
        if (msg) msg.textContent = why;
        return;
      }
      if (r.needOnboarding) { renderOnboarding(r); return; }
      saveSession({ token: r.token, role: r.role, name: r.name, email: r.email, picture: r.picture, mobile: r.mobile || '', sections: r.sections || [], dept: r.dept || '' });
      if (!storedLang() && r.lang && window.PI18N) saveLang(r.lang);
      api('appSetLang', { lang: storedLang() || 'hi' });
      go('home');
    });
  }

  function renderOnboarding(r) {
    tabs.hidden = true;
    clear(view);
    var box = el('div', undefined, 'gate');
    box.innerHTML =
      '<h1>पहली बार — Onboarding</h1>' +
      '<p class="lead">नाम, ईमेल और फोटो Google से आ गए। अब सिर्फ़ मोबाइल नंबर।</p>' +
      '<div class="card"><div class="row"><div class="avatar">' + (r.picture ? '<img src="' + esc(r.picture) + '" alt="">' : esc((r.name || '?').slice(0, 1))) + '</div>' +
      '<div class="grow"><b>' + esc(r.name || '') + '</b><br><span class="small">' + esc(r.email || '') + '</span></div>' +
      '<span class="chip ok">Google</span></div>' +
      '<div class="autofill">✓ नाम, ईमेल, फोटो Google से</div></div>' +
      '<div class="card"><div class="field"><label for="ob_mobile">मोबाइल नंबर (एक बार)</label>' +
      '<input id="ob_mobile" inputmode="numeric" maxlength="10" autocomplete="tel-national" placeholder="10 अंक"></div>' +
      '<button class="btn" id="ob_go">खाता पूरा करें</button>' +
      '<p class="small">यही नंबर दुकान के रिकॉर्ड से जुड़ेगा। दुकान पर पहली बार आने पर स्टाफ इसे जाँच लेगा।</p></div>' +
      '<p class="small" id="ob_msg" role="status"></p>';
    view.appendChild(box);
    if (window.PI18N) window.PI18N.apply(view);
    $('ob_go').onclick = function () {
      var m = String($('ob_mobile').value || '').replace(/\D/g, '');
      if (m.length !== 10) { $('ob_msg').textContent = '10 अंकों का मोबाइल नंबर डालें।'; return; }
      var done = busy(this, 'रुकें…');
      api('appOnboard', { onboard: r.onboard, mobile: m }).then(function (x) {
        done();
        if (!x || !x.ok) { $('ob_msg').textContent = (x && x.error) || 'खाता नहीं बना।'; return; }
        saveSession({ token: x.token, role: x.role, name: x.name, email: x.email, picture: x.picture, mobile: x.mobile, sections: x.sections || [], dept: x.dept || '' });
        go('home');
      });
    };
  }

  /* ---------- router ---------- */

  function go(name) {
    tab = name;
    if (!session) { renderGate(); return; }
    Array.prototype.forEach.call(tabs.querySelectorAll('button'), function (b) {
      if (b.getAttribute('data-tab') === name) b.setAttribute('aria-current', 'page');
      else b.removeAttribute('aria-current');
    });
    tabs.hidden = false;
    clear(view);
    if (name === 'updates') renderUpdates();
    else if (name === 'token') renderToken();
    else if (name === 'account') renderAccount();
    else if (name === 'staff') renderStaff();
    else if (name === 'forms') renderForms();
    else renderHome();
    if (window.PI18N) window.PI18N.apply(view);
  }

  /* ---------- home ---------- */

  function renderHome() {
    var s = shopState();
    var first = String(session.name || '').trim().split(' ')[0];
    view.innerHTML =
      '<p class="greet">' + esc(window.PI18N.t('नमस्कार')) + (first ? ', ' + esc(first) : '') + '!</p>' +
      '<div class="hero"><h1>आज का टोकन</h1>' +
      '<p>घर से टोकन लें, काउंटर पर नंबर बताएँ। भुगतान दुकान पर।</p>' +
      '<button class="btn orange" id="h_token">टोकन लें / Book token</button></div>' +
      '<div id="h_mytoken"></div>' +
      '<div class="section"><h2>लोकप्रिय सेवाएँ और शुल्क</h2><div class="svc-grid" id="h_services"><p class="small">लोड हो रहा है…</p></div></div>' +
      '<div class="card section"><h2>दुकान का समय</h2>' +
      '<div class="kv"><b>सोम – शनि</b><span>9:30 – 2:00, 4:30 – 8:00</span></div>' +
      '<div class="kv"><b>रविवार</b><span>बंद</span></div>' +
      '<p class="small">नैनी, प्रयागराज · WhatsApp 9235939809 · ' + (s.open ? 'अभी खुला' : esc(s.text)) + '</p></div>' +
      '<div class="section"><h2>अपडेट</h2><div id="h_updates"><p class="small">लोड हो रहा है…</p></div></div>' +
      '<div class="footlinks"><a href="https://wa.me/919235939809" target="_blank" rel="noopener">संपर्क</a>' +
      '<a href="../privacy.html">प्राइवेसी</a><a href="../terms.html">शर्तें</a>' +
      '<a href="../#faq">मदद</a></div>';
    $('h_token').onclick = function () { go('token'); };
    if (session.role === 'staff' || session.role === 'admin') {
      var tile = document.createElement('button');
      tile.type = 'button'; tile.className = 'btn ghost mt-2';
      tile.textContent = 'स्टाफ पैनल';
      tile.onclick = function () { go('staff'); };
      view.insertBefore(tile, $('h_services').closest('.section'));
    }
    loadServices().then(paintServices);
    paintMyToken();
    loadUpdates().then(paintHomeUpdates);
  }

  function paintServices() {
    var box = $('h_services');
    if (!box) return;
    clear(box);
    if (!services.length) {
      box.innerHTML = '<p class="small">सेवा सूची अभी नहीं आई। दुकान पर पूछें या वेबसाइट देखें।</p>';
      return;
    }
    /* Voter id: naya server id `voter-form6` hai (PR #218). Purana `voter-new`
       tab tak rakha hai jab tak token Apps Script deploy na ho jaye - warna
       deploy se pehle app ke home se Voter card gayab ho jata. */
    var pick = ['pan-new', 'voter-form6', 'voter-new', 'passport-normal', 'irctc-sl'];
    var ICONS = {
      'pan-new': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6M7 14h4"/>',
      'voter-form6': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 12l2.5 2.5L16 9"/>',
      'voter-new': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 12l2.5 2.5L16 9"/>',
      'passport-normal': '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="11" r="3"/><path d="M8 18h8"/>',
      'irctc-sl': '<rect x="6" y="3" width="12" height="13" rx="2"/><path d="M6 10h12M9 20l1.5-4M15 20l-1.5-4"/>'
    };
    var rows = services.filter(function (x) { return pick.indexOf(x.id) !== -1; });
    rows.forEach(function (x) {
      var b = el('button', undefined, 'svc-card');
      b.type = 'button';
      b.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
        (ICONS[x.id] || '<circle cx="12" cy="12" r="8"/>') + '</svg><b>' + esc(x.name) + '</b><span class="price">' + esc(x.amount) + '</span>';
      b.onclick = function () { go('token'); };
      box.appendChild(b);
    });
  }

  function paintMyToken() {
    var box = $('h_mytoken');
    if (!box) return;
    api('appMe').then(function (r) {
      if (!box || !r || !r.ok) return;
      var t = (r.tokens || []).filter(function (x) { return x.today; })[0];
      if (!t) {
        box.innerHTML = '<div class="card"><h2>मेरा आज का टोकन</h2><p class="small">आज कोई टोकन नहीं — ऊपर से ले सकते हैं।</p></div>';
      } else {
        box.innerHTML = '<div class="card"><h2>मेरा आज का टोकन</h2><div class="row row-last">' +
          '<span class="big">' + esc(t.token) + '</span>' +
          '<div class="grow small ml-2">' + esc(t.service || '') + '<br>स्थिति: ' + esc(t.status || '—') + '</div>' +
          '<span class="chip">आज</span></div></div>';
      }
      if (window.PI18N) window.PI18N.apply(box);
    });
  }

  function loadUpdates() {
    if (feed.items !== null) return Promise.resolve(feed.items);
    return api('appUpdates').then(function (r) {
      feed.items = (r && r.ok && r.items) ? r.items : [];
      feed.error = (r && r.ok) ? '' : ((r && r.error) || '');
      return feed.items;
    });
  }

  function paintHomeUpdates(items) {
    var box = $('h_updates');
    if (!box) return;
    clear(box);
    if (!items || !items.length) {
      box.innerHTML = '<div class="note">अभी कोई नई verified सूचना नहीं है। नई जानकारी दुकान से जाँच कर यहीं दिखेगी।</div>';
      return;
    }
    items.slice(0, 2).forEach(function (i) { box.appendChild(updateCard(i)); });
    var more = el('button', 'सारे अपडेट देखें', 'btn ghost');
    more.type = 'button';
    more.onclick = function () { go('updates'); };
    box.appendChild(more);
  }

  function loadServices() {
    if (services.length) return Promise.resolve(services);
    return api('appServices').then(function (r) {
      services = (r && r.ok && r.services) ? r.services : [];
      return services;
    });
  }

  function paintRates() {
    var box = $('h_rates');
    if (!box) return;
    if (!services.length) {
      box.innerHTML = '<p class="small">सेवा सूची अभी नहीं आई। दुकान पर पूछें या वेबसाइट देखें।</p>';
      return;
    }
    /* Voter id: naya server id `voter-form6` hai (PR #218). Purana `voter-new`
       tab tak rakha hai jab tak token Apps Script deploy na ho jaye - warna
       deploy se pehle app ke home se Voter card gayab ho jata. */
    var pick = ['pan-new', 'voter-form6', 'voter-new', 'passport-normal', 'irctc-sl'];
    var ICONS = {
      'pan-new': '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 10h6M7 14h4"/>',
      'voter-form6': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 12l2.5 2.5L16 9"/>',
      'voter-new': '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 12l2.5 2.5L16 9"/>',
      'passport-normal': '<rect x="5" y="3" width="14" height="18" rx="2"/><circle cx="12" cy="11" r="3"/><path d="M8 18h8"/>',
      'irctc-sl': '<rect x="6" y="3" width="12" height="13" rx="2"/><path d="M6 10h12M9 20l1.5-4M15 20l-1.5-4"/>'
    };
    var rows = services.filter(function (x) { return pick.indexOf(x.id) !== -1; });
    clear(box);
    rows.forEach(function (x) {
      var r = el('div', undefined, 'row');
      r.appendChild(el('span', x.name, 'grow'));
      r.appendChild(el('span', x.amount, 'rate'));
      box.appendChild(r);
    });
    var more = el('p', 'पूरी सूची टोकन स्क्रीन में।', 'small');
    box.appendChild(more);
  }

  /* ---------- updates feed ---------- */

  var TAGS = { all: 'सब', form: 'नया फॉर्म', notice: 'सूचना', job: 'नौकरी', result: 'रिज़ल्ट' };

  function renderUpdates() {
    view.innerHTML =
      '<h1>अपडेट</h1>' +
      '<p class="lead">नए फॉर्म, सूचना, नौकरी, रिज़ल्ट — तस्वीर के साथ एक ही जगह।</p>' +
      '<div class="filters" id="f_filters"></div>' +
      '<div id="f_list"><p class="small">लोड हो रहा है…</p></div>';
    var f = $('f_filters');
    Object.keys(TAGS).forEach(function (k) {
      var b = el('button', TAGS[k]);
      b.setAttribute('aria-pressed', feed.filter === k ? 'true' : 'false');
      b.onclick = function () { feed.filter = k; renderUpdates(); };
      f.appendChild(b);
    });
    if (feed.items === null) {
      api('appUpdates').then(function (r) {
        feed.items = (r && r.ok && r.items) ? r.items : [];
        feed.error = (r && r.ok) ? '' : ((r && r.error) || 'अपडेट नहीं आए।');
        paintFeed();
      });
    } else {
      paintFeed();
    }
  }

  function paintFeed() {
    var box = $('f_list');
    if (!box) return;
    clear(box);
    if (feed.error) {
      var n = el('div', undefined, 'note bad');
      n.textContent = feed.error;
      box.appendChild(n);
      return;
    }
    var items = feed.items.filter(function (i) { return feed.filter === 'all' || i.tag === feed.filter; });
    if (!items.length) {
      var e = el('div', undefined, 'note');
      e.textContent = 'अभी कोई नई verified सूचना नहीं है। नई जानकारी दुकान से जाँच कर यहीं दिखेगी।';
      box.appendChild(e);
      return;
    }
    items.forEach(function (i) { box.appendChild(updateCard(i)); });
  }

  function updateCard(i) {
    var c = el('div', undefined, 'card');
    var html = '';
    if (i.image) html += '<img class="thumb" src="' + esc(i.image) + '" alt="' + esc(i.title || '') + '" loading="lazy">';
    html += '<span class="chip tag-' + esc(i.tag || 'notice') + '">' + esc(TAGS[i.tag] || 'सूचना') + '</span>';
    html += '<h2 class="card-title">' + esc(i.title || '') + '</h2>';
    if (i.body) html += '<p class="small">' + esc(i.body) + '</p>';
    var bits = [];
    if (i.checked) bits.push('जाँचा: ' + esc(i.checked));
    if (i.source) bits.push('स्रोत: ' + esc(i.source));
    if (bits.length) html += '<p class="small">' + bits.join(' · ') + '</p>';
    if (i.form) html += '<p><a class="file-link" href="' + esc(i.form) + '" target="_blank" rel="noopener">फॉर्म खोलें (PDF)</a></p>';
    c.innerHTML = html;
    return c;
  }

  /* ---------- blank forms (the same 8 PDFs the website serves) ---------- */

  var FORMS = [
    { name: 'PAN — नया (Form 93)', file: 'pan-form-93.pdf', note: 'भारतीय नागरिक (व्यक्ति) · 5 पेज · अंग्रेज़ी', src: 'Protean / आयकर विभाग' },
    { name: 'PAN — correction (CR-01)', file: 'pan-form-cr01.pdf', note: 'नाम/पता सुधार · 4 पेज · अंग्रेज़ी', src: 'Protean / आयकर विभाग' },
    { name: 'Voter ID — Form 6 (हिंदी)', file: 'voter-form-6-hindi.pdf', note: 'नया वोटर जोड़ने के लिए', src: 'voters.eci.gov.in' },
    { name: 'Voter ID — Form 6 (English)', file: 'voter-form-6-english.pdf', note: 'नया वोटर जोड़ने के लिए', src: 'voters.eci.gov.in' },
    { name: 'Voter ID — Form 7 (हिंदी)', file: 'voter-form-7-hindi.pdf', note: 'नाम हटाने/आपत्ति के लिए', src: 'voters.eci.gov.in' },
    { name: 'Voter ID — Form 7 (English)', file: 'voter-form-7-english.pdf', note: 'नाम हटाने/आपत्ति के लिए', src: 'voters.eci.gov.in' },
    { name: 'Voter ID — Form 8 (हिंदी)', file: 'voter-form-8-hindi.pdf', note: 'पता बदलना/सुधार/नई कार्ड', src: 'voters.eci.gov.in' },
    { name: 'Voter ID — Form 8 (English)', file: 'voter-form-8-english.pdf', note: 'पता बदलना/सुधार/नई कार्ड', src: 'voters.eci.gov.in' }
  ];

  function renderForms() {
    view.innerHTML =
      '<h1>खाली सरकारी फॉर्म</h1>' +
      '<p class="lead">सारे फॉर्म खाली हैं — डाउनलोड करके अपने पास रखें। भरने का काम दुकान पर स्टाफ करता है। ' +
      'हर फॉर्म official स्रोत से लिया गया, जाँचा: 22 दिसंबर 2026।</p>' +
      '<div id="f_cards"></div>' +
      '<p class="small">ऐप कोई सरकारी फॉर्म जमा नहीं करता और न ही कोई फीस ऑनलाइन लेता है।</p>';
    var box = $('f_cards');
    FORMS.forEach(function (f) {
      var c = el('div', undefined, 'card');
      c.innerHTML = '<h2>' + esc(f.name) + '</h2>' +
        '<p class="small">' + esc(f.note) + ' · स्रोत: ' + esc(f.src) + '</p>' +
        '<a class="btn ghost" href="../forms/' + esc(f.file) + '" target="_blank" rel="noopener" download>PDF डाउनलोड</a>';
      box.appendChild(c);
    });
  }

  /* ---------- token booking ---------- */

  function renderToken() {
    view.innerHTML =
      '<h1>टोकन बुक करें</h1>' +
      '<p class="lead">नाम और ईमेल Google से भरे हैं। सेवा चुनें, बाकी अपने आप।</p>' +
      '<div class="card">' +
      '<div class="field filled"><label>नाम</label><div class="val">' + esc(session.name || '') + '</div><span class="autofill">✓ Google से</span></div>' +
      '<div class="field filled"><label>ईमेल</label><div class="val">' + esc(session.email || '') + '</div><span class="autofill">✓ Google से</span></div>' +
      '<div class="field filled"><label>मोबाइल</label><div class="val">' + esc(maskMobile(session.mobile)) + '</div><span class="autofill">✓ खाते से जुड़ा</span></div>' +
      '<div class="field"><label for="t_service">सेवा</label><select id="t_service"><option value="">सेवा चुनें</option></select>' +
      '<p class="small" id="t_amount" hidden></p></div>' +
      '</div>' +
      '<div class="card"><h2>बुकिंग क्षेत्र</h2>' +
      '<p class="small" id="t_geo">स्थान जाँचा नहीं गया।</p>' +
      '<button class="btn ghost" id="t_check">मेरा स्थान जाँचें</button>' +
      '<div class="field mt-2"><label for="t_pin">पिनकोड</label>' +
      '<input id="t_pin" inputmode="numeric" maxlength="6" placeholder="6 अंक"></div>' +
      '<div class="note">बुकिंग सिर्फ़ प्रयागराज क्षेत्र से। स्थान की जाँच सर्वर पर होती है — ऐप में दिखने वाली बात मानी नहीं जाती।</div></div>' +
      '<button class="btn" id="t_book">टोकन पक्का करें</button>' +
      '<p class="small" id="t_msg" role="status"></p>' +
      '<p class="small">ऐप में कोई ऑनलाइन भुगतान नहीं — पैसा दुकान पर दिया जाता है। ' +
      'पुराना टोकन पेज: <a class="file-link" href="' + TOKEN_PAGE + '" target="_blank" rel="noopener">यहाँ खोलें</a></p>';

    var sel = $('t_service');
    loadServices().then(function (list) {
      list.forEach(function (x) {
        var o = document.createElement('option');
        o.value = x.id; o.textContent = x.name + ' · ' + x.amount;
        sel.appendChild(o);
      });
    });
    sel.onchange = function () {
      var x = services.filter(function (s) { return s.id === sel.value; })[0];
      var amt = $('t_amount');
      if (x) { amt.hidden = false; amt.textContent = 'शुल्क: ' + x.amount + ' (दुकान पर)'; } else { amt.hidden = true; }
    };

    var coords = null;
    $('t_check').onclick = function () {
      var btn = this, done = busy(btn, 'जाँच हो रही है…');
      var geo = $('t_geo');
      if (!navigator.geolocation) { done(); geo.textContent = 'इस डिवाइस पर लोकेशन नहीं मिलती।'; return; }
      navigator.geolocation.getCurrentPosition(function (pos) {
        done();
        coords = { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy };
        var km = distanceKm(coords.lat, coords.lng, SHOP.lat, SHOP.lng);
        geo.textContent = 'दुकान से लगभग ' + km.toFixed(1) + ' किमी' + (km <= MAX_KM ? ' — प्रयागराज क्षेत्र में।' : ' — यह प्रयागराज से बाहर लगता है।');
      }, function () {
        done();
        geo.textContent = 'लोकेशन की अनुमति नहीं मिली। बिना जाँच के बुकिंग बन सकती है, पर दुकान जाँच करेगी।';
      }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
    };

    $('t_book').onclick = function () {
      var msg = $('t_msg'), pin = String($('t_pin').value || '').replace(/\D/g, '');
      if (!sel.value) { msg.textContent = 'पहले सेवा चुनें।'; return; }
      if (pin.length !== 6) { msg.textContent = '6 अंकों का पिनकोड डालें।'; return; }
      var done = busy(this, 'टोकन बन रहा है…');
      api('appBookToken', { serviceId: sel.value, pincode: pin, lat: coords ? coords.lat : '', lng: coords ? coords.lng : '' })
        .then(function (r) {
          done();
          if (!r || !r.ok) { msg.textContent = (r && r.error) || 'टोकन नहीं बना।'; return; }
          paintTokenDone(r);
        });
    };
  }

  /* Owner order 28 Dec 2026: 16:00 IST se pehle token number app par bhi nahi
     dikhana. Number system me kram se surakshit rehta hai. */
  var HOLD_UNTIL_MS = Date.parse('2026-12-28T16:00:00+05:30');
  function holdNow() {
    return Number.isFinite(HOLD_UNTIL_MS) && Date.now() < HOLD_UNTIL_MS;
  }

  function paintTokenDone(r) {
    clear(view);
    var hold = holdNow();
    var box = el('div');
    box.innerHTML =
      '<div class="hero hero-ok">' +
      '<p class="hero-eyebrow">' + (hold ? 'आपका नंबर ले लिया गया है' : 'टोकन पक्का हो गया') + '</p>' +
      '<div class="token-no">' + (hold ? '4:00 बजे' : esc(r.token)) + '</div>' +
      '<p class="hero-sub">' + esc(r.dayLabel || 'आज') + ' · ' + esc(r.serviceName || '') + '</p></div>' +
      '<div class="card"><div class="kv"><b>नाम</b><span>' + esc(r.name || session.name) + '</span></div>' +
      '<div class="kv"><b>मोबाइल</b><span>' + esc(maskMobile(r.mobile || session.mobile)) + '</span></div>' +
      '<div class="kv"><b>शुल्क</b><span>' + esc(r.amount || '') + ' — दुकान पर देना है</span></div>' +
      '<div class="kv"><b>काउंटर</b><span>नैनी, प्रयागराज</span></div></div>' +
      (r.locationChecked ? '' : '<div class="note warn">स्थान की जाँच नहीं हुई — दुकान काउंटर पर पुष्टि करेगी।</div>') +
      (hold
        ? '<div class="note">4:00 बजे आपका टोकन नंबर अपने आप बन जाएगा। आपका नंबर क्रम में सुरक्षित है — दुबारा फॉर्म भरने की ज़रूरत नहीं।</div>'
        : '<div class="note">यही नंबर काउंटर पर बताएँ। कागज़ या परची की ज़रूरत नहीं।</div>') +
      '<button class="btn ghost mt-2" id="done_home">होम पर जाएँ</button>';
    view.appendChild(box);
    $('done_home').onclick = function () { go('home'); };
  }

  function maskMobile(m) {
    var s = String(m || '').replace(/\D/g, '');
    if (s.length !== 10) return '—';
    return s.slice(0, 2) + '••••••' + s.slice(8);
  }
  function distanceKm(a, b, c, d) {
    var R = 6371, toR = Math.PI / 180;
    var dLat = (c - a) * toR, dLon = (d - b) * toR;
    var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a * toR) * Math.cos(c * toR) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
  }

  /* ---------- account ---------- */

  function renderAccount() {
    view.innerHTML =
      '<div class="row row-flush">' +
      '<div class="avatar">' + (session.picture ? '<img src="' + esc(session.picture) + '" alt="">' : esc((session.name || '?').slice(0, 1))) + '</div>' +
      '<div class="grow"><b>' + esc(session.name || '') + '</b><br><span class="small">' + esc(session.email || '') + ' · ' + esc(maskMobile(session.mobile)) + '</span></div>' +
      '<span class="chip ok">' + esc(session.role === 'customer' ? 'Google' : session.role) + '</span></div>' +
      '<div id="me_box"><p class="small">लोड हो रहा है…</p></div>' +
      '<button class="btn ghost mt-2" id="lang_change">भाषा बदलें / Change language</button>' +
      '<button class="btn ghost mt-2" id="install" hidden>ऐप इंस्टॉल करें</button>' +
      '<button class="btn ghost mt-2" id="logout">लॉग आउट</button>';
    $('lang_change').onclick = function () { renderLang(false); };
    // The install button appears only when the browser offers it, and only here:
    // never a popup on the first open (owner's brief).
    var ib = $('install');
    if (ib && window.__prayagiInstall) {
      ib.hidden = false;
      ib.onclick = function () {
        var ev = window.__prayagiInstall;
        window.__prayagiInstall = null;
        ev.prompt();
        ib.hidden = true;
      };
    }
    $('logout').onclick = function () { dropSession(); renderGate('लॉग आउट हो गया।'); };
    api('appMe').then(function (r) {
      var box = $('me_box');
      if (!box) return;
      if (!r || !r.ok) {
        box.innerHTML = '<div class="note bad">' + esc((r && r.error) || 'खाता नहीं खुला।') + '</div>';
        return;
      }
      clear(box);
      var today = (r.tokens || []).filter(function (t) { return t.today; })[0];
      if (today) {
        var c1 = el('div', undefined, 'card');
        c1.innerHTML = '<h2>मेरा आज का टोकन</h2><div class="row row-last">' +
          '<span class="big">' + esc(today.token) + '</span>' +
          '<div class="grow small ml-2">' + esc(today.service || '') + '<br>स्थिति: ' + esc(today.status || '') + '</div>' +
          '<span class="chip">आज</span></div>';
        box.appendChild(c1);
      }
      var c2 = el('div', undefined, 'card');
      var rows = (r.tokens || []).filter(function (t) { return !t.today; }).slice(0, 12);
      var h = '<h2>मेरे पिछले टोकन</h2>';
      if (!rows.length) h += '<p class="small">अभी कोई पुराना टोकन नहीं।</p>';
      else rows.forEach(function (t) {
        h += '<div class="row"><span class="grow">' + esc(t.service || '') + '<br><span class="small">' + esc(t.day || '') + '</span></span>' +
             '<span class="rate">' + esc(t.amount || '') + '</span><span class="chip">' + esc(t.status || '') + '</span></div>';
      });
      h += '<p class="small">यह जानकारी सिर्फ़ आपको दिखती है। दुकान के रिकॉर्ड से आती है, अनुमान से नहीं।</p>';
      c2.innerHTML = h;
      box.appendChild(c2);
    });
  }

  /* ---------- staff section (only for a staff/admin role from the server) ---------- */

  function renderStaff() {
    var isStaff = session.role === 'admin' || session.role === 'staff';
    if (!isStaff) { renderHome(); return; }
    view.innerHTML =
      '<h1>स्टाफ</h1>' +
      '<p class="lead">' + esc(session.role === 'admin' ? 'एडमिन' : 'स्टाफ') + (session.dept ? ' · ' + esc(session.dept) : '') + ' · Google से लॉगिन</p>' +
      '<div class="card"><h2>काउंटर पैनल</h2>' +
      '<p class="small">टोकन कतार, अपॉइंटमेंट, स्टाफ और ग्राहक — पूरा पैनल यहीं खुलता है।</p>' +
      '<a class="btn ghost" href="../staff/">स्टाफ पैनल खोलें</a></div>' +
      (can('announce') ? postUpdateCard() : '') +
      '<p class="small">आपका section आपके स्टाफ रिकॉर्ड से तय होता है। बदलवाना हो तो एडमिन से कहें।</p>';
    var go2 = $('p_go');
    if (go2) go2.onclick = postUpdate;
  }

  function postUpdateCard() {
    return '<div class="card"><h2>अपडेट पोस्ट करें</h2>' +
      '<div class="field"><label for="p_img">तस्वीर</label><input id="p_img" type="file" accept="image/*"></div>' +
      '<div class="field"><label for="p_title">शीर्षक</label><input id="p_title" maxlength="120" placeholder="जैसे: नया फॉर्म आया"></div>' +
      '<div class="field"><label for="p_tag">किस बारे में</label><select id="p_tag">' +
      '<option value="form">नया फॉर्म</option><option value="notice">सूचना</option>' +
      '<option value="job">नौकरी</option><option value="result">रिज़ल्ट</option></select></div>' +
      '<div class="field"><label for="p_body">पूरी जानकारी</label><textarea id="p_body" rows="3" maxlength="800"></textarea></div>' +
      '<div class="field"><label for="p_src">स्रोत</label><input id="p_src" maxlength="120" placeholder="जैसे: pmkisan.gov.in"></div>' +
      '<div class="field"><label for="p_checked">जाँच की तारीख</label><input id="p_checked" maxlength="20" placeholder="23 दिसंबर 2026"></div>' +
      '<button class="btn" id="p_go">पोस्ट करें</button>' +
      '<p class="small" id="p_msg" role="status"></p>' +
      '<div class="note warn">बिना स्रोत और जाँच की तारीख के पोस्ट न करें — ऐप में वही दिखेगा जो आप लिखेंगे।</div></div>';
  }

  async function postUpdate() {
    var msg = $('p_msg'), title = String($('p_title').value || '').trim();
    var src = String($('p_src').value || '').trim(), checked = String($('p_checked').value || '').trim();
    if (title.length < 4) { msg.textContent = 'शीर्षक लिखें।'; return; }
    if (!src || !checked) { msg.textContent = 'स्रोत और जाँच की तारीख ज़रूरी है।'; return; }
    var file = ($('p_img').files || [])[0];
    /* Upload guard: the real type is read from the bytes, not the name. */
    if (file && !(await UploadGuard.checkFile(file, { allow: ['image'] }, function (m) { msg.textContent = m; }))) return;
    var done = busy(this, 'पोस्ट हो रहा है…');
    (file ? shrinkImage(file) : Promise.resolve('')).then(function (dataUrl) {
      return api('appPostUpdate', {
        title: title, tag: $('p_tag').value, body: String($('p_body').value || '').trim(),
        source: src, checked: checked, image: dataUrl
      });
    }).then(function (r) {
      done();
      if (!r || !r.ok) { msg.textContent = (r && r.error) || 'पोस्ट नहीं हुआ।'; return; }
      feed.items = null;
      msg.textContent = 'पोस्ट हो गया। अपडेट स्क्रीन पर दिख रहा है।';
    });
  }

  /* Photo is shrunk in the phone before upload: the free backend has a payload
   * limit, and a full-size phone photo is unnecessary for a feed card. */
  function shrinkImage(file) {
    return new Promise(function (resolve) {
      if (!/^image\//.test(file.type)) { resolve(''); return; }
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var max = 1280, w = img.width, h = img.height;
        if (w > max || h > max) { var k = Math.min(max / w, max / h); w = Math.round(w * k); h = Math.round(h * k); }
        var c = document.createElement('canvas'); c.width = w; c.height = h;
        c.getContext('2d').drawImage(img, 0, 0, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { URL.revokeObjectURL(url); resolve(''); };
      img.src = url;
    });
  }

  /* ---------- boot ---------- */

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__prayagiInstall = e;          // kept until the user asks for it
  });

  function boot() {
    paintState();
    tabs.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-tab]');
      if (b) go(b.getAttribute('data-tab'));
    });
    var lang = storedLang();
    if (lang) window.PI18N.set(lang);
    window.PI18N.apply(document.body);
    if (!lang) renderLang(true);
    else if (loadSession()) go('home');
    else renderGate();
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('sw.js').catch(function () {});
      });
    }
  }

  boot();
})();
