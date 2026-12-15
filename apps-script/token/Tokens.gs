/**
 * Staff endpoints + per-day numbering for the live token web app
 * (Apps Script project "Netra QR Token", deployed 15 Dec 2026 10:18 IST).
 *
 * WHY THIS FILE IS SEPARATE
 * The live project's Code.gs was written in a hurry on 15 Dec and is not in git.
 * This file is self-contained on purpose: it opens the sheet by id and formats IST
 * itself, so it does not depend on the helper names of the existing Code.gs.
 *
 * WIRE-UP (two small edits in the project's Code.gs, nothing else changes):
 *   1) at the top of doGet(e):
 *        var __p = (e && e.parameter && e.parameter.page) || '';
 *        if (__p === 'stafflist') return tokenStaffList_(e);
 *   2) add this function if the project has no doPost yet:
 *        function doPost(e) { return tokenStaffPost_(e); }
 *
 * WHAT IT ADDS
 *   - page=stafflist (GET, key): today's tokens, newest first, plus the next number.
 *   - POST {action:'issue', name, mobile, note, by}   -> counter-issued token.
 *   - POST {action:'cancel', token, by}               -> removes today's row (admin only,
 *                                                       enforced by the staff backend).
 *   - Per-day numbering: token = today's max + 1, so the queue restarts at 1 every day
 *     instead of counting to 900 over a year. The same mobile gets the same token
 *     within the same day only.
 *   - A "Date (IST)" column (F) so numbering never has to parse display text.
 *     Older rows without F fall back to parsing "d Mmm yyyy" from the Time column.
 *   - A per-day cap (TOKEN_DAY_CAP) so a spammer cannot fill the sheet.
 *
 * The key is the project's existing JSON_KEY. Nothing here is public: every entry
 * point checks the key first.
 */
var TOKEN_SHEET_ID = '1iVk3x2TymGudqjjkfzeBngCus-mDWwJE6GHXuUEJBEI';
var TOKEN_SHEET_TAB = '';      // '' = first tab
var TOKEN_DAY_CAP = 250;       // tokens per day, then the counter is closed
var TOKEN_TZ = 'Asia/Kolkata';

function tokenKey_() {
  if (typeof JSON_KEY !== 'undefined' && JSON_KEY) return JSON_KEY;
  return PropertiesService.getScriptProperties().getProperty('TOKEN_API_KEY') || '';
}

function tokenSheet_() {
  var ss = SpreadsheetApp.openById(TOKEN_SHEET_ID);
  var sh = TOKEN_SHEET_TAB ? ss.getSheetByName(TOKEN_SHEET_TAB) : ss.getSheets()[0];
  var last = sh.getLastColumn();
  if (last < 6) sh.getRange(1, 6).setValue('Date (IST)');
  return sh;
}

function tokenStampIst_(d) {
  return Utilities.formatDate(d, TOKEN_TZ, 'd MMM yyyy, h:mm a');
}

function tokenDayIst_(d) {
  return Utilities.formatDate(d, TOKEN_TZ, 'yyyy-MM-dd');
}

