/* Token HOLD window (owner order 28 Dec 2026, 14:15).
 *
 * 16:00 IST se pehle jo bhi booking hoti hai, uska number system me kram
 * (order) ke hisaab se surakshit rehta hai, par customer ko token number
 * nahi dikhaya jata - usko sirf ye batate hain ki number le liya gaya hai
 * aur 4:00 baje khud ban jayega. WhatsApp slip bhi hold ke dauran nahi jati
 * (usme token number hota hai).
 *
 * Sirf yahi ek window hai; iske baad sab normal.
 */

export const HOLD_FROM_ISO = '2026-12-28T14:15:00+05:30';
export const HOLD_UNTIL_ISO = '2026-12-28T16:00:00+05:30';

/* Server ka sach: Apps Script web app har jawab me HTTP `Date` header bhejta hai.
   Wahi "abhi" ka sabse bharosemand source hai - Firestore doc ka updatedAt
   purana ho sakta hai (pichhli baar queue likhe jane ka samay). */
export const CLOCK_ENDPOINT = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';

export const HOLD_TEXT = Object.freeze({
  hi: Object.freeze({
    badge: 'आपका नंबर ले लिया गया है',
    big: '4:00 बजे',
    lead: '4:00 बजे आपका टोकन नंबर अपने आप बन जाएगा। आपका नंबर क्रम में सुरक्षित है — दुबारा फॉर्म भरने की ज़रूरत नहीं।',
  }),
  en: Object.freeze({
    badge: 'Your number is saved',
    big: '4:00 pm',
    lead: 'Your token number will be generated automatically at 4:00 pm. Your place in the queue is saved — no need to fill the form again.',
  }),
});

/** Abhi hold window chal rahi hai? */
export function holdActive(nowMs = Date.now(), untilIso = HOLD_UNTIL_ISO) {
  const until = Date.parse(String(untilIso || ''));
  if (!Number.isFinite(until)) return false;
  return Number(nowMs) < until;
}

/** Firestore Timestamp / Date / number ko ms me badlo (server ka likha hua samay). */
export function timeMs(value) {
  if (value == null) return 0;
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (typeof value.toMillis === 'function') {
    const ms = Number(value.toMillis());
    return Number.isFinite(ms) ? ms : 0;
  }
  if (typeof value.toDate === 'function') {
    const ms = Number(value.toDate().getTime());
    return Number.isFinite(ms) ? ms : 0;
  }
  if (value instanceof Date) return value.getTime();
  return 0;
}

/** Hold ka faisla server ke samay par: serverMs mile to wahi, warna device ka clock.
 *  Server ka samay thoda peeche bhi ho to hold lamba chalta hai - kabhi number
 *  jaldi nahi khulta. */
export function holdActiveServer(serverValue, nowMs = Date.now(), untilIso = HOLD_UNTIL_ISO) {
  const serverMs = timeMs(serverValue);
  return holdActive(serverMs > 0 ? serverMs : nowMs, untilIso);
}

/** Language ke hisaab se hold ka text. */
export function holdText(lang) {
  return String(lang || '').toLowerCase() === 'en' ? HOLD_TEXT.en : HOLD_TEXT.hi;
}

/** HTTP Date header ko ms me. "Mon, 28 Dec 2026 09:26:53 GMT" */
export function parseDateHeader(value) {
  const raw = String(value || '').trim();
  if (!raw) return 0;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? ms : 0;
}

/** Apps Script board jawab: {day:'2026-12-28', updated:'03:05 PM'} (IST) -> ms. */
export function parseServerClock(dayStr, updatedStr) {
  const day = String(dayStr || '').trim();
  const time = String(updatedStr || '').trim();
  const dm = day.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const tm = time.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!dm || !tm) return 0;
  let hour = Number(tm[1]) % 12;
  if (/PM/i.test(tm[3])) hour += 12;
  const ms = Date.parse(`${dm[1]}-${dm[2]}-${dm[3]}T${String(hour).padStart(2, '0')}:${tm[2]}:00+05:30`);
  return Number.isFinite(ms) ? ms : 0;
}

/** Apps Script se server ka "abhi" (ms). Fail ho to 0. */
export async function fetchServerNowMs(endpoint = CLOCK_ENDPOINT, fetchImpl = globalThis.fetch) {
  if (typeof fetchImpl !== 'function') return 0;
  try {
    const res = await fetchImpl(endpoint, {
      method: 'POST',
      body: JSON.stringify({ action: 'board' }),
      redirect: 'follow',
      credentials: 'omit',
      cache: 'no-store',
    });
    const header = res && res.headers && typeof res.headers.get === 'function' ? res.headers.get('date') : '';
    const fromHeader = parseDateHeader(header);
    if (fromHeader) return fromHeader;
    /* Apps Script Date header expose nahi karta; body me {day, updated} (IST) aata hai. */
    try {
      const data = await res.clone().json();
      const fromBody = parseServerClock(data?.day, data?.updated);
      if (fromBody) return fromBody;
    } catch (err) {}
    return 0;
  } catch (err) {
    return 0;
  }
}

/** Token hold window me bana? (createdAt se) */
export function inHoldWindow(createdValue, nowMs = Date.now()) {
  const from = Date.parse(HOLD_FROM_ISO);
  const until = Date.parse(HOLD_UNTIL_ISO);
  if (!Number.isFinite(from) || !Number.isFinite(until)) return false;
  if (!holdActive(nowMs)) return false;
  const created = timeMs(createdValue);
  return created >= from && created < until;
}

/** Token hold window (14:15-16:00) me bana? - abhi ka samay dekhe bina. */
export function createdInHoldWindow(createdValue) {
  const from = Date.parse(HOLD_FROM_ISO);
  const until = Date.parse(HOLD_UNTIL_ISO);
  if (!Number.isFinite(from) || !Number.isFinite(until)) return false;
  const created = timeMs(createdValue);
  return created >= from && created < until;
}

/** Button ka sach wala summary: jhootha success kabhi nahi. */
export function holdSendText({ sent = 0, failed = 0, skipped = 0, firstReason = '' } = {}) {
  const s = Number(sent) || 0;
  const f = Number(failed) || 0;
  const k = Number(skipped) || 0;
  if (!s && !f) {
    if (k && !firstReason) return `0 bheje — sab pehle ja chuke hain (${k} skip)`;
    const why = firstReason === 'staff_session'
      ? 'staff login/session check karein'
      : (firstReason ? `wajah: ${firstReason}` : 'bhejne layak kuch nahi mila');
    return `0 bheje — ${why}`;
  }
  const parts = [`${s} bheje`, `${f} fail`];
  if (k) parts.push(`${k} skip (pehle ja chuke)`);
  let text = parts.join(', ');
  /* Ek bhi na gaya to asli wajah saaf likho. */
  if (!s) {
    const why = firstReason === 'staff_session'
      ? 'staff login/session check karein'
      : (firstReason ? `wajah: ${firstReason}` : 'wajah pata nahi');
    text += ` — ${why}`;
  }
  return text;
}
