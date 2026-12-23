/**
 * Customer login for the Prayagi site and app - self-contained add-on file.
 *
 * Paste this file into the LIVE staff backend project as a NEW file named
 * "CustomerLogin.gs" (same project as Code.gs, Tokens.gs and GoogleLogin.gs).
 * Like Tokens.gs and GoogleLogin.gs it wraps doPost, handles its own actions
 * first and passes everything else to the previous doPost.
 *
 * Owner's order (23 Dec 2026 10:36):
 *   - customers log in with Google or email + password; a first-time login
 *     creates the account by itself (no separate sign-up screen),
 *   - after login a customer sees their own record: which token, which service,
 *     when, how much,
 *   - WhatsApp OTP is NOT built yet (WA_ENABLED is false in Code.gs); this file
 *     says so plainly instead of pretending,
 *   - everything stays behind CUSTOMER_LOGIN_ENABLED in Code.gs: while it is
 *     false every action here answers "customer login is not open yet".
 *
 * Customers sheet: A mobile, B name, C status, D created, E lockuntil,
 * F email, G password salt, H password hash. Columns F-H are added here on
 * first use; staff-created rows (A-E only) keep working.
 *
 * Tokens sheet (written by Tokens.gs): 1 token, 2 name, 3 mobile, 4 date,
 * 5 created, 6 by, 7 staff email, 8 service, 9 amount, 10 payment, 11 status.
 */

var CL_MAX_ROWS = 50;                 // history rows returned
var CL_SHEET = 'Customers';

/* ---------- sheet helpers ---------- */

function clSheet_() {
  var sh = sheet_(CL_SHEET), last = Math.max(sh.getLastColumn(), 8);
  var head = sh.getRange(1, 1, 1, last).getValues()[0].join('').trim();
  if (!head) sh.getRange(1, 1, 1, 8).setValues([['Mobile', 'Name', 'Status', 'Created', 'LockUntil', 'Email', 'Salt', 'Hash']]);
  return sh;
}

function clRows_() {
  var sh = clSheet_(), rows = sh.getDataRange().getValues();
  return { sh: sh, rows: rows };
}

function clByMobile_(mobile) {
  var r = clRows_(), m = String(mobile || '').replace(/\D/g, '');
  for (var i = 1; i < r.rows.length; i++) if (String(r.rows[i][0]) === m) return { sh: r.sh, n: i + 1, row: r.rows[i] };
  return null;
}

function clByEmail_(email) {
  var r = clRows_(), e = norm_(email);
  if (!e) return null;
  for (var i = 1; i < r.rows.length; i++) if (norm_(r.rows[i][5]) === e) return { sh: r.sh, n: i + 1, row: r.rows[i] };
  return null;
}

/* ---------- passwords and sessions ---------- */

function clHash_(salt, pw) {
  var v = String(salt) + '|' + String(pw);
  for (var i = 0; i < PW_ROUNDS; i++) v = b64_(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, v + '|' + i));
  return v;
}

function clOpen_() { return typeof CUSTOMER_LOGIN_ENABLED !== 'undefined' && CUSTOMER_LOGIN_ENABLED === true; }

function clSession_(mobile, email) {
  var now = Date.now(), token = rand_(32);
  P.setProperty('csess:' + hash_(token), JSON.stringify({ mobile: mobile, email: email, exp: now + SESSION_TTL_MS, seen: now }));
  return { ok: true, token: token, role: 'customer', mobile: mobile, email: email };
}

function clCheck_(token) {
  var t = String(token || '');
  if (t.length < 20) return null;
  var key = 'csess:' + hash_(t), raw = P.getProperty(key);
  if (!raw) return null;
  var s;
  try { s = JSON.parse(raw); } catch (e) { return null; }
  var now = Date.now();
  if (now > Number(s.exp || 0) || now - Number(s.seen || 0) > IDLE_MS) { P.deleteProperty(key); return null; }
  s.seen = now;
  P.setProperty(key, JSON.stringify(s));
  return s;
}

/* ---------- actions ---------- */

/** The page asks this first so it can show the honest state instead of a dead form. */
function clOpenState_() {
  return { ok: true, open: clOpen_() };
}

/** First login creates the account: name + mobile + email + password. */
function clSignup_(b) {
  if (!clOpen_()) return { ok: false, error: 'Customer login abhi khula nahi hai.' };
  var mobile = String(b.mobile || '').replace(/\D/g, '');
  if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, error: '10 ank ka mobile number daalein.' };
  var email = norm_(b.email);
  if (!validEmail_(email)) return { ok: false, error: 'Email theek nahi hai.' };
  var pw = String(b.password || '');
  if (pw.length < PW_MIN) return { ok: false, error: 'Password kam se kam ' + PW_MIN + ' akshar ka rakhein.' };
  if (clByMobile_(mobile)) return { ok: false, error: 'Yeh mobile pehle se juda hai. Login karein.' };
  if (clByEmail_(email)) return { ok: false, error: 'Yeh email pehle se juda hai. Login karein.' };
  var salt = rand_(16);
  var sh = clSheet_();
  sh.appendRow([mobile, clean_(b.name, 60), 'active', new Date(), 0, email, salt, clHash_(salt, pw)]);
  audit_(email, 'customer signup', mobile);
  return clSession_(mobile, email);
}

