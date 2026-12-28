/* ==========================================================================
   QR page ka Staff panel — dukaan khuli/band karne ka ek-tap switch.
   Flow: Staff button -> mobile chuno -> WhatsApp OTP -> panel.
   Status Firestore ke shop_status/current doc me jata hai (public read),
   website aur live-status pill usi ko padhte hain.
   ========================================================================== */
import { signInWithOtpToken, getFirebase } from '../firebase/core.js';
import { requestOtpGuarded, verifyOtpGuarded } from '../firebase/otp-guard.js';
import { OTP_CONFIG } from '../firebase/otp-config.js';
import {
  maskMobile,
  normalizeShopStatus,
  watchShopStatus,
  writeShopStatus,
} from '../firebase/shop-status.js';

const T = {
  open: 'दुकान खोलें',
  close: 'दुकान बंद करें',
  isOpen: 'दुकान अभी खुली है',
  isClosed: 'दुकान अभी बंद है',
  choose: 'स्टाफ का नंबर चुनें',
  send: 'OTP भेजें',
  verify: 'OTP सत्यापित करें',
  otpHint: 'WhatsApp par आया 6 अंकों का OTP डालें',
  sending: 'OTP भेजा जा रहा है…',
  verifying: 'सत्यापित हो रहा है…',
  saved: 'स्टेटस सेव हो गया',
  autoNote: 'समय निकलने के 1 घंटे बाद स्टेटस खुद बंद हो जाता है।',
  staff: 'Staff',
  title: 'दुकान का स्टेटस (Staff)',
  signOut: 'बंद करें',
};

let panelEl = null;
let unsubscribe = null;
let currentStatus = normalizeShopStatus(null);
let busy = false;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
}

function buildShell() {
  const overlay = el('div', 'ssp-overlay');
  overlay.id = 'ssp-overlay';
  overlay.hidden = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', T.title);

  const card = el('div', 'ssp-card');
  const head = el('div', 'ssp-head');
  const heading = el('h2', 'ssp-title', T.title);
  const closeBtn = el('button', 'ssp-x', '✕');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', 'बंद करें');
  closeBtn.addEventListener('click', close);
  head.append(heading, closeBtn);

  const body = el('div', 'ssp-body');
  body.id = 'ssp-body';
  card.append(head, body);
  overlay.append(card);

  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) close();
  });
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !overlay.hidden) close();
  });

  return overlay;
}

function renderChoose(body) {
  body.replaceChildren();
  body.append(el('p', 'ssp-lead', 'अपना स्टाफ नंबर डालें'));
  body.append(el('p', 'ssp-note', 'OTP WhatsApp par aayega. Sirf registered staff numbers par.'));

  const input = el('input', 'ssp-otp');
  input.type = 'tel';
  input.inputMode = 'numeric';
  input.autocomplete = 'tel';
  input.maxLength = 10;
  input.setAttribute('aria-label', 'स्टाफ का मोबाइल नंबर');
  input.placeholder = '10 अंकों का नंबर';

  const submit = el('button', 'ssp-primary', T.send);
  submit.type = 'button';
  const error = el('p', 'ssp-error');
  error.hidden = true;

  const go = () => {
    const phone = String(input.value || '').replace(/\D/g, '').slice(-10);
    if (!/^[6-9][0-9]{9}$/.test(phone)) {
      error.textContent = '10 अंकों का सही मोबाइल नंबर डालें।';
      error.hidden = false;
      return;
    }
    error.hidden = true;
    sendOtp(body, { phone });
  };

  submit.addEventListener('click', go);
  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') go();
  });

  body.append(input, submit, error);
  setTimeout(() => input.focus(), 50);
}

async function sendOtp(body, staff) {
  if (busy) return;
  busy = true;
  body.replaceChildren(el('p', 'ssp-lead', `${T.sending} (${maskMobile(staff.phone)})`));
  const result = await requestOtpGuarded({ phone: staff.phone, purpose: 'login' });
  busy = false;
  if (result.status !== 'allowed') {
    renderError(body, result);
    return;
  }
  renderOtp(body, staff);
}

function renderError(body, result) {
  body.replaceChildren();
  body.append(el('p', 'ssp-lead', result.message || 'अभी OTP नहीं भेजा जा सका।'));
  const retry = el('button', 'ssp-secondary', 'दोबारा कोशिश करें');
  retry.type = 'button';
  retry.addEventListener('click', () => renderChoose(body));
  body.append(retry);
}

