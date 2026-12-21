/* Admin panel for the Prayagi website.
 *
 * Backend contract (Apps Script, apps-script/Cms.gs):
 *   POST {action:'cms_otp',     email}                      -> {ok}
 *   POST {action:'cms_login',   email, password, otp}       -> {ok, token, expires}
 *   POST {action:'cms_get',     token}                      -> {ok, draft, published, audit}
 *   POST {action:'cms_save',    token, content}             -> {ok, saved}
 *   POST {action:'cms_publish', token}                      -> {ok, commit, published_at}
 *   POST {action:'cms_unpublish', token}                    -> {ok}
 * The password hash, the OTP and the GitHub token live in Apps Script properties;
 * nothing secret is ever in this page. Until the script is deployed, the panel runs
 * in demo mode against localStorage and says so.
 */
(function () {
  'use strict';
  var ENDPOINT = '';                       // set to the deployed /exec URL in Phase 2
  var OWNER = 'prayagijanseva@gmail.com';
  var $ = function (s) { return document.querySelector(s); };
  var $$ = function (s) { return Array.prototype.slice.call(document.querySelectorAll(s)); };

  var state = { token: null, draft: null, published: null, audit: [], demo: !ENDPOINT };

  function setMsg(el, text, kind) {
    if (!el) return;
    el.textContent = text || '';
    el.className = 'admin-msg' + (kind ? ' is-' + kind : '');
  }

  function pill(kind, text) {
    var p = $('#state-pill');
    p.setAttribute('data-state', kind);
    p.textContent = text;
  }

  function api(action, payload) {
    if (!ENDPOINT) return Promise.reject(new Error('demo'));
    return fetch(ENDPOINT, {
      method: 'POST',
      body: JSON.stringify(Object.assign({ action: action }, payload || {})),
      redirect: 'follow',
      credentials: 'omit'
    }).then(function (r) { return r.json(); });
  }

  /* ---------- demo storage ---------- */
  function demoGet() {
    try { return JSON.parse(localStorage.getItem('prayagi-cms-demo') || 'null'); } catch (e) { return null; }
  }
  function demoSet(v) { localStorage.setItem('prayagi-cms-demo', JSON.stringify(v)); }

  /* ---------- content binding ---------- */
  function getPath(obj, path) {
    return path.split('.').reduce(function (o, k) { return (o == null ? undefined : o[k]); }, obj);
  }
  function setPath(obj, path, value) {
    var keys = path.split('.');
    var last = keys.pop();
    var target = keys.reduce(function (o, k) { return (o[k] = o[k] || {}); }, obj);
    target[last] = value;
  }

  function fillForm() {
    $$('[data-bind]').forEach(function (el) {
      var v = getPath(state.draft, el.getAttribute('data-bind'));
      if (v === undefined || v === null) { el.value = ''; return; }
      el.value = Array.isArray(v) ? v.join('–') : v;
    });
    var season = state.draft.season || 'winter';
    $$('input[name="season"]').forEach(function (r) { r.checked = r.value === season; });
    renderNews();
    renderSocial();
  }

  function readForm() {
    $$('[data-bind]').forEach(function (el) {
      var path = el.getAttribute('data-bind');
      var parts = path.split('.');
      var isSlot = parts[0] === 'hours' && parts[2] === 'slots';
      setPath(state.draft, path, isSlot ? el.value : el.value);
    });
    var chosen = $('input[name="season"]:checked');
    if (chosen) state.draft.season = chosen.value;
  }

  function renderNews() {
    var box = $('#news-list');
    box.replaceChildren();
    (state.draft.announcements || []).forEach(function (item, i) {
      var row = document.createElement('div');
      row.className = 'admin-item';
      row.innerHTML =
        '<div class="admin-item-row">' +
          '<label>शीर्षक<input type="text" data-news="label" value=""></label>' +
          '<label>लिंक<input type="text" data-news="link" value=""></label>' +
        '</div>' +
        '<label>संदेश<textarea rows="2" data-news="text"></textarea></label>' +
        '<div class="admin-item-row">' +
          '<label>से तारीख<input type="date" data-news="from"></label>' +
          '<label>तक तारीख<input type="date" data-news="to"></label>' +
        '</div>' +
        '<div class="admin-item-actions"><button type="button" class="btn btn-ghost btn-sm" data-news-remove>हटाएँ</button></div>';
      row.querySelector('[data-news="label"]').value = item.label || '';
      row.querySelector('[data-news="link"]').value = item.link || '';
      row.querySelector('[data-news="text"]').value = item.text || '';
      row.querySelector('[data-news="from"]').value = item.from || '';
      row.querySelector('[data-news="to"]').value = item.to || '';
      row.querySelector('[data-news-remove]').addEventListener('click', function () {
        state.draft.announcements.splice(i, 1);
        renderNews();
      });
      row.addEventListener('input', function () {
        item.label = row.querySelector('[data-news="label"]').value;
        item.link = row.querySelector('[data-news="link"]').value;
        item.text = row.querySelector('[data-news="text"]').value;
        item.from = row.querySelector('[data-news="from"]').value;
        item.to = row.querySelector('[data-news="to"]').value;
      });
      box.appendChild(row);
    });
  }

  function renderSocial() {
    var box = $('#social-list');
    box.replaceChildren();
    (state.draft.social || []).forEach(function (item, i) {
      var row = document.createElement('div');
      row.className = 'admin-item';
      row.innerHTML =
        '<div class="admin-item-row">' +
          '<label>नाम<input type="text" data-social="name"></label>' +
          '<label>हैंडल<input type="text" data-social="handle"></label>' +
        '</div>' +
        '<label>लिंक<input type="url" data-social="url"></label>';
      row.querySelector('[data-social="name"]').value = item.name || '';
      row.querySelector('[data-social="handle"]').value = item.handle || '';
      row.querySelector('[data-social="url"]').value = item.url || '';
      row.addEventListener('input', function () {
        item.name = row.querySelector('[data-social="name"]').value;
        item.handle = row.querySelector('[data-social="handle"]').value;
        item.url = row.querySelector('[data-social="url"]').value;
      });
      box.appendChild(row);
    });
  }

  function renderAudit() {
    var body = $('#audit-rows');
    body.replaceChildren();
    state.audit.slice().reverse().forEach(function (row) {
      var tr = document.createElement('tr');
      [row.at, row.who, row.what].forEach(function (v) {
        var td = document.createElement('td');
        td.textContent = v || '';
        tr.appendChild(td);
      });
      body.appendChild(tr);
    });
  }

  function openApp(data) {
    state.draft = data.draft || data.published || {};
    state.published = data.published || null;
    state.audit = data.audit || [];
    $('#login-card').hidden = true;
    $('#app').hidden = false;
    $('#sign-out').hidden = false;
    pill(state.published ? 'published' : 'draft', state.published ? 'पब्लिश्ड' : 'ड्राफ़्ट');
    fillForm();
    renderAudit();
  }

  /* ---------- login ---------- */
  $('#send-otp').addEventListener('click', function () {
    var email = $('#login-email').value.trim();
    if (state.demo) { setMsg($('#login-msg'), 'डेमो मोड: OTP की ज़रूरत नहीं, सीधे लॉगिन करें।', 'ok'); return; }
    api('cms_otp', { email: email }).then(function (r) {
      setMsg($('#login-msg'), r && r.ok ? 'OTP ईमेल पर भेज दिया।' : 'OTP नहीं भेजा जा सका।', r && r.ok ? 'ok' : 'error');
    }).catch(function () { setMsg($('#login-msg'), 'बैकएंड से बात नहीं हुई।', 'error'); });
  });

  $('#login-form').addEventListener('submit', function (e) {
    e.preventDefault();
    var email = $('#login-email').value.trim();
    if (email !== OWNER) { setMsg($('#login-msg'), 'यह अकाउंट मालिक का नहीं है।', 'error'); return; }
    if (state.demo) {
      // Demo mode starts from the real content.json so the fields show live content.
      fetch('../content.json', { cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (base) {
          var saved = demoGet() || {};
          openApp({ draft: saved.draft || base, published: saved.published || base, audit: saved.audit || [] });
        })
        .catch(function () { openApp(demoGet() || { draft: {}, published: null, audit: [] }); });
      return;
    }
    api('cms_login', { email: email, password: $('#login-pass').value, otp: $('#login-otp').value })
      .then(function (r) {
        if (!r || !r.ok) { setMsg($('#login-msg'), (r && r.error) || 'लॉगिन नहीं हुआ।', 'error'); return; }
        state.token = r.token;
        return api('cms_get', { token: state.token }).then(openApp);
      })
      .catch(function () { setMsg($('#login-msg'), 'लॉगिन में दिक्कत आई।', 'error'); });
  });

  $('#sign-out').addEventListener('click', function () { location.reload(); });

  /* ---------- tabs ---------- */
  $$('.admin-tab').forEach(function (tab) {
    tab.addEventListener('click', function () {
      $$('.admin-tab').forEach(function (t) { t.classList.toggle('is-active', t === tab); });
      $$('.admin-tabpanel').forEach(function (p) {
        p.hidden = p.getAttribute('data-panel') !== tab.getAttribute('data-tab');
      });
    });
  });

  /* ---------- actions ---------- */
  function persist(action) {
    readForm();
    if (state.demo) {
      var store = demoGet() || { draft: null, published: null, audit: [] };
      if (action === 'publish') {
        store.published = JSON.parse(JSON.stringify(state.draft));
        store.audit.push({ at: new Date().toISOString(), who: OWNER, what: 'publish (demo)' });
        pill('published', 'पब्लिश्ड (डेमो)');
      } else {
        store.draft = JSON.parse(JSON.stringify(state.draft));
        store.audit.push({ at: new Date().toISOString(), who: OWNER, what: action + ' (demo)' });
        pill('draft', 'ड्राफ़्ट (डेमो)');
      }
      demoSet(store);
      state.audit = store.audit;
      renderAudit();
      setMsg($('#save-msg'), 'डेमो: इस ब्राउज़र में सेव हो गया। साइट पर नहीं गया।', 'ok');
      return;
    }
    api('cms_save', { token: state.token, content: state.draft }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'save failed');
      if (action !== 'publish') { pill('draft', 'ड्राफ़्ट सेव'); setMsg($('#save-msg'), 'ड्राफ़्ट सेव हो गया।', 'ok'); return null; }
      return api('cms_publish', { token: state.token }).then(function (p) {
        if (!p || !p.ok) throw new Error((p && p.error) || 'publish failed');
        pill('published', 'पब्लिश्ड');
        setMsg($('#save-msg'), 'पब्लिश हो गया — साइट पर लाइव।', 'ok');
      });
    }).catch(function (err) { setMsg($('#save-msg'), 'सेव नहीं हुआ: ' + err.message, 'error'); });
  }

  $('#btn-draft').addEventListener('click', function () { persist('draft'); });
  $('#btn-publish').addEventListener('click', function () { persist('publish'); });
  $('#btn-unpublish').addEventListener('click', function () {
    if (state.demo) { setMsg($('#save-msg'), 'डेमो में अनपब्लिश उपलब्ध नहीं।', 'error'); return; }
    api('cms_unpublish', { token: state.token }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.error) || 'unpublish failed');
      pill('draft', 'अनपब्लिश्ड');
      setMsg($('#save-msg'), 'साइट से हटा दिया।', 'ok');
    }).catch(function (err) { setMsg($('#save-msg'), 'नहीं हटा: ' + err.message, 'error'); });
  });
  $('#btn-preview').addEventListener('click', function () {
    readForm();
    localStorage.setItem('prayagi-cms-preview', JSON.stringify(state.draft));
    window.open('../?preview=1', '_blank', 'noopener');
  });
  $('#news-add').addEventListener('click', function () {
    state.draft.announcements = state.draft.announcements || [];
    state.draft.announcements.push({ id: 'n' + Date.now(), label: '', text: '', from: '', to: '', link: '' });
    renderNews();
  });

  /* ---------- start ---------- */
  if (state.demo) {
    $('#demo-banner').hidden = false;
    pill('demo', 'डेमो');
    $('#login-otp').value = '000000';
  }
})();
