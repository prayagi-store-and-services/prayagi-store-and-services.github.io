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
  signInWithOtpToken,
  handleFirestoreError,
  OperationType,
} from '../firebase/core.js';
import { enhanceOtpInput } from '../firebase/otp-input.js';
import {
  buildWhatsAppSlipUrl,
  DEFAULT_SERVICES,
  DEFAULT_SITE_CONTENT,
  formatIstDate,
  dayOverrideState,
  fetchDayOverride,
  isDayClosedByOverride,
  isShopOpenNow,
  pickerDays,
  makeGuestTokenDocId,
  nextOpenDays,
  validateTokenInput,
} from '../firebase/domain.js';
import { OTP_CONFIG } from '../firebase/otp-config.js';
import { fetchServerNowMs, holdActiveServer, holdText } from '../firebase/token-hold.js';
import { TOKEN_DAY_LIMIT } from '../firebase/token-quota.js';
import { bumpTokenCount, readTokenCount } from '../firebase/token-counter.js';
import {
  attachOtpButtonGuard,
  requestOtpGuarded,
  verifyOtpGuarded,
} from '../firebase/otp-guard.js';
import { WHATSAPP_CONFIG } from '../firebase/whatsapp-config.js';
import {
  containsSensitiveData,
  evaluateInitialWhatsappState,
  isValidIndianMobile,
  normalizeIndianMobile,
  sendTokenWhatsappNotification,
} from '../firebase/whatsapp-notify.js';
import {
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
    formTitle: 'आज का टोकन लें',
    formDesc: 'लॉगिन, ईमेल या पासवर्ड ज़रूरी नहीं है — नाम, 10 अंकों का मोबाइल नंबर, सेवा और दिन चुनें। यही टोकन नंबर काउंटर पर दिखाना है।',
    lblDay: 'किस दिन का टोकन?',
    lblService: 'सेवा चुनें',
    chooseSvc: '— सेवा चुनें —',
    lblName: 'पूरा नाम *',
    lblMobile: 'मोबाइल / WhatsApp नंबर *',
    mobilePlaceholder: '98XXXXXXXX (6-9 से शुरू, 10 अंक)',
    mobileHint: '10 अंकों का भारतीय मोबाइल नंबर (6–9 से शुरू) ज़रूरी है। कृपया आधार, PAN, कार्ड या पासवर्ड यहाँ न लिखें।',
    lblNote: 'छोटा नोट (वैकल्पिक)',
    lblConsent: 'मैं अपने इस टोकन के बारे में केवल यह एक WhatsApp संदेश पाने की सहमति देता/देती हूँ।',
    waSenderNote: 'संदेश Prayagi Store And Services (+1555-975-8669) से भेजा जा सकता है। डिलीवरी की गारंटी नहीं है; कोई मार्केटिंग या रिमाइंडर संदेश नहीं भेजा जाएगा।',
    lblOtp: 'मोबाइल सत्यापन OTP *',
    otpPlaceholder: '6 अंकों का OTP',
    btnSendOtp: 'OTP भेजें',
    btnVerifyOtp: 'OTP सत्यापित करें',
    btnIssue: 'टोकन लें',
    resReady: 'आपका टोकन तैयार है',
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
    errMobile: 'कृपया 10 अंकों का सही मोबाइल नंबर (6 से 9 से शुरू) लिखें।',
    errService: 'कृपया सेवा चुनें।',
    errDate: 'कृपया सही दिन चुनें।',
    errSensitive: 'कृपया आधार, PAN, कार्ड नंबर, पासवर्ड या OTP यहाँ न लिखें।',
    errQueueClosed: 'इस दिन के लिए ऑनलाइन टोकन अभी बंद हैं। कृपया काउंटर पर संपर्क करें।',
    errOtpRequired: 'कृपया पहले अपना मोबाइल नंबर OTP से सत्यापित करें।',
    otpSentPrompt: 'OTP सत्यापित होने पर ही टोकन बनेगा। कृपया 6 अंकों का OTP दर्ज करें।',
    otpVerifiedMsg: 'मोबाइल सत्यापित हो गया — अब "टोकन लें" दबाएँ।',
    errOtpTokenMissing: 'OTP सत्यापित हुआ, लेकिन लॉगिन टोकन नहीं मिला। कृपया नया OTP लेकर फिर कोशिश करें।',
    errIssue: 'टोकन नहीं बन सका। कृपया दोबारा कोशिश करें।',
    errTokenLimit: 'इस मोबाइल नंबर से आज 3 टोकन हो चुके हैं। चौथा टोकन ऑनलाइन नहीं बन सकता — काउंटर पर आएँ।',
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
    formTitle: 'Get your token',
    formDesc: 'No login, email, or password required — enter your name, 10-digit mobile number, service, and day. Show this token number at the counter.',
    lblDay: 'Which day?',
    lblService: 'Select service',
    chooseSvc: '— Choose a service —',
    lblName: 'Full name *',
    lblMobile: 'Mobile / WhatsApp number *',
    mobilePlaceholder: '98XXXXXXXX (10 digits, 6-9)',
    mobileHint: 'A 10-digit Indian mobile number (starting 6–9) is required. Never enter Aadhaar, PAN, card, or password here.',
    lblNote: 'Short note (optional)',
    lblConsent: 'I agree to receive this one WhatsApp message about my token.',
    waSenderNote: 'Message may be sent from Prayagi Store And Services (+1555-975-8669). Delivery is not guaranteed; no marketing or reminder messages are sent.',
    lblOtp: 'Mobile Verification OTP *',
    otpPlaceholder: '6-digit OTP',
    btnSendOtp: 'Send OTP',
    btnVerifyOtp: 'Verify OTP',
    btnIssue: 'Get Token',
    resReady: 'Your token is ready',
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
    errMobile: 'Please enter a valid 10-digit mobile number starting with 6–9.',
    errService: 'Please choose a service.',
    errDate: 'Please select a valid open date.',
    errSensitive: 'Please never enter Aadhaar, PAN, card numbers, passwords, or OTPs here.',
    errQueueClosed: 'Online tokens are currently closed for this day. Please contact the counter.',
    errOtpRequired: 'Please verify your mobile number with OTP first.',
    otpSentPrompt: 'Token is issued after OTP verification. Enter the 6-digit OTP.',
    otpVerifiedMsg: 'Mobile verified — now press "Get Token".',
    errOtpTokenMissing: 'OTP verified, but the login token was not returned. Please request a new OTP and try again.',
    errIssue: 'Could not issue token. Please try again.',
    errTokenLimit: 'This mobile number already has 3 tokens today. A fourth token cannot be issued online — please come to the counter.',
  },
};

