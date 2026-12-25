/* Homepage appointment request form powered by Firestore /bookings (no login required).
 * Step A: enforces required 10-digit Indian mobile (6-9) and writes directly with userId: 'guest'.
 * Step B (when OTP_CONFIG.endpointUrl is configured): verifies customer mobile with OTP before create.
 * Sends optional one-message WhatsApp notification alongside email confirmation.
 */
import { doc, serverTimestamp, setDoc, updateDoc } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase, signInWithOtpToken } from './firebase/core.js';
import { formatIstDate, isValidMobile, validateBookingInput } from './firebase/domain.js';
import { OTP_CONFIG } from './firebase/otp-config.js';
import { enhanceOtpInput } from './firebase/otp-input.js';
import {
  attachOtpButtonGuard,
  requestOtpGuarded,
  verifyOtpGuarded,
} from './firebase/otp-guard.js';
import { WHATSAPP_CONFIG } from './firebase/whatsapp-config.js';
import {
  containsSensitiveData,
  evaluateInitialWhatsappState,
  sendBookingWhatsappNotification,
} from './firebase/whatsapp-notify.js';

function mapPreferredTime(slotText) {
  const s = String(slotText || '');
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (m) return `${String(m[1]).padStart(2, '0')}:${m[2]}`;
  if (/morning|सुबह/i.test(s)) return '10:30';
  if (/evening|शाम/i.test(s)) return '17:30';
  return '10:30';
}

function normalizePhoneForBooking(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  return digits;
}

