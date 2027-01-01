/* निजी नौकरी — नौकरी देने वाले (employer) का फ़ॉर्म.
 *
 * Employer का मोबाइल नंबर कार्ड पर "फोन करें" बटन के रूप में दिखता है (Deepak, Q228 = 2).
 *
 * कैसे जमा होता है (Deepak का फ़ैसला, 31 Dec 16:05): कोई नया endpoint नहीं, कोई deploy नहीं —
 * फ़ॉर्म सीधे Firestore में `private_jobs` doc बनाता है, **हमेशा status:'pending'**.
 * सुरक्षा rules में है (firestore.private-jobs.rules.txt):
 *   - create सिर्फ़ pending + तय shape/लंबाई + हाल का createdAtMs
 *   - approved/rejected सिर्फ़ मालिक बदल सकता है
 *   - साइट पर सिर्फ़ approved पढ़ी जाती है
 * OTP: साइट का ही worker और guard इस्तेमाल होता है (firebase/otp-config.js + otp-guard.js):
 *   POST {endpoint}/otp/send   { phone, purpose }        → { status:'allowed', waitSeconds }
 *   POST {endpoint}/otp/verify { phone, purpose, otp }   → { status:'verified', customToken? }
 * Worker: https://prayagi-otp.deepak-kushwaha5276.workers.dev (Fast2SMS key worker ke secret me).
 * purpose नीचे PJ_PURPOSE me एक ही जगह है — worker में 'private-job' जुड़ते ही वहीं बदलना है.
 */

import { getFirebase } from '../firebase/core.js';
import { addDoc, collection, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { OTP_CONFIG } from '../firebase/otp-config.js';
import { requestOtpGuarded, verifyOtpGuarded } from '../firebase/otp-guard.js';

const COLLECTION = 'private_jobs';
/* OTP purpose — worker ki allowedPurposes me abhi sirf 'login', 'token', 'appointment' hain.
 * Isliye filhaal 'appointment' bheja ja raha hai (worker ko chhede bina kaam chale).
 * TODO: worker me 'private-job' jodne par bas yahi ek line badalni hai — 'private-job'. */
const PJ_PURPOSE = 'appointment';
/* साइट का ही OTP config, बस अपना purpose जोड़कर. */
const PJ_OTP = Object.freeze({ ...OTP_CONFIG, allowedPurposes: [PJ_PURPOSE] });

const $ = (id) => document.getElementById(id);
const state = { otpSent: false, otpOk: false };

function msg(text, kind) {
  const box = $('pj-msg');
  if (!box) return;
  box.textContent = text || '';
  box.className = `pj-msg${kind ? ` is-${kind}` : ''}`;
}

function mobileDigits() {
  return ($('pj-mobile').value || '').replace(/[^0-9]/g, '').slice(-10);
}

async function sendOtp() {
  const mobile = mobileDigits();
  if (mobile.length !== 10) { msg('मोबाइल नंबर 10 अंकों का डालें.', 'bad'); return; }
  const res = await requestOtpGuarded({ phone: mobile, purpose: PJ_PURPOSE, config: PJ_OTP });
  if (res.status === 'allowed') {
    state.otpSent = true;
    msg(res.message || 'OTP भेज दिया — WhatsApp पर देखें.', 'ok');
  } else {
    msg(res.message || 'OTP नहीं भेजा जा सका.', 'bad');
  }
}

async function verifyOtp() {
  const mobile = mobileDigits();
  const code = ($('pj-otp').value || '').trim();
  if (!state.otpSent) { msg('पहले OTP भेजें.', 'bad'); return; }
  const res = await verifyOtpGuarded({ phone: mobile, purpose: PJ_PURPOSE, otp: code, config: PJ_OTP });
  if (res.status === 'verified') {
    state.otpOk = true;
    msg('OTP सही है — अब फ़ॉर्म भरकर भेजें.', 'ok');
  } else {
    state.otpOk = false;
    msg(res.message || 'OTP गलत है या समय बीत गया.', 'bad');
  }
}

function dmyToIso(value) {
  const m = String(value || '').trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  if (!m) return '';
  const d = Number(m[1]); const mo = Number(m[2]); const y = Number(m[3]);
  if (!y || mo < 1 || mo > 12 || d < 1 || d > 31) return '';
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function payload() {
  return {
    firm: ($('pj-firm').value || '').trim(),
    contactName: ($('pj-contact').value || '').trim(),
    mobile: mobileDigits(),
    email: ($('pj-email').value || '').trim(),
    post: ($('pj-post').value || '').trim(),
    posts: ($('pj-posts').value || '').trim(),
    city: ($('pj-city').value || '').trim(),
    salary: ($('pj-salary').value || '').trim(),
    qualification: ($('pj-qualification').value || '').trim(),
    experience: ($('pj-experience').value || '').trim(),
    applyStart: dmyToIso($('pj-start').value),
    lastDate: dmyToIso($('pj-last').value),
    description: ($('pj-desc').value || '').trim(),
    applyUrl: ($('pj-link').value || '').trim(),
    phone: ($('pj-phone').value || '').trim(),
    checked: $('pj-checked').checked,
  };
}

async function submit() {
  const data = payload();
  if (!state.otpOk) { msg('पहले मोबाइल OTP जाँच लें.', 'bad'); return; }
  if (!data.firm || !data.contactName || !data.post || !data.city) { msg('तारे (*) वाले खाने भरें.', 'bad'); return; }
  if (!data.lastDate) { msg('अंतिम तिथि dd/mm/yyyy में डालें.', 'bad'); return; }
  if (!data.checked) { msg('नीचे "मैंने जानकारी जाँच ली है" पर टिक करें.', 'bad'); return; }
  if (data.applyUrl && !/^https:\/\/[^ ]+$/.test(data.applyUrl)) {
    msg('लिंक https:// से शुरू होना चाहिए.', 'bad'); return;
  }
  try {
    const { db } = await getFirebase();
    await addDoc(collection(db, COLLECTION), {
      firm: data.firm,
      contactName: data.contactName,
      mobile: data.mobile,
      email: data.email,
      post: data.post,
      posts: data.posts,
      city: data.city,
      salary: data.salary,
      qualification: data.qualification,
      experience: data.experience,
      applyStart: data.applyStart,
      lastDate: data.lastDate,
      description: data.description,
      applyUrl: data.applyUrl,
      phone: data.phone,
      status: 'pending',
      otpVerified: true,
      createdAt: serverTimestamp(),
      createdAtMs: Date.now(),
    });
    msg('पोस्ट एडमिन के पास पहुँच गई — जाँच में है. मंज़ूरी मिलते ही साइट पर दिखेगी.', 'ok');
    $('pj-form').reset();
    state.otpSent = false; state.otpOk = false;
  } catch (err) {
    console.warn('pj submit failed', err);
    msg('पोस्ट नहीं भेजी जा सकी. फिर कोशिश करें.', 'bad');
  }
}

function wire() {
  $('pj-otp-send')?.addEventListener('click', sendOtp);
  $('pj-otp-verify')?.addEventListener('click', verifyOtp);
  $('pj-submit')?.addEventListener('click', (e) => { e.preventDefault(); submit(); });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', wire);
else wire();
