/**
 * Owner CMS for the Prayagi website — Apps Script module (Phase 2).
 *
 * Not deployed yet. Deployment is a production change and needs the owner's OK.
 * Add this file to the same Apps Script project that serves the token/board
 * endpoints, set the Script Properties below, then deploy a new version of the
 * existing web app. The public site keeps working unchanged until then.
 *
 * Script Properties (Project Settings → Script properties):
 *   CMS_OWNER_EMAIL   prayagijanseva@gmail.com
 *   CMS_PASS_HASH     sha256(password + CMS_SALT), hex
 *   CMS_SALT          random string, never shared
 *   CMS_GITHUB_TOKEN  fine-grained token: contents:write on the site repo only
 *   CMS_REPO          prayagi-store-and-services/prayagi-store-and-services.github.io
 *   CMS_BRANCH        main
 *   CMS_CONTENT_PATH  content.json
 *   CMS_SHEET_ID      spreadsheet that keeps drafts and the audit log
 *
 * Endpoints (POST JSON, same shape the /admin/ page already sends):
 *   cms_otp, cms_login, cms_get, cms_save, cms_publish, cms_unpublish
 */

var CMS_OTP_MINUTES = 10;
var CMS_SESSION_MINUTES = 120;

function cmsProp_(k) { return PropertiesService.getScriptProperties().getProperty(k); }

function cmsOut_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

function cmsSheet_() {
  var id = cmsProp_('CMS_SHEET_ID');
  if (!id) throw new Error('CMS_SHEET_ID missing');
  var ss = SpreadsheetApp.openById(id);
  var sh = ss.getSheetByName('cms');
  if (!sh) {
    sh = ss.insertSheet('cms');
    sh.appendRow(['key', 'value', 'updated', 'by']);
    sh.getRange(1, 1, 1, 4).setFontWeight('bold');
  }
  return sh;
}

/* Draft lives in one row: key = 'draft'. Published snapshot is also recorded so the
   panel can show what is live even if GitHub is unreachable. */
function cmsRead_(key) {
  var sh = cmsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return null;
  var rows = sh.getRange(2, 1, last - 1, 4).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) === key) {
      try { return JSON.parse(String(rows[i][1] || 'null')); } catch (e) { return null; }
    }
  }
  return null;
}

function cmsWrite_(key, value, who) {
  var sh = cmsSheet_();
  var last = sh.getLastRow();
  if (last >= 2) {
    var rows = sh.getRange(2, 1, last - 1, 4).getValues();
    for (var i = rows.length - 1; i >= 0; i--) {
      if (String(rows[i][0]) === key) {
        sh.getRange(i + 2, 2, 1, 3).setValues([[JSON.stringify(value), new Date(), who]]);
        return;
      }
    }
  }
  sh.appendRow([key, JSON.stringify(value), new Date(), who]);
}

function cmsAudit_(who, what) {
  var sh = cmsSheet_();
  sh.appendRow(['audit:' + Date.now(), what, new Date(), who]);
}

function cmsAuditList_() {
  var sh = cmsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return [];
  var rows = sh.getRange(2, 1, last - 1, 4).getValues();
  var out = [];
  for (var i = 0; i < rows.length; i++) {
    if (String(rows[i][0]).indexOf('audit:') !== 0) continue;
    out.push({
      at: Utilities.formatDate(new Date(rows[i][2]), 'Asia/Kolkata', 'dd MMM yyyy, hh:mm a'),
      who: String(rows[i][3] || ''),
      what: String(rows[i][1] || '')
    });
  }
  return out.slice(-200);
}

/* ---------------- auth ---------------- */

function cmsSha_(text) {
  var bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, text, Utilities.Charset.UTF_8);
  return bytes.map(function (b) { return ('0' + (b & 0xFF).toString(16)).slice(-2); }).join('');
}

function cmsSessionKey_(token) { return 'session:' + token; }

function cmsSession_(token) {
  if (!token) return null;
  var s = cmsRead_(cmsSessionKey_(String(token)));
  if (!s || !s.expires || s.expires < Date.now()) return null;
  if (String(s.email) !== String(cmsProp_('CMS_OWNER_EMAIL'))) return null;
  return s;
}

