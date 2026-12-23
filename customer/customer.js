(function () {
  'use strict';
  // Same deployed Apps Script web app as the staff page.
  var BACKEND = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var $ = function (id) { return document.getElementById(id); };
  var token = sessionStorage.getItem('ct') || '';   // session only: closing the tab logs out

  function el(tag, text, cls) { var e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }

  function call(body) {
    if (!BACKEND) return Promise.resolve({ ok: false, error: 'अभी जुड़ा नहीं है / not connected yet.' });
    body.token = token;
    return fetch(BACKEND, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'नेटवर्क की दिक्कत। दोबारा कोशिश करें / Network problem. Try again.' }; });
  }

  function busy(btn, label) {
    if (!btn) return function () {};
    var old = btn.textContent, was = btn.disabled;
    btn.disabled = true;
    btn.textContent = label || '…';
    return function () { btn.disabled = was; btn.textContent = old; };
  }

  function say(msg, bad) {
    var box = $('msg');
    if (!box) return;
    box.textContent = msg || '';
    box.className = bad ? 'bad' : 'ok';
  }

  /* ---- open / closed state, straight from the server ---- */
  function setOpen(open) {
    $('login').hidden = !open;
    $('closed').hidden = open;
    $('state').textContent = '';   // the banner above already says it; no second copy
  }

  function checkOpen() {
    call({ action: 'custOpen' }).then(function (r) {
      if (r && r.ok && r.open === true) { setOpen(true); gInit(); }
      else setOpen(false);                     // flag off, or the backend does not have this yet
    });
  }

  /* ---- signed in ---- */
  function showApp(email, mobile) {
    $('login').hidden = true;
    $('closed').hidden = true;
    $('state').textContent = '';
    $('app').hidden = false;
    $('who').textContent = (email || '') + (mobile ? ' · ' + mobile : '');
    loadHistory();
  }
  function showLogin(why) {
    token = ''; sessionStorage.removeItem('ct');
    $('app').hidden = true;
    setOpen(true);
    if (why) say(why, true);
  }

  function row(r) {
    var card = el('div', undefined, 'card');
    card.appendChild(el('b', (r.token ? 'टोकन ' + r.token : 'टोकन') + (r.service ? ' · ' + r.service : '')));
    var line = el('span', [r.date, r.time].filter(Boolean).join(' '), 'when');
    card.appendChild(line);
    if (r.amount) card.appendChild(el('span', 'शुल्क: ₹' + r.amount, 'amt'));
    card.appendChild(el('span', r.payment ? 'पैसा: ' + r.payment : 'पैसा: दर्ज नहीं', r.payment && /paid|दिया/i.test(r.payment) ? 'pay on' : 'pay'));
    if (r.status) card.appendChild(el('span', 'हालत: ' + r.status, 'st'));
    return card;
  }

  function loadHistory() {
    call({ action: 'custHistory' }).then(function (r) {
      if (r.relogin) return showLogin('सत्र खत्म हो गया, दोबारा लॉगिन करें / session ended, log in again.');
      if (!r.ok) { $('list').textContent = ''; $('list').appendChild(el('p', r.error || 'हिसाब नहीं आया।', 'bad')); return; }
      if (!$('who').textContent) $('who').textContent = r.mobile || '';
      var box = $('list');
      box.textContent = '';
      if (!r.rows || !r.rows.length) {
        box.appendChild(el('p', 'इस नंबर पर अभी कोई टोकन दर्ज नहीं है।', 'hint'));
      } else {
        var count = el('p', r.rows.length + ' टोकन / tokens', 'hint');
        box.appendChild(count);
        r.rows.forEach(function (x) { box.appendChild(row(x)); });
      }
      $('updated').textContent = 'अभी दिखाया गया / shown now';
    });
  }

  /* ---- log in with email or mobile + password ---- */
  function doLogin() {
    var id = ($('l_id').value || '').trim(), pw = $('l_pw').value || '';
    if (!id || !pw) { say('ईमेल/मोबाइल और पासवर्ड दोनों डालें।', true); return; }
    var done = busy($('login_btn'), 'लॉगिन हो रहा है…');
    var body = { action: 'custLogin', password: pw };
    if (id.indexOf('@') >= 0) body.email = id; else body.mobile = id.replace(/\D/g, '');
    call(body).then(function (r) {
      done();
      if (r.ok && r.token) {
        token = r.token; sessionStorage.setItem('ct', token);
        $('l_pw').value = '';
        showApp(r.email, r.mobile);
      } else say(r.error || 'लॉगिन नहीं हुआ।', true);
    });
  }

  /* ---- first time: create the account ---- */
  function doSignup() {
    var name = ($('s_name').value || '').trim();
    var mobile = ($('s_mobile').value || '').replace(/\D/g, '');
    var email = ($('s_email').value || '').trim();
    var pw = $('s_pw').value || '';
    if (!/^[6-9]\d{9}$/.test(mobile)) { say('10 अंक का मोबाइल नंबर डालें।', true); return; }
    if (!email || email.indexOf('@') < 0) { say('ईमेल ठीक से डालें।', true); return; }
    if (pw.length < 10) { say('पासवर्ड कम से कम 10 अक्षर का रखें।', true); return; }
    var done = busy($('signup_btn'), 'खाता बन रहा है…');
    call({ action: 'custSignup', name: name, mobile: mobile, email: email, password: pw }).then(function (r) {
      done();
      if (r.ok && r.token) {
        token = r.token; sessionStorage.setItem('ct', token);
        $('s_pw').value = '';
        showApp(r.email, r.mobile);
      } else say(r.error || 'खाता नहीं बना।', true);
    });
  }

  /* ---- Google ---- */
  var GCLIENT = '101636656822-2a845qpmofd1jcu01n2sjgt3rdeni5g0.apps.googleusercontent.com';
  var gDone = false;
  function gInit() {
    if ($('login').hidden) return;      // never build a Google button while the login is closed
    if (gDone || !(window.google && google.accounts && google.accounts.id) || !$('gbtn')) return;
    gDone = true;
    google.accounts.id.initialize({
      client_id: GCLIENT,
      callback: function (resp) {
        if (!resp || !resp.credential) { say('Google से जवाब नहीं आया। दोबारा कोशिश करें।', true); return; }
        var body = { action: 'custLogin', idtoken: resp.credential };
        var m = ($('g_mobile').value || '').replace(/\D/g, '');
        if (m) body.mobile = m;
        call(body).then(function (r) {
          if (r.ok && r.token) {
            token = r.token; sessionStorage.setItem('ct', token);
            showApp(r.email, r.mobile);
          } else if (r.needMobile) {
            say('पहली बार के लिए मोबाइल नंबर डालें, फिर Google बटन दोबारा दबाएँ। / Enter your mobile once, then press Google again.', true);
            $('g_mobile').focus();
          } else say(r.error || 'Google लॉगिन नहीं हुआ।', true);
        });
      }
    });
    google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', width: 280 });
  }

  $('login_btn').onclick = doLogin;
  $('signup_btn').onclick = doSignup;
  $('l_pw').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  $('refresh').onclick = loadHistory;
  $('logout').onclick = function () { call({ action: 'custLogout' }).then(function () { showLogin(''); }); };

  if (token) { showApp('', ''); } else { checkOpen(); }
  if (document.readyState === 'complete') gInit(); else window.addEventListener('load', function () { setTimeout(gInit, 500); });
})();
