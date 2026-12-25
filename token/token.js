import {
  doc,
  getDoc,
  getDocs,
  collection,
  limit,
  onSnapshot,
  runTransaction,
  serverTimestamp,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getFirebase,
  watchAuthState,
  googleSignIn,
  logout,
  handleFirestoreError,
  OperationType,
} from '../firebase/core.js';
import {
  buildWhatsAppSlipUrl,
  DEFAULT_SERVICES,
  DEFAULT_SITE_CONTENT,
  formatIstDate,
  isShopOpenNow,
  makeTokenDocId,
  nextOpenDays,
  validateTokenInput,
} from '../firebase/domain.js';
import {
  createGoogleSignInButton,
  getLang,
  mountLangToggle,
} from '../firebase/ui.js';

const COPY = {
  hi: {
    brand: 'प्रयागी स्टोर एंड सर्विसेज',
    sub: 'लाइव टोकन क्यू · नैनी, प्रयागराज',
    navCustomer: 'मेरा खाता',
    navStaff: 'स्टाफ',
    statNext: 'अगला टोकन',
    statCalled: 'अभी चल रहा',
    statWaiting: 'इंतज़ार में',
    statShop: 'दुकान स्थिति',
    openNow: 'खुला है',
    closedNow: 'अभी बंद',
    closedToday: 'आज बंद',
    authTitle: 'टोकन लेने के लिए Google से साइन इन करें',
    authDesc: 'साइन इन करने से आपका टोकन सुरक्षित रूप से लाइव क्यू में जुड़ता है और आप अपना इतिहास देख सकते हैं।',
    authB1: 'तुरंत लाइव टोकन नंबर और प्रतीक्षा स्थिति',
    authB2: 'मेरे खाते में आज और पुराने सभी टोकन',
    authB3: 'शुल्क केवल दुकान पर — ऑनलाइन कोई भुगतान नहीं',
    signInBtn: 'Google से साइन इन करें',
    viewHistory: 'मेरा इतिहास',
    logout: 'लॉग आउट',
    formTitle: 'आज का टोकन लें',
    formDesc: 'नाम और मोबाइल नंबर भरें। यही टोकन नंबर काउंटर पर दिखाना है।',
    lblDay: 'किस दिन का टोकन?',
    lblService: 'सेवा चुनें',
    chooseSvc: '— सेवा चुनें —',
    lblName: 'पूरा नाम',
    lblMobile: 'मोबाइल नंबर (10 अंक)',
    lblNote: 'छोटा नोट (वैकल्पिक)',
    lblConsent: 'WhatsApp पर टोकन अपडेट पाने की सहमति (वैकल्पिक)',
    btnIssue: 'टोकन लें',
    resReady: 'आपका टोकन तैयार है',
    resExisting: 'आपका पहले से बना टोकन',
    resPayNote: 'सेवा शुल्क केवल काउंटर पर जमा करें — ऑनलाइन कुछ नहीं।',
    btnWhatsApp: 'WhatsApp पर शेयर',
    btnPrint: 'प्रिंट / PDF सेव',
    btnAgain: 'दूसरा टोकन',
    loading: 'लाइव स्थिति लोड हो रही है…',
    backHome: '← मुख्य वेबसाइट पर वापस जाएँ',
    feePrefix: 'शुल्क:',
    payAtShop: 'दुकान पर दें',
    issuing: 'टोकन बन रहा है…',
    errName: 'कृपया पूरा नाम लिखें।',
    errMobile: 'कृपया सही 10 अंकों का मोबाइल नंबर लिखें।',
    errService: 'कृपया सेवा चुनें।',
    errDate: 'कृपया सही दिन चुनें।',
    errSignIn: 'साइन इन रद्द हुआ या पॉपअप ब्लॉक था। कृपया दोबारा कोशिश करें।',
    errIssue: 'टोकन नहीं बन सका। कृपया दोबारा कोशिश करें।',
  },
  en: {
    brand: 'Prayagi Store & Services',
    sub: 'Live Token Queue · Naini, Prayagraj',
    navCustomer: 'My Account',
    navStaff: 'Staff',
    statNext: 'Next Token',
    statCalled: 'Now Calling',
    statWaiting: 'Waiting',
    statShop: 'Shop Status',
    openNow: 'Open Now',
    closedNow: 'Closed',
    closedToday: 'Closed Today',
    authTitle: 'Sign in with Google to get a token',
    authDesc: 'Signing in saves your token to the live queue so you can track status and view past tokens anytime.',
    authB1: 'Instant live token number & queue status',
    authB2: 'Personal token history in My Account',
    authB3: 'Pay at the counter only — no online payment',
    signInBtn: 'Sign in with Google',
    viewHistory: 'My History',
    logout: 'Sign out',
    formTitle: 'Get your token',
    formDesc: 'Enter your name and mobile number. Share this token number at the counter.',
    lblDay: 'Which day?',
    lblService: 'Select service',
    chooseSvc: '— Choose a service —',
    lblName: 'Full name',
    lblMobile: 'Mobile number (10 digits)',
    lblNote: 'Short note (optional)',
    lblConsent: 'Receive WhatsApp token updates (optional)',
    btnIssue: 'Get Token',
    resReady: 'Your token is ready',
    resExisting: 'Your existing token',
    resPayNote: 'Pay the service fee at the counter only — nothing online.',
    btnWhatsApp: 'Share on WhatsApp',
    btnPrint: 'Print / Save PDF',
    btnAgain: 'Another Token',
    loading: 'Loading live queue…',
    backHome: '← Back to main website',
    feePrefix: 'Fee:',
    payAtShop: 'Pay at shop',
    issuing: 'Creating token…',
    errName: 'Please enter your full name.',
    errMobile: 'Please enter a valid 10-digit mobile number.',
    errService: 'Please choose a service.',
    errDate: 'Please select a valid open date.',
    errSignIn: 'Sign-in was cancelled or blocked. Please allow pop-ups and try again.',
    errIssue: 'Could not issue token. Please try again.',
  },
};

