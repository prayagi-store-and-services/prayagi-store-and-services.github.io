/**
 * Prayagi app backend — customer identity, updates feed, app token booking.
 *
 * ADDITIVE file for the live staff backend project. Nothing existing is edited:
 * doPost is wrapped (same pattern as Tokens.gs and GoogleLogin.gs), so every
 * action this file does not handle falls through untouched.
 *
 * Owner rules this file implements (23 Dec 2026):
 *   - no app use without login; every role signs in with Google
 *   - the role and the section come from the staff record, never from the app
 *   - a token can only be booked from the Prayagraj area (server-side check)
 *   - only checked content is published in the feed; every item carries its
 *     source and the date it was checked
 *
 * Before deploying (all three must be true):
 *   1. GOOGLE_CLIENT_ID (GoogleLogin.gs) already has
 *      https://prayagi-store-and-services.github.io in its authorised origins.
 *   2. APP_PINCODES below is filled from the verified India Post list for
 *      Prayagraj district. While it is empty the pincode check is skipped and
 *      the app says the location was not verified. Do not fill it from memory.
 *   3. The token sheet columns used by appBookToken_/appMe_ match the live
 *      Tokens sheet (A token, B name, C mobile, D time text, E raw date,
 *      F type, G issued by). Confirm before the first real booking.
 */

var APP_MAX_KM = 50;              // straight-line limit from the shop
var APP_SESSION_DAYS = 30;        // absolute life of an app session
var APP_IDLE_DAYS = 7;            // idle life
var APP_OTP_TTL_MS = 15 * 60 * 1000;
var APP_SHOP = { lat: 25.416653, lng: 81.878146 };
var APP_PINCODES = [];            // Prayagraj district — fill from India Post list (see note above)

/* ---------- sheets ---------- */

var APP_HEADS = {
  AppUsers: ['email', 'name', 'picture', 'mobile', 'mobilechecked', 'status', 'created', 'lastlogin'],
  Updates: ['id', 'ts', 'title', 'tag', 'body', 'imageurl', 'source', 'checked', 'formurl', 'postedby', 'status']
};

function appSheet_(name) {
  var ss = SpreadsheetApp.openById(P.getProperty('sheetId'));
  var sh = ss.getSheetByName(name);
  if (!sh) { sh = ss.insertSheet(name); sh.appendRow(APP_HEADS[name]); }
  return sh;
}

/* ---------- app sessions (separate from the staff session store) ---------- */

function appSessNew_(row) {
  var token = rand_(32), now = Date.now();
  var s = {
    email: row.email, name: row.name || '', picture: row.picture || '',
    mobile: row.mobile || '', role: row.role, dept: row.dept || '',
    sections: row.sections || [], lang: P.getProperty('applang:' + hash_(row.email)) || '',
    exp: now + APP_SESSION_DAYS * 864e5, seen: now
  };
  P.setProperty('appsess:' + hash_(token), JSON.stringify(s));
  return { token: token, s: s };
}

function appSess_(token) {
  if (!token) return null;
  var k = 'appsess:' + hash_(token), raw = P.getProperty(k), now = Date.now();
  if (!raw) return null;
  var s = JSON.parse(raw);
  if (now > s.exp || now - (s.seen || 0) > APP_IDLE_DAYS * 864e5) { P.deleteProperty(k); return null; }
  s.seen = now;
  P.setProperty(k, JSON.stringify(s));
  return s;
}

function appSessOut_(s, token) {
  return { ok: true, token: token, role: s.role, name: s.name, email: s.email,
           picture: s.picture, mobile: s.mobile, dept: s.dept, sections: s.sections, lang: s.lang || '' };
}

/* ---------- Google ID token ---------- */

function appVerifyIdToken_(idtoken) {
  var t = String(idtoken || '');
  if (t.length < 40) return null;
  var res;
  try {
    res = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?id_token=' + encodeURIComponent(t), { muteHttpExceptions: true });
  } catch (e) { return null; }
  if (res.getResponseCode() !== 200) return null;
  var d = {};
  try { d = JSON.parse(res.getContentText()); } catch (e) { return null; }
  var want = (typeof GOOGLE_CLIENT_ID !== 'undefined') ? GOOGLE_CLIENT_ID : '';
  if (want && d.aud !== want) return null;
  if (String(d.email_verified) !== 'true') return null;
  if (!d.email) return null;
  return { email: norm_(d.email), name: d.name || '', picture: d.picture || '' };
}

/* ---------- staff record: role, department, sections ---------- */

