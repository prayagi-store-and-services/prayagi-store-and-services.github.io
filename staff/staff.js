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

  /* A button that starts a server round trip goes busy the moment it is pressed,
     so the screen answers the click even before the reply arrives. */
  function busy(btn, label) {
    if (!btn) return function () {};
    var old = btn.innerHTML, was = btn.disabled;
    btn.disabled = true;
    btn.className = (btn.className ? btn.className + ' ' : '') + 'busy';
    btn.textContent = label || '\u2026';
    return function () {
      btn.disabled = was;
      btn.className = String(btn.className || '').replace(/\s*busy\b/, '');
      btn.innerHTML = old;
    };
  }
  /* One visible line for the result of a token action. */
  function flash(msg, bad) {
    var box = $('tokflash');
    if (!box) {
      box = document.createElement('div');
      box.id = 'tokflash';
      var list = $('toklist');
      if (list && list.parentNode) list.parentNode.insertBefore(box, list); else document.body.appendChild(box);
    }
    box.textContent = msg || '';
    box.className = 'tokflash' + (bad ? ' bad' : '');
    clearTimeout(flash._t);
    flash._t = setTimeout(function () { box.textContent = ''; box.className = 'tokflash'; }, 7000);
  }

  var role = 'staff';
  function showApp(r, email) {
    role = r;
    $('login').hidden = true; $('app').hidden = false;
    $('who').textContent = email + ' (' + r + ')';
    $('admin').hidden = r !== 'admin';
    refresh();
    tokStart();
  }
  function showLogin() { token = ''; sessionStorage.removeItem('pt'); tokStop(); $('app').hidden = true; $('login').hidden = false; }

  function refresh() {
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
          c.appendChild(t);
          if (s.email) c.appendChild(iv);   // invited staff have no email until they sign in with Google
          box.appendChild(c);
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

  if (!BACKEND) $('unavail').hidden = false;

  $('send').onclick = function () {
    $('loginmsg').textContent = 'Sending...';
    var done = busy(this, 'भेज रहे हैं…');
    call({ action: 'requestOtp', email: $('email').value }).then(function (r) {
      done();
      $('loginmsg').textContent = r.ok ? r.message : r.error;
      if (r.ok) { $('codebox').hidden = false; setTimeout(function () { $('nocode').hidden = false; }, 120000); }
    });
  };
  $('verify').onclick = function () {
    var done = busy(this, 'लॉगिन हो रहा है…');
    call({ action: 'verifyOtp', email: $('email').value, code: $('code').value }).then(function (r) {
      done();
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

  // ---- Google staff sign-in (see apps-script/GoogleLogin.gs on the backend) ----
  var GCLIENT = '101636656822-2a845qpmofd1jcu01n2sjgt3rdeni5g0.apps.googleusercontent.com';
  function gReady() { return !!(window.google && google.accounts && google.accounts.id); }
  function gInit() {
    if (!gReady() || !$('gbtn')) return;
    google.accounts.id.initialize({
      client_id: GCLIENT,
      callback: function (resp) {
        if (!resp || !resp.credential) { $('gmsg').textContent = 'Google se jawab nahi aaya. Dobara try karein.'; return; }
        call({ action: 'googleLogin', invite: ($('g_code') || {}).value || '', idtoken: resp.credential }).then(function (r) {
          if (r.ok) {
            token = r.token; sessionStorage.setItem('pt', token);
            $('g_code').value = ''; $('gmsg').textContent = '';
            showApp(r.role, r.email);
          }
          else { $('gmsg').textContent = r.error || 'Login nahi hua.'; }
        });
      }
    });
    google.accounts.id.renderButton($('gbtn'), { theme: 'outline', size: 'large', text: 'signin_with', width: 280 });
  }
  if (document.readyState === 'complete') gInit(); else window.addEventListener('load', function () { setTimeout(gInit, 500); });

  $('tokform').onsubmit = tokIssue;
  $('t_service').onchange = tokAmount;
  if ($('announce_btn')) $('announce_btn').onclick = function () {
    var url = 'announce.html#t=' + encodeURIComponent(token);
    var w = null;
    try { w = window.open(url, 'announce'); } catch (e) { w = null; }
    if (!w) {                                   // popup blocked: give a plain link instead
      var box = $('announce_msg');
      if (box) {
        box.textContent = 'Popup band hai - is link par click karein / popup blocked, use this link: ';
        var a = document.createElement('a');
        a.href = url; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = 'आवाज़ स्क्रीन / announcement screen';
        box.appendChild(a);
      }
    }
  };
  $('tok_search').oninput = tokRender;
  if ($('day_today')) $('day_today').onclick = function () { tokView = 'today'; tokLoad(); };
  if ($('day_next')) $('day_next').onclick = function () { tokView = 'next'; tokLoad(); };
  if ($('day_toggle')) $('day_toggle').onclick = function () { tokDaySet(!(tokDay && tokDay.day_open)); };
  $('bookform').onsubmit = function (e) {
    e.preventDefault();
    call({ action: 'addAppointment', name: $('b_name').value, mobile: $('b_mobile').value, service: $('b_service').value, date: $('b_date').value, time: $('b_time').value, emergency: $('b_emerg').checked, note: $('b_note').value }).then(function (r) {
      $('bookmsg').textContent = r.ok ? 'Booked. ID ' + r.id + (r.fee ? ' (Rs ' + r.fee + ' emergency fee)' : '') : r.error;
      if (r.ok) { $('bookform').reset(); refresh(); }
    });
  };
  $('staffform').onsubmit = function (e) {
    e.preventDefault();
    call({ action: 'addStaffInvite', name: $('s_name').value, category: $('s_cat').value }).then(function (r) {
      if (r.ok) {
        $('staffform').reset();
        $('invmsg').textContent = 'Staff code: ' + r.invite + '  (' + r.note + ')';
        refresh();
      } else alert(r.error);
    });
  };
  $('closeform').onsubmit = function (e) { e.preventDefault(); call({ action: 'addClosure', date: $('c_date').value, reason: $('c_reason').value }).then(function (r) { if (r.ok) { $('closeform').reset(); refresh(); } else alert(r.error); }); };


  // ---- Tokens: today's counter queue. The token web app owns the Sheet; this panel only asks the backend. ----
  var tokRows = [], tokTimer = null, tokMeta = {}, tokView = 'today', tokDay = {};
  function tokStart() { tokStop(); tokLoad(); tokTimer = setInterval(tokLoad, 20000); }
  function tokStop() { if (tokTimer) { clearInterval(tokTimer); tokTimer = null; } }
  function tokLoad() {
    call({ action: 'listTokens', day: tokView }).then(function (r) {
      if (r.relogin) return showLogin();
      var box = $('toklist');
      if (!r.ok) { box.textContent = r.error || 'Tokens load nahi hue.'; return; }
      tokRows = r.entries || [];
      tokMeta = { next: r.next, updated: r.updated_ist, cap: r.cap };
      tokDay = r;
      tokServices(r.services || []);
      tokRenderDay();
      tokRender();
    });
  }
  function tokRenderDay() {
    var d = tokDay || {};
    var isNext = !!d.is_next;
    if ($('day_today')) $('day_today').className = 'daybtn' + (isNext ? '' : ' on');
    if ($('day_next')) {
      $('day_next').className = 'daybtn' + (isNext ? ' on' : '');
      $('day_next').textContent = d.next_open ? ('\u0905\u0917\u0932\u093e \u0926\u093f\u0928 \u2014 ' + d.next_open_label) : '\u0905\u0917\u0932\u093e \u0926\u093f\u0928';
    }
    if ($('day_label')) $('day_label').textContent = d.day_label || '';
    if ($('day_state')) {
      $('day_state').textContent = d.day_open ? '\u0916\u0941\u0932\u093e / Open' : '\u092c\u0902\u0926 / Closed';
      $('day_state').className = 'daystate' + (d.day_open ? ' open' : ' closed');
    }
    if ($('tok_head')) $('tok_head').textContent = isNext ? '\u0905\u0917\u0932\u0947 \u0926\u093f\u0928 \u0915\u0947 \u091f\u094b\u0915\u0928' : '\u0906\u091c \u0915\u0947 \u091f\u094b\u0915\u0928';
    if ($('t_day')) $('t_day').value = isNext ? 'next' : 'today';
    var sw = $('dayswitch');
    if (sw) {
      sw.hidden = !d.can_switch;
      if (d.can_switch && $('day_toggle')) {
        $('day_toggle').textContent = d.day_open
          ? '\u0907\u0938 \u0926\u093f\u0928 \u0926\u0941\u0915\u093e\u0928 \u092c\u0902\u0926 \u0915\u0930\u0947\u0902 / Close shop'
          : '\u0907\u0938 \u0926\u093f\u0928 \u0926\u0941\u0915\u093e\u0928 \u0916\u094b\u0932\u0947\u0902 / Open shop';
      }
      var lg = $('day_log');
      if (lg) {
        lg.textContent = '';
        (d.day_log || []).forEach(function (x) {
          lg.appendChild(el('p', x.label + ' \u2014 ' + (x.status === 'open' ? '\u0916\u0941\u0932\u093e' : '\u092c\u0902\u0926') + ' \u00b7 ' + x.by + ' \u00b7 ' + x.at, 'hint'));
        });
      }
    }
  }
  function tokDaySet(open) {
    var d = tokDay || {};
    if (!d.day) return;
    if (!open && !confirm(d.day_label + ' ko band mark karna hai? Us din ke jo token abhi baaki hain wo agle khule din par chale jayenge.')) return;
    var btn = $('day_toggle');
    var done = busy(btn, '\u2026');
    call({ action: 'daySet', date: d.day, open: open }).then(function (r) {
      done();
      if (r.relogin) return showLogin();
      if (!r.ok) { flash(r.error || 'Day save nahi hua.', true); return; }
      flash(d.day_label + (open ? ' khul gaya' : ' band ho gaya') + (r.carried ? (' \u00b7 ' + r.carried + ' token ' + (r.carried_to_label || '') + ' par bheje') : ''));
      tokLoad();
    });
  }
  var tokSvc = [];
  function tokServices(list) {
    if (!list.length) return;
    tokSvc = list;
    var sel = $('t_service');
    if (sel.options.length > 1) return;   // already filled
    list.forEach(function (x) {
      var o = document.createElement('option');
      o.value = x.id; o.textContent = x.name + ' — ' + x.amount;
      sel.appendChild(o);
    });
  }
  function tokSvcById(id) {
    for (var i = 0; i < tokSvc.length; i++) if (tokSvc[i].id === id) return tokSvc[i];
    return null;
  }
  function tokAmount() {
    var x = tokSvcById($('t_service').value), box = $('t_amount');
    if (!x) { box.hidden = true; box.textContent = ''; return; }
    box.hidden = false;
    box.textContent = 'सेवा: ' + x.name + ' · शुल्क: ' + x.amount + ' · भुगतान दुकान पर';
  }
  function tokStatusLabel(v) {
    if (v === 'done') return 'हो गया / Done';
    if (v === 'progress') return 'चल रहा / In progress';
    if (v === 'cancelled') return 'रद्द / Cancelled';
    if (v === 'noshow') return 'नहीं आया / No-show';
    if (v === 'paused') return 'रुका / Pending';
    return 'इंतज़ार / Waiting';
  }
  /* Paint the new state on the row the moment the click lands, then let the
     server reply confirm it. No reload and no mouse move needed. */
  function applyRowState(row, status) {
    if (!row) return;
    var chip = row.querySelector('.st');
    if (chip) { chip.className = 'st ' + status; chip.textContent = tokStatusLabel(status); }
    var paid = !!row.querySelector('.pay.on');
    row.className = String(row.className || '').replace(/\s*(final|done-paid|paid-only)\b/g, '');
    if (status === 'done') { row.className += paid ? ' done-paid' : ''; }
    else if (status === 'noshow' || status === 'cancelled') { row.className += ' final'; }
    else if (paid) { row.className += ' paid-only'; }
    if (status === 'done' || status === 'noshow' || status === 'cancelled') {
      var bs = row.querySelectorAll('.act button');
      for (var i = 0; i < bs.length; i++) bs[i].disabled = true;
    }
  }
  function tokMark(e, status, ask, btn) {
    if (ask && !confirm(ask)) return;
    var row = btn && btn.closest ? btn.closest('.tokrow') : null;
    var done = busy(btn, '\u2026');
    applyRowState(row, status);
    call({ action: 'setStatus', tokenNo: e.token, status: status }).then(function (r) {
      done();
      if (r.relogin) return showLogin();
      if (!r.ok) { flash(r.error || 'Status save nahi hua. Dobara try karein.', true); tokLoad(); return; }
      flash('Token ' + e.token + ' \u2192 ' + tokStatusLabel(status));
      tokLoad();
    });
  }
  function tokType(t) {
    if (t === 'staff') return 'काउंटर';
    if (t === 'website') return 'वेबसाइट';
    if (t === 'self') return 'खुद (QR)';
    return '';
  }
  function tokLine(e) {
    var t = String(e.time_ist || '');
    var i = t.indexOf(', ');
    if (i > 0) t = t.slice(i + 2);
    var ty = tokType(e.type);
    return (e.mobile || '') + ' · ' + t + (ty ? ' · ' + ty : '');
  }
  function tokRender() {
    var q = ($('tok_search').value || '').trim().toLowerCase();
    $('tok_next').textContent = tokMeta.next ? tokMeta.next : '-';
    $('tok_count').textContent = tokRows.length;
    $('tok_updated').textContent = tokMeta.updated ? ('Updated ' + tokMeta.updated + ' IST' + (tokMeta.cap ? ' · aaj ki limit ' + tokMeta.cap : '')) : '';
    var box = $('toklist'); box.textContent = '';
    var shown = tokRows.filter(function (e) {
      return !q || String(e.name || '').toLowerCase().indexOf(q) >= 0 || String(e.mobile || '').indexOf(q) >= 0;
    });
    if (!shown.length) { box.appendChild(el('p', tokRows.length ? 'Koi match nahi.' : 'Aaj abhi koi token nahi.')); return; }
    shown.forEach(function (e) {
      var cx = /cancelled/i.test(String(e.by || ''));   // owner cancels a token by writing CANCELLED in the sheet's note column
      var row = el('div', '', 'tokrow' + (cx ? ' cxrow' : ''));   // class, not text: the row styles hang off .tokrow
      row.appendChild(el('div', String(e.token), 'n'));
      var m = el('div', '', 'm');
      m.appendChild(el('div', e.name || '', 'nm'));
      if (cx) m.appendChild(el('span', 'रद्द / Cancelled', 'cxbadge'));
      if (e.carried) m.appendChild(el('span', 'पिछले दिन से — ' + e.carried, 'cxbadge'));
      row.appendChild(m);
      row.appendChild(el('div', tokLine(e), 'mo'));
      var sv = el('div', '', 'sv');
      if (e.service) {
        sv.appendChild(document.createTextNode(e.service + ' · ' + (e.amount || '')));
        var pay = el('span', ' · ' + (e.payment || 'Pending'), 'pay' + (e.payment === 'Paid' ? ' on' : ''));
        sv.appendChild(pay);
        m.appendChild(sv);
      }
      var st = el('div', '', 'st ' + (e.status || 'waiting'));
      st.textContent = tokStatusLabel(e.status);
      m.appendChild(st);
      // Colour the row by what is done: work finished and paid = green,
      // money taken but work not finished = golden, no-show/cancelled = grey.
      if (e.status === 'done' && e.payment === 'Paid') row.className += ' done-paid';
      else if (e.payment === 'Paid' && e.status !== 'done' && e.status !== 'cancelled' && e.status !== 'noshow') row.className += ' paid-only';
      if (e.status === 'noshow' || e.status === 'cancelled') row.className += ' final';
      var act = el('div', '', 'act');
      if (e.status !== 'done') {
        var db = el('button', 'पूरा / Complete', 'dn');
        db.onclick = function () { tokMark(e, 'done', null, this); };
        act.appendChild(db);
        var nb = el('button', 'नहीं आया / No-show', 'ns');
        nb.onclick = function () { tokMark(e, 'noshow', 'Token ' + e.token + ' ko no-show mark karna hai? Is token par kaam khatam - customer ko dobara aana ho to naya token lena padega.', this); };
        act.appendChild(nb);
        if (e.status === 'paused') {
          // already parked: offer the way back so the button always does something visible
          var rb = el('button', 'फिर बुलाओ / Resume', 'pz');
          rb.onclick = function () { tokMark(e, 'waiting', null, this); };
          act.appendChild(rb);
        } else {
          var pb2 = el('button', 'रुका / Pending', 'pz');
          pb2.onclick = function () { tokMark(e, 'paused', null, this); };
          act.appendChild(pb2);
        }
      }
      if (e.service) {
        var pb = el('button', e.payment === 'Paid' ? 'Paid ✓' : 'Paid?', 'pd' + (e.payment === 'Paid' ? ' on' : ''));
        pb.onclick = function () {
          var next = e.payment === 'Paid' ? 'Pending' : 'Paid';
          var done = busy(this, '\u2026');
          call({ action: 'setPayment', tokenNo: e.token, payment: next }).then(function (r) {
            done();
            if (r.relogin) return showLogin();
            if (!r.ok) { flash(r.error || 'Payment save nahi hua. Dobara try karein.', true); return; }
            flash('Token ' + e.token + ' payment: ' + next);
            tokLoad();
          });
        };
        act.appendChild(pb);
      }
      if (tokDay && tokDay.can_service !== false) {
        var ss = document.createElement('select');
        ss.className = 'svcsel';
        var o0 = document.createElement('option');
        o0.value = ''; o0.textContent = '\u0938\u0947\u0935\u093e \u092c\u0926\u0932\u094b\u2026';
        ss.appendChild(o0);
        (tokSvc || []).forEach(function (x) {
          var o = document.createElement('option');
          o.value = x.id; o.textContent = x.name + ' \u2014 ' + x.amount;
          ss.appendChild(o);
        });
        ss.onchange = function () {
          var sid = this.value, self = this;
          if (!sid) return;
          self.disabled = true;
          call({ action: 'setService', tokenNo: e.token, serviceId: sid, day: tokDay.day }).then(function (r) {
            self.disabled = false;
            if (r.relogin) return showLogin();
            if (!r.ok) { self.value = ''; flash(r.error || 'Seva save nahi hui. Dobara try karein.', true); return; }
            flash('Token ' + e.token + ': ' + r.service);
            tokLoad();
          });
        };
        act.appendChild(ss);
      }
      var canDel = (tokDay && tokDay.can_delete !== false);
      var x = el('button', 'हटाओ / Delete', 'cx');
      x.onclick = function () {
        if (!confirm('Token ' + e.token + ' (' + e.name + ') register se hata dena hai? Ye wapas nahi aayega.')) return;
        var done = busy(this, '\u2026');
        call({ action: 'deleteToken', tokenNo: e.token }).then(function (r) {
          done();
          if (r.relogin) return showLogin();
          if (!r.ok) { flash(r.error || 'Delete nahi hua. Dobara try karein.', true); return; }
          flash('Token ' + e.token + ' delete ho gaya');
          tokLoad();
        });
      };
      if (canDel) act.appendChild(x);
      if (act.childNodes.length) row.appendChild(act);
      box.appendChild(row);
    });
  }
  function tokIssue(e) {
    e.preventDefault();
    var name = ($('t_name').value || '').trim(), mobile = ($('t_mobile').value || '').replace(/\D/g, '');
    $('tokmsg').textContent = '';
    if (!name) { $('tokmsg').textContent = 'Naam likho.'; return; }
    if (!/^\d{10}$/.test(mobile)) { $('tokmsg').textContent = '10 ank ka mobile number likho.'; return; }
    var sid = $('t_service').value;
    if (!sid || !tokSvcById(sid)) { $('tokmsg').textContent = 'Sewa chuno (service choose karo).'; return; }
    var issueBtn = e.submitter || $('tokform').querySelector('button[type=submit]');
    var issueDone = busy(issueBtn, 'बन रहा है…');
    call({ action: 'issueToken', name: name, mobile: mobile, serviceId: sid, note: ($('t_note').value || '').trim(), day: (($('t_day') || {}).value || 'today') }).then(function (r) {
      issueDone();
      if (!r || typeof r !== 'object') r = { ok: false, error: 'Server se jawab nahi aaya. Dobara try karein.' };
      if (r.relogin) return showLogin();
      if (!r.ok) { $('tokmsg').textContent = r.error || 'Token nahi mila. Dobara try karo.'; flash(r.error || 'Token nahi bana. Dobara try karein.', true); return; }
      flash('Token ban gaya: ' + r.token);
      $('tokdone').hidden = false;
      $('tok_done_num').textContent = r.token;
      $('tok_done_txt').textContent = (r.dup ? 'Yeh mobile pehle se hai - wahi purana token. ' : '') + (r.for_day_label ? (r.for_day_label + ' · ') : '') + r.name + ' · ' + r.mobile + ' · ' + (r.time_ist || '')
        + (r.service ? ' · ' + r.service + ' · ' + (r.amount || '') + ' · ' + (r.payment || 'Pending') : '');
      $('tokform').reset();
      $('t_amount').hidden = true;
      tokLoad();
    }).catch(function () {
      issueDone();
      $('tokmsg').textContent = 'Server se jawab nahi aaya. Internet check karke dobara try karein.';
      flash('Server se jawab nahi aaya. Dobara try karein.', true);
    });
  }

  if (token) call({ action: 'me' }).then(function (r) { if (r.ok) showApp(r.role, r.email); else showLogin(); });
})();

;(function () { function o() { var d = document.getElementById('firsttime'); if (d && location.hash === '#first-time') { d.open = true; d.scrollIntoView(); } } o(); window.addEventListener('hashchange', o); })();