const $ = (id) => document.getElementById(id);
let currentUser = null;
let closures = [];
let siteContent = DEFAULT_SITE_CONTENT;
let queueSnapUnsub = null;
let selectedDayQueue = null;

function tr(key) {
  return COPY[getLang()][key] || COPY.hi[key] || key;
}

function applyCopy() {
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (COPY[getLang()][k]) node.textContent = tr(k);
  });
  renderServices();
  renderDays();
  paintStats();
  const gsiBtn = $('gsi-slot')?.querySelector('.gsi-material-button-contents');
  if (gsiBtn) gsiBtn.textContent = tr('signInBtn');
}

function setMsg(id, text, kind = '') {
  const node = $(id);
  if (!node) return;
  node.textContent = text || '';
  node.className = 'p-msg' + (kind ? ` is-${kind}` : '');
}

function renderServices() {
  const sel = $('service');
  if (!sel) return;
  const prev = sel.value;
  sel.replaceChildren();
  const o0 = document.createElement('option');
  o0.value = '';
  o0.textContent = tr('chooseSvc');
  sel.appendChild(o0);
  const lang = getLang();
  for (const s of DEFAULT_SERVICES) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${lang === 'en' ? s.nameEn : s.name} — ${s.amount}`;
    sel.appendChild(o);
  }
  if (prev) sel.value = prev;
  updateFee();
}

function updateFee() {
  const svc = DEFAULT_SERVICES.find((s) => s.id === $('service').value);
  $('fee').textContent = svc ? `${tr('feePrefix')} ${svc.amount} · ${tr('payAtShop')}` : '';
}

function renderDays() {
  const sel = $('day');
  if (!sel) return;
  const prev = sel.value;
  const days = nextOpenDays(closures, 5, new Date(), getLang());
  sel.replaceChildren();
  for (const d of days) {
    const o = document.createElement('option');
    o.value = d.ds;
    o.textContent = d.label;
    sel.appendChild(o);
  }
  if (prev && days.some((d) => d.ds === prev)) sel.value = prev;
  const note = $('day-note');
  const today = formatIstDate();
  if (note) {
    note.textContent = days.length && days[0].ds !== today ? tr('closedToday') : '';
  }
}

function paintStats() {
  const next = selectedDayQueue?.nextNumber ?? 1;
  const called = selectedDayQueue?.lastCalled ?? 0;
  const waiting = selectedDayQueue?.waitingCount ?? 0;
  $('stat-next').textContent = `#${next}`;
  $('stat-called').textContent = called > 0 ? `#${called}` : '—';
  $('stat-waiting').textContent = String(waiting);

  const openState = isShopOpenNow(siteContent);
  const closedToday = closures.some((c) => c.date === formatIstDate());
  const shopEl = $('stat-shop');
  if (closedToday || !openState.open) {
    shopEl.textContent = closedToday ? tr('closedToday') : tr('closedNow');
    shopEl.className = 'p-stat-value is-red';
  } else {
    shopEl.textContent = tr('openNow');
    shopEl.className = 'p-stat-value is-teal';
  }
}

async function subscribeQueue(dateKey) {
  if (queueSnapUnsub) {
    queueSnapUnsub();
    queueSnapUnsub = null;
  }
  const { db } = await getFirebase();
  const ref = doc(db, 'queue_status', dateKey);
  queueSnapUnsub = onSnapshot(
    ref,
    (snap) => {
      selectedDayQueue = snap.exists() ? snap.data() : { date: dateKey, nextNumber: 1, lastCalled: 0, waitingCount: 0, todayOpen: true };
      paintStats();
    },
    (err) => {
      console.warn('Queue summary listener warning:', err?.message || err);
    }
  );
}

