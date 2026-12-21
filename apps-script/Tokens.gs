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

// Service list and rates. Same ids, names and amounts as the customer token page
// (ZZ_SERVICES in the token app, Version 8) and the website's service cards.
// "दुकान पर पूछें" means the site has no printed rate: never invent one.
var TOKEN_SERVICES = [
  { id: 'kamal', name: 'CM कमल योजना', amount: '₹0 (निःशुल्क)', kamal: true },
  { id: 'pan-new', name: 'PAN — नया', amount: '₹200' },
  { id: 'pan-corr', name: 'PAN — correction', amount: '₹150' },
  { id: 'voter-new', name: 'Voter ID — नया (Form 6)', amount: '₹100' },
  { id: 'voter-corr', name: 'Voter ID — correction', amount: '₹50' },
  { id: 'voter-addr', name: 'Voter ID — address change', amount: '₹50' },
  { id: 'voter-print-plain', name: 'Voter ID — plain printout', amount: '₹10' },
  { id: 'voter-print-lam', name: 'Voter ID — laminated card', amount: '₹50' },
  { id: 'voter-print-pvc', name: 'Voter ID — Smart/PVC card', amount: '₹100' },
  { id: 'aadhaar-print-plain', name: 'आधार — plain printout', amount: '₹10' },
  { id: 'aadhaar-print-lam', name: 'आधार — laminated card', amount: '₹50' },
  { id: 'aadhaar-print-pvc', name: 'आधार — PVC card', amount: '₹100' },
  { id: 'aadhaar-mobile', name: 'आधार — मोबाइल अपडेट', amount: '₹150' },
  { id: 'aadhaar-addr', name: 'आधार — पता अपडेट', amount: '₹150' },
  { id: 'idprint-plain', name: 'ID print (कोई भी ID) — plain', amount: '₹10' },
  { id: 'idprint-lam', name: 'ID print — laminated', amount: '₹50' },
  { id: 'idprint-pvc', name: 'ID print — PVC', amount: '₹100' },
  { id: 'irctc-sl', name: 'IRCTC — sleeper', amount: '₹50' },
  { id: 'irctc-ac', name: 'IRCTC — AC', amount: '₹80' },
  { id: 'irctc-cancel', name: 'IRCTC — cancel', amount: '₹100' },
  { id: 'passport-normal', name: 'पासपोर्ट — normal (36 पेज)', amount: '₹3000' },
  { id: 'passport-tatkal', name: 'पासपोर्ट — tatkal', amount: '₹6000' },
  { id: 'police', name: 'Police verification', amount: '₹100' },
  { id: 'caste-stamp', name: 'जाति प्रमाण — stamp paper के साथ', amount: '₹100' },
  { id: 'caste-plain', name: 'जाति प्रमाण — बिना stamp', amount: '₹50' },
  { id: 'income-stamp', name: 'आय प्रमाण — stamp paper के साथ', amount: '₹100' },
  { id: 'income-plain', name: 'आय प्रमाण — बिना stamp', amount: '₹50' },
  { id: 'domicile-stamp', name: 'निवास प्रमाण — stamp paper के साथ', amount: '₹100' },
  { id: 'domicile-plain', name: 'निवास प्रमाण — बिना stamp', amount: '₹50' },
  { id: 'marriage', name: 'Marriage registration', amount: '₹5000' },
  { id: 'ayushman', name: 'आयुष्मान कार्ड (प्रति व्यक्ति)', amount: '₹100' },
  { id: 'puc', name: 'PUC', amount: 'MRP, सेवा शुल्क नहीं' },
  { id: 'insurance', name: 'बीमा (Turtlemint)', amount: 'MRP' },
  { id: 'rto', name: 'RTO का काम', amount: '₹200 – ₹2000' },
  { id: 'formfill', name: 'Online form भरना', amount: '₹50 – ₹200' },
  { id: 'xerox-one', name: 'Xerox — one side', amount: '₹3' },
  { id: 'xerox-two', name: 'Xerox — double side', amount: '₹5' },
  { id: 'print-bw', name: 'B&W print', amount: '₹10/पेज' },
  { id: 'lam-10', name: 'Lamination — छोटा', amount: '₹10' },
  { id: 'lam-20', name: 'Lamination — बड़ा', amount: '₹20' },
  { id: 'consulting', name: 'Consulting (30 मिनट)', amount: '₹200' },
  { id: 'jeevan-50', name: 'जीवन प्रमाण — ₹50 वाला', amount: '₹50' },
  { id: 'jeevan-100', name: 'जीवन प्रमाण — ₹100 वाला', amount: '₹100' },
  { id: 'jeevan-home', name: 'जीवन प्रमाण — home visit', amount: '₹300' },
  { id: 'csc-other', name: 'बाकी CSC काम (e-Shram, labour card, scholarship, PM Kisan)', amount: '₹100' },
  { id: 'website', name: 'वेबसाइट / ऐप सेवा', amount: 'दुकान पर पूछें' }
];