function appStaffRow_(email) {
  var rows = sheet_('Staff').getDataRange().getValues();
  for (var i = 1; i < rows.length; i++) {
    if (norm_(rows[i][0]) === email) {
      return { name: String(rows[i][1] || ''), status: String(rows[i][2] || ''), mobile: String(rows[i][4] || ''),
               dept: String(rows[i][11] || '') };
    }
  }
  return null;
}

function appSections_(dept) {
  if (typeof GL_ACCESS === 'undefined') return [];
  return GL_ACCESS[dept] || [];
}

/* ---------- actions ---------- */

function appLogin_(b) {
  var id = appVerifyIdToken_(b.idtoken);
  if (!id) return { ok: false, error: 'Google लॉगिन जाँचा नहीं जा सका। दोबारा कोशिश करें।' };

  var role = (typeof roleOf_ === 'function') ? roleOf_(id.email) : null;
  if (role) {                                            // admin or staff: from the staff record only
    var row = appStaffRow_(id.email) || {};
    var dept = role === 'admin' ? 'admin' : (row.dept || '');
    var made = appSessNew_({ email: id.email, name: id.name || row.name, picture: id.picture,
                             mobile: row.mobile || '', role: role, dept: dept, sections: appSections_(dept) });
    audit_(id.email, 'app login', role);
    return appSessOut_(made.s, made.token);
  }

  var users = appSheet_('AppUsers').getDataRange().getValues();
  for (var i = 1; i < users.length; i++) {
    if (norm_(users[i][0]) === id.email) {
      if (String(users[i][5]) !== 'active') break;       // row exists but onboarding is not finished
      var u = { email: id.email, name: users[i][1] || id.name, picture: users[i][2] || id.picture,
                mobile: String(users[i][3] || ''), role: 'customer', dept: '', sections: [] };
      var made2 = appSessNew_(u);
      return appSessOut_(made2.s, made2.token);
    }
  }

  // First time: name/email/photo already known; the mobile is asked once.
  var onb = rand_(24);
  P.setProperty('apponb:' + hash_(onb), JSON.stringify({ email: id.email, name: id.name, picture: id.picture, exp: Date.now() + APP_OTP_TTL_MS }));
  return { ok: true, needOnboarding: true, onboard: onb, name: id.name, email: id.email, picture: id.picture };
}

function appOnboard_(b) {
  var raw = P.getProperty('apponb:' + hash_(String(b.onboard || '')));
  if (!raw) return { ok: false, error: 'Onboarding खत्म हो गया। दोबारा Google से लॉगिन करें।' };
  var o = JSON.parse(raw);
  if (Date.now() > o.exp) { P.deleteProperty('apponb:' + hash_(String(b.onboard || ''))); return { ok: false, error: 'Onboarding खत्म हो गया। दोबारा लॉगिन करें।' }; }
  var mobile = String(b.mobile || '').replace(/\D/g, '');
  if (mobile.length !== 10) return { ok: false, error: '10 अंकों का मोबाइल नंबर डालें।' };

  var sh = appSheet_('AppUsers'), rows = sh.getDataRange().getValues(), at = -1;
  for (var i = 1; i < rows.length; i++) {
    if (String(rows[i][3] || '') === mobile && norm_(rows[i][0]) !== o.email) return { ok: false, error: 'यह नंबर पहले से किसी खाते से जुड़ा है।' };
    if (norm_(rows[i][0]) === o.email) at = i + 1;
  }
  var now = new Date();
  if (at > 0) sh.getRange(at, 1, 1, 8).setValues([[o.email, o.name, o.picture, mobile, 'no', 'active', rows[at - 1][6] || now, now]]);
  else sh.appendRow([o.email, o.name, o.picture, mobile, 'no', 'active', now, now]);
  P.deleteProperty('apponb:' + hash_(String(b.onboard || '')));

  var made = appSessNew_({ email: o.email, name: o.name, picture: o.picture, mobile: mobile, role: 'customer', dept: '', sections: [] });
  audit_(o.email, 'app onboarding', 'customer');
  return appSessOut_(made.s, made.token);
}

function appServices_() {
  var list = (typeof TOKEN_SERVICES !== 'undefined') ? TOKEN_SERVICES : [];
  return { ok: true, services: list.map(function (x) { return { id: x.id, name: x.name, amount: x.amount }; }) };
}

function appUpdates_() {
  var sh = appSheet_('Updates'), rows = sh.getDataRange().getValues(), out = [];
  for (var i = rows.length - 1; i >= 1 && out.length < 50; i--) {
    if (String(rows[i][10] || '') !== 'published') continue;
    out.push({
      id: String(rows[i][0] || ''), ts: rows[i][1] ? new Date(rows[i][1]).toISOString() : '',
      title: String(rows[i][2] || ''), tag: String(rows[i][3] || 'notice'), body: String(rows[i][4] || ''),
      image: String(rows[i][5] || ''), source: String(rows[i][6] || ''), checked: String(rows[i][7] || ''),
      form: String(rows[i][8] || '')
    });
  }
  return { ok: true, items: out };
}