/** Google or email + password. Google needs a mobile on the first login. */
function clLogin_(b) {
  if (!clOpen_()) return { ok: false, error: 'Customer login abhi khula nahi hai.' };
  var now = Date.now();

  if (b.idtoken) {
    if (typeof glVerifyToken_ !== 'function') return { ok: false, error: 'Google login abhi uplabdh nahi hai.' };
    var g = glVerifyToken_(b.idtoken);
    if (g.error) return { ok: false, error: g.error };
    var hit = clByEmail_(g.email);
    if (!hit) {
      var mobile = String(b.mobile || '').replace(/\D/g, '');
      if (!/^[6-9]\d{9}$/.test(mobile)) return { ok: false, needMobile: true, email: g.email, name: g.name || '' };
      if (clByMobile_(mobile)) return { ok: false, error: 'Yeh mobile kisi doosre account se juda hai.' };
      clSheet_().appendRow([mobile, clean_(g.name || b.name, 60), 'active', new Date(), 0, g.email, '', '']);
      audit_(g.email, 'customer signup (google)', mobile);
      return clSession_(mobile, g.email);
    }
    if (now < Number(hit.row[4] || 0)) return { ok: false, error: 'Account 24 ghante ke liye band hai.' };
    return clSession_(String(hit.row[0]), g.email);
  }

  var mobile2 = String(b.mobile || '').replace(/\D/g, '');
  var email2 = norm_(b.email);
  var rec = mobile2 ? clByMobile_(mobile2) : clByEmail_(email2);
  if (!rec) return { ok: false, error: 'Yeh account nahi mila. Pehli baar login karein.' };
  if (now < Number(rec.row[4] || 0)) return { ok: false, error: 'Account 24 ghante ke liye band hai. Baad me koshish karein.' };
  var salt = String(rec.row[6] || ''), hash = String(rec.row[7] || '');
  if (!salt || !hash) return { ok: false, error: 'Is account me password nahi hai. Google se login karein.' };
  if (clHash_(salt, String(b.password || '')) !== hash) {
    var fails = Number(P.getProperty('cfail:' + rec.row[0]) || 0) + 1;
    P.setProperty('cfail:' + rec.row[0], String(fails));
    if (fails >= PW_FAILS) {
      rec.sh.getRange(rec.n, 5).setValue(now + LOCK_MS);
      P.deleteProperty('cfail:' + rec.row[0]);
      audit_(String(rec.row[0]), 'customer locked after wrong passwords', String(rec.row[0]));
      return { ok: false, error: '3 galat koshish. Account 24 ghante ke liye band.' };
    }
    return { ok: false, error: 'Password galat hai.' };
  }
  P.deleteProperty('cfail:' + rec.row[0]);
  return clSession_(String(rec.row[0]), String(rec.row[5] || ''));
}

/** The customer's own record: token, service, date, amount, payment. */
function clHistory_(b) {
  if (!clOpen_()) return { ok: false, error: 'Customer login abhi khula nahi hai.' };
  var s = clCheck_(b.token);
  if (!s) return { ok: false, relogin: true };
  var sh = sheet_('Tokens'), last = sh.getLastRow();
  if (last < 2) return { ok: true, mobile: s.mobile, rows: [] };
  var width = Math.max(sh.getLastColumn(), 11);
  var rows = sh.getRange(2, 1, last - 1, width).getValues(), out = [];
  for (var i = rows.length - 1; i >= 0 && out.length < CL_MAX_ROWS; i--) {
    if (String(rows[i][2]) !== String(s.mobile)) continue;
    out.push({
      token: String(rows[i][0]),
      service: String(rows[i][7] || ''),
      amount: String(rows[i][8] || ''),
      payment: String(rows[i][9] || ''),
      status: String(rows[i][10] || ''),
      date: fmtDate_(rows[i][3]),
      time: fmtTime_(rows[i][4])
    });
  }
  return { ok: true, mobile: s.mobile, rows: out };
}

function clLogout_(b) {
  var t = String(b.token || '');
  if (t.length >= 20) P.deleteProperty('csess:' + hash_(t));
  return { ok: true };
}

/* ---------- doPost wrap (same pattern as Tokens.gs and GoogleLogin.gs) ---------- */

var clPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;

doPost = function (e) {
  var body = null;
  try { body = PrayagiAbuse.parseBody(e && e.postData && e.postData.contents); } catch (x) { body = null; }
  var a = body && body.action;
  if (a === 'custOpen') return out_(clOpenState_());
  if (a === 'custSignup' || a === 'custLogin' || a === 'custHistory' || a === 'custLogout') {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(10000); } catch (x) { return out_({ ok: false, error: 'Busy, try again.' }); }
    try {
      if (a === 'custSignup') return out_(clSignup_(body));
      if (a === 'custLogin') return out_(clLogin_(body));
      if (a === 'custHistory') return out_(clHistory_(body));
      return out_(clLogout_(body));
    } catch (err) {
      return out_({ ok: false, error: 'Server error.' });
    } finally {
      lock.releaseLock();
    }
  }
  if (clPrevDoPost_) return clPrevDoPost_(e);
  return out_({ ok: false, error: 'unknown action' });
};