function cmsOtp_() {
  var email = String(cmsProp_('CMS_OWNER_EMAIL'));
  var code = String(Math.floor(100000 + Math.random() * 900000));
  var sh = cmsSheet_();
  sh.appendRow(['otp:' + email, code, new Date(Date.now() + CMS_OTP_MINUTES * 60000), email]);
  MailApp.sendEmail(email, 'Prayagi admin OTP', 'OTP: ' + code + '\n\n' + CMS_OTP_MINUTES + ' मिनट में खत्म हो जाएगा। अगर आपने लॉगिन नहीं किया तो इस मेल को नज़रअंदाज़ करें।');
  return { ok: true };
}

function cmsCheckOtp_(email, code) {
  var sh = cmsSheet_();
  var last = sh.getLastRow();
  if (last < 2) return false;
  var rows = sh.getRange(2, 1, last - 1, 4).getValues();
  for (var i = rows.length - 1; i >= 0; i--) {
    if (String(rows[i][0]) !== 'otp:' + email) continue;
    if (String(rows[i][1]) !== String(code)) continue;
    var exp = new Date(rows[i][2]).getTime();
    if (exp < Date.now()) return false;
    sh.getRange(i + 2, 2).setValue('used');   // one-time
    return true;
  }
  return false;
}

function cmsLogin_(body) {
  var email = String(body.email || '').toLowerCase().trim();
  if (email !== String(cmsProp_('CMS_OWNER_EMAIL')).toLowerCase()) return { ok: false, error: 'not owner' };
  var want = cmsSha_(String(body.password || '') + String(cmsProp_('CMS_SALT') || ''));
  if (want !== String(cmsProp_('CMS_PASS_HASH') || '')) return { ok: false, error: 'bad password' };
  if (!cmsCheckOtp_(email, body.otp)) return { ok: false, error: 'bad or expired OTP' };
  var token = Utilities.getUuid().replace(/-/g, '');
  cmsWrite_(cmsSessionKey_(token), { email: email, expires: Date.now() + CMS_SESSION_MINUTES * 60000 }, email);
  cmsAudit_(email, 'login');
  return { ok: true, token: token, expires: CMS_SESSION_MINUTES };
}

/* ---------------- content ---------------- */

function cmsValidate_(c) {
  if (!c || typeof c !== 'object') return 'content must be an object';
  var hero = c.hero || {};
  if (typeof hero.heading !== 'string' || !hero.heading.trim()) return 'hero.heading required';
  if (hero.heading.length > 120) return 'hero.heading too long';
  if (typeof hero.lead === 'string' && hero.lead.length > 400) return 'hero.lead too long';
  if (c.season && ['winter', 'summer'].indexOf(c.season) < 0) return 'season must be winter or summer';
  var hours = c.hours || {};
  ['winter', 'summer'].forEach(function (k) {
    var h = hours[k];
    if (!h || !Array.isArray(h.slots) || h.slots.length !== 2) throw new Error('hours.' + k + ' needs two slots');
    h.slots.forEach(function (slot) {
      if (!Array.isArray(slot) || slot.length !== 2) throw new Error('bad slot in ' + k);
      slot.forEach(function (t) {
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(String(t))) throw new Error('bad time ' + t);
      });
    });
  });
  var news = c.announcements || [];
  if (!Array.isArray(news)) return 'announcements must be an array';
  news.forEach(function (a) {
    if (typeof a.text !== 'string' || !a.text.trim()) return 'announcement text required';
    if (a.link && !/^(\/|https:\/\/)/.test(a.link)) return 'announcement link must be relative or https';
  });
  var social = c.social || [];
  social.forEach(function (s) {
    if (!/^https:\/\//.test(String(s.url || ''))) return 'social url must be https';
  });
  var seo = c.seo || {};
  if (seo.title && String(seo.title).length > 70) return 'seo.title too long';
  if (seo.description && String(seo.description).length > 180) return 'seo.description too long';
  return '';
}

function cmsGet_(s) {
  return {
    ok: true,
    draft: cmsRead_('draft') || cmsRead_('published'),
    published: cmsRead_('published'),
    audit: cmsAuditList_()
  };
}

function cmsSave_(s, body) {
  var c = body.content;
  try { var bad = cmsValidate_(c); } catch (e) { return { ok: false, error: e.message }; }
  if (bad) return { ok: false, error: bad };
  c.updated = new Date().toISOString();
  cmsWrite_('draft', c, s.email);
  cmsAudit_(s.email, 'draft saved');
  return { ok: true, saved: c.updated };
}