const $ = (id) => document.getElementById(id);
let closures = [];

/* Band din ke teen source: owner ka aaj-ka manual override, link-config.json ke
   dayOverrides (slots khaali = holiday), aur Firestore closures list. Koi ek bhi
   mile to us din token band. Static map par guard isliye hai ki closures ki
   Firestore read fail hone par bhi band din khula na dikhe. */
function dayIsClosed(dateKey) {
  if (!dateKey) return false;
  if (dayOverrideState(dayOverride, dateKey) === 'closed') return true;
  if (isDayClosedByOverride(dateKey)) return true;
  return closures.some((c) => (typeof c === 'string' ? c : c?.date) === dateKey);
}
let siteContent = DEFAULT_SITE_CONTENT;
let dayOverride = null;
let queueSnapUnsub = null;
let selectedDayQueue = null;
let otpAnim = null;
let verifiedOtpState = { phone: '', uid: '' };
let otpButtonGuard = null;

function tr(key) {
  return COPY[getLang()][key] || COPY.hi[key] || key;
}

function isOtpGateConfigured() {
  return Boolean(String(OTP_CONFIG?.endpointUrl || '').trim());
}

function syncOtpBoxVisibility() {
  const box = $('otp-box');
  if (!box) return;
  box.hidden = !isOtpGateConfigured();
}

function applyCopy() {
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (COPY[getLang()][k]) node.textContent = tr(k);
  });
  const mobIn = $('mobile');
  if (mobIn) mobIn.placeholder = tr('mobilePlaceholder');
  const otpIn = $('otp-code');
  if (otpIn) otpIn.placeholder = tr('otpPlaceholder');
  renderServices();
  renderDays();
  paintStats();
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
  const days = pickerDays(closures, 5, new Date(), getLang());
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

