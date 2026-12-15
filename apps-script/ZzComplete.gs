/**
 * Token "Complete" for the staff panel - added 15 Dec 2026.
 *
 * The customer token page (Apps Script project "Netra QR Token") owns the OTP gate and
 * both WhatsApp messages, so this file only forwards the action to it and adds the
 * completed flag to the list the panel already shows.
 *
 * Nothing existing is edited: doPost is wrapped and every other action falls through.
 *
 * Script properties (Project Settings > Script properties):
 *   TOKEN_API_KEY   the token web app's key (paste it in the editor, never in a file or chat)
 */
var TOKEN_APP_URL = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';

function tokenAppCall_(body) {
  var key = PropertiesService.getScriptProperties().getProperty('TOKEN_API_KEY') || '';
  if (!key) return { ok: false, error: 'TOKEN_API_KEY script property set nahi hai.' };
  var res;
  try {
    res = UrlFetchApp.fetch(TOKEN_APP_URL + '?key=' + encodeURIComponent(key), {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(body || {}),
      muteHttpExceptions: true,
      followRedirects: true
    });
  } catch (err) {
    return { ok: false, error: 'Token app se baat nahi hui.' };
  }
  var text = res.getContentText() || '';
  try { return JSON.parse(text); } catch (e) { return { ok: false, error: 'Token app: ' + text.slice(0, 120) }; }
}

function tokComplete_(b, s) {
  var tok = parseInt(b.token, 10);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  return tokenAppCall_({ action: 'complete', token: tok, by: String((s && s.email) || '') });
}

/** Adds "completed" (sheet column H) to today's rows. */
function tokListWithComplete_(s) {
  var r = tokList_(s);
  try {
    var sh = tokSheet_();
    var last = sh.getLastRow();
    if (last > 1 && r && r.entries) {
      var width = Math.max(sh.getLastColumn(), 9);
      var rows = sh.getRange(2, 1, last - 1, width).getValues();
      var done = {};
      var today = tokDayStr_(new Date());
      for (var i = 0; i < rows.length; i++) {
        if (tokDayOfRow_(rows[i]) !== today) continue;
        var v = rows[i][7];
        if (v instanceof Date) v = Utilities.formatDate(v, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
        done[Number(rows[i][0])] = String(v || '');
      }
      for (var j = 0; j < r.entries.length; j++) r.entries[j].completed = done[r.entries[j].token] || '';
    }
  } catch (err) {}
  return r;
}

var staffPrevDoPost2_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var a = String(body.action || '');
  if (a === 'completeToken' || a === 'listTokens') {
    var s = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (!s || s.rateLimited) return out_({ ok: false, relogin: true });
    if (a === 'completeToken') return out_(tokComplete_(body, s));
    return out_(tokListWithComplete_(s));
  }
  return staffPrevDoPost2_ ? staffPrevDoPost2_(e) : out_({ ok: false, error: 'unknown action' });
};
