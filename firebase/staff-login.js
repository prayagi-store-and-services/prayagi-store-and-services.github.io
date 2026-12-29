/* ==========================================================================
   Staff login UI — chaar option (mobile OTP / email+password / Google / passkey)
   Feature flag: firebase/staff-login-config.json
   Flag off  -> ye module kuch nahi karta; /staff/ purane Google sign-in par chalta hai.
   Flag on   -> card render hota hai, Google button wahi purana rehta hai.

   Server sach: worker (prayagi-otp) /staff/check, /otp/send, /otp/verify,
   /staff/password/{salt,state,set,verify,change,reset}. Plaintext password
   browser me hi PBKDF2 me badalta hai (firebase/staff-password.js).
   ========================================================================== */
import { OTP_CONFIG } from './otp-config.js';
import { signInWithOtpToken } from './core.js';
import { requestOtpGuarded, verifyOtpGuarded } from './otp-guard.js';
import {
  PASSWORD_RULES,
  passwordProblem,
  passwordState,
  resetPassword,
  setPassword,
  withDerived,
} from './staff-password.js';
import {
  RESEND_SECONDS,
  digitBoxes,
  cleanOtpInput,
  enabledOptions,
  formatCountdown,
  isAutoSubmitReady,
  isValidPhone,
  maskPhone,
  normalizeConfig,
  normalizePhone,
  noteWrongTry,
  freshTries,
  resolveOtpVerify,
  resolvePasswordVerify,
  resolveStaffCheck,
  triesAt,
  triesMessageHi,
} from './staff-login-flow.js';

const CONFIG_URL = '/firebase/staff-login-config.json';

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
  roleStaff: 'स्टाफ',
  otpTitle: 'OTP डालें',
  otpSub: 'WhatsApp पर 6 अंकों का कोड भेजा गया है।',
  resendIn: 'दोबारा भेजें',
  resendNow: 'दोबारा भेजें',
  resendWait: 'में उपलब्ध',
  otpValid: 'कोड 10 मिनट तक मान्य है।',
  pwLabel: 'पासवर्ड',
  pwLogin: 'पासवर्ड से आगे बढ़ें',
  pwForgot: 'पासवर्ड भूल गए? OTP से लॉगिन करें',
  pwSetTitle: 'पहली बार लॉगिन — पासवर्ड बनाएँ',
  pwSetSub: 'अगली बार पासवर्ड + OTP से लॉगिन होगा। पासवर्ड 8 से 30 अक्षर।',
  pwNew: 'नया पासवर्ड',
  pwConfirm: 'पासवर्ड दोबारा',
  pwShow: 'दिखाएँ',
  pwHide: 'छिपाएँ',
  pwSave: 'पासवर्ड सेव करें',
  doneTitle: 'लॉगिन हो गया',
  doneSub: 'डैशबोर्ड खुल रहा है…',
  googleHint: 'नीचे वाले Google बटन से लॉगिन करें (पुराना तरीका)।',
  passkeyHint: 'पासकी अभी बन रहा है — तब तक OTP या पासवर्ड चुनें।',
  errPhone: '10 अंकों का सही मोबाइल नंबर डालें (6–9 से शुरू)।',
  errNotStaff: 'यह नंबर स्टाफ सूची में नहीं है। मालिक से अपना नंबर जुड़वाएँ।',
  errCheck: 'अभी जाँच नहीं हो सकी। कृपया दोबारा कोशिश करें।',
  errOtp: 'OTP गलत है।',
  errSend: 'OTP नहीं भेजा जा सका। थोड़ी देर बाद कोशिश करें।',
  errNotReady: 'सर्वर पर OTP सेवा अभी चालू नहीं है — मालिक को बताएँ।',
  errSignIn: 'लॉगिन पूरा नहीं हो सका। दोबारा कोशिश करें।',
  errPwWrong: 'पासवर्ड गलत है।',
  errPwNotSet: 'इस नंबर पर पासवर्ड सेट नहीं है — OTP से लॉगिन करें।',
  errPwBlocked: '5 गलत कोशिशें — 10 मिनट बाद कोशिश करें।',
  errPwShort: `पासवर्ड कम से कम ${PASSWORD_RULES.minLength} अक्षर का हो।`,
  errPwLong: `पासवर्ड ${PASSWORD_RULES.maxLength} अक्षर से ज़्यादा नहीं हो सकता।`,
  errPwMismatch: 'दोनों पासवर्ड एक जैसे नहीं हैं।',
  errPwSave: 'पासवर्ड सेव नहीं हो सका। दोबारा कोशिश करें।',
  errConfig: 'सर्वर सेटिंग नहीं मिली — पुराने Google लॉगिन का इस्तेमाल करें।',
};

