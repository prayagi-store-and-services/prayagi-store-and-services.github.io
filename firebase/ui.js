/* Shared UI helpers: bilingual HI/EN state, official Google Sign-In button,
 * and custom accessible confirmation modal (never uses window.alert / window.confirm).
 */
import { pickLocale } from './domain.js';

const LANG_KEY = 'prayagi_lang';

export function getLang() {
  try {
    return pickLocale(localStorage.getItem(LANG_KEY) || 'en');
  } catch {
    return 'en';
  }
}

export function setLang(code) {
  const next = pickLocale(code);
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch {}
  document.documentElement.lang = next;
  try {
    window.dispatchEvent(new CustomEvent('prayagi:lang-change', { detail: { lang: next } }));
  } catch {}
  return next;
}

export function toggleLang() {
  return setLang(getLang() === 'en' ? 'hi' : 'en');
}

export function mountLangToggle(container, onChange) {
  if (!container) return;
  const render = () => {
    const lang = getLang();
    const nextCode = lang === 'en' ? 'hi' : 'en';
    container.replaceChildren();
    container.classList.add('lang-toggle');
    container.setAttribute('role', 'group');
    container.setAttribute('aria-label', lang === 'en' ? 'Switch language' : 'भाषा बदलें');

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'lang-pill is-on lang-one-click';
    btn.textContent = nextCode === 'hi' ? 'हिंदी' : 'English';
    btn.setAttribute('title', nextCode === 'hi' ? 'Switch to Hindi' : 'अंग्रेज़ी में देखें');
    btn.setAttribute('aria-label', nextCode === 'hi' ? 'Switch language to Hindi' : 'भाषा अंग्रेज़ी में बदलें');
    btn.addEventListener('click', () => {
      const updated = toggleLang();
      render();
      if (onChange) onChange(updated);
    });
    container.appendChild(btn);
  };
  document.documentElement.lang = getLang();
  render();
}

export function createGoogleSignInButton(label = 'Sign in with Google', onClick) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'gsi-material-button';
  btn.innerHTML =
    '<div class="gsi-material-button-state"></div>' +
    '<div class="gsi-material-button-content-wrapper">' +
      '<div class="gsi-material-button-icon">' +
        '<svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true">' +
          '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"></path>' +
          '<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"></path>' +
          '<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"></path>' +
          '<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"></path>' +
          '<path fill="none" d="M0 0h48v48H0z"></path>' +
        '</svg>' +
      '</div>' +
      '<span class="gsi-material-button-contents"></span>' +
    '</div>';
  btn.querySelector('.gsi-material-button-contents').textContent = label;
  if (onClick) btn.addEventListener('click', onClick);
  return btn;
}

export function confirmAction({
  title = 'पुष्टि करें / Confirm',
  message = '',
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
}) {
  return new Promise((resolve) => {
    const dialog = document.createElement('dialog');
    dialog.className = 'p-modal';
    dialog.setAttribute('aria-modal', 'true');

    const h = document.createElement('h3');
    h.className = 'p-modal-title';
    h.textContent = title;

    const p = document.createElement('p');
    p.className = 'p-modal-body';
    p.textContent = message;

    const actions = document.createElement('div');
    actions.className = 'p-modal-actions';

    const cancelBtn = document.createElement('button');
    cancelBtn.type = 'button';
    cancelBtn.className = 'p-btn p-btn-ghost';
    cancelBtn.textContent = cancelLabel;

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = danger ? 'p-btn p-btn-danger' : 'p-btn p-btn-primary';
    okBtn.textContent = confirmLabel;

    const close = (val) => {
      try { dialog.close(); } catch {}
      dialog.remove();
      resolve(val);
    };

    cancelBtn.addEventListener('click', () => close(false));
    okBtn.addEventListener('click', () => close(true));
    dialog.addEventListener('cancel', (e) => {
      e.preventDefault();
      close(false);
    });

    actions.append(cancelBtn, okBtn);
    dialog.append(h, p, actions);
    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
    }
    okBtn.focus();
  });
}

export function fmtBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1048576) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1048576).toFixed(2)} MB`;
}

export function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined && text !== null) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
