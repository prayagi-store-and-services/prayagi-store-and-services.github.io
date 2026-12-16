/**
 * Google staff login for the Prayagi staff backend - self-contained add-on file.
 *
 * Paste this file into the LIVE staff backend project as a NEW file named
 * "GoogleLogin.gs" (same project as Code.gs and Tokens.gs). It does not edit
 * Code.gs: like Tokens.gs it wraps doPost, handles its own action first and
 * passes everything else to the previous doPost.
 *
 * Flow (Deepak's spec, 16 Dec 2026):
 *   1. Admin adds a staff member with a category -> gets an 8-digit invite code
 *      (existing createInvite_, 24 hours, single use).
 *   2. Staff enters the code on the panel and taps "Sign in with Google".
 *   3. The panel sends {action:'googleLogin', invite:'12345678', idtoken:'...'}.
 *      This file verifies the Google ID token, binds the code to that Google
 *      account, creates the staff row's login and returns a normal session token.
 *   4. Removing the staff member (setStaffActive_) ends access at once, because
 *      session_ re-checks roleOf_ on every call.
 *
 * Before deploying: set GOOGLE_CLIENT_ID below to the Web OAuth client ID whose
 * authorised JavaScript origin is https://prayagi-store-and-services.github.io
 *
 * Categories: general | manager | printing. Enforcement is done by
 * glNeed_()/GL_ACCESS below; call glNeed_(s,'tok.issue') at the top of every
 * action that a category may not use. Admin always passes.
 */

var GOOGLE_CLIENT_ID = '101636656822-2a845qpmofd1jcu01n2sjgt3rdeni5g0.apps.googleusercontent.com';
var GL_ENFORCE = true;                 // false = record the category but do not block (safe first deploy)
var GL_CATEGORIES = ['general', 'manager', 'printing'];
var GL_CAT_COL = 12;                   // Staff sheet column L (after lockuntil in K)
var GL_FAIL_WINDOW_MS = 15 * 60 * 1000;
var GL_FAIL_LIMIT = 8;                 // wrong invite tries per 15 minutes, global

var GL_ACCESS = {
  general:  ['tok.issue', 'tok.status', 'tok.list', 'tok.payment'],
  printing: ['tok.list', 'print.queue', 'print.decide'],
  manager:  ['tok.issue', 'tok.status', 'tok.list', 'tok.payment', 'tok.delete', 'tok.floor',
             'print.queue', 'print.decide', 'announce', 'board']
};

/* ---------- helpers ---------- */

function glSheet_() { return sheet_('Staff'); }

function glRows_() {
  var sh = glSheet_(), rows = sh.getDataRange().getValues();
  return { sh: sh, rows: rows };
}

/** Staff row by Google email (column A). */
function glByEmail_(email) {
  var r = glRows_(), e = norm_(email);
  for (var i = 1; i < r.rows.length; i++) if (norm_(r.rows[i][0]) === e) return { sh: r.sh, n: i + 1, row: r.rows[i] };
  return null;
}

/** Staff row whose stored invite hash matches this code and is still valid. */
function glByInvite_(code) {
  var digits = String(code || '').replace(/\D/g, '');
  if (digits.length !== 8) return null;
  var want = hash_('inv|' + digits), now = Date.now(), r = glRows_();
  for (var i = 1; i < r.rows.length; i++) {
    var row = r.rows[i];
    if (!row[7]) continue;
    if (!(now < Number(row[8] || 0))) continue;
    if (!same_(String(row[7]), want)) continue;
    return { sh: r.sh, n: i + 1, row: row };
  }
  return null;
}

function glCategory_(row) {
  var c = String((row && row[GL_CAT_COL - 1]) || '').toLowerCase();
  return GL_CATEGORIES.indexOf(c) >= 0 ? c : '';
}

/** Category of a live session's email, read fresh from the sheet. */
function glCatOf_(email) {
  var st = glByEmail_(email);
  return st ? glCategory_(st.row) : '';
}

/**
 * Permission gate. Call at the top of every category-sensitive action:
 *   var deny = glNeed_(s, 'tok.issue'); if (deny) return deny;
 * Admin passes. A staff row with no category is treated as 'general'
 * (safe default) until the admin sets one.
 */
