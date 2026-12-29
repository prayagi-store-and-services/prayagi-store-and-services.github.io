/* Mobile PWA shell (/app/) powered by Firebase Firestore + Auth.
 * Reuses existing .appbar, .view, and .tabbar layout with zero Apps Script calls.
 */
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  where,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase, googleSignIn, logout, watchAuthState } from '../firebase/core.js';
import { recordLogin } from '../firebase/login-log.js';
import {
  buildWhatsAppSlipUrl,
  DEFAULT_SERVICES,
  DEFAULT_SITE_CONTENT,
  formatIstDate,
  isSafeUrl,
  dayOverrideState,
  fetchDayOverride,
  isShopOpenNow,
  liveAnnouncements,
  makeGuestTokenDocId,
  nextOpenDays,
  validateTokenInput,
} from '../firebase/domain.js';
import { createGoogleSignInButton, el, getLang, mountLangToggle } from '../firebase/ui.js';
import { TOKEN_DAY_LIMIT, tokenCountDocId } from '../firebase/token-quota.js';

const COPY = {
  hi: {
    brand: 'प्रयागी स्टोर एंड सर्विसेज',
    sub: 'CSC जन सेवा केंद्र · नैनी, प्रयागराज',
    tabHome: 'होम',
    tabToken: 'टोकन',
    tabUpdates: 'अपडेट',
    tabAccount: 'खाता',
    openNow: 'खुला है',
    closedNow: 'अभी बंद',
    closedToday: 'आज बंद',
    nextToken: 'अगला टोकन',
    nowCalling: 'अभी चल रहा',
    waiting: 'प्रतीक्षा में',
    quickLinks: 'तुरंत खोलें',
    goToken: 'टोकन लें',
    goTools: 'फ्री CSC टूल्स',
    goCustomer: 'Drive और Calendar',
    goStaff: 'स्टाफ डैशबोर्ड',
    goSite: 'मुख्य वेबसाइट',
    tokenTitle: 'लाइव टोकन लें',
    signInBtn: 'Google से साइन इन करें',
    signInPrompt: 'टोकन लेने और अपना इतिहास देखने के लिए Google से साइन इन करें।',
    lblDay: 'दिन चुनें',
    lblService: 'सेवा चुनें',
    lblName: 'पूरा नाम',
    lblMobile: 'मोबाइल (10 अंक)',
    lblNote: 'नोट (वैकल्पिक)',
    btnIssue: 'टोकन बनाएँ',
    btnPrint: 'प्रिंट / PDF',
    btnWhatsApp: 'WhatsApp पर शेयर',
    resPayNote: 'शुल्क केवल काउंटर पर जमा करें — ऑनलाइन कुछ नहीं।',
    updatesTitle: 'लाइव सूचनाएँ',
    closuresTitle: 'आगामी बंद दिन',
    noUpdates: 'अभी कोई नई सूचना नहीं है।',
    noClosures: 'आगामी कोई बंद दिन दर्ज नहीं है।',
    accountTitle: 'मेरा खाता',
    myTokens: 'मेरे टोकन',
    myBookings: 'मेरे अपॉइंटमेंट',
    noTokens: 'अभी कोई टोकन नहीं है।',
    noBookings: 'अभी कोई अपॉइंटमेंट नहीं है।',
    logout: 'लॉग आउट',
    errFields: 'कृपया नाम, 10 अंकों का मोबाइल और सेवा सही भरें।',
    errTokenLimit: 'इस मोबाइल नंबर से आज 3 टोकन हो चुके हैं। चौथा टोकन नहीं बन सकता — काउंटर पर आएँ।',
  },
  en: {
    brand: 'Prayagi Store & Services',
    sub: 'CSC Jan Seva Kendra · Naini, Prayagraj',
    tabHome: 'Home',
    tabToken: 'Token',
    tabUpdates: 'Updates',
    tabAccount: 'Account',
    openNow: 'Open',
    closedNow: 'Closed',
    closedToday: 'Closed Today',
    nextToken: 'Next Token',
    nowCalling: 'Now Calling',
    waiting: 'Waiting',
    quickLinks: 'Quick Links',
    goToken: 'Get Token',
    goTools: 'Free CSC Tools',
    goCustomer: 'Drive & Calendar',
    goStaff: 'Staff Dashboard',
    goSite: 'Main Website',
    tokenTitle: 'Get Live Token',
    signInBtn: 'Sign in with Google',
    signInPrompt: 'Sign in with Google to issue a token and view your personal history.',
    lblDay: 'Select day',
    lblService: 'Select service',
    lblName: 'Full name',
    lblMobile: 'Mobile (10 digits)',
    lblNote: 'Note (optional)',
    btnIssue: 'Create Token',
    btnPrint: 'Print / PDF',
    btnWhatsApp: 'Share on WhatsApp',
    resPayNote: 'Pay at the counter only — nothing online.',
    updatesTitle: 'Live Announcements',
    closuresTitle: 'Upcoming Closed Days',
    noUpdates: 'No active announcements right now.',
    noClosures: 'No upcoming closed days listed.',
    accountTitle: 'My Account',
    myTokens: 'My Tokens',
    myBookings: 'My Appointments',
    noTokens: 'No tokens yet.',
    noBookings: 'No appointments yet.',
    logout: 'Sign out',
    errFields: 'Please enter name, valid 10-digit mobile, and service.',
    errTokenLimit: 'This mobile number already has 3 tokens today. A fourth token cannot be issued — please come to the counter.',
  },
};