/* Chuna hua din override se band hai to "टोकन लें" button band karo aur
   wahi line dikhao jo Firestore closure par dikhti hai. */
function paintDayClosure() {
  const btn = $('go');
  const daySel = $('day');
  if (!btn || !daySel) return;
  const closed = dayIsClosed(daySel.value);
  if (closed) {
    btn.disabled = true;
    setMsg('msg', tr('errQueueClosed'), 'bad');
  } else if (btn.disabled && !btn.dataset.busy) {
    btn.disabled = false;
    const node = $('msg');
    if (node && node.textContent === tr('errQueueClosed')) setMsg('msg', '', '');
  }
}

function paintStats() {
  const next = selectedDayQueue?.nextNumber ?? 1;
  const called = selectedDayQueue?.lastCalled ?? 0;
  const waiting = selectedDayQueue?.waitingCount ?? 0;
  $('stat-next').textContent = `#${next}`;
  $('stat-called').textContent = called > 0 ? `#${called}` : '—';
  $('stat-waiting').textContent = String(waiting);

  const openState = isShopOpenNow(siteContent, new Date(), dayOverride);
  const closedToday = dayIsClosed(formatIstDate());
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
  /* Owner ka manual override (aaj band/khula) — schedule se upar. */
  dayOverride = await fetchDayOverride();
  paintDayClosure();
  renderDays();
  paintStats();
  const activeDay = $('day').value || formatIstDate();
  await subscribeQueue(activeDay);
}

