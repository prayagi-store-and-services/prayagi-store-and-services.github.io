/**
 * OTP gate + WhatsApp messages for the customer token page.
 * Added 15 Dec 2026 (owner request: OTP before a token, WhatsApp on token, staff "Complete").
 *
 * Nothing existing is edited: doGet and submitEntry are wrapped, so the page keeps the
 * per-day numbering and the staff/self/website types that Tokens.gs adds.
 *
 * Script properties (Project Settings > Script properties):
 *   FAST2SMS_KEY           Fast2SMS API key (secret; never in code)
 *   FAST2SMS_OTP_ID        Smart OTP template id        (default 940e39ea8a)
 *   FAST2SMS_PHONE_ID      WABA phone number id         (default 1183026334890932)
 *   FAST2SMS_TPL_ISSUED    Message ID of the token-issued template   (empty = skip send)
 *   FAST2SMS_TPL_COMPLETE  Message ID of the token-complete template (empty = skip send)
 *   OTP_DAILY_SEND_CAP     hard cap of OTP sends per day (default 300)
 */

var OTP_LOG_SHEET = 'Otp Log';
var OTP_RESEND_SECONDS = 60;
var OTP_MAX_SENDS_PER_HOUR = 5;
var OTP_DAILY_SEND_CAP = 300;

function otpProp_(k, dflt) {
  var v = PropertiesService.getScriptProperties().getProperty(k);
  return (v === null || v === '') ? dflt : String(v);
}

function otpLogSheet_() {
  var ss = getSheet_().getParent();
  var log = ss.getSheetByName(OTP_LOG_SHEET);
  if (!log) {
    log = ss.insertSheet(OTP_LOG_SHEET);
    log.appendRow(['Time', 'Mobile', 'Name', 'Source', 'Action', 'Result', 'Detail']);
    log.getRange('A1:G1').setFontWeight('bold');
    log.setFrozenRows(1);
  }
  return log;
}

function otpLog_(mobile, name, src, action, result, detail) {
  try {
    otpLogSheet_().appendRow([new Date(), String(mobile || ''), String(name || '').slice(0, 60),
      String(src || ''), String(action || ''), String(result || ''), String(detail || '').slice(0, 200)]);
  } catch (err) {}
}

function otpSendsSince_(mobile, sinceMs) {
  var log = otpLogSheet_();
  var last = log.getLastRow();
  if (last < 2) return 0;
  var rows = log.getRange(2, 1, last - 1, 6).getValues();
  var n = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][4]) !== 'send') continue;
    if (String(rows[i][5]) !== 'ok') continue;
    if (mobile && String(rows[i][1]) !== String(mobile)) continue;
    var t = rows[i][0];
    var ms = (t instanceof Date) ? t.getTime() : Date.parse(String(t));
    if (!ms || ms < sinceMs) continue;
    n++;
  }
  return n;
}

function otpLastSendAt_(mobile) {
  var log = otpLogSheet_();
  var last = log.getLastRow();
  if (last < 2) return 0;
  var rows = log.getRange(2, 1, last - 1, 6).getValues();
  var newest = 0;
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][4]) !== 'send') continue;
    if (String(rows[i][5]) !== 'ok') continue;
    if (String(rows[i][1]) !== String(mobile)) continue;
    var t = rows[i][0];
    var ms = (t instanceof Date) ? t.getTime() : Date.parse(String(t));
    if (ms > newest) newest = ms;
  }
  return newest;
}

function otpClean_(mobile) {
  return String(mobile || '').replace(/[^0-9]/g, '');
}

function otpMobileOk_(mobile) {
  return mobile.length === 10 && mobile.charAt(0) >= '6';
}