/* ---------- helpers ------------------------------------------------------ */

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'html') node.innerHTML = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else node.setAttribute(key, String(value));
  }
  for (const child of [].concat(children)) {
    if (child === null || child === undefined || child === false) continue;
    node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
  }
  return node;
}

const LOCK_SVG = '<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4.5" y="10" width="15" height="10.5" rx="3"/><path d="M8.5 10V7.6a3.5 3.5 0 0 1 7 0V10"/><circle cx="12" cy="15" r="1.3" fill="currentColor" stroke="none"/></svg>';
const TICK_SVG = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12.5l5 5L20 6.5"/></svg>';
const BIG_TICK_SVG = '<svg viewBox="0 0 48 48" width="56" height="56" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="21" stroke-width="2"/><path d="M14 24.5l7 7 13-14"/></svg>';

async function postWorker(path, body) {
  const base = String(OTP_CONFIG.endpointUrl || '').replace(/\/+$/, '');
  if (!base) return { status: 'blocked', reason: 'not_configured' };
  try {
    const res = await fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    const data = await res.json().catch(() => ({}));
    return { ...data, httpStatus: res.status };
  } catch {
    return { status: 'blocked', reason: 'network' };
  }
}

async function loadConfig() {
  try {
    const res = await fetch(CONFIG_URL, { cache: 'no-store' });
    if (!res.ok) return normalizeConfig({ enabled: false });
    return normalizeConfig(await res.json());
  } catch {
    return normalizeConfig({ enabled: false });
  }
}

/* ---------- mount -------------------------------------------------------- */