const $ = (id) => document.getElementById(id);
let activeTab = 'home';
let currentUser = null;
let siteContent = DEFAULT_SITE_CONTENT;
let dayOverride = null;

/* Owner ka manual override (link-config.json) sabse pehle. */
function shopClosedToday() {
  return closures.some((c) => c.date === formatIstDate())
    || dayOverrideState(dayOverride, formatIstDate()) === 'closed';
}
function shopOpenNow() {
  return isShopOpenNow(siteContent, new Date(), dayOverride).open && !shopClosedToday();
}
let closures = [];
let todayQueue = { date: formatIstDate(), nextNumber: 1, lastCalled: 0, waitingCount: 0 };
let lastIssuedToken = null;
let queueUnsub = null;

function tr(k) {
  return COPY[getLang()][k] || COPY.hi[k] || k;
}

function updateChrome() {
  const brand = $('app-brand');
  const sub = $('app-sub');
  if (brand) brand.textContent = tr('brand');
  if (sub) sub.textContent = tr('sub');

  document.querySelectorAll('#tabs button').forEach((btn) => {
    const t = btn.dataset.tab;
    btn.classList.toggle('is-active', t === activeTab);
    const lbl = btn.querySelector('[data-lbl]');
    if (lbl) lbl.textContent = tr('tab' + t.charAt(0).toUpperCase() + t.slice(1));
  });

  const stateEl = $('shop-state');
  if (stateEl) {
    const open = isShopOpenNow(siteContent, new Date(), dayOverride).open;
    const closedToday = shopClosedToday();
    const isOpenNow = open && !closedToday;
    stateEl.textContent = closedToday ? tr('closedToday') : open ? tr('openNow') : tr('closedNow');
    stateEl.classList.toggle('is-closed', !isOpenNow);
    stateEl.hidden = false;
  }
}

function makeStatsStrip() {
  const grid = el('div', undefined, 'p-stats');
  grid.style.marginTop = '8px';
  const items = [
    [tr('nextToken'), `#${todayQueue.nextNumber ?? 1}`, ''],
    [tr('nowCalling'), (todayQueue.lastCalled ?? 0) > 0 ? `#${todayQueue.lastCalled}` : '—', 'is-teal'],
    [tr('waiting'), String(todayQueue.waitingCount ?? 0), ''],
    [shopOpenNow() ? tr('openNow') : tr('closedNow'), shopClosedToday() ? '✕' : (shopOpenNow() ? '●' : '○'), shopOpenNow() ? 'is-teal' : 'is-red'],
  ];
  for (const [label, value, cls] of items) {
    const box = el('div', undefined, 'p-stat');
    box.append(el('span', label, 'p-stat-label'), el('span', value, 'p-stat-value ' + cls));
    grid.appendChild(box);
  }
  return grid;
}

function renderHome(view) {
  view.appendChild(makeStatsStrip());

  const activeNotes = liveAnnouncements(siteContent.announcements || []);
  if (activeNotes.length) {
    const card = el('section', undefined, 'p-card');
    card.appendChild(el('h2', tr('updatesTitle')));
    for (const a of activeNotes.slice(0, 3)) {
      const p = el('p');
      p.appendChild(el('strong', a.label ? a.label + ': ' : ''));
      p.appendChild(document.createTextNode(a.text + ' '));
      if (a.link && isSafeUrl(a.link)) {
        const lnk = el('a', a.link_text || '→');
        lnk.href = a.link;
        p.appendChild(lnk);
      }
      card.appendChild(p);
    }
    view.appendChild(card);
  }

  const linksCard = el('section', undefined, 'p-card');
  linksCard.appendChild(el('h2', tr('quickLinks')));
  const row = el('div', undefined, 'p-row');
  row.style.marginTop = '10px';

  const tokBtn = el('button', tr('goToken'), 'p-btn p-btn-teal p-btn-sm');
  tokBtn.type = 'button';
  tokBtn.onclick = () => switchTab('token');
  row.appendChild(tokBtn);

  for (const [label, href] of [
    [tr('goTools'), '/tools/'],
    [tr('goCustomer'), '/customer/'],
    [tr('goStaff'), '/staff/'],
    [tr('goSite'), '/'],
  ]) {
    const a = el('a', label, 'p-btn p-btn-ghost p-btn-sm');
    a.href = href;
    row.appendChild(a);
  }
  linksCard.appendChild(row);
  view.appendChild(linksCard);
}