/* Upload guard: the first bytes of a JPEG, read from the decoded data. */
function isJpeg_(bytes) {
  if (!bytes || bytes.length < 3) return false;
  return (bytes[0] & 0xff) === 0xff && (bytes[1] & 0xff) === 0xd8 && (bytes[2] & 0xff) === 0xff;
}

function appPostUpdate_(b, s) {
  var may = s.role === 'admin' || (s.sections || []).indexOf('announce') !== -1;
  if (!may) return { ok: false, error: 'आपको अपडेट पोस्ट करने की अनुमति नहीं है।' };
  var title = String(b.title || '').trim(), source = String(b.source || '').trim(), checked = String(b.checked || '').trim();
  if (title.length < 4) return { ok: false, error: 'शीर्षक छोटा है।' };
  if (!source || !checked) return { ok: false, error: 'स्रोत और जाँच की तारीख ज़रूरी है।' };   // owner rule: no unverified item
  var tag = String(b.tag || 'notice');
  if (['form', 'notice', 'job', 'result'].indexOf(tag) === -1) tag = 'notice';

  var imageUrl = '';
  var data = String(b.image || '');
  if (data.indexOf('data:image/') === 0) {
    /* Upload guard: only a real JPEG is stored, whatever the name or the label says. */
    if (data.indexOf('data:image/jpeg;base64,') !== 0) {
      return { ok: false, error: 'तस्वीर का प्रकार ठीक नहीं है। दूसरी तस्वीर चुनें।' };
    }
    var b64 = data.split(',')[1] || '';
    if (b64.length > 4500000) return { ok: false, error: 'तस्वीर बड़ी है। दूसरी तस्वीर चुनें।' };
    var raw = null;
    try { raw = Utilities.base64Decode(b64); } catch (e) { return { ok: false, error: 'तस्वीर पढ़ी नहीं जा सकी।' }; }
    if (!isJpeg_(raw)) return { ok: false, error: 'तस्वीर अंदर से JPEG नहीं है। दूसरी तस्वीर चुनें।' };
    try {
      var blob = Utilities.newBlob(raw, 'image/jpeg', 'update-' + Date.now() + '.jpg');
      var folders = DriveApp.getFoldersByName('Prayagi app updates');
      var folder = folders.hasNext() ? folders.next() : DriveApp.createFolder('Prayagi app updates');
      var file = folder.createFile(blob);
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      imageUrl = 'https://drive.google.com/uc?export=view&id=' + file.getId();
    } catch (e) { return { ok: false, error: 'तस्वीर सेव नहीं हुई।' }; }
  }

  var id = 'u' + Date.now();
  appSheet_('Updates').appendRow([id, new Date(), title, tag, String(b.body || '').slice(0, 800), imageUrl,
                                  source, checked, String(b.form || ''), s.email, 'published']);
  audit_(s.email, 'app update posted', id);
  return { ok: true, id: id };
}

function appKm_(a, b, c, d) {
  var R = 6371, r = Math.PI / 180;
  var dLat = (c - a) * r, dLon = (d - b) * r;
  var x = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a * r) * Math.cos(c * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
}

function appNextToken_(day) {
  var sh = SpreadsheetApp.openById(TOKEN_SHEET_ID).getSheets()[0];
  var rows = sh.getDataRange().getValues(), max = 0;
  for (var i = 1; i < rows.length; i++) {
    var d = rows[i][4];
    var ds = (d instanceof Date) ? Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd') : '';
    if (ds !== day) continue;
    var n = parseInt(rows[i][0], 10);
    if (n > max) max = n;
  }
  return max + 1;
}

