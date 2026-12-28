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

export const HOLD_UNTIL_ISO = '2026-12-28T16:00:00+05:30';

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

/** Language ke hisaab se hold ka text. */
export function holdText(lang) {
  return String(lang || '').toLowerCase() === 'en' ? HOLD_TEXT.en : HOLD_TEXT.hi;
}
