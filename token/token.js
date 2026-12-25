import {
  doc,
  getDoc,
  getDocs,
  collection,
  onSnapshot,
  runTransaction,
  serverTimestamp,
  updateDoc,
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
  makeGuestTokenDocId,
  makeTokenDocId,
  nextOpenDays,
  validateTokenInput,
} from '../firebase/domain.js';
import { WHATSAPP_CONFIG } from '../firebase/whatsapp-config.js';
import {
  containsSensitiveData,
  evaluateInitialWhatsappState,
  isValidIndianMobile,
  normalizeIndianMobile,
  sendTokenWhatsappNotification,
} from '../firebase/whatsapp-notify.js';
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
    guestNote: 'लॉगिन, फ़ोन या ईमेल ज़रूरी नहीं है — सीधे टोकन लें।',
    signInBtn: 'Google से साइन इन (वैकल्पिक)',
    viewHistory: 'मेरा इतिहास',
    logout: 'लॉग आउट',
    formTitle: 'आज का टोकन लें',
    formDesc: 'सिर्फ़ नाम, सेवा और दिन चुनें। मोबाइल नंबर, ईमेल या लॉगिन ज़रूरी नहीं है। यही टोकन नंबर काउंटर पर दिखाना है।',
    lblDay: 'किस दिन का टोकन?',
    lblService: 'सेवा चुनें',
    chooseSvc: '— सेवा चुनें —',
    lblName: 'पूरा नाम *',
    lblMobile: 'टोकन संदेश के लिए WhatsApp नंबर (वैकल्पिक)',
    mobilePlaceholder: '98XXXXXXXX (6-9 से शुरू, 10 अंक)',
    mobileHint: 'नंबर न होने पर भी टोकन बन जाएगा। कृपया आधार, PAN, कार्ड, पासवर्ड या OTP यहाँ न लिखें।',
    lblNote: 'छोटा नोट (वैकल्पिक)',
    lblConsent: 'मैं अपने इस टोकन के बारे में केवल यह एक WhatsApp संदेश पाने की सहमति देता/देती हूँ।',
    waSenderNote: 'संदेश Prayagi Store And Services (+1555-975-8669) से भेजा जा सकता है। डिलीवरी की गारंटी नहीं है; कोई मार्केटिंग या रिमाइंडर संदेश नहीं भेजा जाएगा।',
    btnIssue: 'टोकन लें',
    resReady: 'आपका टोकन तैयार है',
    resExisting: 'आपका पहले से बना टोकन',
    resSaveNote: 'कृपया इस टोकन नंबर का स्क्रीनशॉट लें या प्रिंट सेव करें और काउंटर पर दिखाएँ।',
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
    errService: 'कृपया सेवा चुनें।',
    errDate: 'कृपया सही दिन चुनें।',
    errSensitive: 'कृपया आधार, PAN, कार्ड नंबर, पासवर्ड या OTP यहाँ न लिखें।',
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
    guestNote: 'No login, phone, or email required — get your token directly.',
    signInBtn: 'Sign in with Google (optional)',
    viewHistory: 'My History',
    logout: 'Sign out',
    formTitle: 'Get your token',
    formDesc: 'Just pick your name, service, and day. No mobile, email, or login is required. Show this token number at the counter.',
    lblDay: 'Which day?',
    lblService: 'Select service',
    chooseSvc: '— Choose a service —',
    lblName: 'Full name *',
    lblMobile: 'WhatsApp number for the token message (optional)',
    mobilePlaceholder: '98XXXXXXXX (10 digits, 6-9)',
    mobileHint: 'You still get a token without a number. Never enter Aadhaar, PAN, card, password, or OTP here.',
    lblNote: 'Short note (optional)',
    lblConsent: 'I agree to receive this one WhatsApp message about my token.',
    waSenderNote: 'Message may be sent from Prayagi Store And Services (+1555-975-8669). Delivery is not guaranteed; no marketing or reminder messages are sent.',
    btnIssue: 'Get Token',
    resReady: 'Your token is ready',
    resExisting: 'Your existing token',
    resSaveNote: 'Please screenshot or print this token number and show it at the counter.',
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
    errService: 'Please choose a service.',
    errDate: 'Please select a valid open date.',
    errSensitive: 'Please never enter Aadhaar, PAN, card numbers, passwords, or OTPs here.',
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
  const mobIn = $('mobile');
  if (mobIn) mobIn.placeholder = tr('mobilePlaceholder');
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
  } catch {
    console.info('Using default schedule meta.');
  }
  renderDays();
  paintStats();
  const activeDay = $('day').value || formatIstDate();
  await subscribeQueue(activeDay);
}