function glNeed_(s, cap) {
  if (!s || !s.email) return { ok: false, error: 'Login chahiye.' };
  if (s.role === 'admin') return null;
  if (!GL_ENFORCE) return null;
  var cat = glCatOf_(s.email) || 'general';
  var allowed = GL_ACCESS[cat] || [];
  if (allowed.indexOf(cap) >= 0) return null;
  return { ok: false, error: 'Aapke staff category me ye kaam allowed nahi hai.' };
}

function glFailCount_() {
  var now = Date.now(), raw = P.getProperty('glog:fails');
  var list = [];
  try { list = raw ? JSON.parse(raw) : []; } catch (e) { list = []; }
  list = list.filter(function (t) { return typeof t === 'number' && t > now - GL_FAIL_WINDOW_MS && t <= now; });
  return list;
}
function glNoteFail_() {
  var list = glFailCount_();
  list.push(Date.now());
  P.setProperty('glog:fails', JSON.stringify(list.slice(-40)));
  return list.length;
}

/** Verify a Google ID token and return {email} or {error}. */
function glVerifyToken_(idtoken) {
  var t = String(idtoken || '');
  if (t.length < 100 || t.length > 4096) return { error: 'Token nahi mila.' };
  var res;
  try {
    res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t),
      { muteHttpExceptions: true });
  } catch (e) { return { error: 'Google se baat nahi ho payi.' }; }
  if (res.getResponseCode() !== 200) return { error: 'Google token galat hai.' };
  var d;
  try { d = JSON.parse(res.getContentText()); } catch (e) { return { error: 'Google ka jawab samajh nahi aaya.' }; }
  if (String(d.aud) !== GOOGLE_CLIENT_ID) return { error: 'Token kisi doosre app ka hai.' };
  var verified = d.email_verified === true || d.email_verified === 'true';
  if (!verified) return { error: 'Google email verified nahi hai.' };
  if (Number(d.exp) * 1000 < Date.now()) return { error: 'Token purana hai, dobara sign in karein.' };
  if (d.iss !== 'accounts.google.com' && d.iss !== 'https://accounts.google.com') return { error: 'Token ka source galat hai.' };
  var email = norm_(d.email);
  if (!validEmail_(email)) return { error: 'Google email galat hai.' };
  if (email === ADMIN) return { error: 'Admin account staff login ke liye nahi hai.' };
  return { email: email, name: String(d.name || '') };
}

/* ---------- the action ---------- */

/**
 * googleLogin: { invite?, idtoken }
 * With invite  -> bind that code to this Google account and activate the staff row.
 * Without      -> normal sign-in for an already bound staff account.
 */
function glGoogleLogin_(b) {
  var body = b || {};
  var tok = glVerifyToken_(body.idtoken);
  if (tok.error) return { ok: false, error: tok.error };

  var email = tok.email, now = Date.now();

  // Already bound staff member: sign in, no invite needed.
  var bound = glByEmail_(email);
  if (bound) {
    if (String(bound.row[2]) !== 'active') return { ok: false, error: 'Ye staff account band hai. Admin se baat karein.' };
    return glSession_(email, glCategory_(bound.row));
  }

  // New staff member: an invite code is required.
  var code = String(body.invite || '').replace(/\D/g, '');
  if (!code) return { ok: false, error: 'Staff code chahiye. Admin se naya code lein.' };
  if (glFailCount_().length >= GL_FAIL_LIMIT) return { ok: false, error: 'Bahut zyada galat koshish. 15 minute baad try karein.' };

  var st = glByInvite_(code);
  if (!st) {
    glNoteFail_();
    return { ok: false, error: 'Staff code galat ya purana hai. Admin se naya code lein.' };
  }

  // One Google account = one staff member.
  var cat = glCategory_(st.row) || 'general';
  st.sh.getRange(st.n, 1).setValue(email);                    // A: Google email
  if (!String(st.row[1] || '')) st.sh.getRange(st.n, 2).setValue(clean_(tok.name, 60));
  st.sh.getRange(st.n, 3).setValue('active');                 // C: status
  st.sh.getRange(st.n, 4).setValue(new Date());               // D: added
  st.sh.getRange(st.n, 8).setValue('');                       // H: invite is single use
  st.sh.getRange(st.n, 9).setValue(0);                        // I: expiry cleared
  st.sh.getRange(st.n, 10).setValue(0);                       // J: fails
  st.sh.getRange(st.n, 11).setValue(0);                       // K: lock
  if (!glCategory_(st.row)) st.sh.getRange(st.n, GL_CAT_COL).setValue('general');
  audit_(email, 'staff joined with Google', email + ' (' + cat + ')');
  return glSession_(email, cat);
}

