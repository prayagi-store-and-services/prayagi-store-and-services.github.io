/* ==========================================================================
   Login audit log — app, admin, staff
   Har login par Firestore me ek permanent record: kisne, kab (DD MM YYYY
   HH:MM:SS:ms), kis zone se, kis page par. Record ek hi baar banta hai:
   stamp login ke waqt banta hai aur wahi doc me bake ho jata hai (dobara
   login = naya stamp). Admin hi padh sakta hai; koi badal ya mita nahi sakta.
   ========================================================================== */
import { addDoc, collection, getDocs, limit, orderBy, query } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';

const COLLECTION = 'login_log';

export function zoneLabel() {
  try {
    let tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || '';
    const ALIAS = { 'Asia/Calcutta': 'Asia/Kolkata', 'Asia/Katmandu': 'Asia/Kathmandu', 'Asia/Rangoon': 'Asia/Yangon' };
    if (tz && ALIAS[tz]) tz = ALIAS[tz];
    if (tz) return tz;
    const off = -new Date().getTimezoneOffset();
    const sign = off < 0 ? '-' : '+';
    const a = Math.abs(off);
    const h = Math.floor(a / 60), m = a % 60;
    return 'UTC' + sign + String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
  } catch (e) {
    return 'UTC';
  }
}

/* DD MM YYYY HH:MM:SS:ms — wahi format jo site ke clock aur print par hai */
export function stampText(d) {
  const t = d || new Date();
  const p = (n) => (n < 10 ? '0' : '') + n;
  const ms = t.getMilliseconds();
  return p(t.getDate()) + ' ' + p(t.getMonth() + 1) + ' ' + t.getFullYear() + ' ' +
    p(t.getHours()) + ':' + p(t.getMinutes()) + ':' + p(t.getSeconds()) + ':' +
    (ms < 100 ? (ms < 10 ? '00' : '0') : '') + ms;
}

/* Ek browser session me ek hi login record — page refresh naya login nahi hai */
export async function recordLogin(db, user, role, page) {
  if (!db || !user || !user.uid) return null;
  const key = 'ps-login-logged-' + user.uid;
  try {
    if (sessionStorage.getItem(key)) return null;
  } catch (e) { /* private mode */ }

  const now = new Date();
  const doc = {
    uid: user.uid,
    email: (user.email || '').toLowerCase(),
    name: user.displayName || '',
    role: role || 'unknown',
    page: page || '',
    zone: zoneLabel(),
    stamp: stampText(now),           /* baked — kabhi dobara nahi banta */
    at: now.toISOString(),
    ua: (navigator.userAgent || '').slice(0, 180)
  };
  try {
    await addDoc(collection(db, COLLECTION), doc);
    try { sessionStorage.setItem(key, doc.stamp); } catch (e) {}
    return doc;
  } catch (e) {
    /* Login rokna nahi hai — record fail ho to chup-chaap chhod do */
    return null;
  }
}

export async function fetchLogins(db, max) {
  const q = query(collection(db, COLLECTION), orderBy('at', 'desc'), limit(max || 50));
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data());
}
