/**
 * Staff token endpoints + per-day numbering + token type for the live
 * "Netra QR Token" project. Added 15 Dec 2026 evening.
 *
 * Owner decisions (15 Dec): the counter resets every day, and every token carries
 * its type: staff (issued at the counter), self (customer used the QR page),
 * website (customer came from the website link, ?src=website).
 *
 * Nothing existing is edited: submitEntry, doGet and doPost are wrapped, and the
 * customer page keeps its exact wording and behaviour.
 *
 * Sheet columns: A token, B name, C mobile, D time text, E raw date,
 *                F type (staff|self|website), G issued by (staff email).
 */
var TOKEN_DAY_CAP = 250;

function tokenKey_() {
  return (typeof JSON_KEY !== 'undefined' && JSON_KEY) ? JSON_KEY : '';
}

function tokenDayStr_(d) {
  return Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd');
}

function tokenTodayStr_() {
  return tokenDayStr_(new Date());
}

function tokenDayOfRow_(row) {
  var raw = row[4];
  if (raw instanceof Date) return tokenDayStr_(raw);
  var m = String(row[3] || '').match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return '';
  var mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()) + 1;
  if (!mo) return '';
  return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}

function tokenIsToday_(row) {
  return tokenDayOfRow_(row) === tokenTodayStr_();
}

function tokenTypeOf_(v) {
  var s = String(v || '').toLowerCase();
  if (s === 'staff' || s === 'website' || s === 'self') return s;
  return '';
}

function tokenOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function tokenState_() {
  var sh = getSheet_();
  var last = sh.getLastRow();
  var width = Math.max(sh.getLastColumn(), 7);
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [];
  var max = 0;
  var entries = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1] || '').trim() === '') continue;
    if (!tokenIsToday_(rows[i])) continue;
    var t = Number(rows[i][0]) || 0;
    if (t > max) max = t;
    var tv = rows[i][3];
    var ts = (tv instanceof Date) ? Utilities.formatDate(tv, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a') : String(tv);
    entries.push({
      token: t,
      name: String(rows[i][1]),
      mobile: String(rows[i][2]),
      time_ist: ts,
      type: tokenTypeOf_(rows[i][5]),
      by: String(rows[i][6] || '')
    });
  }
  entries.sort(function (a, b) { return b.token - a.token; });
  return { sh: sh, max: max, entries: entries, count: entries.length };
}

function tokenListToday_() {
  var st = tokenState_();
  return {
    ok: true,
    count: st.count,
    next: st.max + 1,
    cap: TOKEN_DAY_CAP,
    updated_ist: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a'),
    entries: st.entries
  };
}

function tokenIssueToday_(body) {
  var name = String(body.name || '').trim().slice(0, 60);
  var mobile = String(body.mobile || '').replace(/[^0-9]/g, '');
  var note = String(body.note || '').trim().slice(0, 60);
  var by = String(body.by || '').slice(0, 80);
  if (name.length < 2) return { ok: false, error: 'Naam likho.' };
  if (mobile.length !== 10) return { ok: false, error: '10 ank ka mobile number likho.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var st = tokenState_();
    for (var i = 0; i < st.entries.length; i++) {
      if (String(st.entries[i].mobile).replace(/[^0-9]/g, '') === mobile) {
        return { ok: true, dup: true, token: st.entries[i].token, name: st.entries[i].name, mobile: st.entries[i].mobile, time_ist: st.entries[i].time_ist, type: st.entries[i].type };
      }
    }
    if (st.count >= TOKEN_DAY_CAP) return { ok: false, error: 'Aaj ka counter band hai (' + TOKEN_DAY_CAP + ' tokens).' };
    var now = new Date();
    var tok = st.max + 1;
    var ist = Utilities.formatDate(now, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
    st.sh.appendRow([tok, name, mobile, ist, now, 'staff', by + (note ? ' | ' + note : '')]);
    return { ok: true, token: tok, name: name, mobile: mobile, time_ist: ist, type: 'staff' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function tokenCancelToday_(body) {
  var tok = parseInt(body.token, 10);
  var by = String(body.by || '').slice(0, 80);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = getSheet_();
    var last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 7)).getValues() : [];
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (!tokenIsToday_(rows[i])) continue;
      sh.deleteRow(i + 2);
      return { ok: true, token: tok, cancelled_by: by };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// ---- customer path: per-day numbering, per-day duplicate check, and the type ----
var tokenPrevSubmit_ = (typeof submitEntry === 'function') ? submitEntry : null;
submitEntry = function (name, mobile, src) {
  var nm = String(name || '').trim().slice(0, 60);
  var mb = String(mobile || '').replace(/[^0-9]/g, '');
  if (nm.length < 2 || mb.length !== 10 || mb.charAt(0) < '6') {
    if (tokenPrevSubmit_) return tokenPrevSubmit_(name, mobile);
  }
  var type = (String(src || '').toLowerCase() === 'website') ? 'website' : 'self';
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var st = tokenState_();
    for (var i = 0; i < st.entries.length; i++) {
      if (String(st.entries[i].mobile).replace(/[^0-9]/g, '') === mb) {
        return { ok: true, token: st.entries[i].token, name: st.entries[i].name, duplicate: true, type: st.entries[i].type };
      }
    }
    if (st.count >= TOKEN_DAY_CAP) return { ok: false, error: 'Aaj ka counter band hai. Kal dobara aayein.' };
    var now = new Date();
    var tok = st.max + 1;
    var ist = Utilities.formatDate(now, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
    st.sh.appendRow([tok, nm, mb, ist, now, type, '']);
    return { ok: true, token: tok, name: nm, duplicate: false, type: type };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
};

// ---- the customer page gets the source from the link it was opened with ----
var tokenPrevDoGet_ = (typeof doGet === 'function') ? doGet : null;
doGet = function (e) {
  var out = tokenPrevDoGet_ ? tokenPrevDoGet_(e) : null;
  var p = (e && e.parameter) || {};
  if (!out || p.page === 'list' || p.page === 'json') return out;
  try {
    var src = (String(p.src || '').toLowerCase() === 'website') ? 'website' : 'self';
    var html = out.getContent();
    var patched = html.replace(/submitEntry\(\s*nm\s*,\s*mb\s*\)/g, "submitEntry(nm,mb,'" + src + "')");
    var fresh = HtmlService.createHtmlOutput(patched);
    try { if (out.getTitle()) fresh.setTitle(out.getTitle()); } catch (e1) {}
    try { fresh.addMetaTag('viewport', 'width=device-width, initial-scale=1'); } catch (e2) {}
    return fresh;
  } catch (err) {
    return out;
  }
};

// ---- POST endpoint for the staff backend (key = the project's existing JSON_KEY) ----
var tokenPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var p = (e && e.parameter) || {};
  if (String(p.key || '') !== tokenKey_()) return tokenOut_({ ok: false, error: 'bad key' });
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var action = String(body.action || '');
  if (action === 'list') return tokenOut_(tokenListToday_());
  if (action === 'issue') return tokenOut_(tokenIssueToday_(body));
  if (action === 'cancel') return tokenOut_(tokenCancelToday_(body));
  if (tokenPrevDoPost_) return tokenPrevDoPost_(e);
  return tokenOut_({ ok: false, error: 'unknown action' });
};