async function dispatchBookingWhatsapp(db, bookingId, booking, consent) {
  try {
    const result = await sendBookingWhatsappNotification({
      bookingId,
      date: booking.date,
      time: booking.time,
      mobile: booking.mobile,
      consent,
      lang: document.documentElement.lang === 'en' ? 'en' : 'hi',
      config: WHATSAPP_CONFIG,
    });
    await updateDoc(doc(db, 'bookings', bookingId), {
      whatsappStatus: result.whatsappStatus,
      whatsappTime: result.whatsappTime,
      whatsappTemplate: result.whatsappTemplate,
      whatsappMessageId: result.whatsappMessageId,
      whatsappReason: result.whatsappReason,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent to customer; never logs phone number or secrets.
  }
}

function buildBookingOtpControls(form, statusEl) {
  const box = document.createElement('div');
  box.id = 'book-otp-box';
  box.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:8px;background:#f7f4ec;border:1px solid #d5cab2;';

  const lbl = document.createElement('label');
  lbl.setAttribute('for', 'book-otp-code');
  lbl.textContent = 'मोबाइल सत्यापन OTP *';
  lbl.style.fontWeight = '700';

  const row = document.createElement('div');
  row.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:6px;';

  const sendBtn = document.createElement('button');
  sendBtn.id = 'book-otp-send';
  sendBtn.type = 'button';
  sendBtn.className = 'prepare-button';
  sendBtn.style.cssText = 'margin:0;padding:7px 12px;font-size:0.9rem;';
  sendBtn.textContent = 'OTP भेजें';

  const codeIn = document.createElement('input');
  codeIn.id = 'book-otp-code';
  codeIn.type = 'text';
  codeIn.inputMode = 'numeric';
  codeIn.maxLength = 6;
  codeIn.autocomplete = 'one-time-code';
  codeIn.placeholder = '6 अंकों का OTP';
  codeIn.style.cssText = 'max-width:150px;margin:0;';

  const verifyBtn = document.createElement('button');
  verifyBtn.id = 'book-otp-verify';
  verifyBtn.type = 'button';
  verifyBtn.className = 'prepare-button';
  verifyBtn.style.cssText = 'margin:0;padding:7px 12px;font-size:0.9rem;';
  verifyBtn.textContent = 'OTP सत्यापित करें';

  const otpMsg = document.createElement('p');
  otpMsg.id = 'book-otp-status';
  otpMsg.className = 'file-caption';
  otpMsg.setAttribute('role', 'status');
  otpMsg.setAttribute('aria-live', 'polite');
  otpMsg.style.margin = '6px 0 0';

  row.append(sendBtn, codeIn, verifyBtn);
  box.append(lbl, row, otpMsg);
  if (statusEl && statusEl.parentNode === form) {
    form.insertBefore(box, statusEl);
  } else {
    form.appendChild(box);
  }
  return { box, sendBtn, codeIn, verifyBtn, otpMsg };
}

function init() {
  const form = document.getElementById('booking-form');
  if (!form) return;

  const nameInput = form.querySelector('input[name="entry.1730561124"]');
  const mobileInput = form.querySelector('input[name="entry.1074528770"]');
  const svcSel = document.getElementById('booking-service');
  const purposeSel = form.querySelector('select[name="entry.778207140"]');
  const timesSel = form.querySelector('select[name="entry.1681235766"]');
  const dateInput = document.getElementById('pref-date');
  const pinInput = document.getElementById('book-pin');
  const waConsentInput = document.getElementById('book-wa-consent');
  const statusEl = document.getElementById('book-status');
  const doneBox = document.getElementById('booking-done');
  const submitBtn = form.querySelector('button[type="submit"]');

  const otpLive = Boolean(String(OTP_CONFIG?.endpointUrl || '').trim());
  let verifiedOtpState = { phone: '', uid: '' };
  let otpGuard = null;
  const otpUi = otpLive ? buildBookingOtpControls(form, statusEl) : null;
  const otpAnim = otpUi ? enhanceOtpInput(otpUi.codeIn, { length: 6 }) : null;

  function say(text, bad = false) {
    if (!statusEl) return;
    statusEl.replaceChildren();
    statusEl.setAttribute('role', bad ? 'alert' : 'status');
    statusEl.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:8px;line-height:1.6;font-weight:600;'
      + (bad ? 'background:#fff1e8;border:1px solid #8b3227;color:#562015' : 'background:#eef5ec;border:1px solid #3c6b3a;color:#24401f');
    statusEl.appendChild(document.createTextNode(text));
  }

  async function handleSendOtp() {
    if (!otpUi) return;
    const cleanedMobile = normalizePhoneForBooking(mobileInput ? mobileInput.value : '');
    if (!isValidMobile(cleanedMobile)) {
      say('कृपया पहले 10 अंकों का सही मोबाइल नंबर (6 से 9 से शुरू) लिखें।', true);
      return;
    }
    const res = await requestOtpGuarded({
      phone: cleanedMobile,
      purpose: 'appointment',
      config: OTP_CONFIG,
    });
    if (otpGuard) otpGuard.applyResult(res);
    else otpUi.otpMsg.textContent = res.message;
    if (res.status === 'allowed') otpUi.codeIn.focus();
  }

  async function handleVerifyOtp() {
    if (!otpUi) return false;
    const cleanedMobile = normalizePhoneForBooking(mobileInput ? mobileInput.value : '');
    if (!isValidMobile(cleanedMobile)) {
      say('कृपया 10 अंकों का सही मोबाइल नंबर (6 से 9 से शुरू) लिखें।', true);
      return false;
    }
    otpUi.verifyBtn.disabled = true;
    if (otpAnim && /^[0-9]{4,6}$/.test(String(otpUi.codeIn.value || '').trim())) otpAnim.setState('checking');
    try {
      const res = await verifyOtpGuarded({
        phone: cleanedMobile,
        purpose: 'appointment',
        otp: otpUi.codeIn.value,
        config: OTP_CONFIG,
      });
      if (res.status === 'verified') {
        let uid = '';
        if (res.customToken) {
          const cred = await signInWithOtpToken(res.customToken);
          uid = cred?.user?.uid || '';
        }
        verifiedOtpState = { phone: cleanedMobile, uid };
        if (otpAnim) otpAnim.setState('success');
        otpUi.otpMsg.textContent = 'मोबाइल सत्यापित हो गया — अब Request भेजें।';
        otpUi.otpMsg.style.color = '#24401f';
        return true;
      }
      if (otpAnim) otpAnim.setState('error');
      if (res.waitSeconds > 0 && otpGuard) {
        otpGuard.applyResult(res);
      } else {
        otpUi.otpMsg.textContent = res.message;
        otpUi.otpMsg.style.color = '#8b3227';
      }
      return false;
    } catch {
      otpUi.otpMsg.textContent = 'OTP जाँचने में समस्या आई। कृपया दोबारा कोशिश करें।';
      otpUi.otpMsg.style.color = '#8b3227';
      return false;
    } finally {
      otpUi.verifyBtn.disabled = false;
    }
  }

  if (otpUi) {
    otpGuard = attachOtpButtonGuard({
      buttonEl: otpUi.sendBtn,
      statusEl: otpUi.otpMsg,
      cooldownLabelFn: (sec) => `${sec}s`,
    });
    otpUi.sendBtn.addEventListener('click', handleSendOtp);
    otpUi.verifyBtn.addEventListener('click', handleVerifyOtp);
    mobileInput?.addEventListener('input', () => {
      const cleaned = normalizePhoneForBooking(mobileInput.value);
      if (verifiedOtpState.phone && verifiedOtpState.phone !== cleaned) {
        verifiedOtpState = { phone: '', uid: '' };
        otpUi.codeIn.value = '';
        otpUi.otpMsg.textContent = '';
      }
    });
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitBtn) submitBtn.disabled = true;

    try {
      const rawName = nameInput ? nameInput.value : '';
      const rawMobile = mobileInput ? mobileInput.value : '';
      if (containsSensitiveData(rawName) || containsSensitiveData(rawMobile)) {
        say('कृपया आधार, PAN, कार्ड नंबर, पासवर्ड या OTP यहाँ न लिखें।', true);
        return;
      }

      const pin = pinInput ? String(pinInput.value).replace(/\D/g, '') : '';
      if (pinInput && pin.length !== 6) {
        say('कृपया 6 अंकों का पिनकोड लिखें।', true);
        return;
      }

      const cleanedMobile = normalizePhoneForBooking(rawMobile);
      if (!isValidMobile(cleanedMobile)) {
        say('कृपया 10 अंकों का सही मोबाइल नंबर (6 से 9 से शुरू) लिखें।', true);
        return;
      }

      const rawDate = (dateInput && dateInput.value) ? dateInput.value : formatIstDate();
      const rawTime = mapPreferredTime(timesSel ? timesSel.value : '');
      const serviceText = (svcSel && svcSel.value) ? svcSel.value : 'General CSC Inquiry';
      const noteParts = [
        purposeSel && purposeSel.value ? `उद्देश्य: ${purposeSel.value}` : '',
        pin ? `PIN: ${pin}` : '',
      ].filter(Boolean).join(' · ');

      const check = validateBookingInput({
        name: rawName,
        mobile: cleanedMobile,
        service: serviceText,
        date: rawDate,
        time: rawTime,
        note: noteParts,
      });

      if (!check.ok) {
        say('कृपया नाम, 10 अंकों का मोबाइल नंबर, सेवा और तारीख सही भरें।', true);
        return;
      }

      // Step B: when OTP endpoint is configured, require verified mobile before saving.
      if (otpLive && verifiedOtpState.phone !== check.value.mobile) {
        const typedOtp = otpUi ? String(otpUi.codeIn.value || '').trim() : '';
        if (/^[0-9]{6}$/.test(typedOtp)) {
          const ok = await handleVerifyOtp();
          if (!ok) return;
        } else {
          if (!otpGuard || otpGuard.getRemaining() === 0) {
            await handleSendOtp();
          }
          say('कृपया पहले मोबाइल नंबर OTP से सत्यापित करें।', true);
          return;
        }
      }

      const otpVerified = otpLive && verifiedOtpState.phone === check.value.mobile;
      const waConsent = Boolean(waConsentInput && waConsentInput.checked);
      const initialWa = evaluateInitialWhatsappState({
        mobile: check.value.mobile,
        consent: waConsent,
        config: WHATSAPP_CONFIG,
      });

      const { db } = await getFirebase();
      const id = `bk_${check.value.date}_${Date.now()}`;
      await setDoc(doc(db, 'bookings', id), {
        id,
        name: check.value.name,
        mobile: check.value.mobile,
        service: check.value.service,
        date: check.value.date,
        time: check.value.time,
        emergency: false,
        note: check.value.note,
        status: 'requested',
        calendarEventId: '',
        userId: otpVerified && verifiedOtpState.uid ? verifiedOtpState.uid : 'guest',
        createdByEmail: '',
        otpVerified,
        verifiedMobile: otpVerified ? check.value.mobile : '',
        whatsappStatus: initialWa.record.whatsappStatus,
        whatsappTime: initialWa.record.whatsappTime,
        whatsappTemplate: initialWa.record.whatsappTemplate,
        whatsappMessageId: initialWa.record.whatsappMessageId,
        whatsappReason: initialWa.record.whatsappReason,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      form.hidden = true;
      if (doneBox) doneBox.hidden = false;
      say(
        `अपॉइंटमेंट अनुरोध सहेजा गया (${check.value.date} · ${check.value.time})। पुष्टि ईमेल पर मिलेगी${waConsent ? ' (और सहमति अनुसार WhatsApp सूचना भेजने का प्रयास होगा)' : ''}।`,
        false
      );

      if (initialWa.shouldSend) {
        dispatchBookingWhatsapp(db, id, check.value, waConsent);
      }
    } catch {
      say('अपॉइंटमेंट सहेजने में दिक्कत आई। कृपया 92359 39809 पर कॉल करें।', true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

init();