function tokService_(id) {
  var k = String(id || '');
  for (var i = 0; i < TOKEN_SERVICES.length; i++) if (TOKEN_SERVICES[i].id === k) return TOKEN_SERVICES[i];
  return null;
}

var TOKEN_STATUSES = ['waiting', 'progress', 'done', 'cancelled', 'noshow', 'paused'];
var TOKEN_STATUS_LABEL = { waiting: 'Waiting', progress: 'In progress', done: 'Done', cancelled: 'Cancelled', noshow: 'No-show', paused: 'Paused' };

// The session rides in body.token, so a token number can never travel in that
// field: call() overwrites it. Read the number from tokenNo/n/number instead.
function tokNum_(b) {
  var v = b && (b.tokenNo !== undefined ? b.tokenNo : (b.n !== undefined ? b.n : b.number));
  if (v === undefined || v === null || v === '') return 0;
  return parseInt(v, 10) || 0;
}

function tokStatus_(v) {
  var k = String(v || '').trim().toLowerCase();
  if (k === 'in progress') k = 'progress';
  if (k === 'in-progress') k = 'progress';
  if (k === 'no show' || k === 'no-show') k = 'noshow';
  return TOKEN_STATUSES.indexOf(k) >= 0 ? k : 'waiting';   // a blank cell means nobody has touched it yet
}

// The public board never receives a full name: the first word becomes an initial,
// the rest stays. "Amit Kumar Verma" -> "A. Kumar Verma". A one-word name shows as
// a bare initial, "Gudiya" -> "G.", so the board alone cannot identify anyone.
function tokMaskName_(name) {
  var full = String(name || '').trim();
  if (!full) return '';
  var first = full.charAt(0);
  var dots = full.length > 1 ? '\u2022\u2022\u2022' : '.';
  return first + dots;            // "Ramesh Kumar" -> "R\u2022\u2022\u2022"
}

// Mobile leaves the server as 98\u2022\u2022\u2022\u2022\u2022\u202209: first two and last two digits only.
function tokMaskMobile_(mobile) {
  var d = String(mobile || '').replace(/[^0-9]/g, '');
  if (d.length === 12 && d.slice(0, 2) === '91') d = d.slice(2);   // +91 prefix
  if (d.length === 11 && d.charAt(0) === '0') d = d.slice(1);      // 0 prefix
  if (d.length < 6) return d ? '\u2022\u2022\u2022' : '';
  return d.slice(0, 2) + '\u2022\u2022\u2022\u2022\u2022\u2022' + d.slice(-2);
}