function renderToken(view) {
  view.appendChild(makeStatsStrip());

  if (!currentUser) {
    const card = el('section', undefined, 'p-card p-auth-card');
    card.append(el('h2', tr('tokenTitle')), el('p', tr('signInPrompt'), 'p-hint'));
    card.appendChild(createGoogleSignInButton(tr('signInBtn'), () => googleSignIn().catch(() => {})));
    view.appendChild(card);
    return;
  }

  if (lastIssuedToken) {
    const slip = el('section', undefined, 'p-card p-token-slip');
    slip.append(
      el('div', `#${lastIssuedToken.tokenNumber}`, 'p-token-num'),
      el('p', lastIssuedToken.serviceName, 'p-item-title'),
      el('p', `${lastIssuedToken.date} · ${lastIssuedToken.name} · ${lastIssuedToken.amount || ''}`, 'p-item-meta'),
      el('p', tr('resPayNote'), 'p-hint')
    );
    const acts = el('div', undefined, 'p-row p-no-print');
    acts.style.justifyContent = 'center';
    acts.style.marginTop = '12px';
    const wa = el('a', tr('btnWhatsApp'), 'p-btn p-btn-teal p-btn-sm');
    wa.href = buildWhatsAppSlipUrl(lastIssuedToken, getLang());
    wa.target = '_blank';
    wa.rel = 'noopener noreferrer';
    const pr = el('button', tr('btnPrint'), 'p-btn p-btn-primary p-btn-sm');
    pr.type = 'button';
    pr.onclick = () => { if (window.PrintBrand) window.PrintBrand.ensure('token-slip'); window.print(); };
    const back = el('button', tr('goToken'), 'p-btn p-btn-ghost p-btn-sm');
    back.type = 'button';
    back.onclick = () => { lastIssuedToken = null; render(); };
    acts.append(wa, pr, back);
    slip.appendChild(acts);
    view.appendChild(slip);
    return;
  }

  const card = el('section', undefined, 'p-card');
  card.appendChild(el('h2', tr('tokenTitle')));
  const form = el('form', undefined, 'p-form');
  form.style.marginTop = '10px';
  form.noValidate = true;

  const daySel = document.createElement('select');
  for (const d of nextOpenDays(closures, 5, new Date(), getLang())) {
    const o = document.createElement('option');
    o.value = d.ds;
    o.textContent = d.label;
    daySel.appendChild(o);
  }
  const svcSel = document.createElement('select');
  for (const s of DEFAULT_SERVICES) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${getLang() === 'en' ? s.nameEn : s.name} — ${s.amount}`;
    svcSel.appendChild(o);
  }
  const nameIn = document.createElement('input');
  nameIn.maxLength = 60;
  nameIn.value = (currentUser.displayName || '').slice(0, 60);
  const mobIn = document.createElement('input');
  mobIn.inputMode = 'numeric';
  mobIn.maxLength = 10;
  mobIn.placeholder = '98XXXXXXXX';
  const noteIn = document.createElement('input');
  noteIn.maxLength = 120;

  const wrapField = (label, node) => {
    const f = el('div', undefined, 'p-field');
    f.append(el('label', label), node);
    return f;
  };
  const msg = el('p', '', 'p-msg');
  const submit = el('button', tr('btnIssue'), 'p-btn p-btn-teal');
  submit.type = 'submit';

  form.append(
    wrapField(tr('lblDay'), daySel),
    wrapField(tr('lblService'), svcSel),
    wrapField(tr('lblName'), nameIn),
    wrapField(tr('lblMobile'), mobIn),
    wrapField(tr('lblNote'), noteIn),
    submit,
    msg
  );

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const check = validateTokenInput({
      name: nameIn.value,
      mobile: mobIn.value,
      serviceId: svcSel.value,
      date: daySel.value,
      note: noteIn.value,
    });
    if (!check.ok) {
      msg.textContent = tr('errFields');
      msg.className = 'p-msg is-bad';
      return;
    }
    submit.disabled = true;
    try {
      const { db } = await getFirebase();
      const d = check.value;
      const tokenId = makeGuestTokenDocId(d.date);
      const tokenRef = doc(db, 'tokens', tokenId);
      const queueRef = doc(db, 'queue_status', d.date);
      const countRef = doc(db, 'token_counts', tokenCountDocId(d.date, d.mobile));

      const tok = await runTransaction(db, async (tx) => {
        /* 3 token per din per mobile (owner order 29 Dec 2026). */
        const cSnap = await tx.get(countRef);
        const usedNow = cSnap.exists() ? Number(cSnap.data().count) || 0 : 0;
        if (usedNow >= TOKEN_DAY_LIMIT) return { limit: true };
        tx.set(countRef, { date: d.date, mobile: d.mobile, count: usedNow + 1, updatedAt: serverTimestamp() });
        const ex = await tx.get(tokenRef);
        if (ex.exists()) return ex.data();
        const qSnap = await tx.get(queueRef);
        const curNext = qSnap.exists() ? qSnap.data().nextNumber : 1;
        const curWait = qSnap.exists() ? qSnap.data().waitingCount : 0;
        const docData = {
          id: tokenId,
          tokenNumber: curNext,
          name: d.name,
          mobile: d.mobile,
          serviceId: d.serviceId,
          serviceName: d.serviceName,
          amount: d.amount,
          date: d.date,
          note: d.note,
          consent: false,
          status: 'waiting',
          paid: false,
          source: 'app',
          issuedByEmail: currentUser.email || '',
          userId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        tx.set(tokenRef, docData);
        if (qSnap.exists()) {
          tx.update(queueRef, { nextNumber: curNext + 1, waitingCount: curWait + 1, lastTokenId: tokenId, updatedAt: serverTimestamp() });
        } else {
          tx.set(queueRef, { date: d.date, nextNumber: 2, lastCalled: 0, waitingCount: 1, todayOpen: true, lastTokenId: tokenId, updatedAt: serverTimestamp() });
        }
        return docData;
      });
      if (tok && tok.limit) {
        msg.textContent = tr('errTokenLimit');
        msg.className = 'p-msg is-bad';
        return;
      }
      lastIssuedToken = tok;
      render();
    } catch {
      msg.textContent = tr('errFields');
      msg.className = 'p-msg is-bad';
    } finally {
      submit.disabled = false;
    }
  });

  card.appendChild(form);
  view.appendChild(card);
}

function renderUpdates(view) {
  const card = el('section', undefined, 'p-card');
  card.appendChild(el('h2', tr('updatesTitle')));
  const notes = liveAnnouncements(siteContent.announcements || []);
  if (!notes.length) {
    card.appendChild(el('p', tr('noUpdates'), 'p-hint'));
  } else {
    for (const a of notes) {
      const item = el('div', undefined, 'p-item');
      item.append(el('div', a.label || tr('updatesTitle'), 'p-item-title'), el('p', a.text, 'p-item-meta'));
      if (a.link && isSafeUrl(a.link)) {
        const lnk = el('a', a.link_text || a.link, 'p-btn p-btn-ghost p-btn-sm');
        lnk.href = a.link;
        item.appendChild(lnk);
      }
      card.appendChild(item);
    }
  }
  view.appendChild(card);

  const cCard = el('section', undefined, 'p-card');
  cCard.appendChild(el('h2', tr('closuresTitle')));
  const today = formatIstDate();
  const upcoming = closures.filter((c) => c.date >= today).sort((a, b) => a.date.localeCompare(b.date));
  if (!upcoming.length) {
    cCard.appendChild(el('p', tr('noClosures'), 'p-hint'));
  } else {
    for (const c of upcoming) {
      const item = el('div', undefined, 'p-item');
      item.append(el('div', c.date, 'p-item-title'), el('div', c.reason || '', 'p-item-meta'));
      cCard.appendChild(item);
    }
  }
  view.appendChild(cCard);
}

async function renderAccount(view) {
  if (!currentUser) {
    const card = el('section', undefined, 'p-card p-auth-card');
    card.append(el('h2', tr('accountTitle')), el('p', tr('signInPrompt'), 'p-hint'));
    card.appendChild(createGoogleSignInButton(tr('signInBtn'), () => googleSignIn().catch(() => {})));
    view.appendChild(card);
    return;
  }

  const head = el('section', undefined, 'p-card');
  const bar = el('div', undefined, 'p-between');
  const info = el('div');
  info.append(el('strong', currentUser.displayName || tr('accountTitle')), el('div', currentUser.email || '', 'p-item-meta'));
  const out = el('button', tr('logout'), 'p-btn p-btn-ghost p-btn-sm');
  out.type = 'button';
  out.onclick = () => logout();
  bar.append(info, out);
  const fullLink = el('a', tr('goCustomer') + ' →', 'p-btn p-btn-primary p-btn-sm');
  fullLink.href = '/customer/';
  fullLink.style.marginTop = '10px';
  head.append(bar, fullLink);
  view.appendChild(head);

  const tokBox = el('section', undefined, 'p-card');
  tokBox.appendChild(el('h2', tr('myTokens')));
  const bkBox = el('section', undefined, 'p-card');
  bkBox.appendChild(el('h2', tr('myBookings')));
  view.append(tokBox, bkBox);

  try {
    const { db } = await getFirebase();
    const [tSnap, bSnap] = await Promise.all([
      getDocs(query(collection(db, 'tokens'), where('userId', '==', currentUser.uid), limit(25))),
      getDocs(query(collection(db, 'bookings'), where('userId', '==', currentUser.uid), limit(25))),
    ]);
    const toks = tSnap.docs.map((d) => d.data()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!toks.length) tokBox.appendChild(el('p', tr('noTokens'), 'p-hint'));
    for (const t of toks) {
      const it = el('div', undefined, 'p-item');
      it.append(el('div', `#${t.tokenNumber} · ${t.serviceName}`, 'p-item-title'), el('div', `${t.date} · ${t.status} · ${t.paid ? 'Paid' : 'Unpaid'}`, 'p-item-meta'));
      tokBox.appendChild(it);
    }
    const bks = bSnap.docs.map((d) => d.data()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    if (!bks.length) bkBox.appendChild(el('p', tr('noBookings'), 'p-hint'));
    for (const b of bks) {
      const it = el('div', undefined, 'p-item');
      it.append(el('div', `${b.date} ${b.time} · ${b.service}`, 'p-item-title'), el('div', `${b.status}`, 'p-item-meta'));
      bkBox.appendChild(it);
    }
  } catch {
    tokBox.appendChild(el('p', tr('noTokens'), 'p-hint'));
  }
}