function glSession_(email, cat) {
  var now = Date.now(), token = rand_(32);
  P.setProperty('sess:' + hash_(token), JSON.stringify({
    email: email, role: 'staff', cat: cat, exp: now + SESSION_TTL_MS, seen: now
  }));
  return { ok: true, token: token, role: 'staff', email: email, category: cat };
}

/** Admin helper: set or change a staff member's category. */
function glSetCategory_(b) {
  var st = glByEmail_(b.email);
  var cat = String(b.category || '').toLowerCase();
  if (!st) return { ok: false, error: 'Staff member nahi mila.' };
  if (GL_CATEGORIES.indexOf(cat) < 0) return { ok: false, error: 'Category galat hai.' };
  st.sh.getRange(st.n, GL_CAT_COL).setValue(cat);
  audit_('admin', 'staff category set', norm_(b.email) + ' -> ' + cat);
  return { ok: true, category: cat };
}


/**
 * Admin: add a staff member who has not signed in yet.
 * { name, category } -> creates a row with no email, status 'pending', then
 * returns a one-time 8-digit code (24 hours). The Google account that redeems
 * the code fills the email column and activates the row.
 */
function glAddStaff_(b) {
  var name = clean_(b.name, 60);
  var cat = String(b.category || '').toLowerCase();
  if (!name) return { ok: false, error: 'Staff ka naam likhein.' };
  if (GL_CATEGORIES.indexOf(cat) < 0) return { ok: false, error: 'Category chunein.' };
  var sh = glSheet_();
  var code = code6_() + code6_().slice(0, 2);
  var row = ['', name, 'pending', new Date(), '', '', '', hash_('inv|' + code), Date.now() + 24 * 3600000, 0, 0, cat];
  sh.appendRow(row);
  audit_('admin', 'staff invited (' + cat + ')', name);
  return { ok: true, invite: code, category: cat, note: '24 ghante, ek baar. Staff ko khud dena hai.' };
}

/* ---------- doPost wrap (same pattern as Tokens.gs) ---------- */

var glPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;

doPost = function (e) {
  var body = null;
  try { body = PrayagiAbuse.parseBody(e && e.postData && e.postData.contents); } catch (x) { body = null; }
  var a = body && body.action;
  if (a === 'googleLogin') {
    var lock = LockService.getScriptLock();
    try { lock.waitLock(10000); } catch (x) { return out_({ ok: false, error: 'Busy, try again.' }); }
    try { return out_(glGoogleLogin_(body)); }
    catch (err) { return out_({ ok: false, error: 'Server error.' }); }
    finally { lock.releaseLock(); }
  }
  if (a === 'addStaffInvite') {
    var s2 = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (!s2 || s2.rateLimited) return out_({ ok: false, relogin: true });
    if (s2.role !== 'admin') return out_({ ok: false, error: 'Admin only.' });
    return out_(glAddStaff_(body));
  }
  if (a === 'setStaffCategory') {
    var s = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (!s || s.rateLimited) return out_({ ok: false, relogin: true });
    if (s.role !== 'admin') return out_({ ok: false, error: 'Admin only.' });
    return out_(glSetCategory_(body));
  }
  if (a === 'me') {                                  // expose the category to the panel
    var me = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (me && !me.rateLimited) {
      var cat = me.role === 'admin' ? 'admin' : glCatOf_(me.email);
      return out_({ ok: true, email: me.email, role: me.role, category: cat });
    }
  }
  if (glPrevDoPost_) return glPrevDoPost_(e);
  return out_({ ok: false, error: 'unknown action' });
};
