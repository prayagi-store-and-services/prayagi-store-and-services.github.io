/**
 * Tokens (today's counter queue) for the staff panel.
 *
 * The token web app owns the Google Sheet, so this file only asks it: numbering,
 * the same-mobile duplicate check and the per-day cap stay in ONE place.
 * The token API key lives in Script Properties (TOKEN_API_KEY) and never reaches
 * the browser or the public page source.
 *
 * Wire-up inside Code.gs doPost switch (three lines, nothing else changes):
 *   case 'listTokens': return out_(listTokens_(b, s));
 *   case 'issueToken': return out_(issueToken_(b, s));
 *   case 'cancelToken': return out_(cancelToken_(b, s));
 *
 * Owner defaults this implements (Deepak, 15 Dec 2026 20:30):
 *   - every logged-in staff can issue a token at the counter;
 *   - cancel is admin-only;
 *   - who issued a token is recorded on the row.
 */
var TOKEN_API_URL = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';

function tokenKey_() {
  return PropertiesService.getScriptProperties().getProperty('TOKEN_API_KEY') || '';
}

function tokenApiGet_(page) {
  var key = tokenKey_();
  if (!key) return { ok: false, error: 'Token key is not set (Script property TOKEN_API_KEY).' };
  var url = TOKEN_API_URL + '?page=' + encodeURIComponent(page) + '&key=' + encodeURIComponent(key) + '&cb=' + Date.now();
  try {
    var res = UrlFetchApp.fetch(url, { muteHttpExceptions: true, followRedirects: true });
    if (res.getResponseCode() !== 200) return { ok: false, error: 'Token service did not answer (' + res.getResponseCode() + ').' };
    return JSON.parse(res.getContentText());
  } catch (err) {
    return { ok: false, error: 'Token service se baat nahi hui.' };
  }
}

function tokenApiPost_(payload) {
  var key = tokenKey_();
  if (!key) return { ok: false, error: 'Token key is not set (Script property TOKEN_API_KEY).' };
  try {
    var res = UrlFetchApp.fetch(TOKEN_API_URL + '?key=' + encodeURIComponent(key), {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify(payload),
      muteHttpExceptions: true,
      followRedirects: true
    });
    if (res.getResponseCode() !== 200) return { ok: false, error: 'Token service did not answer (' + res.getResponseCode() + ').' };
    return JSON.parse(res.getContentText());
  } catch (err) {
    return { ok: false, error: 'Token service se baat nahi hui.' };
  }
}

function listTokens_(b, s) {
  if (!s || !s.email) return { ok: false, relogin: true };
  var r = tokenApiGet_('stafflist');
  if (!r || !r.ok) return r || { ok: false, error: 'Token list nahi mili.' };
  return { ok: true, entries: (r.entries || []).slice(0, 300), next: r.next, updated_ist: r.updated_ist, cap: r.cap };
}

function issueToken_(b, s) {
  if (!s || !s.email) return { ok: false, relogin: true };
  var name = String(b.name || '').trim().slice(0, 60);
  var mobile = String(b.mobile || '').replace(/\D/g, '');
  var note = String(b.note || '').trim().slice(0, 60);
  if (!name) return { ok: false, error: 'Naam likho.' };
  if (!/^\d{10}$/.test(mobile)) return { ok: false, error: '10 ank ka mobile number likho.' };
  return tokenApiPost_({ action: 'issue', name: name, mobile: mobile, note: note, by: s.email });
}

function cancelToken_(b, s) {
  if (!s || !s.email) return { ok: false, relogin: true };
  if (s.role !== 'admin') return { ok: false, error: 'Admin only.' };
  var tok = parseInt(b.token, 10);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  return tokenApiPost_({ action: 'cancel', token: tok, by: s.email });
}
