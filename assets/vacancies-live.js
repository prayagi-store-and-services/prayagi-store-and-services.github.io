/* साइट पर भर्ती कार्ड लाता है: Firestore collection "vacancies" से.
 *
 * क्यों Firestore: साइट GitHub Pages पर static है. अगर भर्ती को HTML में लिखा
 * जाए तो हर पोस्ट के लिए commit + deploy चाहिए. Firestore से स्टाफ के पब्लिश
 * करते ही अगली बार पेज खुलने पर सूचना दिख जाती है — कुछ rebuild नहीं करना पड़ता.
 *
 * कहाँ दिखता है: जिन elements पर data-vacancies है (homepage: data-limit="5",
 * /jobs/: सब). ऊपर वाला <section> तभी खुलता है जब कम से कम एक भर्ती हो.
 */
import { getFirebase } from '../firebase/core.js';
import {
  collection,
  getDocs,
  limit,
  query,
  where,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { isLiveNow, renderVacancies } from './vacancies-render.js';

const MAX_DOCS = 80;

async function fetchPublished() {
  const { db } = await getFirebase();
  const snap = await getDocs(query(
    collection(db, 'vacancies'),
    where('status', '==', 'published'),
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
  const mounts = Array.from(document.querySelectorAll('[data-vacancies]'));
  if (!mounts.length) return;

  let items;
  try {
    items = await fetchPublished();
  } catch (err) {
    /* साइट का बाकी हिस्सा इससे नहीं रुकना चाहिए — चुपचाप static content ही रहने दो. */
    console.warn('vacancies: load failed', err && err.code ? err.code : err);
    mounts.forEach((m) => showMount(m, 0));
    return;
  }

  const today = undefined;
  for (const mount of mounts) {
    const limitAttr = Number(mount.dataset.limit || 0);
    const count = renderVacancies(mount, items.filter((it) => isLiveNow(it)), { limit: limitAttr, today });
    showMount(mount, count);
  }
}

main();
