/**
 * Tokens (today's counter queue) for the staff panel - added to the live staff
 * Apps Script project on 15 Dec 2026 evening, owner request 20:30.
 *
 * Reads and writes the token sheet directly with SpreadsheetApp (same Google account
 * owns it), so this script needs no new OAuth scope and no token API key.
 * Rules match the token web app exactly: token = today's max + 1, one token per
 * mobile per day, 250 a day, staff email recorded on the row.
 *
 * No existing function is edited: doPost is wrapped, and every other action falls
 * through to the original handler.
 */
var TOKEN_SHEET_ID = '1iVk3x2TymGudqjjkfzeBngCus-mDWwJE6GHXuUEJBEI';
var TOKEN_DAY_CAP = 250;

function tokSheet_() {
  var id = PropertiesService.getScriptProperties().getProperty('TOKEN_SHEET_ID') || TOKEN_SHEET_ID;
  var ss = SpreadsheetApp.openById(id);
  return ss.getSheetByName('Tokens') || ss.getSheets()[0];
}

function tokDayStr_(d) {
  return Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd');
}

function tokDayOfRow_(row) {
  var raw = row[4];
  if (raw instanceof Date) return tokDayStr_(raw);
  var m = String(row[3] || '').match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return '';
  var mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()) + 1;
  if (!mo) return '';
  return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}

function tokState_() {
  var sh = tokSheet_();
  var last = sh.getLastRow();
  var width = Math.max(sh.getLastColumn(), 7);
  var rows = last > 1 ? sh.getRange(2, 1, last - 1, width).getValues() : [];
  var today = tokDayStr_(new Date());
  var max = 0;
  var entries = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][1] || '').trim() === '') continue;
    if (tokDayOfRow_(rows[i]) !== today) continue;
    var t = Number(rows[i][0]) || 0;
    if (t > max) max = t;
    var tv = rows[i][3];
    var ts = (tv instanceof Date) ? Utilities.formatDate(tv, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a') : String(tv);
    var ty = String(rows[i][5] || '').toLowerCase();
    entries.push({ token: t, name: String(rows[i][1]), mobile: String(rows[i][2]), time_ist: ts, type: (ty === 'staff' || ty === 'website' || ty === 'self') ? ty : '', by: String(rows[i][6] || '') });
  }
  entries.sort(function (a, b) { return b.token - a.token; });
  return { sh: sh, max: max, entries: entries, count: entries.length };
}

function tokList_(s) {
  var st = tokState_();
  return {
    ok: true,
    count: st.count,
    next: st.max + 1,
    cap: TOKEN_DAY_CAP,
    updated_ist: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a'),
    entries: st.entries
  };
}

function tokIssue_(b, s) {
  var name = String(b.name || '').trim().slice(0, 60);
  var mobile = String(b.mobile || '').replace(/[^0-9]/g, '');
  var note = String(b.note || '').trim().slice(0, 60);
  if (name.length < 2) return { ok: false, error: 'Naam likho.' };
  if (mobile.length !== 10) return { ok: false, error: '10 ank ka mobile number likho.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var st = tokState_();
    for (var i = 0; i < st.entries.length; i++) {
      if (String(st.entries[i].mobile).replace(/[^0-9]/g, '') === mobile) {
        return { ok: true, dup: true, token: st.entries[i].token, name: st.entries[i].name, mobile: st.entries[i].mobile, time_ist: st.entries[i].time_ist, type: st.entries[i].type };
      }
    }
    if (st.count >= TOKEN_DAY_CAP) return { ok: false, error: 'Aaj ka counter band hai (' + TOKEN_DAY_CAP + ' tokens).' };
    var now = new Date();
    var tok = st.max + 1;
    var ist = Utilities.formatDate(now, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
    st.sh.appendRow([tok, name, mobile, ist, now, 'staff', String(s.email || '') + (note ? ' | ' + note : '')]);
    return { ok: true, token: tok, name: name, mobile: mobile, time_ist: ist, type: 'staff' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function tokCancel_(b, s) {
  if (String(s.role || '') !== 'admin') return { ok: false, error: 'Admin only.' };
  var tok = parseInt(b.token, 10);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = tokSheet_();
    var last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 7)).getValues() : [];
    var today = tokDayStr_(new Date());
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (tokDayOfRow_(rows[i]) !== today) continue;
      sh.deleteRow(i + 2);
      return { ok: true, token: tok };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Wrap the existing doPost: token actions are handled here, everything else goes to
// the original handler untouched.
var staffPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var a = String(body.action || '');
  if (a === 'listTokens' || a === 'issueToken' || a === 'cancelToken') {
    var s = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (!s || s.rateLimited) return out_({ ok: false, relogin: true });
    if (a === 'listTokens') return out_(tokList_(s));
    if (a === 'issueToken') return out_(tokIssue_(body, s));
    return out_(tokCancel_(body, s));
  }
  if (staffPrevDoPost_) return staffPrevDoPost_(e);
  return out_({ ok: false, error: 'unknown action' });
};
