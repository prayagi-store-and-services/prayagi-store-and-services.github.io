/* ==========================================================================
   Prayagi Store & Services — dukaan ka live status (Firestore)
   Ek chhota doc: shop_status/current
     { open: bool, sessionStart: number(ms), updatedBy: "92XXXXXX09",
       updatedAt: Timestamp }

   Padhna sabke liye khula (sirf yahi doc), likhna sirf staff ke liye —
   staff OTP ke baad mila Firebase custom token, jisme claim hota hai
   otpVerified + verifiedMobile. Rules wahi claim check karte hain.
   ========================================================================== */
import {
  doc,
  getDoc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase } from './core.js';

export const SHOP_STATUS_COLLECTION = 'shop_status';
export const SHOP_STATUS_DOC = 'current';

/* Owner-confirmed staff numbers (26 Dec 2026). Naya staff = yahan number add. */
export const STAFF_MOBILES = Object.freeze([
  { phone: '9235939809', label: 'Prayag Jan Seva Kendra' },
  { phone: '9336557781', label: 'Prayagi Deepak' },
]);

/* Raat 9 baje tak koi close na kare to status khud band (dukaan 8 baje band
   hoti hai; nikalte waqt scan bhool jayein to 9 baje tak "khuli" dikhti hai).
   Override sirf auto-close ka hai, koi manual override nahi. */
export const AUTO_CLOSE_MINUTES_IST = 21 * 60;

/* 12 ghante se purana doc bharosemand nahi — site purane fixed-hours par gir jati hai. */
export const STALE_AFTER_MS = 12 * 3600 * 1000;

export function normalizeMobile(value) {
  return String(value || '').replace(/\D/g, '').slice(-10);
}

export function maskMobile(value) {
  const p = normalizeMobile(value);
  return p ? `${p.slice(0, 2)}XXXXXX${p.slice(-2)}` : '';
}

export function isStaffMobile(value) {
  const p = normalizeMobile(value);
  return STAFF_MOBILES.some((s) => s.phone === p);
}

export function staffLabel(value) {
  const p = normalizeMobile(value);
  const hit = STAFF_MOBILES.find((s) => s.phone === p);
  return hit ? hit.label : '';
}

/* Asia/Kolkata me abhi kitne minute hue hain (device timezone se independent). */
export function istMinutes(date = new Date()) {
  const ist = new Date(date.getTime() + 330 * 60000);
  return ist.getUTCHours() * 60 + ist.getUTCMinutes();
}

function toMillis(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return value;
  if (typeof value.toMillis === 'function') return value.toMillis();
  const t = new Date(value).getTime();
  return Number.isFinite(t) ? t : 0;
}

/**
 * Doc ko "abhi ka sach" me badlo.
 * state: 'open' | 'closed' | 'stale' | 'missing'
 * autoClosed: true jab doc khula kehta hai par 8 baje nikal gaye.
 */
export function normalizeShopStatus(data, now = new Date()) {
  if (!data || typeof data !== 'object') {
    return { state: 'missing', autoClosed: false, sessionStart: 0, updatedAt: 0, updatedBy: '' };
  }
  const sessionStart = toMillis(data.sessionStart);
  const updatedAt = toMillis(data.updatedAt);
  const updatedBy = String(data.updatedBy || '');
  const age = updatedAt ? now.getTime() - updatedAt : Infinity;

  if (!updatedAt || age > STALE_AFTER_MS) {
    return { state: 'stale', autoClosed: false, sessionStart, updatedAt, updatedBy };
  }
  if (!data.open) {
    return { state: 'closed', autoClosed: false, sessionStart, updatedAt, updatedBy };
  }

  /* Khula hai — par 9 baje ke baad auto band. Session aaj 9 baje se pehle
     shuru hua ho aur ab 8 baj chuke hon, to band maano. */
  const nowMin = istMinutes(now);
  const startIst = sessionStart ? new Date(sessionStart + 330 * 60000) : null;
  const startDayKey = startIst
    ? `${startIst.getUTCFullYear()}-${startIst.getUTCMonth()}-${startIst.getUTCDate()}`
    : '';
  const nowIst = new Date(now.getTime() + 330 * 60000);
  const nowDayKey = `${nowIst.getUTCFullYear()}-${nowIst.getUTCMonth()}-${nowIst.getUTCDate()}`;
  const startedEarlierToday = startDayKey === nowDayKey;
  const overdue = startedEarlierToday && nowMin >= AUTO_CLOSE_MINUTES_IST;

  if (overdue) {
    return { state: 'closed', autoClosed: true, sessionStart, updatedAt, updatedBy };
  }
  return { state: 'open', autoClosed: false, sessionStart, updatedAt, updatedBy };
}

export async function readShopStatus() {
  const { db } = await getFirebase();
  const snap = await getDoc(doc(db, SHOP_STATUS_COLLECTION, SHOP_STATUS_DOC));
  return normalizeShopStatus(snap.exists() ? snap.data() : null);
}

export function watchShopStatus(onChange) {
  let stop = () => {};
  getFirebase()
    .then(({ db }) => {
      stop = onSnapshot(
        doc(db, SHOP_STATUS_COLLECTION, SHOP_STATUS_DOC),
        (snap) => onChange(normalizeShopStatus(snap.exists() ? snap.data() : null)),
        () => onChange(normalizeShopStatus(null))
      );
    })
    .catch(() => onChange(normalizeShopStatus(null)));
  return () => stop();
}

/**
 * Staff ka ek tap. `open: true` naya session shuru karta hai, `false` band karta hai.
 * Likhne wale ka number Firebase auth ke verifiedMobile claim se aata hai —
 * form se nahi, isliye koi doosre ka naam nahi likh sakta.
 */
export async function writeShopStatus(open) {
  const { auth, db } = await getFirebase();
  const user = auth.currentUser;
  if (!user) throw new Error('Staff sign-in required');
  const token = await user.getIdTokenResult(true);
  const mobile = normalizeMobile(token?.claims?.verifiedMobile);
  if (!token?.claims?.otpVerified || !isStaffMobile(mobile)) {
    throw new Error('Staff OTP claim missing');
  }
  const nowMs = Date.now();
  const payload = {
    open: Boolean(open),
    sessionStart: open ? nowMs : nowMs,
    updatedBy: maskMobile(mobile),
    updatedAt: serverTimestamp(),
  };
  await setDoc(doc(db, SHOP_STATUS_COLLECTION, SHOP_STATUS_DOC), payload, { merge: true });
  return normalizeShopStatus({ ...payload, updatedAt: nowMs });
}
