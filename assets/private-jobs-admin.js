/* निजी नौकरी — एडमिन का मंज़ूरी पैनल.
 *
 * कहाँ दिखता है: /private-jobs/ पेज पर (सिर्फ़ मालिक को). अलग admin tab जोड़ने के बजाय
 * पेज ही अपने आप एक सेक्शन जोड़ देता है, ताकि एक ही जगह से मंज़ूरी मिल सके.
 *
 * नियम: सिर्फ़ owner approve/reject/delete कर सकता है (rules भी यही कहते हैं).
 * Approve होते ही status 'approved' → साइट पर कार्ड दिखने लगता है.
 */
import { getFirebase, watchAuthState } from '../firebase/core.js';
import { collection, deleteDoc, doc, getDocs, limit, query, updateDoc } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { formatDay, safeUrl, domainTrust } from './vacancies-render.js';

const COLLECTION = 'private_jobs';
const HOST_ID = 'pj-admin-panel';

const STATUS_CHIP = { pending: 'जाँच में', approved: 'लाइव', rejected: 'अस्वीकार' };

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function host() {
  let box = document.getElementById(HOST_ID);
  if (box) return box;
  const main = document.getElementById('main');
  if (!main) return null;
  box = el('section', 'vac-live-wrap');
  box.id = HOST_ID;
  box.hidden = true;
  const anchor = document.getElementById('private-job-form');
  if (anchor && anchor.parentNode) anchor.parentNode.insertBefore(box, anchor);
  else main.append(box);
  return box;
}

function setMsg(text, bad) {
  const m = document.getElementById('pj-admin-msg');
  if (!m) return;
  m.textContent = text || '';
  m.className = `pj-msg${bad ? ' is-bad' : ' is-ok'}`;
}

async function loadList(box) {
  const { db } = await getFirebase();
  const snap = await getDocs(query(collection(db, COLLECTION), limit(200)));
  const items = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));

  const list = el('div', 'pj-admin');
  const table = el('table', 'vac-table');
  const thead = el('thead');
  const hr = el('tr');
  for (const h of ['पद / फर्म', 'संपर्क', 'अंतिम तिथि', 'स्थिति', 'क्या करें']) hr.append(el('th', '', h));
  thead.append(hr);
  table.append(thead);

  const body = el('tbody');
  for (const p of items) {
    const tr = el('tr');
    const c1 = el('td');
    c1.append(el('b', '', p.post || '—'), el('div', 'pj-who', [p.firm, p.city].filter(Boolean).join(' · ')));
    const c2 = el('td');
    c2.append(document.createTextNode(p.contactName || '—'));
    c2.append(el('div', 'pj-who', `${p.mobile || '—'}${p.otpOk ? ' · OTP ✔' : ''}`));
    const c3 = el('td', '', formatDay(p.lastDate) || '—');
    const c4 = el('td');
    c4.append(el('span', `pj-st ${p.status === 'approved' ? 'ok' : p.status === 'rejected' ? 'no' : 'wait'}`,
      STATUS_CHIP[p.status] || p.status || '—'));
    const c5 = el('td');
    const bar = el('div', 'vac-act');

    if (p.status !== 'approved') {
      const ok = el('button', 'pj-mini ok', 'स्वीकार');
      ok.type = 'button';
      ok.addEventListener('click', () => setStatus(p, 'approved'));
      bar.append(ok);
    }
    if (p.status !== 'rejected') {
      const no = el('button', 'pj-mini no', 'अस्वीकार');
      no.type = 'button';
      no.addEventListener('click', () => setStatus(p, 'rejected'));
      bar.append(no);
    }
    const del = el('button', 'pj-mini', 'हटाएँ');
    del.type = 'button';
    del.addEventListener('click', () => remove(p));
    bar.append(del);
    if (p.applyUrl && domainTrust(p.applyUrl) === 'risky') {
      bar.append(el('div', 'pj-who', '⚠ लिंक clone जैसा'));
    }
    c5.append(bar);

    tr.append(c1, c2, c3, c4, c5);
    body.append(tr);
  }
  if (!items.length) {
    const tr = el('tr');
    const td = el('td', '', 'अभी कोई निजी पोस्ट नहीं आई.');
    td.colSpan = 5;
    tr.append(td);
    body.append(tr);
  }
  table.append(body);
  list.append(table);
  box.replaceChildren(
    el('h2', 'vac-head', 'निजी नौकरी — मंज़ूरी'),
    el('p', 'vac-sub', 'स्वीकार करते ही पोस्ट साइट पर लाइव हो जाती है. अस्वीकार करने पर साइट पर नहीं आती.'),
    list,
    el('p', 'pj-msg', ''),
  );
  const m = box.querySelector('.pj-msg');
  if (m) m.id = 'pj-admin-msg';
  box.hidden = false;
}

async function setStatus(post, status) {
  try {
    const { db } = await getFirebase();
    await updateDoc(doc(db, COLLECTION, post.id), {
      status,
      updatedAt: Date.now(),
      approvedBy: status === 'approved' ? 'owner' : '',
    });
    setMsg(status === 'approved' ? 'स्वीकार — पोस्ट लाइव है.' : 'अस्वीकार कर दिया.');
    const box = document.getElementById(HOST_ID);
    if (box) await loadList(box);
  } catch (err) {
    console.warn('pj status failed', err);
    setMsg('स्थिति नहीं बदली. फिर कोशिश करें.', true);
  }
}

async function remove(post) {
  if (!window.confirm(`"${post.post || 'पोस्ट'}" हटाना है?`)) return;
  try {
    const { db } = await getFirebase();
    await deleteDoc(doc(db, COLLECTION, post.id));
    setMsg('पोस्ट हटा दी.');
    const box = document.getElementById(HOST_ID);
    if (box) await loadList(box);
  } catch (err) {
    console.warn('pj delete failed', err);
    setMsg('हटाई नहीं गई. फिर कोशिश करें.', true);
  }
}

export async function mountAdmin() {
  try {
    await watchAuthState(async ({ user, role }) => {
      const box = host();
      if (!box) return;
      if (!user || role !== 'owner') { box.hidden = true; return; }
      try {
        await loadList(box);
      } catch (err) {
        console.warn('pj admin list failed', err);
        box.hidden = true;
      }
    });
  } catch (err) {
    console.warn('pj admin mount failed', err);
  }
}