function renderOtp(body, staff) {
  body.replaceChildren();
  body.append(el('p', 'ssp-lead', maskMobile(staff.phone)));
  body.append(el('p', 'ssp-note', T.otpHint));

  const input = el('input', 'ssp-otp');
  input.type = 'text';
  input.inputMode = 'numeric';
  input.autocomplete = 'one-time-code';
  input.maxLength = 6;
  input.setAttribute('aria-label', 'OTP');
  input.placeholder = '••••••';

  const submit = el('button', 'ssp-primary', T.verify);
  submit.type = 'button';

  const error = el('p', 'ssp-error');
  error.hidden = true;

  submit.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    submit.disabled = true;
    submit.textContent = T.verifying;
    error.hidden = true;
    const res = await verifyOtpGuarded({ phone: staff.phone, purpose: 'login', otp: input.value.trim() });
    if (res.status !== 'verified' || !res.customToken) {
      busy = false;
      submit.disabled = false;
      submit.textContent = T.verify;
      error.textContent = res.message || 'OTP सही नहीं है।';
      error.hidden = false;
      return;
    }
    try {
      await signInWithOtpToken(res.customToken);
    } catch {
      busy = false;
      submit.disabled = false;
      submit.textContent = T.verify;
      error.textContent = 'साइन-इन नहीं हो पाया, दोबारा कोशिश करें।';
      error.hidden = false;
      return;
    }
    busy = false;
    renderPanel(body);
  });

  input.addEventListener('keydown', (ev) => {
    if (ev.key === 'Enter') submit.click();
  });

  body.append(input, submit, error);
  setTimeout(() => input.focus(), 50);
}

function renderPanel(body) {
  body.replaceChildren();
  const stateBox = el('div', 'ssp-state');
  const dot = el('span', 'ssp-dot');
  const stateText = el('span', 'ssp-state-text');
  stateBox.append(dot, stateText);

  const when = el('p', 'ssp-note');
  const action = el('button', 'ssp-big');
  action.type = 'button';
  const feedback = el('p', 'ssp-ok');
  feedback.hidden = true;

  const paint = (status) => {
    currentStatus = status;
    const isOpen = status.state === 'open';
    dot.classList.toggle('is-open', isOpen);
    dot.classList.toggle('is-closed', !isOpen);
    stateText.textContent = isOpen ? T.isOpen : T.isClosed;
    action.textContent = isOpen ? T.close : T.open;
    action.classList.toggle('is-close', isOpen);
    const stamp = status.updatedAt ? new Date(status.updatedAt) : null;
    when.textContent = stamp
      ? `अंतिम बदलाव: ${stamp.toLocaleString('hi-IN', { timeZone: 'Asia/Kolkata' })}${status.updatedBy ? ` · ${status.updatedBy}` : ''}`
      : 'अभी तक स्टाफ ने स्टेटस सेट नहीं किया।';
  };

  action.addEventListener('click', async () => {
    if (busy) return;
    busy = true;
    action.disabled = true;
    try {
      const next = currentStatus.state !== 'open';
      const saved = await writeShopStatus(next);
      paint(saved);
      feedback.textContent = `${T.saved} — ${next ? T.isOpen : T.isClosed}`;
      feedback.hidden = false;
    } catch {
      feedback.textContent = 'स्टेटस सेव नहीं हुआ, दोबारा कोशिश करें।';
      feedback.hidden = false;
    } finally {
      busy = false;
      action.disabled = false;
    }
  });

  body.append(stateBox, when, action, feedback, el('p', 'ssp-note', T.autoNote));

  const signOut = el('button', 'ssp-secondary', 'साइन आउट');
  signOut.type = 'button';
  signOut.addEventListener('click', async () => {
    const { auth } = await getFirebase();
    await auth.signOut().catch(() => {});
    renderChoose(body);
  });
  body.append(signOut);

  paint(currentStatus);
  if (unsubscribe) unsubscribe();
  unsubscribe = watchShopStatus((status) => {
    currentStatus = status;
    paint(status);
  });
}

function open() {
  if (!panelEl) {
    panelEl = buildShell();
    document.body.append(panelEl);
  }
  panelEl.hidden = false;
  const body = panelEl.querySelector('#ssp-body');
  renderChoose(body);
}

function close() {
  if (panelEl) panelEl.hidden = true;
}

function mount() {
  const actions = document.querySelector('.p-topbar-actions');
  if (!actions) return;
  const btn = el('button', 'ssp-trigger', T.staff);
  btn.type = 'button';
  btn.setAttribute('aria-haspopup', 'dialog');
  btn.addEventListener('click', open);
  actions.append(btn);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