// The day's highest number ever issued. Deleting a row must never hand the same
// number out twice, so the next number is max(sheet max + 1, last issued + 1).
function tokFloorKey_() { return 'last:' + tokDayStr_(new Date()); }
function tokFloor_() {
  var v = Number(PropertiesService.getScriptProperties().getProperty(tokFloorKey_()) || 0);
  return isNaN(v) ? 0 : v;
}
function tokSetFloor_(n) {
  if (Number(n) > tokFloor_()) PropertiesService.getScriptProperties().setProperty(tokFloorKey_(), String(n));
}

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
  var width = Math.max(sh.getLastColumn(), 11);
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
    entries.push({
      token: t, name: String(rows[i][1]), mobile: String(rows[i][2]), time_ist: ts,
      type: (ty === 'staff' || ty === 'website' || ty === 'self') ? ty : '',
      by: String(rows[i][6] || ''),
      service: String(rows[i][7] || ''),
      amount: String(rows[i][8] || ''),
      payment: String(rows[i][9] || ''),
      status: tokStatus_(rows[i][10])
    });
  }
  entries.sort(function (a, b) { return b.token - a.token; });
  return { sh: sh, max: max, entries: entries, count: entries.length };
}

/* CM KAMAL is free and leaves the panel by itself after 22 Dec 2026 (server clock). */
var TOKEN_KAMAL_UNTIL_MS = Date.parse('2026-12-23T00:00:00+05:30');
function tokenKamalOpen_() { return new Date().getTime() < TOKEN_KAMAL_UNTIL_MS; }
function tokenServices_() {
  var out = [];
  for (var i = 0; i < TOKEN_SERVICES.length; i++) {
    if (TOKEN_SERVICES[i].id === 'kamal' && !tokenKamalOpen_()) continue;
    out.push(TOKEN_SERVICES[i]);
  }
  return out;
}

function tokList_(s) {
  var st = tokState_();
  return {
    ok: true,
    count: st.count,
    next: Math.max(st.max + 1, tokFloor_() + 1),
    cap: TOKEN_DAY_CAP,
    updated_ist: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a'),
    services: tokenServices_(),
    entries: st.entries
  };
}

