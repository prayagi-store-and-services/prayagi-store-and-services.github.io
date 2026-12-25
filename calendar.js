/* Live homepage availability calendar powered by Firestore /closures (public read).
 * Replaces legacy Google Apps Script endpoint with zero polling.
 */
import { collection, getDocs } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase } from './firebase/core.js';
import { formatIstDate, nextOpenDays } from './firebase/domain.js';

const WD = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];
const MONTHS = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const WEEKDAYS = ['रविवार', 'सोमवार', 'मंगलवार', 'बुधवार', 'गुरुवार', 'शुक्रवार', 'शनिवार'];

function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}

function addDays(iso, n) {
  return new Date(Date.parse(iso + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
}

function prettyDate(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  return `${Number(iso.slice(8))} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()} (${WEEKDAYS[d.getUTCDay()]})`;
}

async function init() {
  const box = document.getElementById('availability-days');
  const note = document.getElementById('availability-note');
  const availSection = document.getElementById('availability');
  const form = document.getElementById('booking-form');

  let closures = [];
  try {
    const { db } = await getFirebase();
    const snap = await getDocs(collection(db, 'closures'));
    closures = snap.docs.map((d) => d.data()).filter((c) => c && c.date);
  } catch {
    closures = [];
  }

  const closedSet = new Set(closures.map((c) => c.date));
  const today = formatIstDate();
  const isClosedToday = closedSet.has(today) || new Date(Date.parse(today + 'T00:00:00Z')).getUTCDay() === 0;

  if (closedSet.has(today) && form) {
    const reason = closures.find((c) => c.date === today)?.reason || 'आज दुकान बंद है।';
    const notice = document.createElement('p');
    notice.id = 'temporary-booking-closure';
    notice.setAttribute('role', 'status');
    notice.textContent = `${reason} — कल से booking सामान्य रहेगी।`;
    notice.style.cssText = 'padding:14px 16px;border:2px solid #8b3227;border-radius:10px;background:#fff1e8;color:#562015;font-weight:700;line-height:1.6';
    form.parentNode.insertBefore(notice, form);
    const pd = document.getElementById('pref-date');
    if (pd) pd.min = addDays(today, 1);
  }

  const nextOpen = nextOpenDays(closures, 1);
  const nextEl = document.getElementById('next-available');
  if (nextEl && nextOpen.length) nextEl.textContent = prettyDate(nextOpen[0].ds);

  const statusPill = document.getElementById('booking-status');
  const statusEl = document.getElementById('booking-status-text');
  if (statusEl) {
    if (isClosedToday) {
      statusEl.textContent = 'आज बंद है';
      if (statusPill) statusPill.classList.add('is-closed');
    } else {
      statusEl.textContent = 'बुकिंग खुली है';
      if (statusPill) statusPill.classList.add('is-open');
    }
  }

  if (box) {
    box.replaceChildren();
    for (let i = 0; i < 7; i++) {
      const iso = addDays(today, i);
      const wd = new Date(iso + 'T00:00:00Z').getUTCDay();
      const closed = wd === 0 || closedSet.has(iso);
      const card = el('div', 'avail-day' + (closed ? ' is-closed' : ''));
      card.appendChild(el('strong', null, `${iso.slice(8)}/${iso.slice(5, 7)} ${WD[wd]}`));
      const reason = closedSet.has(iso) ? closures.find((c) => c.date === iso)?.reason : '';
      card.appendChild(el('span', null, closed ? (reason || 'बंद / Closed') : 'खुला / Open'));
      box.appendChild(card);
    }
    if (note) {
      note.textContent = 'यह उपलब्धता लाइव Firestore से दिखती है। अंतिम समय की पुष्टि ग्राहक खाते या स्टाफ से होगी।';
    }
    if (availSection) availSection.hidden = false;
  }
}

init();
