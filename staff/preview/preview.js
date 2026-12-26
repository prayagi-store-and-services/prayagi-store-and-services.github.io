/* ==========================================================================
   Staff login — PREVIEW (mock). Koi network call nahi, koi data save nahi.
   Asli module (firebase/staff-login.js) ka look wahi CSS se aata hai, par
   backend ki jagah yahan ek mock hai: sahi OTP = 123456.
   ========================================================================== */
import {
  RESEND_SECONDS,
  cleanOtpInput,
  digitBoxes,
  formatCountdown,
  freshTries,
  isAutoSubmitReady,
  isValidPhone,
  maskPhone,
  normalizePhone,
  noteWrongTry,
  triesMessageHi,
} from '../../firebase/staff-login-flow.js';

const MOCK_OTP = '123456';

const T = {
  title: 'स्टाफ साइन इन',
  sub: 'जिस तरीके से आप पहले लॉगिन करते थे, वही चुनें।',
  choose: 'लॉगिन का तरीका चुनें',
  phoneLabel: 'मोबाइल नंबर (10 अंक)',
  phoneHint: 'स्टाफ सूची में जुड़ा नंबर डालें।',
  phoneTick: 'नंबर ठीक है',
  next: 'आगे बढ़ें',
  back: '← पीछे',
  previewTitle: 'आप कौन हैं?',
  previewConfirm: 'हाँ, यही मैं हूँ — OTP भेजें',
  roleAdmin: 'मालिक / एडमिन',
  otpTitle: 'OTP डालें',
  otpSub: 'WhatsApp पर 6 अंकों का कोड भेजा गया है (preview: 123456)।',
  resendIn: 'दोबारा भेजें',
  resendNow: 'दोबारा भेजें',
  resendWait: 'में उपलब्ध',
  otpValid: 'कोड 10 मिनट तक मान्य है।',
  doneTitle: 'लॉगिन हो गया',
  doneSub: 'असली साइट पर यहाँ डैशबोर्ड खुलेगा।',
  errPhone: '10 अंकों का सही मोबाइल नंबर डालें (6–9 से शुरू)।',
  errOtp: 'OTP गलत है।',
};

const LOCK_SVG = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4.5" y="10" width="15" height="10.5" rx="3"/><path d="M8.5 10V7.6a3.5 3.5 0 0 1 7 0V10"/><circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none"/></svg>';
const TICK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const BIG_TICK_SVG = '<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="21" stroke-width="2"/><path d="M14 24.5l7 7 13-14"/></svg>';

const root = document.getElementById('staff-login-root');

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

const state = { step: 'choose', phone: '', tries: freshTries(), otp: '', error: '', resendUntil: 0, timer: null };

function clearTimer() { if (state.timer) { clearInterval(state.timer); state.timer = null; } }

function go(step, patch = {}) {
  Object.assign(state, patch, { step });
  if (step !== 'otp') clearTimer();
  render();
}

function header() {
  return el('div', { class: 'sl-head' }, [
    el('span', { class: 'sl-lock', html: LOCK_SVG }),
    el('div', {}, [
      el('h2', { class: 'sl-title', text: T.title }),
      el('p', { class: 'sl-sub', html: state.phone ? `${T.sub}<br><span class="sl-masked">${maskPhone(state.phone)}</span>` : T.sub }),
    ]),
  ]);
}

function msg() {
  if (!state.error) return el('p', { class: 'sl-msg', role: 'status', 'aria-live': 'polite' });
  return el('p', { class: 'sl-msg is-bad', role: 'status', 'aria-live': 'polite', text: T[state.error] || state.error });
}

