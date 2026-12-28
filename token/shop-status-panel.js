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
  normalizeMobile,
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

/* Staff list server se aati hai (worker /staff/list, Firestore staff_allowlist se).
   Hardcoded list nahi: naya staff jodte hi yahan dikhega. */
async function fetchStaffList() {
  const url = `${OTP_CONFIG.endpointUrl}/staff/list`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
    cache: 'no-store',
  });
  if (!res.ok) throw new Error('staff_list_failed');
  const data = await res.json();
  if (!Array.isArray(data.staff)) throw new Error('staff_list_bad');
  return data.staff;
}

/* Server sirf masked number deta hai. OTP verify aaj phone leta hai, isliye
   masked number se phone public staff file me dhoondhte hain (wo file worker ka
   fallback bhi hai). Naya staff jo file me nahi hai, uske liye saaf message. */
async function phoneForMasked(masked) {
  try {
    const res = await fetch('/data/staff-allowlist.json', { cache: 'no-store' });
    const data = await res.json();
    const hit = (data.staff || []).find((s) => maskMobile(s.phone) === masked);
    return hit ? normalizeMobile(hit.phone) : '';
  } catch (err) {
    return '';
  }
}

function renderChoose(body) {
  body.replaceChildren();
  body.append(el('p', 'ssp-lead', 'अपना स्टाफ नंबर चुनें'));
  body.append(el('p', 'ssp-note', 'सिर्फ़ पहले से जुड़े स्टाफ नंबर यहाँ दिखते हैं। OTP उसी नंबर पर WhatsApp पर आएगा।'));

  const list = el('div', 'ssp-staff-list');
  list.setAttribute('role', 'list');
  const status = el('p', 'ssp-note', 'स्टाफ सूची लोड हो रही है…');
  body.append(list, status);

  const render = (staff) => {
    list.replaceChildren();
    if (!staff.length) {
      status.textContent = 'स्टाफ सूची खाली है। दुकान के मालिक से नंबर जुड़वाएँ।';
      return;
    }
    status.textContent = '';
    staff.forEach((row) => {
      const btn = el('button', 'ssp-staff', null);
      btn.type = 'button';
      btn.setAttribute('role', 'listitem');
      btn.append(el('span', 'ssp-staff-name', row.name || 'Staff'));
      btn.append(el('span', 'ssp-staff-num', row.masked || ''));
      btn.addEventListener('click', () => chooseStaff(body, row));
      list.append(btn);
    });
    body.append(el('p', 'ssp-note', 'अपना नंबर सूची में नहीं है? दुकान के मालिक से नंबर जुड़वाएँ।'));
  };

  fetchStaffList()
    .then(render)
    .catch(() => {
      list.replaceChildren();
      status.textContent = 'स्टाफ सूची लोड नहीं हुई, दोबारा कोशिश करें।';
      const retry = el('button', 'ssp-primary', 'दोबारा कोशिश करें');
      retry.type = 'button';
      retry.addEventListener('click', () => renderChoose(body));
      body.append(retry);
    });
}

async function chooseStaff(body, row) {
  if (busy) return;
  busy = true;
  body.replaceChildren(el('p', 'ssp-lead', `${T.sending} (${row.masked || ''})`));
  const phone = await phoneForMasked(row.masked);
  busy = false;
  if (!phone) {
    body.replaceChildren(
      el('p', 'ssp-lead', 'यह स्टाफ अभी लॉगिन के लिए तैयार नहीं है।'),
      el('p', 'ssp-note', 'दुकान के मालिक से कहें कि नंबर स्टाफ सूची में जोड़ दें।')
    );
    return;
  }
  sendOtp(body, { phone, label: row.name, staffId: row.id });
}

async function sendOtp(body, staff) {
  if (busy) return;
  busy = true;
  body.replaceChildren(el('p', 'ssp-lead', `${T.sending} (${maskMobile(staff.phone)})`));
  if (staff.label) body.append(el('p', 'ssp-note', staff.label));
  const result = await requestOtpGuarded({ phone: staff.phone, staffId: staff.staffId, purpose: 'login' });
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
