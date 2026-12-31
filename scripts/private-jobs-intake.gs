/**
 * निजी नौकरी — employer का फ़ॉर्म जमा करने का endpoint (Google Apps Script).
 *
 * क्यों चाहिए: employer logged-in नहीं होता, और Firestore rules में public write खोलना
 * खतरनाक है. इसलिए फ़ॉर्म यहाँ POST करता है; यह script service-account (Apps Script के
 * OAuth token) से `private_jobs` में status:'pending' के साथ doc लिखता है.
 * Admin /private-jobs/ पर मंज़ूरी देता है → status 'approved' → साइट पर लाइव.
 *
 * लगाने का तरीका (Deepak):
 *   1. script.google.com → नई project → यह फ़ाइल Code.gs में paste करें.
 *   2. Project Settings → "Show appsscript.json" → oauthScopes में
 *      "https://www.googleapis.com/auth/datastore" जोड़ें.
 *   3. Deploy → New deployment → Web app → Execute as: Me, Who has access: Anyone.
 *   4. मिला हुआ /exec URL `assets/private-jobs-form.js` के PJ_INTAKE_URL में डालें.
 *   5. PROJECT_ID नीचे भरें (Firebase project id).
 *
 * सुरक्षा: OTP worker से मोबाइल जाँचा जाता है (OTP_VERIFY_URL); एक मोबाइल से 24 घंटे में
 * 3 पोस्ट से ज़्यादा नहीं; हर खाने की लंबाई सीमित; status हमेशा 'pending' — कोई सीधे
 * 'approved' नहीं भेज सकता.
 */

var PROJECT_ID = '';            // TODO: Firebase project id
var COLLECTION = 'private_jobs';
var OTP_VERIFY_URL = 'https://prayagi-otp.deepak-kushwaha5276.workers.dev/verify';
var MAX_PER_DAY = 3;

function doPost(e) {
  try {
    var data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var err = validate(data);
    if (err) return json({ ok: false, error: err });

    var mobile = String(data.mobile).replace(/[^0-9]/g, '').slice(-10);
    if (!withinDailyLimit(mobile)) return json({ ok: false, error: 'limit' });

    /* OTP दोबारा जाँचो — client पर भरोसा नहीं. */
    var otpRes = UrlFetchApp.fetch(OTP_VERIFY_URL, {
      method: 'post',
      contentType: 'application/json',
      payload: JSON.stringify({ mobile: mobile, code: String(data.otp || ''), purpose: 'private-job' }),
      muteHttpExceptions: true,
    });
    if (otpRes.getResponseCode() !== 200) return json({ ok: false, error: 'otp' });

    var doc = {
      fields: {
        firm: s(data.firm), contactName: s(data.contactName), mobile: s(mobile),
        email: s(data.email), post: s(data.post), posts: s(data.posts), city: s(data.city),
        salary: s(data.salary), qualification: s(data.qualification), experience: s(data.experience),
        applyStart: s(data.applyStart), lastDate: s(data.lastDate), description: s(data.description),
        applyUrl: s(data.applyUrl), phone: s(data.phone),
        status: { stringValue: 'pending' },
        createdAtMs: { integerValue: String(Date.now()) },
      },
    };

    var url = 'https://firestore.googleapis.com/v1/projects/' + PROJECT_ID +
      '/databases/(default)/documents/' + COLLECTION;
    var res = UrlFetchApp.fetch(url, {
      method: 'post',
      contentType: 'application/json',
      headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() },
      payload: JSON.stringify(doc),
      muteHttpExceptions: true,
    });
    if (res.getResponseCode() >= 300) {
      return json({ ok: false, error: 'write', detail: res.getContentText().slice(0, 300) });
    }
    countFor(mobile);
    return json({ ok: true });
  } catch (ex) {
    return json({ ok: false, error: 'server', detail: String(ex).slice(0, 200) });
  }
}

function s(v) { return { stringValue: String(v == null ? '' : v).slice(0, 600) }; }

function validate(d) {
  if (!d.firm || String(d.firm).length < 2) return 'firm';
  if (!d.contactName || String(d.contactName).length < 2) return 'contact';
  if (!/^[0-9]{10}$/.test(String(d.mobile || '').replace(/[^0-9]/g, '').slice(-10))) return 'mobile';
  if (!d.post || String(d.post).length < 2) return 'post';
  if (!d.city || String(d.city).length < 2) return 'city';
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(String(d.lastDate || ''))) return 'lastDate';
  if (d.applyUrl && !/^https:\/\/[^ ]+$/.test(String(d.applyUrl))) return 'applyUrl';
  if (!d.checked) return 'checked';
  return '';
}

function keyFor(mobile) { return 'pj:' + mobile + ':' + new Date().toISOString().slice(0, 10); }

function withinDailyLimit(mobile) {
  var n = Number(PropertiesService.getScriptProperties().getProperty(keyFor(mobile)) || 0);
  return n < MAX_PER_DAY;
}

function countFor(mobile) {
  var k = keyFor(mobile);
  var p = PropertiesService.getScriptProperties();
  p.setProperty(k, String(Number(p.getProperty(k) || 0) + 1));
}

function json(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
