(function () {
  'use strict';
  // Set to the deployed Apps Script web app URL (ends with /exec) after the owner deploys it. Empty = Unavailable.
  var BACKEND = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var $ = function (id) { return document.getElementById(id); };
  var token = sessionStorage.getItem('pt') || '';   // session only: closing the tab logs out

  function el(tag, text, cls) { var e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; }

  function call(body) {
    if (!BACKEND) return Promise.resolve({ ok: false, error: 'Unavailable: staff login is not connected yet.' });
    body.token = token;
    return fetch(BACKEND, { method: 'POST', body: JSON.stringify(body), redirect: 'follow', credentials: 'omit' })
      .then(function (r) { return r.json(); })
      .catch(function () { return { ok: false, error: 'Network problem. Try again.' }; });
  }

  function showApp(role, email) {
    $('login').hidden = true; $('app').hidden = false;
    $('who').textContent = email + ' (' + role + ')';
    $('admin').hidden = role !== 'admin';
    refresh();
  }
  function showLogin() { token = ''; sessionStorage.removeItem('pt'); $('app').hidden = true; $('login').hidden = false; }

  var refresh = function () {
    call({ action: 'listAppointments' }).then(function (r) {
      if (r.relogin) return showLogin();
      var box = $('list'); box.textContent = '';
      if (!r.ok) { box.appendChild(el('p', r.error)); return; }
      if (!r.appointments.length) box.appendChild(el('p', 'No appointments yet.'));
      r.appointments.forEach(function (a) {
        var c = el('div', '', 'card');
        c.appendChild(el('b', a.date + ' ' + a.time + (a.emergency ? ' (emergency)' : '') + ' - ' + a.status));
        c.appendChild(el('span', a.name + ', ' + a.mobile + ' - ' + a.service + (a.note ? ' - ' + a.note : '')));
        if (a.status !== 'Cancelled') {
          var x = el('button', 'Cancel', 'sec');
          x.onclick = function () { call({ action: 'setStatus', id: a.id, status: 'Cancelled' }).then(refresh); };
          c.appendChild(x);
        }
        box.appendChild(c);
      });
    });
    if (!$('admin').hidden) {
      call({ action: 'listStaff' }).then(function (r) {
        var box = $('stafflist'); box.textContent = '';
        (r.staff || []).forEach(function (s) {
          var c = el('div', '', 'card');
          c.appendChild(el('span', s.email + ' - ' + s.status));
          var t = el('button', s.status === 'active' ? 'Disable' : 'Enable', 'sec');
          t.onclick = function () { call({ action: 'setStaffActive', email: s.email, active: s.status !== 'active' }).then(refresh); };
          var iv = el('button', 'Invite', 'sec');
          iv.onclick = function () { call({ action: 'createInvite', email: s.email }).then(function (r) { $('invmsg').textContent = r.ok ? 'Invite for ' + s.email + ': ' + r.invite + ' (' + r.note + ')' : r.error; }); };
          c.appendChild(t); c.appendChild(iv); box.appendChild(c);
        });
      });
      call({ action: 'listLocks' }).then(function (r) {
        var box = $('locklist'); box.textContent = '';
        if (!r.ok) return;
        if (!r.locked.length && !r.requests.length) box.appendChild(el('p', 'No locked accounts.'));
        r.locked.forEach(function (x) {
          var c = el('div', '', 'card');
          c.appendChild(el('span', x.email + ' locked until ' + new Date(x.until).toLocaleString()));
          var u = el('button', 'Unlock now', 'sec');
          u.onclick = function () { call({ action: 'unlock', email: x.email }).then(refresh); };
          c.appendChild(u); box.appendChild(c);
        });
        r.requests.forEach(function (x) { box.appendChild(el('p', 'Request: ' + x.by + ' asks to unlock ' + x.target)); });
      });
      call({ action: 'listClosures' }).then(function (r) {
        var box = $('closelist'); box.textContent = '';
        (r.closures || []).forEach(function (x) { box.appendChild(el('p', x.date + (x.reason ? ' - ' + x.reason : ''))); });
      });
    }
  }


  // ---- Website content editor (admin only; every write is checked again on the server) ----
  var FIELDS = {
    service: [['title', 'Service name', 80], ['text', 'Short description', 300, 1], ['order', 'Order (number)', 3]],
    notice: [['title', 'Title', 100], ['text', 'Details', 600, 1], ['date', 'Date (YYYY-MM-DD, optional)', 10], ['until', 'Show until (YYYY-MM-DD, optional)', 10]],
    hours: [['label', 'Days / label', 60], ['text', 'Times', 200], ['order', 'Order (number)', 3]],
    social: [['platform', 'Platform (facebook, instagram, youtube, x, telegram, threads)', 20], ['url', 'Link (https://...)', 500], ['label', 'Button text', 40]],
    gallery: [['image', 'Image path (assets/gallery/name.jpg) or https:// link', 300], ['alt', 'Describe the photo (required)', 160], ['caption', 'Caption (optional)', 160]],
    hero: [['headline', 'Headline', 120], ['text', 'Sub text', 300, 1], ['ctaText', 'Button text', 40], ['ctaLink', 'Button link (#services or https://)', 200], ['image', 'Image path assets/... (optional)', 200], ['imageAlt', 'Image description (required with image)', 160]],
    info: [['address', 'Address', 200], ['landline', 'Landline', 20], ['email', 'Email', 80], ['mapUrl', 'Map link (https://)', 300]]
  };
  var editId = '';
  function buildFields(data) {
    var box = $('cfields'); box.textContent = '';
    (FIELDS[$('ck').value] || []).forEach(function (f) {
      var l = el('label', f[1] + ' '), i = el(f[3] ? 'textarea' : 'input'); i.id = 'cf_' + f[0]; i.maxLength = f[2]; if (f[3]) i.rows = 3;
      i.value = (data && data[f[0]] != null) ? data[f[0]] : ''; l.appendChild(i); box.appendChild(l);
    });
  }
  function readData() { var d = {}; (FIELDS[$('ck').value] || []).forEach(function (f) { d[f[0]] = $('cf_' + f[0]).value; }); return d; }
  function preview(kind, d) {
    var b = $('cpreview'); b.textContent = '';
    b.appendChild(el('b', 'Preview (' + kind + ')'));
    Object.keys(d).forEach(function (k) { if (d[k] !== '' && d[k] != null) b.appendChild(el('p', k + ': ' + d[k])); });
  }
  function loadContent() {
    call({ action: 'contentList' }).then(function (r) {
      var box = $('clist'); box.textContent = '';
      if (!r.ok) { box.appendChild(el('p', r.error)); return; }
      if (!r.items.length) box.appendChild(el('p', 'No content items yet. The public site shows its built-in default content.'));
      r.items.forEach(function (it) {
        var c = el('div', '', 'card'), pub = it.status === 'published';
        c.appendChild(el('b', it.kind + ': ' + (it.data.title || it.data.label || it.data.headline || it.data.platform || it.data.alt || it.id) + ' '));
        c.appendChild(el('span', pub ? 'Published' : 'Draft', 'pill' + (pub ? ' pub' : '')));
        var ed = el('button', 'Edit', 'sec'); ed.onclick = function () { editId = it.id; $('ck').value = it.kind; buildFields(it.data); preview(it.kind, it.data); $('cmsg').textContent = 'Editing. Save as draft keeps the current published state.'; };
        var pb = el('button', pub ? 'Unpublish' : 'Publish', 'sec'); pb.onclick = function () { call({ action: 'contentSetStatus', id: it.id, status: pub ? 'draft' : 'published' }).then(function (x) { $('cmsg').textContent = x.ok ? (pub ? 'Unpublished.' : 'Published.') : x.error; loadContent(); }); };
        var dl = el('button', 'Delete', 'sec'); dl.onclick = function () { if (confirm('Delete this item permanently?')) call({ action: 'contentDelete', id: it.id }).then(function (x) { $('cmsg').textContent = x.ok ? 'Deleted.' : x.error; loadContent(); }); };
        c.appendChild(ed); c.appendChild(pb); c.appendChild(dl); box.appendChild(c);
      });
    });
  }
  if ($('cform')) {
    buildFields(); $('ck').onchange = function () { editId = ''; buildFields(); $('cpreview').textContent = ''; };
    $('ccancel').onclick = function () { editId = ''; buildFields(); $('cpreview').textContent = ''; $('cmsg').textContent = ''; };
    $('cform').onsubmit = function (e) {
      e.preventDefault(); var kind = $('ck').value, d = readData();
      call({ action: 'contentSave', id: editId, kind: kind, data: d }).then(function (r) {
        if (r.relogin) return showLogin();
        $('cmsg').textContent = r.ok ? 'Saved as ' + r.status + '. Use Publish in the list to put it on the site.' : r.error;
        if (r.ok) { preview(kind, d); editId = ''; buildFields(); loadContent(); }
      });
    };
    var _ref = refresh; refresh = function () { _ref(); if (!$('admin').hidden) loadContent(); };
  }

  if (!BACKEND) $('unavail').hidden = false;

  $('send').onclick = function () {
    $('loginmsg').textContent = 'Sending...';
    call({ action: 'requestOtp', email: $('email').value }).then(function (r) {
      $('loginmsg').textContent = r.ok ? r.message : r.error;
      if (r.ok) { $('codebox').hidden = false; setTimeout(function () { $('nocode').hidden = false; }, 120000); }
    });
  };
  $('verify').onclick = function () {
    call({ action: 'verifyOtp', email: $('email').value, code: $('code').value }).then(function (r) {
      if (!r.ok) { $('loginmsg').textContent = r.error; if (r.masterAvailable) $('masterbox').hidden = false; return; }
      token = r.token; sessionStorage.setItem('pt', token); $('code').value = '';
      showApp(r.role, r.email);
    });
  };
  $('pwlogin').onclick = function () {
    call({ action: 'loginPassword', email: $('p_email').value, password: $('p_pw').value }).then(function (r) {
      if (!r.ok) { $('pwmsg').textContent = r.error; return; }
      token = r.token; sessionStorage.setItem('pt', token); $('p_pw').value = '';
      showApp(r.role, r.email);
    });
  };
  $('setpw').onclick = function () {
    call({ action: 'setPassword', email: $('i_email').value, invite: $('i_code').value, password: $('i_pw').value }).then(function (r) {
      $('pwmsg').textContent = r.ok ? 'Password set. You can log in now.' : r.error; if (r.ok) { $('i_pw').value = ''; $('i_code').value = ''; }
    });
  };
  $('u_req').onclick = function () { call({ action: 'requestUnlock', email: $('u_email').value }).then(function (r) { $('u_msg').textContent = r.ok ? r.message : r.error; }); };
  $('nocode_btn').onclick = function () { call({ action: 'masterOption' }).then(function (r) { if (r.masterAvailable) $('masterbox').hidden = false; else $('loginmsg').textContent = 'Wait a little longer for the email, then try again.'; }); };
  $('m_login').onclick = function () {
    call({ action: 'loginMaster', password: $('m_pw').value }).then(function (r) {
      $('m_pw').value = '';
      if (!r.ok) { $('loginmsg').textContent = r.error; return; }
      token = r.token; sessionStorage.setItem('pt', token); showApp(r.role, r.email);
    });
  };
  $('m_set').onclick = function () {
    call({ action: 'setMaster', password: $('m_new').value }).then(function (r) { $('m_new').value = ''; $('m_msg').textContent = r.ok ? 'Master password saved.' : r.error; });
  };
  $('custform').onsubmit = function (e) {
    e.preventDefault();
    call({ action: 'createCustomer', mobile: $('cu_mobile').value, name: $('cu_name').value }).then(function (r) { $('cu_msg').textContent = r.ok ? 'Customer saved.' : r.error; if (r.ok) $('custform').reset(); });
  };
  $('logout').onclick = function () { call({ action: 'logout' }).then(showLogin); };
  $('bookform').onsubmit = function (e) {
    e.preventDefault();
    call({ action: 'addAppointment', name: $('b_name').value, mobile: $('b_mobile').value, service: $('b_service').value, date: $('b_date').value, time: $('b_time').value, emergency: $('b_emerg').checked, note: $('b_note').value }).then(function (r) {
      $('bookmsg').textContent = r.ok ? 'Booked. ID ' + r.id + (r.fee ? ' (Rs ' + r.fee + ' emergency fee)' : '') : r.error;
      if (r.ok) { $('bookform').reset(); refresh(); }
    });
  };
  $('staffform').onsubmit = function (e) { e.preventDefault(); call({ action: 'addStaff', email: $('s_email').value, name: $('s_name').value, mobile: $('s_mobile').value }).then(function (r) { if (r.ok) { $('staffform').reset(); refresh(); } else alert(r.error); }); };
  $('closeform').onsubmit = function (e) { e.preventDefault(); call({ action: 'addClosure', date: $('c_date').value, reason: $('c_reason').value }).then(function (r) { if (r.ok) { $('closeform').reset(); refresh(); } else alert(r.error); }); };

  if (token) call({ action: 'me' }).then(function (r) { if (r.ok) showApp(r.role, r.email); else showLogin(); });
})();

;(function () { function o() { var d = document.getElementById('firsttime'); if (d && location.hash === '#first-time') { d.open = true; d.scrollIntoView(); } } o(); window.addEventListener('hashchange', o); })();