function appBookToken_(b, s) {
  if (s.role !== 'customer' && s.role !== 'staff' && s.role !== 'admin') return { ok: false, error: 'लॉगिन ज़रूरी है।' };
  var mobile = String(s.mobile || '').replace(/\D/g, '');
  if (mobile.length !== 10) return { ok: false, error: 'खाते से मोबाइल नंबर नहीं जुड़ा। खाता पूरा करें।' };

  var svc = null, list = (typeof TOKEN_SERVICES !== 'undefined') ? TOKEN_SERVICES : [];
  for (var i = 0; i < list.length; i++) if (list[i].id === String(b.serviceId || '')) svc = list[i];
  if (!svc) return { ok: false, error: 'सेवा चुनें।' };

  var pin = String(b.pincode || '').replace(/\D/g, '');
  if (pin.length !== 6) return { ok: false, error: '6 अंकों का पिनकोड डालें।' };

  // Geo-fence. Coordinates come from the phone and can be faked; the pincode can
  // be typed wrong. This stops an ordinary booking from outside Prayagraj, not a
  // determined faker — so the token records what was actually checked.
  var lat = parseFloat(b.lat), lng = parseFloat(b.lng), checked = false, km = null;
  if (isFinite(lat) && isFinite(lng)) {
    km = appKm_(lat, lng, APP_SHOP.lat, APP_SHOP.lng);
    if (km > APP_MAX_KM) return { ok: false, error: 'यह बुकिंग प्रयागराज क्षेत्र से बाहर है (' + Math.round(km) + ' किमी)। दुकान पर टोकन लें।' };
    checked = true;
  }
  if (APP_PINCODES.length) {
    if (APP_PINCODES.indexOf(pin) === -1) return { ok: false, error: 'यह पिनकोड प्रयागराज का नहीं है। दुकान पर टोकन लें।' };
    checked = true;
  }

  var day = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var sh = SpreadsheetApp.openById(TOKEN_SHEET_ID).getSheets()[0];
  var rows = sh.getDataRange().getValues();
  for (var r = 1; r < rows.length; r++) {                        // one token per mobile per day
    var d = rows[r][4];
    var ds = (d instanceof Date) ? Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd') : '';
    if (ds === day && String(rows[r][2] || '') === mobile) {
      return { ok: true, token: rows[r][0], name: rows[r][1], mobile: mobile, serviceName: svc.name,
               amount: svc.amount, dayLabel: 'आज', locationChecked: checked, existing: true };
    }
  }
  var next = appNextToken_(day);
  if (typeof TOKEN_DAY_CAP !== 'undefined' && next > TOKEN_DAY_CAP) return { ok: false, error: 'आज के टोकन पूरे हो गए। दुकान पर पूछें।' };
  var timeText = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'hh:mm a');
  sh.appendRow([next, s.name || '', mobile, timeText, new Date(), 'app', s.email + (checked ? ' | pin:' + pin : ' | unverified')]);
  audit_(s.email, 'app token booked', String(next));
  return { ok: true, token: next, name: s.name || '', mobile: mobile, serviceName: svc.name,
           amount: svc.amount, dayLabel: 'आज', locationChecked: checked };
}

function appMe_(s) {
  var mobile = String(s.mobile || '').replace(/\D/g, '');
  var out = { ok: true, profile: { name: s.name, email: s.email, picture: s.picture, mobile: mobile, mobileChecked: false }, tokens: [] };
  if (mobile.length !== 10) return out;
  var today = Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var sh = SpreadsheetApp.openById(TOKEN_SHEET_ID).getSheets()[0];
  var rows = sh.getDataRange().getValues(), list = [];
  for (var i = rows.length - 1; i >= 1 && list.length < 40; i--) {
    if (String(rows[i][2] || '') !== mobile) continue;
    var d = rows[i][4];
    var ds = (d instanceof Date) ? Utilities.formatDate(d, 'Asia/Kolkata', 'yyyy-MM-dd') : '';
    list.push({ token: rows[i][0], service: String(rows[i][7] || ''), day: ds, status: String(rows[i][8] || ''),
                amount: '', today: ds === today });
  }
  out.tokens = list;
  return out;
}

/* Language choice is kept on the account so the app opens in it next time.
 * The first time nothing is preselected: the app asks before login. */
function appSetLang_(b, s) {
  var code = String(b.lang || '');
  if (code !== 'hi' && code !== 'en') return { ok: false, error: 'भाषा समर्थित नहीं है।' };
  P.setProperty('applang:' + hash_(s.email), code);
  return { ok: true, lang: code };
}

/* ---------- wrapper ---------- */

var appPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var a = String(body.action || '');

  if (a === 'appLogin') return out_(appLogin_(body));
  if (a === 'appOnboard') return out_(appOnboard_(body));
  if (a === 'appServices') return out_(appServices_());
  if (a === 'appUpdates') return out_(appUpdates_());

  if (a === 'appMe' || a === 'appBookToken' || a === 'appPostUpdate' || a === 'appSetLang') {
    var s = appSess_(String(body.token || ''));
    if (!s) return out_({ ok: false, relogin: true, error: 'लॉगिन खत्म हो गया। दोबारा Google से लॉगिन करें।' });
    if (a === 'appMe') return out_(appMe_(s));
    if (a === 'appSetLang') return out_(appSetLang_(body, s));
    if (a === 'appBookToken') return out_(appBookToken_(body, s));
    return out_(appPostUpdate_(body, s));
  }

  if (appPrevDoPost_) return appPrevDoPost_(e);
  return out_({ ok: false, error: 'unknown action' });
};
