/* Ek mobile number se ek din me zyada se zyada 3 token (owner order 29 Dec 2026).
 *
 * Hisaab `token_counts/{date}_{mobile}` doc me rakha jata hai:
 *   - staff panel pehle asli tokens gin ke counter likhta hai (purane token bhi gine jayein),
 *   - website aur app wahi counter padh ke +1 karte hain,
 *   - firestore.rules counter ko ek se zyada badhne aur 3 se upar jaane se rokta hai.
 * Pending se carry-forward hua token naya customer nahi hai, isliye wo is ginti me nahi aata.
 */
export const TOKEN_DAY_LIMIT = 3;

/** Counter doc ka id: 2026-12-29_9876543210. Mobile/date na ho to '' (koi counter nahi). */
export function tokenCountDocId(dateKey, mobile) {
  const d = String(dateKey || '').trim();
  const m = String(mobile || '').replace(/\D/g, '');
  if (!d || !m) return '';
  return `${d}_${m}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

/** Kitne token ho chuke, kitne bache. */
export function tokenQuotaState(count) {
  const used = Number.isFinite(Number(count)) ? Math.max(0, Math.trunc(Number(count))) : 0;
  return { used, limit: TOKEN_DAY_LIMIT, left: Math.max(0, TOKEN_DAY_LIMIT - used), full: used >= TOKEN_DAY_LIMIT };
}

/** Agla token is number ka kaunsa hai (doc id suffix ke liye). */
export function nextTokenSeq(count) {
  const used = Number.isFinite(Number(count)) ? Math.max(0, Math.trunc(Number(count))) : 0;
  return used + 1;
}