async function dispatchWhatsappAndRecord(db, tokenId, tokenNumber, rawMobile, consent, lang) {
  try {
    // Worker /notify/token verified Firebase ID token maangta hai (OTP ke baad user signed-in hota hai).
    const { auth } = await getFirebase();
    const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
    if (!idToken) return;
    const result = await sendTokenWhatsappNotification({
      tokenNumber,
      mobile: rawMobile,
      consent,
      lang,
      idToken,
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

async function handleSendOtp() {
  const normMobile = normalizeIndianMobile($('mobile')?.value || '');
  if (!isValidIndianMobile(normMobile)) {
    setMsg('otp-status', tr('errMobile'), 'bad');
    return;
  }
  const res = await requestOtpGuarded({
    phone: normMobile,
    purpose: 'token',
    config: OTP_CONFIG,
  });
  if (otpButtonGuard) otpButtonGuard.applyResult(res);
  else setMsg('otp-status', res.message, res.status === 'blocked' ? 'bad' : 'info');
  if (res.status === 'allowed') {
    $('otp-code')?.focus();
  }
}

async function handleVerifyOtp() {
  const normMobile = normalizeIndianMobile($('mobile')?.value || '');
  if (!isValidIndianMobile(normMobile)) {
    setMsg('otp-status', tr('errMobile'), 'bad');
    return false;
  }
  const otp = String($('otp-code')?.value || '').trim();
  const verifyBtn = $('otp-verify');
  if (verifyBtn) verifyBtn.disabled = true;
  if (otpAnim && /^[0-9]{4,6}$/.test(otp)) otpAnim.setState('checking');
  try {
    const res = await verifyOtpGuarded({
      phone: normMobile,
      purpose: 'token',
      otp,
      config: OTP_CONFIG,
    });
    if (res.status === 'verified') {
      if (!res.customToken) {
        verifiedOtpState = { phone: '', uid: '' };
        if (otpAnim) otpAnim.setState('error');
        setMsg('otp-status', tr('errOtpTokenMissing'), 'bad');
        return false;
      }
      const cred = await signInWithOtpToken(res.customToken);
      const uid = cred?.user?.uid || '';
      if (!uid) throw new Error('Firebase OTP sign-in returned no user');
      verifiedOtpState = { phone: normMobile, uid };
      if (otpAnim) otpAnim.setState('success');
      setMsg('otp-status', tr('otpVerifiedMsg'), 'ok');
      setMsg('msg', '', '');
      return true;
    }
    if (otpAnim) otpAnim.setState('error');
    if (res.waitSeconds > 0 && otpButtonGuard) {
      otpButtonGuard.applyResult(res);
    } else {
      setMsg('otp-status', res.message, 'bad');
    }
    return false;
  } catch {
    setMsg('otp-status', tr('errIssue'), 'bad');
    return false;
  } finally {
    if (verifyBtn) verifyBtn.disabled = false;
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

  // Indian mobile (10 digits starting with 6-9) is strictly required.
  const normMobile = normalizeIndianMobile(rawMobile);
  if (!isValidIndianMobile(normMobile)) {
    setMsg('msg', tr('errMobile'), 'bad');
    return;
  }

  const check = validateTokenInput({
    name: rawName,
    mobile: normMobile,
    serviceId: $('service').value,
    date: $('day').value,
    note: rawNote,
    consent,
  });
  if (!check.ok) {
    setMsg('msg', tr(check.errorKey), 'bad');
    return;
  }

  const data = check.value;
  /* Owner ka manual band / holiday / closure — us din online token band. */
  if (dayIsClosed(data.date)) {
    setMsg('msg', tr('errQueueClosed'), 'bad');
    btn.disabled = false;
    return;
  }
  const otpLive = isOtpGateConfigured();

  // Step B: require OTP verification once OTP endpoint is configured.
  if (otpLive && verifiedOtpState.phone !== data.mobile) {
    syncOtpBoxVisibility();
    const typedOtp = String($('otp-code')?.value || '').trim();
    if (/^[0-9]{6}$/.test(typedOtp)) {
      const ok = await handleVerifyOtp();
      if (!ok) return;
    } else {
      if (!otpButtonGuard || otpButtonGuard.getRemaining() === 0) {
        await handleSendOtp();
      } else {
        setMsg('otp-status', tr('otpSentPrompt'), 'info');
      }
      setMsg('msg', tr('errOtpRequired'), 'bad');
      return;
    }
  }

  const initialWa = evaluateInitialWhatsappState({
    mobile: data.mobile,
    consent,
    config: WHATSAPP_CONFIG,
  });

  const btn = $('go');
  btn.disabled = true;
  setMsg('msg', tr('issuing'), 'info');

  try {
    const { db } = await getFirebase();
    // Always generate a unique token doc ID without reading private /tokens/{id}.
    const tokenId = makeGuestTokenDocId(data.date);
    const tokenRef = doc(db, 'tokens', tokenId);
    const queueRef = doc(db, 'queue_status', data.date);
    const otpVerified = otpLive
      && verifiedOtpState.phone === data.mobile
      && Boolean(verifiedOtpState.uid);
    if (otpLive && !otpVerified) {
      setMsg('otp-status', tr('errOtpTokenMissing'), 'bad');
      return;
    }

    let outcome = null;
    let serverStamp = 0;
    try {
      /* 3 token per din per mobile (owner order 29 Dec 2026). Counter na mile
         (rules deploy nahi hui) to check skip - token rukna nahi chahiye. */
      const alreadyUsed = await readTokenCount(db, data.date, data.mobile);
      if (alreadyUsed !== null && alreadyUsed >= TOKEN_DAY_LIMIT) {
        setMsg('msg', tr('errTokenLimit'), 'bad');
        return;
      }
      outcome = await runTransaction(db, async (tx) => {
        const qSnap = await tx.get(queueRef);
        serverStamp = qSnap.exists() ? qSnap.data()?.updatedAt : 0;
        if (qSnap.exists() && qSnap.data()?.todayOpen === false) {
          throw new Error('QUEUE_CLOSED');
        }
        /* Owner ka aaj ka band (link-config override) — transaction ke andar bhi. */
        if (dayIsClosed(data.date)) {
          throw new Error('QUEUE_CLOSED');
        }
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
          issuedByEmail: '',
          userId: otpLive ? verifiedOtpState.uid : 'guest',
          otpVerified,
          verifiedMobile: otpVerified ? data.mobile : '',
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
            lastTokenId: tokenId,
            updatedAt: serverTimestamp(),
          });
        } else {
          tx.set(queueRef, {
            date: data.date,
            nextNumber: 2,
            lastCalled: 0,
            waitingCount: 1,
            todayOpen: true,
            lastTokenId: tokenId,
            updatedAt: serverTimestamp(),
          });
        }
        return { existing: false, token: tokenDoc };
      });
    } catch (err) {
      if (err?.message === 'QUEUE_CLOSED') {
        setMsg('msg', tr('errQueueClosed'), 'bad');
        return;
      }
      handleFirestoreError(err, OperationType.WRITE, `tokens/${tokenId}`);
    }

    // Show the token slip immediately — WhatsApp notification never blocks or errors the customer.
    setMsg('msg', '', '');
    $('token-panel').hidden = true;
    $('result-panel').hidden = false;

    /* Owner order 28 Dec 2026: 16:00 se pehle token number customer ko nahi
       dikhta. Number system me kram se surakshit rehta hai (isliye 16:00 ke
       baad koi skip ya duplicate nahi), bas screen par "4:00 baje" dikhta hai
       aur WhatsApp slip bhi nahi jati - usme number hota hai. */
    /* Server ka asli "abhi" - queue doc ka updatedAt purana ho sakta hai. */
    const serverNowMs = await fetchServerNowMs();
    const hold = holdActiveServer(serverNowMs || serverStamp);
    const holdCopy = holdText(getLang());
    $('res-badge').textContent = hold ? holdCopy.badge : tr('resReady');
    $('res-token').textContent = hold ? holdCopy.big : `#${outcome.token.tokenNumber}`;
    $('res-service').textContent = outcome.token.serviceName;
    $('res-meta').textContent = hold
      ? `${holdCopy.lead} · ${outcome.token.date} · ${outcome.token.name} · ${outcome.token.amount || ''}`
      : `${outcome.token.date} · ${outcome.token.name} · ${outcome.token.amount || ''}`;
    const waLink = $('wa-slip');
    if (waLink) {
      if (hold) {
        waLink.hidden = true;
      } else {
        waLink.href = buildWhatsAppSlipUrl(outcome.token, getLang());
      }
    }

    /* Counter best effort - token ban chuka hai, ye fail ho to koi asar nahi. */
    bumpTokenCount(db, data.date, data.mobile);

    if (initialWa.shouldSend && !hold) {
      dispatchWhatsappAndRecord(db, tokenId, outcome.token.tokenNumber, data.mobile, consent, getLang());
    }
  } catch {
    setMsg('msg', tr('errIssue'), 'bad');
  } finally {
    btn.disabled = false;
  }
}

async function init() {
  mountLangToggle($('lang-toggle'), () => applyCopy());
  syncOtpBoxVisibility();

  // Animated 6-digit OTP entry (visual layer over #otp-code).
  otpAnim = enhanceOtpInput($('otp-code'), { length: 6 });

  const sendOtpBtn = $('otp-send');
  const verifyOtpBtn = $('otp-verify');
  const otpStatusEl = $('otp-status');
  if (sendOtpBtn) {
    otpButtonGuard = attachOtpButtonGuard({
      buttonEl: sendOtpBtn,
      statusEl: otpStatusEl,
      cooldownLabelFn: (sec) => `${sec}s`,
    });
    sendOtpBtn.addEventListener('click', handleSendOtp);
  }
  if (verifyOtpBtn) {
    verifyOtpBtn.addEventListener('click', handleVerifyOtp);
  }
  $('mobile')?.addEventListener('input', () => {
    const clean = normalizeIndianMobile($('mobile').value);
    if (verifiedOtpState.phone && verifiedOtpState.phone !== clean) {
      verifiedOtpState = { phone: '', uid: '' };
      if ($('otp-code')) $('otp-code').value = '';
      if (otpAnim) otpAnim.setState('idle');
      setMsg('otp-status', '', '');
    }
  });

  $('service').addEventListener('change', updateFee);
  $('day').addEventListener('change', () => { paintDayClosure(); subscribeQueue($('day').value); });
  $('token-form').addEventListener('submit', handleIssue);
  $('print-slip').addEventListener('click', () => {
    if (window.PrintBrand) window.PrintBrand.ensure('token-slip');
    window.print();
  });
  $('again').addEventListener('click', () => {
    $('result-panel').hidden = true;
    $('token-panel').hidden = false;
    $('note').value = '';
    setMsg('msg', '', '');
  });

  applyCopy();
  $('loading-line').hidden = true;
  await loadPublicMeta();
}

init();
