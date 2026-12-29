/* 3-token counter ka chhota helper (owner order 29 Dec 2026).
 *
 * Sabak (29 Dec 2026): pehle counter token ke transaction ke andar likha ja raha tha.
 * firestore.rules deploy hone se pehle wahan write permission-denied hoti hai, aur
 * transaction ke saath token bhi fail ho jata tha - yaani mobile number wala koi
 * naya token hi nahi banta. Isliye ab:
 *   - token pehle banta hai (jaisa pehle banta tha),
 *   - counter baad me, best-effort badhta hai - fail ho to sirf warning, token safe,
 *   - padhte waqt bhi fail ho jaye to "pata nahi" (null) - limit check skip, token nahi rukta.
 * Rules deploy hone par counter apne aap kaam karna shuru kar deta hai, code dobara
 * deploy karne ki zaroorat nahi.
 */
import {
  doc,
  getDoc,
  runTransaction,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { TOKEN_DAY_LIMIT, tokenCountDocId } from './token-quota.js';

function cleanMobile(mobile) {
  return String(mobile || '').replace(/\D/g, '');
}

/** Aaj is number se kitne token ho chuke. Rules na ho to null ("pata nahi"). */
export async function readTokenCount(db, dateKey, mobile) {
  const id = tokenCountDocId(dateKey, mobile);
  if (!id) return 0;
  try {
    const snap = await getDoc(doc(db, 'token_counts', id));
    return snap.exists() ? Number(snap.data().count) || 0 : 0;
  } catch (err) {
    console.warn('token count read failed', err?.code || '');
    return null;
  }
}

/** Token ban jaane ke baad counter +1. Fail ho to token par koi asar nahi. */
export async function bumpTokenCount(db, dateKey, mobile) {
  const id = tokenCountDocId(dateKey, mobile);
  const cleaned = cleanMobile(mobile);
  if (!id || !cleaned) return false;
  try {
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'token_counts', id);
      const snap = await tx.get(ref);
      const cur = snap.exists() ? Number(snap.data().count) || 0 : 0;
      if (cur >= TOKEN_DAY_LIMIT) return;
      tx.set(ref, { date: dateKey, mobile: cleaned, count: cur + 1, updatedAt: serverTimestamp() });
    });
    return true;
  } catch (err) {
    console.warn('token count write failed', err?.code || '');
    return false;
  }
}