function updateAuthBars(user) {
  currentUser = user;
  const guestBar = $('guest-bar');
  const userBar = $('user-bar');
  const histLink = $('res-history-link');
  if (guestBar) guestBar.hidden = Boolean(user);
  if (userBar) userBar.hidden = !user;
  if (histLink) histLink.hidden = !user;
  if (user) {
    $('user-label').textContent = `${user.displayName || ''} (${user.email || ''})`.trim();
    if (!$('name').value && user.displayName) $('name').value = user.displayName.slice(0, 60);
  }
}

async function dispatchWhatsappAndRecord(db, tokenId, tokenNumber, rawMobile, consent, lang) {
  try {
    const result = await sendTokenWhatsappNotification({
      tokenNumber,
      mobile: rawMobile,
      consent,
      lang,
      config: WHATSAPP_CONFIG,
    });
    await updateDoc(doc(db, 'tokens', tokenId), {
      whatsappStatus: result.whatsappStatus,
      whatsappTime: result.whatsappTime,
      whatsappTemplate: result.whatsappTemplate,
      whatsappMessageId: result.whatsappMessageId,
      whatsappReason: result.whatsappReason,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Silent to customer; never logs phone number or secrets.
  }
}

async function handleIssue(e) {
  e.preventDefault();
  const rawName = $('name').value;
  const rawNote = $('note').value;
  const rawMobile = $('mobile').value;
  const consent = Boolean($('consent').checked);

  // Never store Aadhaar, PAN, card number, password, or OTP in token fields.
  if (containsSensitiveData(rawName) || containsSensitiveData(rawNote) || containsSensitiveData(rawMobile)) {
    setMsg('msg', tr('errSensitive'), 'bad');
    return;
  }

  // Validate Indian mobile strictly for WhatsApp notification (10 digits, starts 6-9).
  // Missing or invalid mobile NEVER blocks token creation — message is skipped with reason recorded.
  const normMobile = normalizeIndianMobile(rawMobile);
  const validWaMobile = isValidIndianMobile(normMobile) ? normMobile : '';

  const check = validateTokenInput({
    name: rawName,
    mobile: validWaMobile,
    serviceId: $('service').value,
    date: $('day').value,
    note: rawNote,
    consent: consent && Boolean(validWaMobile),
  });
  if (!check.ok) {
    setMsg('msg', tr(check.errorKey), 'bad');
    return;
  }

  const data = check.value;
  const initialWa = evaluateInitialWhatsappState({
    mobile: normMobile,
    consent,
    config: WHATSAPP_CONFIG,
  });

  const btn = $('go');
  btn.disabled = true;
  setMsg('msg', tr('issuing'), 'info');

  try {
    const { db } = await getFirebase();
    const isSignedIn = Boolean(currentUser);
    const tokenId = isSignedIn && data.mobile
      ? makeTokenDocId(data.date, data.mobile)
      : makeGuestTokenDocId(data.date);
    const tokenRef = doc(db, 'tokens', tokenId);
    const queueRef = doc(db, 'queue_status', data.date);

    let outcome = null;
    try {
      outcome = await runTransaction(db, async (tx) => {
        if (isSignedIn && data.mobile) {
          const existingToken = await tx.get(tokenRef);
          if (existingToken.exists()) {
            return { existing: true, token: existingToken.data() };
          }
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
          issuedByEmail: isSignedIn ? (currentUser.email || '') : '',
          userId: isSignedIn ? currentUser.uid : 'guest',
          whatsappStatus: initialWa.record.whatsappStatus,
          whatsappTime: initialWa.record.whatsappTime,
          whatsappTemplate: initialWa.record.whatsappTemplate,
          whatsappMessageId: initialWa.record.whatsappMessageId,
          whatsappReason: initialWa.record.whatsappReason,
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

    // Show the token slip immediately — WhatsApp notification never blocks or errors the customer.
    setMsg('msg', '', '');
    $('token-panel').hidden = true;
    $('result-panel').hidden = false;
    $('res-badge').textContent = outcome.existing ? tr('resExisting') : tr('resReady');
    $('res-token').textContent = `#${outcome.token.tokenNumber}`;
    $('res-service').textContent = outcome.token.serviceName;
    $('res-meta').textContent = `${outcome.token.date} · ${outcome.token.name} · ${outcome.token.amount || ''}`;
    const waLink = $('wa-slip');
    if (waLink) waLink.href = buildWhatsAppSlipUrl(outcome.token, getLang());

    if (!outcome.existing && initialWa.shouldSend) {
      dispatchWhatsappAndRecord(db, tokenId, outcome.token.tokenNumber, normMobile, consent, getLang());
    }
  } catch {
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
    } catch {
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
  $('loading-line').hidden = true;
  await loadPublicMeta();

  await watchAuthState(({ user }) => {
    updateAuthBars(user);
  }).catch(() => {});
}

init();