function f2sSendOtp_(mobile) {
  var key = otpProp_('FAST2SMS_KEY', '');
  if (!key) return { ok: false, error: 'OTP service not configured (key missing).' };
  var otpId = otpProp_('FAST2SMS_OTP_ID', '940e39ea8a');
  var res;
  try {
    res = UrlFetchApp.fetch('https://www.fast2sms.com/dev/otp/send', {
      method: 'post',
      contentType: 'application/json',
      headers: { authorization: key },
      payload: JSON.stringify({ mobile: mobile, otp_id: otpId, otp_expiry: 10, otp_length: 6 }),
      muteHttpExceptions: true
    });
  } catch (err) {
    return { ok: false, error: 'network', detail: String(err).slice(0, 160) };
  }
  var code = res.getResponseCode();
  var text = res.getContentText() || '';
  var json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  if (code === 200 && json && json.return === true) return { ok: true, request_id: json.request_id || '' };
  var msg = (json && (json.message || json.error)) ? String(json.message || json.error) : text.slice(0, 160);
  return { ok: false, error: msg || ('HTTP ' + code), code: code };
}

function f2sVerifyOtp_(mobile, otp) {
  var key = otpProp_('FAST2SMS_KEY', '');
  if (!key) return { ok: false, error: 'OTP service not configured (key missing).' };
  var res;
  try {
    res = UrlFetchApp.fetch('https://www.fast2sms.com/dev/otp/verify', {
      method: 'post',
      contentType: 'application/json',
      headers: { authorization: key },
      payload: JSON.stringify({ mobile: mobile, otp: otp }),
      muteHttpExceptions: true
    });
  } catch (err) {
    return { ok: false, error: 'network', detail: String(err).slice(0, 160) };
  }
  var code = res.getResponseCode();
  var text = res.getContentText() || '';
  var json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  if (code === 200 && json && json.return === true) return { ok: true };
  var msg = (json && (json.message || json.error)) ? String(json.message || json.error) : text.slice(0, 160);
  return { ok: false, error: msg || ('HTTP ' + code), code: code };
}

function f2sWhatsApp_(tplProp, mobile, vars) {
  var key = otpProp_('FAST2SMS_KEY', '');
  var mid = otpProp_(tplProp, '');
  if (!key) return { ok: false, skipped: true, error: 'no key' };
  if (!mid) return { ok: false, skipped: true, error: 'template not set' };
  var phone = otpProp_('FAST2SMS_PHONE_ID', '1183026334890932');
  var url = 'https://www.fast2sms.com/dev/whatsapp?message_id=' + encodeURIComponent(mid)
    + '&phone_number_id=' + encodeURIComponent(phone)
    + '&numbers=' + encodeURIComponent(mobile)
    + (vars ? '&variables_values=' + encodeURIComponent(vars) : '');
  var res;
  try {
    res = UrlFetchApp.fetch(url, { method: 'get', headers: { authorization: key }, muteHttpExceptions: true });
  } catch (err) {
    return { ok: false, error: 'network', detail: String(err).slice(0, 160) };
  }
  var code = res.getResponseCode();
  var text = res.getContentText() || '';
  var json = null;
  try { json = JSON.parse(text); } catch (e) { json = null; }
  if (code === 200 && json && json.return === true) return { ok: true, message_id: json.message_id || '' };
  var msg = (json && (json.message || json.error)) ? String(json.message || json.error) : text.slice(0, 160);
  return { ok: false, error: msg || ('HTTP ' + code), code: code };
}