function tokIssue_(b, s) {
  var name = String(b.name || '').trim().slice(0, 60);
  var mobile = String(b.mobile || '').replace(/[^0-9]/g, '');
  var note = String(b.note || '').trim().slice(0, 60);
  if (name.length < 2) return { ok: false, error: 'Naam likho.' };
  if (mobile.length !== 10) return { ok: false, error: '10 ank ka mobile number likho.' };
  // The panel asks for a service before it will issue. An older panel (or any caller
  // that sends no serviceId at all) still gets a token: the service columns stay blank
  // so the counter never stops working. A wrong id is still refused.
  var svc = tokService_(b.serviceId);
  if (!svc && String(b.serviceId || '')) return { ok: false, error: 'Sewa chuno (service choose karo).' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var st = tokState_();
    for (var i = 0; i < st.entries.length; i++) {
      if (String(st.entries[i].mobile).replace(/[^0-9]/g, '') === mobile) {
        var d = st.entries[i];
        return { ok: true, dup: true, token: d.token, name: d.name, mobile: d.mobile, time_ist: d.time_ist, type: d.type, service: d.service, amount: d.amount, payment: d.payment };
      }
    }
    if (st.count >= TOKEN_DAY_CAP) return { ok: false, error: 'Aaj ka counter band hai (' + TOKEN_DAY_CAP + ' tokens).' };
    var now = new Date();
    var tok = Math.max(st.max + 1, tokFloor_() + 1);
    var ist = Utilities.formatDate(now, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
    var head = st.sh.getRange(1, 6, 1, 5).getValues()[0].join('').trim();
    if (!head) st.sh.getRange(1, 6, 1, 5).setValues([['Type', 'Staff', 'Service', 'Amount', 'Payment']]);
    var head11 = st.sh.getRange(1, 11, 1, 1).getValue();
    if (!String(head11 || '').trim()) st.sh.getRange(1, 11, 1, 1).setValue('Status');
    st.sh.appendRow([tok, name, mobile, ist, now, 'staff', String(s.email || '') + (note ? ' | ' + note : ''), svc ? svc.name : '', svc ? svc.amount : '', svc ? 'Pending' : '', 'Waiting']);
    tokSetFloor_(tok);
    tokLogEvent_(tok, 'issued', 'staff');
    return { ok: true, token: tok, name: name, mobile: mobile, time_ist: ist, type: 'staff', service: svc ? svc.name : '', amount: svc ? svc.amount : '', payment: svc ? 'Pending' : '', status: 'waiting' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Staff marks the money as taken at the counter (payment itself stays at the shop:
// nothing is collected online). Any logged-in staff member or the admin can set it.
function tokSetPayment_(b, s) {
  var tok = tokNum_(b);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var pay = String(b.payment || '');
  if (pay !== 'Paid' && pay !== 'Pending') return { ok: false, error: 'Payment Paid ya Pending hona chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = tokSheet_();
    var last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 11)).getValues() : [];
    var today = tokDayStr_(new Date());
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (tokDayOfRow_(rows[i]) !== today) continue;
      if (!String(rows[i][7] || '')) return { ok: false, error: 'Is token par koi sewa nahi hai.' };
      sh.getRange(i + 2, 10).setValue(pay);
      return { ok: true, token: tok, payment: pay };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Delete a token (staff or admin). The row goes from the register, but the day's
// highest number stays where it was, so the next token never reuses a number that
// someone already has in hand.
function tokDelete_(b, s) {
  var role = String((s && s.role) || '');
  if (role !== 'admin' && role !== 'staff') return { ok: false, error: 'Login chahiye.' };
  var tok = tokNum_(b);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = tokSheet_();
    var last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 11)).getValues() : [];
    var today = tokDayStr_(new Date());
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (tokDayOfRow_(rows[i]) !== today) continue;
      sh.deleteRow(i + 2);
      tokLogEvent_(tok, 'deleted', '');
      return { ok: true, token: tok, deleted: true, next: Math.max(tokFloor_() + 1, tok) };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// Waiting / In progress / Done / Cancelled. Staff and admin both mark it.
function tokSetStatus_(b, s) {
  var role = String((s && s.role) || '');
  if (role !== 'admin' && role !== 'staff') return { ok: false, error: 'Login chahiye.' };
  var tok = tokNum_(b);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var want = tokStatus_(b.status);
  if (TOKEN_STATUSES.indexOf(String(b.status || '').toLowerCase()) < 0 && want === 'waiting' && String(b.status || '').toLowerCase() !== 'waiting') {
    return { ok: false, error: 'Status Waiting / In progress / Done / Cancelled me se ho.' };
  }
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = tokSheet_();
    var last = sh.getLastRow();
    var rows = last > 1 ? sh.getRange(2, 1, last - 1, Math.max(sh.getLastColumn(), 11)).getValues() : [];
    var today = tokDayStr_(new Date());
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (tokDayOfRow_(rows[i]) !== today) continue;
      sh.getRange(1, 11).setValue('Status');
      sh.getRange(i + 2, 11).setValue(TOKEN_STATUS_LABEL[want]);
      tokLogEvent_(tok, want, '');
      return { ok: true, token: tok, status: want };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

// The shop owner can pull the day's counter back if a test token was issued, so the
// next real customer gets the number it should have. Admin only; it can only lower it.
function tokFloorReset_(b, s) {
  var role = String((s && s.role) || '');
  if (role !== 'admin') return { ok: false, error: 'Sirf admin.' };
  var n = parseInt(b.floor, 10);
  if (isNaN(n) || n < 0) return { ok: false, error: 'Floor number chahiye.' };
  var cur = tokFloor_();
  if (n >= cur) return { ok: true, floor: cur, next: Math.max(cur + 1, tokMaxToday_() + 1), unchanged: true };
  PropertiesService.getScriptProperties().setProperty(tokFloorKey_(), String(n));
  return { ok: true, floor: n, next: Math.max(n + 1, tokMaxToday_() + 1) };
}
function tokMaxToday_() {
  var st = tokState_(), m = 0;
  for (var i = 0; i < st.entries.length; i++) if (st.entries[i].token > m) m = st.entries[i].token;
  return m;
}


// Events feed for the announcement page. The token page writes customer cancels
// into an Events tab of the same sheet; the panel writes its own actions here so
// the announcement can tell a customer cancel (which speaks the first name) from
// a counter cancel (which does not).
function tokEventsSheet_() {
  var ss = tokSheet_().getParent();
  var ev = ss.getSheetByName('Events');
  if (!ev) {
    ev = ss.insertSheet('Events');
    ev.appendRow(['ts', 'token', 'kind', 'name']);
    ev.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  return ev;
}

function tokLogEvent_(token, kind, name) {
  try { tokEventsSheet_().appendRow([new Date(), Number(token) || 0, String(kind || ''), String(name || '')]); } catch (e) {}
}

function tokEvents_(b, s) {
  var since = Number((b && b.since) || 0);
  var ev = tokEventsSheet_();
  var last = ev.getLastRow();
  var out = [];
  if (last > 1) {
    var rows = ev.getRange(2, 1, last - 1, 4).getValues();
    for (var i = 0; i < rows.length; i++) {
      var ts = rows[i][0] instanceof Date ? rows[i][0].getTime() : 0;
      if (!ts || ts <= since) continue;
      out.push({ ts: ts, token: Number(rows[i][1]) || 0, kind: String(rows[i][2] || ''), name: String(rows[i][3] || '') });
    }
  }
  out.sort(function (a, c) { return a.ts - c.ts; });
  return { ok: true, events: out.slice(-50), now: Date.now() };
}

// Public board: today's queue for the website. No login, and the name leaves the
// server already shortened - the full name and the mobile never go out.
function tokBoard_() {
  var st = tokState_();
  var tokens = st.entries.map(function (e) {
    // Only these five fields ever leave the server. Name and mobile are masked here,
    // not in the browser: the full values never reach the page source.
    return {
      n: e.token,
      name: tokMaskName_(e.name),
      mobile: tokMaskMobile_(e.mobile),
      service: e.service || '',
      status: e.status
    };
  }).sort(function (a, b) { return a.n - b.n; });
  return {
    ok: true,
    day: tokDayStr_(new Date()),
    updated: Utilities.formatDate(new Date(), 'Asia/Kolkata', 'hh:mm a'),
    tokens: tokens
  };
}

// Wrap the existing doPost: token actions are handled here, everything else goes to
// the original handler untouched.
var staffPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var a = String(body.action || '');
  if (a === 'board') return out_(tokBoard_());   // public: masked names only
  if (a === 'listTokens' || a === 'issueToken' || a === 'cancelToken' || a === 'deleteToken' || a === 'setPayment' || a === 'setStatus' || a === 'setFloor' || a === 'events') {
    var s = (typeof session_ === 'function') ? session_(String(body.token || '')) : null;
    if (!s || s.rateLimited) return out_({ ok: false, relogin: true });
    // Staff category gate (see GoogleLogin.gs). Admin always passes; if the
    // Google-login file is not deployed yet, glNeed_ is undefined and nothing changes.
    var TOK_CAP = { listTokens: 'tok.list', issueToken: 'tok.issue', cancelToken: 'tok.delete', deleteToken: 'tok.delete',
                    setPayment: 'tok.payment', setStatus: 'tok.status', setFloor: 'tok.floor', events: 'announce' };
    if (TOK_CAP[a] && typeof glNeed_ === 'function') {
      var deny = glNeed_(s, TOK_CAP[a]);
      if (deny) return out_(deny);
    }
    if (a === 'listTokens') return out_(tokList_(s));
    if (a === 'issueToken') return out_(tokIssue_(body, s));
    if (a === 'setPayment') return out_(tokSetPayment_(body, s));
    if (a === 'setStatus') return out_(tokSetStatus_(body, s));
    if (a === 'setFloor') return out_(tokFloorReset_(body, s));
    if (a === 'events') return out_(tokEvents_(body, s));
    if (a === 'deleteToken' || a === 'cancelToken') return out_(tokDelete_(body, s));
    return out_({ ok: false, error: 'unknown action' });
  }
  if (staffPrevDoPost_) return staffPrevDoPost_(e);
  return out_({ ok: false, error: 'unknown action' });
};