// Day of a stored row: prefer the Date column, else parse "15 Dec 2026, 1:46 PM".
function tokenDayOfRow_(timeCell, dateCell) {
  var s = String(dateCell || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  var t = String(timeCell || '');
  if (t instanceof Date) return tokenDayIst_(t);
  var m = t.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  if (!m) return '';
  var mo = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'].indexOf(m[2].toLowerCase()) + 1;
  if (!mo) return '';
  return m[3] + '-' + ('0' + mo).slice(-2) + '-' + ('0' + m[1]).slice(-2);
}

function tokenToday_() {
  var sh = tokenSheet_();
  var values = sh.getDataRange().getValues();
  var today = tokenDayIst_(new Date());
  var out = { sh: sh, rows: values, today: today, entries: [], max: 0, count: 0 };
  for (var i = 1; i < values.length; i++) {
    var row = values[i];
    if (String(row[0] || '').trim() === '') continue;
    var day = tokenDayOfRow_(row[3], row[5]);
    if (day !== today) continue;
    var tok = Number(row[0]) || 0;
    if (tok > out.max) out.max = tok;
    out.count++;
    out.entries.push({
      token: tok,
      name: String(row[1] || ''),
      mobile: String(row[2] || ''),
      time_ist: String(row[3] || ''),
      by: String(row[4] || '').indexOf('staff:') === 0 ? String(row[4]).slice(6) : ''
    });
  }
  out.entries.sort(function (a, b) { return b.token - a.token; });
  return out;
}

function tokenJson_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function tokenKeyOk_(e) {
  var k = (e && e.parameter && e.parameter.key) || '';
  var want = tokenKey_();
  return !!want && k === want;
}

function tokenStaffList_(e) {
  if (!tokenKeyOk_(e)) return tokenJson_({ ok: false, error: 'forbidden' });
  var t = tokenToday_();
  return tokenJson_({
    ok: true,
    count: t.count,
    next: t.max + 1,
    cap: TOKEN_DAY_CAP,
    updated_ist: Utilities.formatDate(new Date(), TOKEN_TZ, 'd MMM yyyy, h:mm a'),
    entries: t.entries
  });
}

function tokenStaffPost_(e) {
  if (!tokenKeyOk_(e)) return tokenJson_({ ok: false, error: 'forbidden' });
  var body = {};
  try { body = JSON.parse((e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  if (body.action === 'issue') return tokenJson_(tokenIssueToday_(body));
  if (body.action === 'cancel') return tokenJson_(tokenCancelToday_(body));
  return tokenJson_({ ok: false, error: 'unknown action' });
}

function tokenIssueToday_(body) {
  var name = String(body.name || '').trim().slice(0, 60);
  var mobile = String(body.mobile || '').replace(/\D/g, '');
  var note = String(body.note || '').trim().slice(0, 60);
  var by = String(body.by || '').slice(0, 80);
  if (!name) return { ok: false, error: 'Naam chahiye.' };
  if (!/^\d{10}$/.test(mobile)) return { ok: false, error: '10 ank ka mobile chahiye.' };

  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var t = tokenToday_();
    for (var i = 0; i < t.entries.length; i++) {
      if (t.entries[i].mobile.replace(/\D/g, '') === mobile) {
        return { ok: true, dup: true, token: t.entries[i].token, name: t.entries[i].name, mobile: t.entries[i].mobile, time_ist: t.entries[i].time_ist };
      }
    }
    if (t.count >= TOKEN_DAY_CAP) return { ok: false, error: 'Aaj ka counter band hai (' + TOKEN_DAY_CAP + ' tokens).' };
    var now = new Date();
    var tok = t.max + 1;
    var stamp = tokenStampIst_(now);
    t.sh.appendRow([tok, name, mobile, stamp, 'staff:' + by + (note ? ' | ' + note : ''), tokenDayIst_(now)]);
    return { ok: true, token: tok, name: name, mobile: mobile, time_ist: stamp };
  } finally {
    try { lock.releaseLock(); } catch (err2) {}
  }
}

function tokenCancelToday_(body) {
  var tok = parseInt(body.token, 10);
  var by = String(body.by || '').slice(0, 80);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = tokenSheet_();
    var values = sh.getDataRange().getValues();
    var today = tokenDayIst_(new Date());
    for (var i = 1; i < values.length; i++) {
      var row = values[i];
      if (Number(row[0]) !== tok) continue;
      if (tokenDayOfRow_(row[3], row[5]) !== today) continue;
      sh.getRange(i + 1, 5).setValue(String(row[4] || '') + ' | cancelled by ' + by + ' ' + tokenStampIst_(new Date()));
      sh.deleteRow(i + 1);
      return { ok: true, token: tok };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (err2) {}
  }
}