function render() {
  updateChrome();
  const view = $('view');
  if (!view) return;
  view.replaceChildren();
  if (activeTab === 'home') renderHome(view);
  else if (activeTab === 'token') renderToken(view);
  else if (activeTab === 'updates') renderUpdates(view);
  else if (activeTab === 'account') renderAccount(view);
}

function switchTab(tab) {
  activeTab = tab;
  if (window.location.hash !== '#' + tab) {
    history.replaceState(null, '', '#' + tab);
  }
  render();
}

async function init() {
  mountLangToggle($('app-lang-toggle'), () => render());
  document.querySelectorAll('#tabs button').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });
  const hashTab = (window.location.hash || '').replace(/^#/, '');
  if (['home', 'token', 'updates', 'account'].includes(hashTab)) activeTab = hashTab;

  render();

  /* Manual override pehle: warna pehla render schedule par "khuli hai" dikha dega. */
  dayOverride = await fetchDayOverride();
  render();

  try {
    const { db } = await getFirebase();
    const [liveSnap, closeSnap] = await Promise.all([
      getDoc(doc(db, 'site_content', 'live')).catch(() => null),
      getDocs(collection(db, 'closures')).catch(() => null),
    ]);
    if (liveSnap && liveSnap.exists()) siteContent = { ...DEFAULT_SITE_CONTENT, ...liveSnap.data() };
    if (closeSnap) closures = closeSnap.docs.map((d) => d.data());
    render();

    if (queueUnsub) queueUnsub();
    queueUnsub = onSnapshot(
      doc(db, 'queue_status', formatIstDate()),
      (snap) => {
        todayQueue = snap.exists() ? snap.data() : { date: formatIstDate(), nextNumber: 1, lastCalled: 0, waitingCount: 0 };
        if (activeTab === 'home' || activeTab === 'token') render();
      },
      () => {}
    );
  } catch {
    // Offline fallback stays rendered cleanly
  }

  watchAuthState(({ user, role }) => {
    currentUser = user;
    /* Login audit: ek session me ek record, stamp login ke waqt banta hai */
    if (user && db) recordLogin(db, user, role, 'app');
    if (activeTab === 'token' || activeTab === 'account') render();
  }).catch(() => {});
}

init();