export async function mountStaffLogin(doc = document) {
  const root = doc.getElementById('staff-login-root');
  if (!root) return { enabled: false, reason: 'no_root' };
  const config = await loadConfig();
  if (!config.enabled) return { enabled: false, reason: 'flag_off' };

  const options = enabledOptions(config);
  const gsi = doc.getElementById('gsi-slot');
  if (gsi) gsi.hidden = true;
  root.hidden = false;

  const state = {
    step: 'choose',
    method: '',
    phone: '',
    staffId: '',
    name: '',
    role: 'staff',
    tries: freshTries(),
    resendUntil: 0,
    reset: false,
    error: '',
    busy: false,
    otp: '',
    timer: null,
  };

  function clearTimer() {
    if (state.timer) {
      clearInterval(state.timer);
      state.timer = null;
    }
  }

  function go(step, patch = {}) {
    Object.assign(state, patch, { step });
    if (step !== 'otp') clearTimer();
    render();
  }

  function setError(code) {
    state.error = code || '';
    render();
  }

  /* ---- shared pieces ---- */
  function header(subText) {
    return el('div', { class: 'sl-head' }, [
      el('span', { class: 'sl-lock', html: LOCK_SVG }),
      el('div', {}, [
        el('h2', { class: 'sl-title', text: T.title }),
        el('p', { class: 'sl-sub', html: subText || T.sub }),
      ]),
    ]);
  }

  function maskedLine() {
    if (!state.phone) return T.sub;
    return `${T.sub}<br><span class="sl-masked">${maskPhone(state.phone)}</span>`;
  }

  function phoneField(onNext) {
    const hint = el('p', { class: 'sl-hint' }, [el('span', { class: 'sl-tick', html: TICK_SVG }), el('span', { text: T.phoneHint })]);
    const input = el('input', {
      class: 'sl-input',
      id: 'sl-phone',
      inputmode: 'numeric',
      maxlength: '10',
      autocomplete: 'tel',
      placeholder: '98XXXXXXXX',
      value: state.phone,
    });
    const tick = hint.querySelector('.sl-tick');
    const note = hint.querySelector('span:last-child');
    const sync = () => {
      const ok = isValidPhone(input.value);
      input.classList.toggle('sl-field-ok', ok);
      tick.classList.toggle('is-on', ok);
      note.textContent = ok ? T.phoneTick : T.phoneHint;
    };
    input.addEventListener('input', () => {
      input.value = normalizePhone(input.value);
      state.phone = input.value;
      sync();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); onNext(); }
    });
    sync();
    return el('div', { class: 'sl-field' }, [
      el('label', { class: 'sl-label', for: 'sl-phone', text: T.phoneLabel }),
      input,
      hint,
    ]);
  }

  function msgLine() {
    if (!state.error) return el('p', { class: 'sl-msg', role: 'status', 'aria-live': 'polite' });
    const text = T[state.error] || state.error;
    return el('p', { class: 'sl-msg is-bad', role: 'status', 'aria-live': 'polite', text });
  }

  /* ---- steps ---- */
  function renderChoose() {
    const list = el('div', { class: 'sl-opts' });
    for (const opt of options) {
      const soon = opt.id === 'passkey';
      list.appendChild(el('button', {
        class: 'sl-opt',
        type: 'button',
        disabled: soon ? 'disabled' : undefined,
        onclick: () => {
          if (soon) return;
          if (opt.id === 'google') {
            if (gsi) gsi.hidden = false;
            state.method = 'google';
            setError('');
            render();
            return;
          }
          go('phone', { method: opt.id, error: '' });
        },
      }, [
        el('span', { class: 'sl-opt-main' }, [
          el('span', { class: 'sl-opt-label', text: opt.labelHi }),
          el('span', { class: 'sl-opt-note', text: soon ? T.passkeyHint : opt.noteHi }),
        ]),
        el('span', { class: 'sl-opt-arrow', text: soon ? '•' : '›' }),
      ]));
    }
    return el('div', {}, [
      header(maskedLine()),
      el('p', { class: 'sl-label', text: T.choose, style: 'margin-top:14px' }),
      list,
      state.method === 'google' ? el('p', { class: 'sl-hint', text: T.googleHint }) : null,
      msgLine(),
      el('p', { class: 'sl-foot', text: 'केवल स्टाफ और मालिक के लिए।' }),
    ]);
  }

  function renderPhone() {
    const next = async () => {
      if (!isValidPhone(state.phone)) { setError('errPhone'); return; }
      state.busy = true;
      render();
      const res = await postWorker('/staff/check', { phone: normalizePhone(state.phone) });
      state.busy = false;
      const out = resolveStaffCheck(res);
      if (out.step === 'preview') {
        go('preview', { name: out.name, role: out.role, staffId: out.id, error: '' });
      } else {
        setError(out.error === 'not_staff' ? 'errNotStaff' : 'errCheck');
      }
    };
    return el('div', {}, [
      header(maskedLine()),
      phoneField(next),
      el('button', { class: 'sl-btn', type: 'button', text: state.busy ? '…' : T.next, disabled: state.busy ? 'disabled' : undefined, onclick: next }),
      msgLine(),
      el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => go('choose', { error: '' }) })]),
    ]);
  }

  function renderPreview() {
    const send = async () => {
      state.busy = true;
      render();
      /* Number server staff list se nikalta hai: staffId bhejte hain, phone nahi. */
      const res = await requestOtpGuarded({ staffId: state.staffId, phone: normalizePhone(state.phone), purpose: 'login' });
      state.busy = false;
      if (res.status === 'sent' || res.status === 'ok') {
        state.resendUntil = Date.now() + RESEND_SECONDS * 1000;
        go('otp', { error: '', otp: '' });
      } else if (res.reason === 'not_configured') {
        setError('errNotReady');
      } else {
        setError(res.reason === 'invalid_input' ? 'errPhone' : 'errSend');
      }
    };
    const roleText = String(state.role || 'staff').toLowerCase() === 'admin' || state.role === 'owner' ? T.roleAdmin : T.roleStaff;
    return el('div', {}, [
      header(maskedLine()),
      el('p', { class: 'sl-label', text: T.previewTitle, style: 'margin-top:14px' }),
      el('p', { class: 'sl-title', text: state.name || '—' }),
      el('p', { class: 'sl-sub', text: `${roleText} · ${maskPhone(state.phone)}` }),
      el('button', { class: 'sl-btn', type: 'button', text: state.busy ? '…' : T.previewConfirm, disabled: state.busy ? 'disabled' : undefined, onclick: send }),
      msgLine(),
      el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => go('phone', { error: '' }) })]),
    ]);
  }

  /* Galat code ke baad naya digit bharte hi purana error hata do. */
  function clearOtpError() {
    if (!state.error) return;
    state.error = '';
    const m = root.querySelector('.sl-msg');
    if (m) { m.textContent = ''; m.classList.remove('is-bad'); }
    const t = root.querySelector('.sl-tries');
    if (t) t.textContent = T.otpValid;
    const tickEl = root.querySelector('.sl-hint .sl-tick');
    if (tickEl) { tickEl.classList.add('is-on'); tickEl.innerHTML = TICK_SVG; }
  }

  function otpBoxes() {
    const wrap = el('div', { class: 'sl-otp', role: 'group', 'aria-label': T.otpTitle });
    const inputs = [];
    const boxes = digitBoxes(state.otp);
    for (let i = 0; i < boxes.length; i += 1) {
      const input = el('input', {
        class: 'sl-digit',
        inputmode: 'numeric',
        maxlength: '1',
        autocomplete: i === 0 ? 'one-time-code' : 'off',
        'aria-label': `OTP अंक ${i + 1}`,
        value: boxes[i],
      });
      inputs.push(input);
      wrap.appendChild(input);
    }
    const value = () => inputs.map((i) => i.value).join('');
    const focusAt = (i) => { if (inputs[i]) { inputs[i].focus(); inputs[i].select(); } };
    const submit = () => { if (isAutoSubmitReady(value())) verify(value()); };

    inputs.forEach((input, i) => {
      input.addEventListener('input', () => {
        input.value = cleanOtpInput(input.value, 1);
        state.otp = value();
        if (input.value && i < inputs.length - 1) focusAt(i + 1);
        wrap.classList.remove('is-bad');
        clearOtpError();
        if (isAutoSubmitReady(value())) submit();
      });
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !input.value && i > 0) { focusAt(i - 1); }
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
    setTimeout(() => focusAt(state.otp.length >= inputs.length ? inputs.length - 1 : state.otp.length), 30);
    return { wrap, inputs };
  }

  async function verify(code) {
    if (state.busy) return;
    state.busy = true;
    render();
    const res = await verifyOtpGuarded({ staffId: state.staffId, phone: normalizePhone(state.phone), purpose: 'login', otp: code });
    const out = resolveOtpVerify(res, triesAt(state.tries));
    state.tries = out.tries;
    state.busy = false;
    if (!out.ok) {
      state.otp = '';
      state.error = out.reason === 'otp_invalid' ? 'errOtp' : (out.reason === 'not_configured' ? 'errNotReady' : 'errOtp');
      render();
      return;
    }
    try {
      await signInWithOtpToken(out.customToken);
    } catch {
      setError('errSignIn');
      return;
    }
    /* Pehli baar: password set karna zaroori (worker par OTP marker 10 min tak hai). */
    const st = await passwordState(state.phone);
    const mustSet = st.status === 'ok' && st.set === false;
    if (mustSet) { go('password-set', { error: '' }); return; }
    go('done', { error: '' });
    setTimeout(() => window.location.reload(), 700);
  }

  function renderOtp() {
    const { wrap } = otpBoxes();
    if (state.error) wrap.classList.add('is-bad');
    const hint = el('p', { class: 'sl-hint' }, [
      el('span', { class: 'sl-tick' + (state.error ? '' : ' is-on'), html: state.error ? '' : TICK_SVG }),
      el('span', { class: 'sl-tries', text: state.error ? triesMessageHi(state.tries.left) : T.otpValid }),
    ]);
    const resend = el('p', { class: 'sl-resend' });
    const paintResend = () => {
      const left = Math.ceil((state.resendUntil - Date.now()) / 1000);
      if (left > 0) {
        resend.textContent = `${T.resendIn} ${formatCountdown(left)} ${T.resendWait}`;
        return;
      }
      resend.textContent = '';
      resend.appendChild(el('button', {
        class: 'sl-btn-link',
        type: 'button',
        text: T.resendNow,
        onclick: async () => {
          const res = await requestOtpGuarded({ phone: normalizePhone(state.phone), purpose: 'login' });
          if (res.status === 'sent' || res.status === 'ok') {
            state.resendUntil = Date.now() + RESEND_SECONDS * 1000;
            setError('');
          } else {
            setError('errSend');
          }
        },
      }));
    };
    clearTimer();
    state.timer = setInterval(paintResend, 1000);
    paintResend();
    return el('div', {}, [
      header(maskedLine()),
      el('p', { class: 'sl-label', text: T.otpTitle, style: 'margin-top:14px' }),
      el('p', { class: 'sl-sub', text: T.otpSub }),
      wrap,
      hint,
      msgLine(),
      resend,
      el('div', { class: 'sl-back' }, [el('button', { class: 'sl-btn-link', type: 'button', text: T.back, onclick: () => { clearTimer(); go('preview', { error: '', otp: '' }); } })]),
    ]);
  }

  function renderPassword() {
    const hint = el('p', { class: 'sl-hint' }, [el('span', { class: 'sl-tick', html: TICK_SVG }), el('span', { text: '' })]);
    const input = el('input', { class: 'sl-input', id: 'sl-pw', type: 'password', autocomplete: 'current-password', value: '' });
    const tick = hint.querySelector('.sl-tick');
    const note = hint.querySelector('span:last-child');
    input.addEventListener('input', () => {
      const ok = input.value.length >= PASSWORD_RULES.minLength;
      input.classList.toggle('sl-field-ok', ok);
      tick.classList.toggle('is-on', ok);
      note.textContent = ok ? T.phoneTick : '';
    });
    const submit = async () => {
      if (state.busy) return;
      if (!input.value) { setError('errPwWrong'); return; }
      state.busy = true;
      render();
      const res = await withDerived(normalizePhone(state.phone), input.value, (derived) =>
        postWorker('/staff/password/verify', { phone: normalizePhone(state.phone), derived }));
      state.busy = false;
      const out = resolvePasswordVerify(res, triesAt(state.tries));
      state.tries = out.tries;
      if (out.step === 'otp') {
        state.resendUntil = Date.now() + RESEND_SECONDS * 1000;
        const sent = await requestOtpGuarded({ phone: normalizePhone(state.phone), purpose: 'login' });
        if (sent.status !== 'sent' && sent.status !== 'ok') { setError('errSend'); return; }
        go('otp', { error: '', otp: '' });
        return;
      }
      const map = {
        wrong: 'errPwWrong',
        not_set: 'errPwNotSet',
        blocked: 'errPwBlocked',
        not_configured: 'errNotReady',
      };
      state.error = map[out.error] || 'errPwWrong';
      render();
    };
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
    return el('div', {}, [
      header(maskedLine()),
      el('div', { class: 'sl-field' }, [
        el('label', { class: 'sl-label', for: 'sl-pw', text: T.pwLabel }),
        input,
        hint,
      ]),
      el('button', { class: 'sl-btn', type: 'button', text: state.busy ? '…' : T.pwLogin, disabled: state.busy ? 'disabled' : undefined, onclick: submit }),
      msgLine(),
      el('div', { class: 'sl-back' }, [
        el('button', {
          class: 'sl-btn-link', type: 'button', text: T.pwForgot,
          onclick: () => { state.reset = true; state.resendUntil = Date.now() + RESEND_SECONDS * 1000;
            requestOtpGuarded({ phone: normalizePhone(state.phone), purpose: 'login' }).then((r) => {
              if (r.status === 'sent' || r.status === 'ok') go('otp', { error: '', otp: '' });
              else setError('errSend');
            }); },
        }),
      ]),
    ]);
  }

  function renderPasswordSet() {
    const show = { on: false };
    const hint = el('p', { class: 'sl-hint' }, [el('span', { class: 'sl-tick', html: TICK_SVG }), el('span', { text: '' })]);
    const pw = el('input', { class: 'sl-input', id: 'sl-pw-new', type: 'password', autocomplete: 'new-password', maxlength: String(PASSWORD_RULES.maxLength) });
    const pw2 = el('input', { class: 'sl-input', id: 'sl-pw-confirm', type: 'password', autocomplete: 'new-password', maxlength: String(PASSWORD_RULES.maxLength) });
    const tick = hint.querySelector('.sl-tick');
    const note = hint.querySelector('span:last-child');
    const toggle = el('button', {
      class: 'sl-btn-link', type: 'button', text: T.pwShow,
      onclick: () => {
        show.on = !show.on;
        pw.type = show.on ? 'text' : 'password';
        pw2.type = show.on ? 'text' : 'password';
        toggle.textContent = show.on ? T.pwHide : T.pwShow;
      },
    });
    const sync = () => {
      const problem = passwordProblem(pw.value, pw2.value);
      const ok = pw.value.length >= PASSWORD_RULES.minLength && !problem;
      pw.classList.toggle('sl-field-ok', ok);
      tick.classList.toggle('is-on', ok);
      note.textContent = ok ? T.phoneTick : '';
      return problem;
    };
    pw.addEventListener('input', sync);
    pw2.addEventListener('input', sync);
    const save = async () => {
      if (state.busy) return;
      const problem = sync();
      if (problem) {
        setError(problem === 'password_mismatch' ? 'errPwMismatch' : (problem === 'password_too_long' ? 'errPwLong' : 'errPwShort'));
        return;
      }
      state.busy = true;
      render();
      const run = state.reset
        ? (derived) => resetPassword(normalizePhone(state.phone), derived)
        : (derived) => setPassword(normalizePhone(state.phone), derived);
      const res = await withDerived(normalizePhone(state.phone), pw.value, run);
      state.busy = false;
      if (res.status === 'ok') {
        state.reset = false;
        go('done', { error: '' });
        setTimeout(() => window.location.reload(), 700);
        return;
      }
      const map = { not_configured: 'errNotReady', otp_required: 'errPwSave', password_exists: 'errPwSave' };
      state.error = map[res.reason] || 'errPwSave';
      render();
    };
    return el('div', {}, [
      header(maskedLine()),
      el('p', { class: 'sl-label', text: T.pwSetTitle, style: 'margin-top:14px' }),
      el('p', { class: 'sl-sub', text: T.pwSetSub }),
      el('div', { class: 'sl-field' }, [el('label', { class: 'sl-label', for: 'sl-pw-new', text: T.pwNew }), pw]),
      el('div', { class: 'sl-field' }, [el('label', { class: 'sl-label', for: 'sl-pw-confirm', text: T.pwConfirm }), pw2]),
      hint,
      el('div', { class: 'sl-row' }, [toggle]),
      el('button', { class: 'sl-btn', type: 'button', text: state.busy ? '…' : T.pwSave, disabled: state.busy ? 'disabled' : undefined, onclick: save }),
      msgLine(),
    ]);
  }

  function renderDone() {
    return el('div', {}, [
      el('div', { class: 'sl-done-tick', html: BIG_TICK_SVG }),
      el('h2', { class: 'sl-title', text: T.doneTitle, style: 'text-align:center' }),
      el('p', { class: 'sl-sub', text: T.doneSub, style: 'text-align:center' }),
    ]);
  }

  const VIEWS = {
    choose: renderChoose,
    phone: renderPhone,
    preview: renderPreview,
    otp: renderOtp,
    password: renderPassword,
    'password-set': renderPasswordSet,
    done: renderDone,
  };

  function render() {
    const card = el('div', { class: 'sl-card' + (state.step === 'done' ? ' is-done' : '') });
    const view = (VIEWS[state.step] || renderChoose)();
    if (view) card.appendChild(view);
    const shell = el('div', { class: 'sl-shell' }, [card]);
    root.replaceChildren(shell);
  }

  render();
  return { enabled: true, options: options.map((o) => o.id) };
}

/* Flag on hone par khud mount; off hone par chup-chaap kuch nahi. */
if (typeof document !== 'undefined') {
  const boot = () => { mountStaffLogin(document).catch(() => {}); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