function otpSend(name, mobile, src) {
  var nm = String(name || '').trim().slice(0, 60);
  var mb = otpClean_(mobile);
  var source = (String(src || '').toLowerCase() === 'website') ? 'website' : 'self';
  if (nm.length < 2) return { ok: false, error: '\u0915\u0943\u092a\u092f\u093e \u0928\u093e\u092e \u0932\u093f\u0916\u0947\u0902 / Please enter your name' };
  if (!otpMobileOk_(mb)) return { ok: false, error: '\u0938\u0939\u0940 10 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e \u092e\u094b\u092c\u093e\u0907\u0932 \u0928\u0902\u092c\u0930 \u0921\u093e\u0932\u0947\u0902 / Enter a valid 10-digit mobile number' };

  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy, please try again' }; }
  try {
    var now = Date.now();
    var last = otpLastSendAt_(mb);
    if (last && (now - last) < OTP_RESEND_SECONDS * 1000) {
      var wait = Math.ceil((OTP_RESEND_SECONDS * 1000 - (now - last)) / 1000);
      otpLog_(mb, nm, source, 'send', 'blocked', 'cooldown ' + wait + 's');
      return { ok: false, error: '\u0915\u0943\u092a\u092f\u093e ' + wait + ' \u0938\u0947\u0915\u0902\u0921 \u092c\u093e\u0926 \u0926\u094b\u092c\u093e\u0930\u093e \u092d\u0947\u091c\u0947\u0902 / Please wait ' + wait + 's', retry_in: wait };
    }
    if (otpSendsSince_(mb, now - 3600 * 1000) >= OTP_MAX_SENDS_PER_HOUR) {
      otpLog_(mb, nm, source, 'send', 'blocked', 'hourly limit');
      return { ok: false, error: '\u0907\u0938 \u0928\u0902\u092c\u0930 \u092a\u0930 \u092c\u0939\u0941\u0924 \u092c\u093e\u0930 OTP \u092d\u0947\u091c\u093e \u0917\u092f\u093e\u0964 \u0915\u093e\u0909\u0902\u091f\u0930 \u0938\u0947 \u091f\u094b\u0915\u0928 \u0932\u0947\u0902 / Too many OTPs for this number, please take the token at the counter' };
    }
    var cap = Number(otpProp_('OTP_DAILY_SEND_CAP', String(OTP_DAILY_SEND_CAP))) || OTP_DAILY_SEND_CAP;
    var dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
    if (otpSendsSince_('', dayStart.getTime()) >= cap) {
      otpLog_(mb, nm, source, 'send', 'blocked', 'daily cap');
      return { ok: false, error: '\u0906\u091c \u0915\u0940 OTP \u0938\u0940\u092e\u093e \u092a\u0942\u0930\u0940 \u0939\u094b \u0917\u0908\u0964 \u0915\u093e\u0909\u0902\u091f\u0930 \u0938\u0947 \u091f\u094b\u0915\u0928 \u0932\u0947\u0902 / Daily OTP limit reached, please take the token at the counter' };
    }
    var r = f2sSendOtp_(mb);
    if (!r.ok) {
      otpLog_(mb, nm, source, 'send', 'fail', r.error);
      return { ok: false, error: 'OTP \u0928\u0939\u0940\u0902 \u092d\u0947\u091c\u093e \u091c\u093e \u0938\u0915\u093e\u0964 \u0915\u093e\u0909\u0902\u091f\u0930 \u0938\u0947 \u091f\u094b\u0915\u0928 \u0932\u0947\u0902 / OTP could not be sent, please take the token at the counter' };
    }
    otpLog_(mb, nm, source, 'send', 'ok', r.request_id || '');
    return { ok: true, sent: true, retry_in: OTP_RESEND_SECONDS };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

function otpVerify(name, mobile, code, src) {
  var nm = String(name || '').trim().slice(0, 60);
  var mb = otpClean_(mobile);
  var otp = String(code || '').replace(/[^0-9]/g, '');
  var source = (String(src || '').toLowerCase() === 'website') ? 'website' : 'self';
  if (nm.length < 2) return { ok: false, error: '\u0915\u0943\u092a\u092f\u093e \u0928\u093e\u092e \u0932\u093f\u0916\u0947\u0902 / Please enter your name' };
  if (!otpMobileOk_(mb)) return { ok: false, error: '\u0938\u0939\u0940 \u092e\u094b\u092c\u093e\u0907\u0932 \u0928\u0902\u092c\u0930 \u0921\u093e\u0932\u0947\u0902 / Enter a valid mobile number' };
  if (otp.length !== 6) return { ok: false, error: '6 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e OTP \u0921\u093e\u0932\u0947\u0902 / Enter the 6-digit OTP' };

  var v = f2sVerifyOtp_(mb, otp);
  if (!v.ok) {
    otpLog_(mb, nm, source, 'verify', 'fail', v.error);
    var low = String(v.error || '').toLowerCase();
    var msg = 'OTP \u0938\u0939\u0940 \u0928\u0939\u0940\u0902 \u0939\u0948 / Wrong OTP';
    if (low.indexOf('expire') >= 0) msg = 'OTP \u0915\u0940 \u0938\u092e\u092f \u0938\u0940\u092e\u093e \u092a\u0942\u0930\u0940 \u0939\u094b \u0917\u0908, \u0928\u092f\u093e OTP \u092d\u0947\u091c\u0947\u0902 / OTP expired, please resend';
    else if (low.indexOf('attempt') >= 0) msg = '\u092c\u0939\u0941\u0924 \u092c\u093e\u0930 \u0917\u0932\u0924 OTP\u0964 \u0928\u092f\u093e OTP \u092d\u0947\u091c\u0947\u0902 / Too many wrong tries, please resend';
    else if (low.indexOf('not found') >= 0) msg = '\u092a\u0939\u0932\u0947 OTP \u092d\u0947\u091c\u0947\u0902 / Please send an OTP first';
    return { ok: false, error: msg };
  }
  otpLog_(mb, nm, source, 'verify', 'ok', '');

  var res = submitEntry(nm, mb, source);
  if (!res || !res.ok) {
    return { ok: false, error: (res && res.error) ? res.error : '\u091f\u094b\u0915\u0928 \u0928\u0939\u0940\u0902 \u092c\u0928\u093e, \u0926\u094b\u092c\u093e\u0930\u093e \u0915\u094b\u0936\u093f\u0936 \u0915\u0930\u0947\u0902 / Could not create the token' };
  }
  var wa = { ok: false, skipped: true };
  try { wa = f2sWhatsApp_('FAST2SMS_TPL_ISSUED', mb, nm + '|' + res.token); } catch (err) { wa = { ok: false, error: 'exception' }; }
  otpLog_(mb, nm, source, 'token', res.token, wa.ok ? 'wa ok' : ('wa ' + (wa.skipped ? 'skipped' : 'fail')));
  return { ok: true, token: res.token, name: res.name || nm, duplicate: !!res.duplicate, type: res.type || source, wa_sent: !!wa.ok };
}

function tokenComplete(body) {
  var tok = parseInt(body.token, 10);
  var by = String(body.by || '').slice(0, 80);
  if (!tok) return { ok: false, error: 'Token number chahiye.' };
  var lock = LockService.getScriptLock();
  try { lock.waitLock(20000); } catch (err) { return { ok: false, error: 'Busy. Dobara try karo.' }; }
  try {
    var sh = getSheet_();
    var last = sh.getLastRow();
    if (last < 2) return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
    var width = Math.max(sh.getLastColumn(), 9);
    var rows = sh.getRange(2, 1, last - 1, width).getValues();
    for (var i = 0; i < rows.length; i++) {
      if (Number(rows[i][0]) !== tok) continue;
      if (!tokenIsToday_(rows[i])) continue;
      var name = String(rows[i][1] || '');
      var mobile = otpClean_(rows[i][2]);
      if (String(rows[i][7] || '').trim() !== '') {
        return { ok: true, token: tok, already: true, completed_ist: String(rows[i][7]), wa_sent: false };
      }
      var now = new Date();
      var ist = Utilities.formatDate(now, 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a');
      if (sh.getLastColumn() < 9) {
        sh.getRange(1, 8, 1, 2).setValues([['Completed (IST)', 'Completed by']]).setFontWeight('bold');
      }
      sh.getRange(i + 2, 8, 1, 2).setValues([[ist, by]]);
      var wa = { ok: false, skipped: true };
      try { wa = f2sWhatsApp_('FAST2SMS_TPL_COMPLETE', mobile, name + '|' + tok); } catch (err2) { wa = { ok: false, error: 'exception' }; }
      otpLog_(mobile, name, '', 'complete', tok, wa.ok ? 'wa ok' : ('wa ' + (wa.skipped ? 'skipped' : 'fail')));
      return { ok: true, token: tok, name: name, completed_ist: ist, wa_sent: !!wa.ok, wa_error: wa.ok ? '' : String(wa.error || '') };
    }
    return { ok: false, error: 'Aaj ka token ' + tok + ' nahi mila.' };
  } finally {
    try { lock.releaseLock(); } catch (e2) {}
  }
}

var otpPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var p = (e && e.parameter) || {};
  if (String(p.key || '') !== tokenKey_()) return otpPrevDoPost_ ? otpPrevDoPost_(e) : tokenOut_({ ok: false, error: 'bad key' });
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var action = String(body.action || '');
  if (action === 'complete') return tokenOut_(tokenComplete(body));
  if (action === 'list') {
    var out = tokenListToday_();
    try {
      var sh = getSheet_();
      var last = sh.getLastRow();
      if (last > 1 && out && out.entries) {
        var width = Math.max(sh.getLastColumn(), 9);
        var rows = sh.getRange(2, 1, last - 1, width).getValues();
        var done = {};
        for (var i = 0; i < rows.length; i++) {
          if (!tokenIsToday_(rows[i])) continue;
          done[Number(rows[i][0])] = String(rows[i][7] || '');
        }
        for (var j = 0; j < out.entries.length; j++) out.entries[j].completed = done[out.entries[j].token] || '';
      }
    } catch (err2) {}
    return tokenOut_(out);
  }
  return otpPrevDoPost_ ? otpPrevDoPost_(e) : tokenOut_({ ok: false, error: 'unknown action' });
};

/* ---------- the customer page: same look, with the OTP steps in front ---------- */
var OTP_PAGE_HTML = '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<style>\n*{box-sizing:border-box}\nbody{margin:0;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif;background:#f4f6fb;color:#111}\n.wrap{max-width:460px;margin:0 auto;padding:18px 16px 40px}\n.head{text-align:center;padding:6px 0 14px}\n.shop{font-size:14px;color:#4a5568;letter-spacing:.3px}\n.title{font-size:24px;font-weight:800;margin-top:6px}\n.sub{font-size:13px;color:#718096;margin-top:4px}\n.card{background:#fff;border-radius:16px;padding:18px;box-shadow:0 2px 12px rgba(0,0,0,.07)}\nlabel{display:block;font-size:14px;font-weight:600;margin:14px 0 6px}\nlabel .en{color:#718096;font-weight:500;font-size:12px}\ninput{width:100%;font-size:17px;padding:13px 12px;border:1.5px solid #cbd5e0;border-radius:10px;background:#fff}\ninput:focus{outline:none;border-color:#2b6cb0}\nbutton{width:100%;margin-top:20px;font-size:18px;font-weight:700;padding:15px;border:0;border-radius:12px;background:#2b6cb0;color:#fff}\nbutton:disabled{background:#a0aec0}\nbutton.sec{background:#edf2f7;color:#2d3748;font-size:15px;font-weight:600;padding:12px;margin-top:10px}\n.err{color:#c53030;font-size:14px;margin-top:12px;display:none}\n.tokenbox{display:none;text-align:center}\n.toklabel{font-size:14px;color:#4a5568}\n.toknum{font-size:clamp(64px,24vw,100px);font-weight:900;line-height:1.05;color:#1a365d;margin:6px 0 2px}\n.toknote{font-size:14px;color:#2d3748;margin-top:10px}\n.hint{font-size:15px;color:#1a365d;margin-top:14px;background:#ebf8ff;border-radius:10px;padding:12px;line-height:1.5}\n.small{font-size:12px;color:#718096;margin-top:8px;line-height:1.45}\n.foot{text-align:center;font-size:12px;color:#a0aec0;margin-top:18px}\n</style>\n</head>\n<body>\n<div class="wrap">\n  <div class="head">\n    <div class="shop">\u092a\u094d\u0930\u092f\u093e\u0917\u0940 \u0938\u094d\u091f\u094b\u0930 \u090f\u0902\u0921 \u0938\u0930\u094d\u0935\u093f\u0938\u0947\u091c &middot; Prayagi Store &amp; Services</div>\n    <div class="title">\u0906\u091c \u0915\u093e \u091f\u094b\u0915\u0928</div>\n    <div class="sub" id="todayline">Today&#39;s Token</div>\n  </div>\n  <div class="card" id="formcard">\n    <label>\u0906\u092a\u0915\u093e \u0928\u093e\u092e <span class="en">/ Your name</span></label>\n    <input id="nm" type="text" placeholder="\u091c\u0948\u0938\u0947: \u0930\u093e\u0939\u0941\u0932 \u0915\u0941\u092e\u093e\u0930" autocomplete="name">\n    <label>\u092e\u094b\u092c\u093e\u0907\u0932 \u0928\u0902\u092c\u0930 <span class="en">/ Mobile number</span></label>\n    <input id="mb" type="tel" inputmode="numeric" maxlength="10" placeholder="10 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e \u0928\u0902\u092c\u0930">\n    <button id="btn" onclick="sendOtp()">OTP \u092d\u0947\u091c\u0947\u0902 / Send OTP</button>\n    <div class="err" id="err"></div>\n    <div class="small">\u0907\u0938\u0940 \u092e\u094b\u092c\u093e\u0907\u0932 \u0928\u0902\u092c\u0930 \u092a\u0930 OTP \u0906\u090f\u0917\u093e\u0964 OTP \u0921\u093e\u0932\u0928\u0947 \u0915\u0947 \u092c\u093e\u0926 \u0939\u0940 \u091f\u094b\u0915\u0928 \u092c\u0928\u0947\u0917\u093e\u0964<br>The OTP comes on this mobile number. The token is created only after the OTP is verified.</div>\n  </div>\n  <div class="card" id="otpcard" style="display:none">\n    <div class="toklabel">OTP \u092d\u0947\u091c \u0926\u093f\u092f\u093e \u0917\u092f\u093e / OTP sent to</div>\n    <div class="toknote" id="otpnum"></div>\n    <label>OTP <span class="en">/ 6 \u0905\u0902\u0915</span></label>\n    <input id="otp" type="tel" inputmode="numeric" maxlength="6" autocomplete="one-time-code" placeholder="6 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e OTP">\n    <button id="vbtn" onclick="verifyOtp()">\u0938\u0924\u094d\u092f\u093e\u092a\u093f\u0924 \u0915\u0930\u0947\u0902 / Verify</button>\n    <button class="sec" id="rbtn" onclick="sendOtp()">\u0926\u094b\u092c\u093e\u0930\u093e \u092d\u0947\u091c\u0947\u0902 / Resend OTP</button>\n    <button class="sec" onclick="backToForm()">\u0928\u0902\u092c\u0930 \u092c\u0926\u0932\u0947\u0902 / Change number</button>\n    <div class="err" id="otperr"></div>\n    <div class="small">OTP 10 \u092e\u093f\u0928\u091f \u0924\u0915 \u091a\u0932\u0947\u0917\u093e\u0964 \u0928 \u092e\u093f\u0932\u0947 \u0924\u094b \u0915\u093e\u0909\u0902\u091f\u0930 \u092a\u0930 \u091f\u094b\u0915\u0928 \u0932\u0947 \u0938\u0915\u0924\u0947 \u0939\u0948\u0902\u0964<br>The OTP stays valid for 10 minutes. If it does not arrive, you can take the token at the counter.</div>\n  </div>\n  <div class="card tokenbox" id="tokcard">\n    <div class="toklabel">\u0906\u092a\u0915\u093e \u091f\u094b\u0915\u0928 \u0928\u0902\u092c\u0930 / Your token number</div>\n    <div class="toknum" id="toknum">1</div>\n    <div class="toknote" id="tokname"></div>\n    <div class="hint" id="wahint">\u0915\u093e\u0909\u0902\u091f\u0930 \u092a\u0930 \u092f\u0939 \u091f\u094b\u0915\u0928 \u092c\u0924\u093e\u090f\u0902\u0964<br>Show this token at the counter.</div>\n    <button class="sec" onclick="location.reload()">\u0928\u092f\u093e \u091f\u094b\u0915\u0928 / New entry</button>\n  </div>\n  <div class="foot">\u092a\u094d\u0930\u092f\u093e\u0917\u0940 \u0938\u094d\u091f\u094b\u0930 \u090f\u0902\u0921 \u0938\u0930\u094d\u0935\u093f\u0938\u0947\u091c &middot; \u0915\u093e\u0909\u0902\u091f\u0930 \u091f\u094b\u0915\u0928</div>\n</div>\n<script>\nvar SRC = "__SRC__";\nvar retryTimer = null, retryLeft = 0;\nfunction $(id){return document.getElementById(id);}\nfunction show(el,on){el.style.display=on?"block":"none";}\nfunction setErr(id,msg){var e=$(id);if(!msg){e.style.display="none";e.textContent="";return;}e.textContent=msg;e.style.display="block";}\nfunction d(){var n=new Date();var m=["\u091c\u0928\u0935\u0930\u0940","\u092b\u0930\u0935\u0930\u0940","\u092e\u093e\u0930\u094d\u091a","\u0905\u092a\u094d\u0930\u0948\u0932","\u092e\u0908","\u091c\u0942\u0928","\u091c\u0941\u0932\u093e\u0908","\u0905\u0917\u0938\u094d\u0924","\u0938\u093f\u0924\u0902\u092c\u0930","\u0905\u0915\u094d\u091f\u0942\u092c\u0930","\u0928\u0935\u0902\u092c\u0930","\u0926\u093f\u0938\u0902\u092c\u0930"];return n.getDate()+" "+m[n.getMonth()]+" "+n.getFullYear();}\n$("todayline").textContent="Today\\u2019s Token \\u00b7 "+d();\nfunction startRetry(){\n  retryLeft=60;$("rbtn").disabled=true;\n  if(retryTimer)clearInterval(retryTimer);\n  $("rbtn").textContent="\u0926\u094b\u092c\u093e\u0930\u093e \u092d\u0947\u091c\u0947\u0902 ("+retryLeft+"s)";\n  retryTimer=setInterval(function(){retryLeft--;if(retryLeft<=0){clearInterval(retryTimer);retryTimer=null;$("rbtn").disabled=false;$("rbtn").textContent="\u0926\u094b\u092c\u093e\u0930\u093e \u092d\u0947\u091c\u0947\u0902 / Resend OTP";}else{$("rbtn").textContent="\u0926\u094b\u092c\u093e\u0930\u093e \u092d\u0947\u091c\u0947\u0902 ("+retryLeft+"s)";}},1000);\n}\nfunction sendOtp(){\n  var nm=$("nm").value.trim(),mb=$("mb").value.replace(/[^0-9]/g,"");\n  setErr("err","");setErr("otperr","");\n  if(nm.length<2){setErr($("otpcard").style.display==="block"?"otperr":"err","\u0915\u0943\u092a\u092f\u093e \u0905\u092a\u0928\u093e \u0928\u093e\u092e \u0932\u093f\u0916\u0947\u0902 / Please enter your name");return;}\n  if(mb.length!==10||mb.charAt(0)<"6"){setErr("err","\u0938\u0939\u0940 10 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e \u092e\u094b\u092c\u093e\u0907\u0932 \u0928\u0902\u092c\u0930 \u0921\u093e\u0932\u0947\u0902 / Enter a valid 10-digit mobile number");return;}\n  $("btn").disabled=true;$("btn").textContent="\u0930\u0941\u0915\u093f\u092f\u0947... / Please wait...";\n  google.script.run.withSuccessHandler(function(r){\n    $("btn").disabled=false;$("btn").textContent="OTP \u092d\u0947\u091c\u0947\u0902 / Send OTP";\n    if(!r||!r.ok){setErr("err",(r&&r.error)?r.error:"\u0915\u0941\u091b \u0917\u0921\u093c\u092c\u0921\u093c \u0939\u0941\u0908 / Something went wrong");return;}\n    $("otpnum").textContent="+91 "+mb;\n    show($("formcard"),false);show($("otpcard"),true);\n    $("otp").value="";$("otp").focus();\n    startRetry();\n  }).withFailureHandler(function(){\n    $("btn").disabled=false;$("btn").textContent="OTP \u092d\u0947\u091c\u0947\u0902 / Send OTP";\n    setErr("err","\u0915\u0941\u091b \u0917\u0921\u093c\u092c\u0921\u093c \u0939\u0941\u0908, \u0926\u094b\u092c\u093e\u0930\u093e \u0915\u094b\u0936\u093f\u0936 \u0915\u0930\u0947\u0902 / Something went wrong, please try again");\n  }).otpSend(nm,mb,SRC);\n}\nfunction verifyOtp(){\n  var nm=$("nm").value.trim(),mb=$("mb").value.replace(/[^0-9]/g,""),otp=$("otp").value.replace(/[^0-9]/g,"");\n  setErr("otperr","");\n  if(otp.length!==6){setErr("otperr","6 \u0905\u0902\u0915\u094b\u0902 \u0915\u093e OTP \u0921\u093e\u0932\u0947\u0902 / Enter the 6-digit OTP");return;}\n  $("vbtn").disabled=true;$("vbtn").textContent="\u091c\u093e\u0901\u091a \u0939\u094b \u0930\u0939\u0940 \u0939\u0948... / Checking...";\n  google.script.run.withSuccessHandler(function(r){\n    $("vbtn").disabled=false;$("vbtn").textContent="\u0938\u0924\u094d\u092f\u093e\u092a\u093f\u0924 \u0915\u0930\u0947\u0902 / Verify";\n    if(!r||!r.ok){setErr("otperr",(r&&r.error)?r.error:"OTP \u0938\u0939\u0940 \u0928\u0939\u0940\u0902 \u0939\u0948 / Wrong OTP");return;}\n    show($("formcard"),false);show($("otpcard"),false);show($("tokcard"),true);\n    $("toknum").textContent=r.token;\n    $("tokname").textContent=r.name+(r.duplicate?" \u2014 \u092f\u0939 \u0928\u0902\u092c\u0930 \u092a\u0939\u0932\u0947 \u0938\u0947 \u0926\u0930\u094d\u091c \u0939\u0948 / number already registered":"");\n    $("wahint").innerHTML=(r.wa_sent?"\u092f\u0939 \u091f\u094b\u0915\u0928 \u0906\u092a\u0915\u0947 WhatsApp \u092a\u0930 \u092d\u0940 \u092d\u0947\u091c \u0926\u093f\u092f\u093e \u0917\u092f\u093e \u0939\u0948\u0964<br>This token has also been sent to your WhatsApp.":"\u0915\u093e\u0909\u0902\u091f\u0930 \u092a\u0930 \u092f\u0939 \u091f\u094b\u0915\u0928 \u092c\u0924\u093e\u090f\u0902\u0964<br>Show this token at the counter.");\n    window.scrollTo(0,0);\n  }).withFailureHandler(function(){\n    $("vbtn").disabled=false;$("vbtn").textContent="\u0938\u0924\u094d\u092f\u093e\u092a\u093f\u0924 \u0915\u0930\u0947\u0902 / Verify";\n    setErr("otperr","\u0915\u0941\u091b \u0917\u0921\u093c\u092c\u0921\u093c \u0939\u0941\u0908, \u0926\u094b\u092c\u093e\u0930\u093e \u0915\u094b\u0936\u093f\u0936 \u0915\u0930\u0947\u0902 / Something went wrong, please try again");\n  }).otpVerify(nm,mb,otp,SRC);\n}\nfunction backToForm(){\n  show($("otpcard"),false);show($("formcard"),true);setErr("otperr","");\n}\n</script>\n</body>\n</html>\n';

var otpPrevDoGet_ = (typeof doGet === 'function') ? doGet : null;
doGet = function (e) {
  var p = (e && e.parameter) || {};
  if (p.page === 'list' || p.page === 'json') return otpPrevDoGet_ ? otpPrevDoGet_(e) : null;
  // The OTP page is switched on only when the owner is ready: Script property
  // OTP_GATE_ENABLED=1. Until then the live customer page is served unchanged.
  if (otpProp_('OTP_GATE_ENABLED', '0') !== '1') return otpPrevDoGet_ ? otpPrevDoGet_(e) : null;
  var src = (String(p.src || '').toLowerCase() === 'website') ? 'website' : 'self';
  var html = OTP_PAGE_HTML.split('__SRC__').join(src);
  return HtmlService.createHtmlOutput(html)
    .setTitle('\u0906\u091c \u0915\u093e \u091f\u094b\u0915\u0928 / Today Token')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL);
};