function cmsGithubPut_(content, who) {
  var token = cmsProp_('CMS_GITHUB_TOKEN');
  var repo = cmsProp_('CMS_REPO');
  var branch = cmsProp_('CMS_BRANCH') || 'main';
  var path = cmsProp_('CMS_CONTENT_PATH') || 'content.json';
  if (!token || !repo) throw new Error('CMS_GITHUB_TOKEN / CMS_REPO missing');
  var api = 'https://api.github.com/repos/' + repo + '/contents/' + path;
  var headers = { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github+json' };
  var cur = UrlFetchApp.fetch(api + '?ref=' + branch, { headers: headers, muteHttpExceptions: true });
  var sha = '';
  if (cur.getResponseCode() === 200) {
    sha = JSON.parse(cur.getContentText()).sha || '';
  }
  var body = {
    message: 'Content publish by ' + who + ' (admin panel)',
    content: Utilities.base64Encode(JSON.stringify(content, null, 2), Utilities.Charset.UTF_8),
    branch: branch
  };
  if (sha) body.sha = sha;
  var res = UrlFetchApp.fetch(api, {
    method: 'put', headers: headers, contentType: 'application/json',
    payload: JSON.stringify(body), muteHttpExceptions: true
  });
  if (res.getResponseCode() !== 200 && res.getResponseCode() !== 201) {
    throw new Error('GitHub ' + res.getResponseCode());
  }
  return JSON.parse(res.getContentText()).commit.sha;
}

function cmsPublish_(s) {
  var draft = cmsRead_('draft');
  if (!draft) return { ok: false, error: 'nothing to publish' };
  try { var bad = cmsValidate_(draft); } catch (e) { return { ok: false, error: e.message }; }
  if (bad) return { ok: false, error: bad };
  try {
    var commit = cmsGithubPut_(draft, s.email);
    cmsWrite_('published', draft, s.email);
    cmsAudit_(s.email, 'published ' + commit.slice(0, 7));
    return { ok: true, commit: commit, published_at: new Date().toISOString() };
  } catch (e) {
    cmsAudit_(s.email, 'publish failed: ' + e.message);
    return { ok: false, error: e.message };
  }
}

function cmsUnpublish_(s) {
  var published = cmsRead_('published');
  if (!published) return { ok: false, error: 'nothing published' };
  var back = JSON.parse(JSON.stringify(published));
  back.unpublished = new Date().toISOString();
  try {
    var commit = cmsGithubPut_(back, s.email);
    cmsWrite_('published', null, s.email);
    cmsAudit_(s.email, 'unpublished ' + commit.slice(0, 7));
    return { ok: true, commit: commit };
  } catch (e) {
    return { ok: false, error: e.message };
  }
}

/* ---------------- routing ---------------- */

function cmsHandle_(body) {
  var a = String(body.action || '');
  if (a === 'cms_otp') {
    var email = String(body.email || '').toLowerCase().trim();
    if (email !== String(cmsProp_('CMS_OWNER_EMAIL')).toLowerCase()) return { ok: false, error: 'not owner' };
    return cmsOtp_();
  }
  if (a === 'cms_login') return cmsLogin_(body);
  var s = cmsSession_(body.token);
  if (!s) return { ok: false, relogin: true };
  if (a === 'cms_get') return cmsGet_(s);
  if (a === 'cms_save') return cmsSave_(s, body);
  if (a === 'cms_publish') return cmsPublish_(s);
  if (a === 'cms_unpublish') return cmsUnpublish_(s);
  return { ok: false, error: 'unknown action' };
}

/* The token/board web app already wraps doPost (Tokens.gs). Chain onto it so the
   existing actions keep working untouched. */
var cmsPrevDoPost_ = (typeof doPost === 'function') ? doPost : null;
doPost = function (e) {
  var body = {};
  try { body = JSON.parse((e && e.postData && e.postData.contents) || '{}'); } catch (err) { body = {}; }
  var a = String(body.action || '');
  if (a.indexOf('cms_') === 0) return cmsOut_(cmsHandle_(body));
  if (cmsPrevDoPost_) return cmsPrevDoPost_(e);
  return cmsOut_({ ok: false, error: 'no handler' });
};