function renderChoose() {
  const opts = [
    { id: 'otp', label: 'मोबाइल OTP', note: 'WhatsApp OTP, कोई पासवर्ड नहीं' },
    { id: 'password', label: 'ईमेल और पासवर्ड', note: 'पासवर्ड के बाद OTP' },
    { id: 'google', label: 'Google', note: 'पुराना तरीका' },
    { id: 'passkey', label: 'पासकी', note: 'जल्द आ रहा है' }
  ];
  const list = el('div', { class: 'sl-opts' });
  for (const o of opts) {
    list.appendChild(el('button', {
      class: 'sl-opt', type: 'button', disabled: o.id === 'passkey' ? 'disabled' : undefined,
      onclick: () => { if (o.id === 'otp') go('phone', { error: '' }); }
    }, [
      el('span', { class: 'sl-opt-main' }, [
        el('span', { class: 'sl-opt-label', text: o.label }),
        el('span', { class: 'sl-opt-note', text: o.note }),
      ]),
      el('span', { class: 'sl-opt-arrow', text: o.id === 'passkey' ? '•' : '›' }),
    ]));
  }
  return el('div', {}, [
    header(),
    el('p', { class: 'sl-label', text: T.choose, style: 'margin-top:14px' }),
    list,
    msg(),
    el('p', { class: 'sl-foot', text: 'केवल स्टाफ और मालिक के लिए।' }),
  ]);
}

function renderPhone() {
  const hint = el('p', { class: 'sl-hint' }, [el('span', { class: 'sl-tick', html: TICK_SVG }), el('span', { text: T.phoneHint })]);
  const input = el('input', { class: 'sl-input', id: 'sl-phone', inputmode: 'numeric', maxlength: '10', autocomplete: 'tel', placeholder: '98XXXXXXXX', value: state.phone });
  const tick = hint.querySelector('.sl-tick');
  const note = hint.querySelector('span:last-child');
  const sync = () => {
    const ok = isValidPhone(input.value);
    input.classList.toggle('sl-field-ok', ok);
    tick.classList.toggle('is-on', ok);
    note.textContent = ok ? T.phoneTick : T.phoneHint;
  };
  input.addEventListener('input', () => { input.value = normalizePhone(input.value); state.phone = input.value; sync(); });
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); next(); } });
  const next = () => {
    if (!isValidPhone(state.phone)) { state.error = 'errPhone'; render(); return; }
    go('preview', { error: '' });
  };
  sync();
  return el('div', {}, [
    header(),
    el('div', { class: 'sl-field' }, [el('label', { class: 'sl-label', for: 'sl-phone', text: T.phoneLabel }), input, hint]),
    el('button', { class: 'sl-btn', type: 'button', text: T.next, onclick: next }),
    msg(),
    el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => go('choose', { error: '' }) })]),
  ]);
}

function renderPreview() {
  return el('div', {}, [
    header(),
    el('p', { class: 'sl-label', text: T.previewTitle, style: 'margin-top:14px' }),
    el('p', { class: 'sl-title', text: 'प्रयागी दीपक' }),
    el('p', { class: 'sl-sub', text: `${T.roleAdmin} · ${maskPhone(state.phone)}` }),
    el('button', {
      class: 'sl-btn', type: 'button', text: T.previewConfirm,
      onclick: () => { state.resendUntil = Date.now() + RESEND_SECONDS * 1000; go('otp', { error: '', otp: '' }); }
    }),
    msg(),
    el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => go('phone', { error: '' }) })]),
  ]);
}

