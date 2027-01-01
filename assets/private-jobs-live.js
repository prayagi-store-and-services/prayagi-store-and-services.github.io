/* निजी नौकरी — साइट पर approved पोस्ट लाता है (Firestore collection "private_jobs").
 * सरकारी vacancies वाले loader जैसा ही; फ़र्क़: यहाँ सिर्फ़ status == 'approved' पढ़ा जाता है
 * और अंतिम तिथि बीत चुकी पोस्ट कार्ड पर नहीं आती.
 */
import { getFirebase } from '../firebase/core.js';
import { collection, getDocs, limit, query, where } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { pjIsLive, renderPrivateCards, PJ_SAFETY } from './private-jobs-render.js';

const MAX_DOCS = 80;

async function fetchApproved() {
  const { db } = await getFirebase();
  const snap = await getDocs(query(
    collection(db, 'private_jobs'),
    where('status', '==', 'approved'),
    limit(MAX_DOCS),
  ));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

function showMount(mount, count) {
  const section = mount.closest('section[id]');
  if (section) section.hidden = count === 0;
  mount.hidden = count === 0;
}

async function main() {
  const mounts = Array.from(document.querySelectorAll('[data-private-jobs]'));
  if (!mounts.length) return;

  let items;
  try {
    items = await fetchApproved();
  } catch (err) {
    console.warn('private jobs: load failed', err && err.code ? err.code : err);
    mounts.forEach((m) => showMount(m, 0));
    return;
  }

  const safe = items.filter((it) => pjIsLive(it));
  for (const mount of mounts) {
    if (safe.length) {
      const note = document.querySelector('[data-pj-safety]');
      if (note && !note.textContent.trim()) note.textContent = PJ_SAFETY;
    }
    const count = renderPrivateCards(mount, items, {
      limit: Number(mount.dataset.limit || 0),
      emptyText: mount.dataset.empty || '',
    });
    showMount(mount, count);
  }
}

/* मालिक को मंज़ूरी पैनल भी दिखे — अलग पेज नहीं, इसी पेज पर (नीचे फ़ॉर्म से ऊपर). */
async function maybeAdmin() {
  if (!document.getElementById('main')) return;
  try {
    const mod = await import('./private-jobs-admin.js');
    await mod.mountAdmin();
  } catch (err) {
    console.warn('private jobs admin: load failed', err);
  }
}

main();
maybeAdmin();