async function loadPublicMeta() {
  try {
    const { db } = await getFirebase();
    const [closureSnap, liveSnap] = await Promise.all([
      getDocs(collection(db, 'closures')),
      getDoc(doc(db, 'site_content', 'live')),
    ]);
    closures = closureSnap.docs.map((d) => d.data());
    if (liveSnap.exists()) siteContent = { ...DEFAULT_SITE_CONTENT, ...liveSnap.data() };
  } catch (err) {
    console.info('Using default schedule meta.');
  }
  renderDays();
  paintStats();
  const activeDay = $('day').value || formatIstDate();
  await subscribeQueue(activeDay);
}

async function handleIssue(e) {
  e.preventDefault();
  if (!currentUser) return;
  const check = validateTokenInput({
    name: $('name').value,
    mobile: $('mobile').value,
    serviceId: $('service').value,
    date: $('day').value,
    note: $('note').value,
    consent: $('consent').checked,
  });
  if (!check.ok) {
    setMsg('msg', tr(check.errorKey), 'bad');
    return;
  }

  const data = check.value;
  const btn = $('go');
  btn.disabled = true;
  setMsg('msg', tr('issuing'), 'info');

  try {
    const { db } = await getFirebase();
    const tokenId = makeTokenDocId(data.date, data.mobile);
    const tokenRef = doc(db, 'tokens', tokenId);
    const queueRef = doc(db, 'queue_status', data.date);

    let outcome = null;
    try {
      outcome = await runTransaction(db, async (tx) => {
        const existingToken = await tx.get(tokenRef);
        if (existingToken.exists()) {
          return { existing: true, token: existingToken.data() };
        }
        const qSnap = await tx.get(queueRef);
        const curNext = qSnap.exists() ? qSnap.data().nextNumber : 1;
        const curWaiting = qSnap.exists() ? qSnap.data().waitingCount : 0;

        const tokenDoc = {
          id: tokenId,
          tokenNumber: curNext,
          name: data.name,
          mobile: data.mobile,
          serviceId: data.serviceId,
          serviceName: data.serviceName,
          amount: data.amount,
          date: data.date,
          note: data.note,
          consent: data.consent,
          status: 'waiting',
          paid: false,
          source: 'web',
          issuedByEmail: currentUser.email || '',
          userId: currentUser.uid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        tx.set(tokenRef, tokenDoc);
        if (qSnap.exists()) {
          tx.update(queueRef, {
            nextNumber: curNext + 1,
            waitingCount: curWaiting + 1,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(queueRef, {
            date: data.date,
            nextNumber: 2,
            lastCalled: 0,
            waitingCount: 1,
            todayOpen: true,
            updatedAt: serverTimestamp(),
          });
        }
        return { existing: false, token: tokenDoc };
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `tokens/${tokenId}`);
    }

    setMsg('msg', '', '');
    $('token-panel').hidden = true;
    $('result-panel').hidden = false;
    $('res-badge').textContent = outcome.existing ? tr('resExisting') : tr('resReady');
    $('res-token').textContent = `#${outcome.token.tokenNumber}`;
    $('res-service').textContent = outcome.token.serviceName;
    $('res-meta').textContent = `${outcome.token.date} · ${outcome.token.name} · ${outcome.token.amount || ''}`;
    const waLink = $('wa-slip');
    if (waLink) waLink.href = buildWhatsAppSlipUrl(outcome.token, getLang());
  } catch (err) {
    setMsg('msg', tr('errIssue'), 'bad');
  } finally {
    btn.disabled = false;
  }
}

async function init() {
  mountLangToggle($('lang-toggle'), () => applyCopy());
  const gsiBtn = createGoogleSignInButton(tr('signInBtn'), async () => {
    setMsg('auth-msg', '', '');
    gsiBtn.disabled = true;
    try {
      await googleSignIn();
    } catch (err) {
      setMsg('auth-msg', tr('errSignIn'), 'bad');
    } finally {
      gsiBtn.disabled = false;
    }
  });
  $('gsi-slot').appendChild(gsiBtn);

  $('service').addEventListener('change', updateFee);
  $('day').addEventListener('change', () => subscribeQueue($('day').value));
  $('token-form').addEventListener('submit', handleIssue);
  $('print-slip').addEventListener('click', () => window.print());
  $('again').addEventListener('click', () => {
    $('result-panel').hidden = true;
    $('token-panel').hidden = false;
    $('note').value = '';
    setMsg('msg', '', '');
  });
  $('sign-out').addEventListener('click', () => logout());

  applyCopy();
  await loadPublicMeta();

  await watchAuthState(({ user }) => {
    $('loading-line').hidden = true;
    currentUser = user;
    if (!user) {
      $('auth-gate').hidden = false;
      $('token-panel').hidden = true;
      $('result-panel').hidden = true;
      return;
    }
    $('auth-gate').hidden = true;
    $('token-panel').hidden = false;
    $('user-label').textContent = `${user.displayName || ''} (${user.email || ''})`.trim();
    if (!$('name').value && user.displayName) $('name').value = user.displayName.slice(0, 60);
  });
}

init();