function renderOtp() {
  const wrap = el('div', { class: 'sl-otp', role: 'group', 'aria-label': T.otpTitle });
  const inputs = [];
  const boxes = digitBoxes(state.otp);
  for (let i = 0; i < boxes.length; i += 1) {
    const input = el('input', { class: 'sl-digit', inputmode: 'numeric', maxlength: '1', autocomplete: i === 0 ? 'one-time-code' : 'off', 'aria-label': `OTP अंक ${i + 1}`, value: boxes[i] });
    inputs.push(input);
    wrap.appendChild(input);
  }
  const value = () => inputs.map((i) => i.value).join('');
  const focusAt = (i) => { if (inputs[i]) { inputs[i].focus(); inputs[i].select(); } };
  const submit = () => { if (state.locked) return; const code = value(); if (!isAutoSubmitReady(code)) return; check(code); };
  const clearErr = () => {
    if (!state.error) return;
    state.error = '';
    const m = document.querySelector('.sl-msg');
    if (m) { m.textContent = ''; m.classList.remove('is-bad'); }
    const t = document.querySelector('.sl-tries');
    if (t) t.textContent = T.otpValid;
    const tickEl = document.querySelector('.sl-hint .sl-tick');
    if (tickEl) { tickEl.classList.add('is-on'); tickEl.innerHTML = TICK_SVG; }
  };
  const check = (code) => {
    if (code === MOCK_OTP) { clearErr(); wrap.classList.remove('is-bad'); wrap.classList.add('is-ok'); setTimeout(() => go('done'), 600); return; }
    state.tries = noteWrongTry(state.tries);
    state.otp = '';
    state.error = state.tries.left <= 0 ? 'कोशिशें पूरी — 10 मिनट बाद फिर कोशिश करें।' : T.errOtp;
    render();
  };
  inputs.forEach((input, i) => {
    input.addEventListener('input', () => {
      input.value = cleanOtpInput(input.value, 1);
      state.otp = value();
      if (input.value && i < inputs.length - 1) focusAt(i + 1);
      wrap.classList.remove('is-bad', 'is-ok');
      clearErr();
      if (isAutoSubmitReady(value())) submit();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && !input.value && i > 0) focusAt(i - 1);
      else if (e.key === 'ArrowLeft' && i > 0) focusAt(i - 1);
      else if (e.key === 'ArrowRight' && i < inputs.length - 1) focusAt(i + 1);
      else if (e.key === 'Enter') { e.preventDefault(); submit(); }
    });
    input.addEventListener('paste', (e) => {
      e.preventDefault();
      const text = cleanOtpInput((e.clipboardData || window.clipboardData).getData('text'));
      if (!text) return;
      for (let k = 0; k < inputs.length; k += 1) inputs[k].value = text[k] || '';
      state.otp = value();
      focusAt(Math.min(text.length, inputs.length - 1));
      if (isAutoSubmitReady(value())) submit();
    });
  });
  if (state.error) wrap.classList.add('is-bad');
  setTimeout(() => focusAt(state.otp.length), 30);
  const hint = el('p', { class: 'sl-hint' }, [
    el('span', { class: 'sl-tick' + (state.error ? '' : ' is-on'), html: state.error ? '' : TICK_SVG }),
    el('span', { class: 'sl-tries', text: state.error ? triesMessageHi(state.tries.left) : T.otpValid }),
  ]);
  const resend = el('p', { class: 'sl-resend' });
  const paint = () => {
    const left = Math.ceil((state.resendUntil - Date.now()) / 1000);
    if (left > 0) { resend.textContent = `${T.resendIn} ${formatCountdown(left)} ${T.resendWait}`; return; }
    resend.textContent = '';
    resend.appendChild(el('button', {
      class: 'sl-btn-link', type: 'button', text: T.resendNow,
      onclick: () => { state.resendUntil = Date.now() + RESEND_SECONDS * 1000; paint(); }
    }));
  };
  clearTimer();
  state.timer = setInterval(paint, 1000);
  paint();
  return el('div', {}, [
    header(),
    el('p', { class: 'sl-label', text: T.otpTitle, style: 'margin-top:14px' }),
    el('p', { class: 'sl-sub', text: T.otpSub }),
    wrap, hint, msg(), resend,
    el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => { clearTimer(); go('preview', { error: '', otp: '' }); } })]),
  ]);
}

function renderDone() {
  return el('div', {}, [
    el('div', { class: 'sl-done-tick', html: BIG_TICK_SVG }),
    el('h2', { class: 'sl-title', text: T.doneTitle, style: 'text-align:center' }),
    el('p', { class: 'sl-sub', text: T.doneSub, style: 'text-align:center' }),
  ]);
}

const VIEWS = { choose: renderChoose, phone: renderPhone, preview: renderPreview, otp: renderOtp, done: renderDone };

function render() {
  const card = el('div', { class: 'sl-card' + (state.step === 'done' ? ' is-done' : '') });
  card.appendChild((VIEWS[state.step] || renderChoose)());
  root.replaceChildren(el('div', { class: 'sl-shell' }, [card]));
}

document.getElementById('pv-reset')?.addEventListener('click', () => {
  clearTimer();
  Object.assign(state, { step: 'choose', phone: '', tries: freshTries(), otp: '', error: '', resendUntil: 0 });
  render();
});

render();
