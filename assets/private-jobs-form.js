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
 * OTP पहले worker से जाँचा जाता है; उसके बाद ही फ़ॉर्म खुलता है.
 */

import { getFirebase } from '../firebase/core.js';
import { addDoc, collection, serverTimestamp } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const PJ_OTP_BASE = 'https://prayagi-otp.deepak-kushwaha5276.workers.dev';
const COLLECTION = 'private_jobs';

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

async function postJson(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json().catch(() => ({}));
}

async function sendOtp() {
  const mobile = mobileDigits();
  if (mobile.length !== 10) { msg('मोबाइल नंबर 10 अंकों का डालें.', 'bad'); return; }
  try {
    await postJson(`${PJ_OTP_BASE}/send`, { mobile, purpose: 'private-job' });
    state.otpSent = true;
    msg('OTP भेज दिया — WhatsApp पर देखें.', 'ok');
  } catch (err) {
    console.warn('pj otp send failed', err);
    msg('OTP नहीं भेजा जा सका. थोड़ी देर बाद कोशिश करें.', 'bad');
  }
}

async function verifyOtp() {
  const mobile = mobileDigits();
  const code = ($('pj-otp').value || '').trim();
  if (!state.otpSent) { msg('पहले OTP भेजें.', 'bad'); return; }
  if (code.length < 4) { msg('OTP पूरा डालें.', 'bad'); return; }
  try {
    await postJson(`${PJ_OTP_BASE}/verify`, { mobile, code, purpose: 'private-job' });
    state.otpOk = true;
    msg('OTP सही है — अब फ़ॉर्म भरकर भेजें.', 'ok');
  } catch (err) {
    console.warn('pj otp verify failed', err);
    state.otpOk = false;
    msg('OTP गलत है या समय बीत गया.', 'bad');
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
