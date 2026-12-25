/* Homepage appointment request form powered by Firestore /bookings + Google Sign-In.
 * Replaces legacy Google Apps Script submission endpoint.
 */
import { doc, serverTimestamp, setDoc } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase, googleSignIn, watchAuthState } from './firebase/core.js';
import { formatIstDate, validateBookingInput } from './firebase/domain.js';

function mapPreferredTime(slotText) {
  const s = String(slotText || '');
  const m = s.match(/(\d{1,2}):(\d{2})/);
  if (m) return `${String(m[1]).padStart(2, '0')}:${m[2]}`;
  if (/morning|सुबह/i.test(s)) return '10:30';
  if (/evening|शाम/i.test(s)) return '17:30';
  return '10:30';
}

function init() {
  const form = document.getElementById('booking-form');
  if (!form) return;

  const nameInput = form.querySelector('input[name="entry.1730561124"]');
  const emailInput = form.querySelector('input[name="entry.1726033934"]');
  const mobileInput = form.querySelector('input[name="entry.1074528770"]');
  const svcSel = document.getElementById('booking-service');
  const purposeSel = form.querySelector('select[name="entry.778207140"]');
  const timesSel = form.querySelector('select[name="entry.1681235766"]');
  const dateInput = document.getElementById('pref-date');
  const pinInput = document.getElementById('book-pin');
  const statusEl = document.getElementById('book-status');
  const doneBox = document.getElementById('booking-done');
  const submitBtn = form.querySelector('button[type="submit"]');

  let currentUser = null;

  watchAuthState(({ user }) => {
    currentUser = user;
    if (user) {
      if (nameInput && !nameInput.value && user.displayName) nameInput.value = user.displayName.slice(0, 60);
      if (emailInput && !emailInput.value && user.email) emailInput.value = user.email;
    }
  }).catch(() => {});

  function say(text, bad = false, includeCustomerLink = false) {
    if (!statusEl) return;
    statusEl.replaceChildren();
    statusEl.setAttribute('role', bad ? 'alert' : 'status');
    statusEl.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:8px;line-height:1.6;font-weight:600;'
      + (bad ? 'background:#fff1e8;border:1px solid #8b3227;color:#562015' : 'background:#eef5ec;border:1px solid #3c6b3a;color:#24401f');
    statusEl.appendChild(document.createTextNode(text));
    if (includeCustomerLink) {
      statusEl.appendChild(document.createTextNode(' '));
      const a = document.createElement('a');
      a.href = '/customer/';
      a.textContent = 'मेरे खाते में देखें →';
      a.style.fontWeight = '700';
      statusEl.appendChild(a);
    }
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (submitBtn) submitBtn.disabled = true;

    try {
      const pin = pinInput ? String(pinInput.value).replace(/\D/g, '') : '';
      if (pinInput && pin.length !== 6) {
        say('कृपया 6 अंकों का पिनकोड लिखें।', true);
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
        name: nameInput ? nameInput.value : '',
        mobile: mobileInput ? mobileInput.value : '',
        service: serviceText,
        date: rawDate,
        time: rawTime,
        note: noteParts,
      });

      if (!check.ok) {
        say('कृपया नाम, 10 अंकों का मोबाइल नंबर, सेवा और तारीख सही भरें।', true);
        return;
      }

      if (!currentUser) {
        say('अपॉइंटमेंट सुरक्षित करने के लिए Google साइन इन खुल रहा है…', false);
        try {
          const authRes = await googleSignIn();
          currentUser = authRes.user;
        } catch {
          say('साइन इन रद्द हुआ — कृपया दोबारा कोशिश करें या सीधे /customer/ से बुक करें।', true, true);
          return;
        }
      }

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
        userId: currentUser.uid,
        createdByEmail: currentUser.email || '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      form.hidden = true;
      if (doneBox) doneBox.hidden = false;
      say(`अपॉइंटमेंट अनुरोध सहेजा गया (${check.value.date} · ${check.value.time})।`, false, true);
    } catch (err) {
      say('अपॉइंटमेंट सहेजने में दिक्कत आई। कृपया 92359 39809 पर कॉल करें या /customer/ से प्रयास करें।', true, true);
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

init();
