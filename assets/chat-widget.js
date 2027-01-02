/* Netra AI (नेत्रा AI) — customer support chat widget for Prayagi Store & Services.
 * - Simple Hindi (Devanagari) by default; switches naturally to English/Hinglish.
 * - Zero Firestore imports: NEVER reads/writes registered customer data or creates tokens directly.
 * - Starts the real token flow at /token/ (same tab or new tab).
 * - Zero analytics/tracking before consent. Self-hosted & CSP-safe (no innerHTML).
 * - Redacts Aadhaar/PAN/card numbers, passwords, and OTPs client-side before sending.
 */

const COPY = {
  hi: {
    launch: 'नेत्रा AI से पूछें',
    title: 'नेत्रा AI (Netra)',
    sub: 'AI सहायक · Prayagi Store & Services',
    disclaimer: 'यह AI सहायक (बॉट) है। अंतिम जानकारी काउंटर पर पक्की होती है।',
    langSwitch: 'EN',
    close: 'बंद',
    welcome: 'नमस्ते, मैं नेत्रा AI हूँ — प्रयागी स्टोर एंड सर्विसेज़ की सहायक। आप सेवाएँ, दस्तावेज़, शुल्क, लॉगिन, मकान नंबर, वोटर कटी सूची या टोकन के बारे में पूछ सकते हैं। आज आपको किस काम में मदद चाहिए?',
    placeholder: 'अपना सवाल हिंदी, English या Hinglish में लिखें…',
    send: 'भेजें',
    thinking: 'नेत्रा AI जाँच रही है…',
    chips: [
      'सेवाएँ व शुल्क',
      'टोकन कैसे लें?',
      'लॉगिन कैसे करें?',
      'मकान नंबर खोजें',
      'वोटर ID कटी सूची जाँचें',
    ],
    flowTitle: 'असली टोकन पेज (/token/)',
    flowDesc: 'नेत्रा खुद टोकन नहीं बनाती और न ही कोई नंबर तय करती है। असली टोकन नंबर पाने के लिए /token/ खोलें।',
    flowHere: 'यहीं खोलें — टोकन बनाएँ (/token/) →',
    flowNewTab: 'नए टैब में खोलें',
    flowAlreadyHere: 'आप पहले से /token/ पेज पर हैं — ऊपर दिया गया फ़ॉर्म भरकर अपना टोकन बनाएँ।',
    privacyNote: 'आपकी सुरक्षा के लिए, चैट में आधार नंबर, PAN नंबर, कार्ड नंबर, पासवर्ड या OTP कभी न लिखें। ऐसी जानकारी हटा दी गई है और सेव नहीं की गई।',
    netErr: 'नेत्रा AI से संपर्क नहीं हो पाया। कृपया 92359 39809 पर कॉल करें या दुकान पर आएँ (सोम–शनि 9:30–2:00 व 4:30–8:00)।',
  },
  en: {
    launch: 'Ask Netra AI',
    title: 'Netra AI',
    sub: 'AI Assistant · Prayagi Store & Services',
    disclaimer: 'This is an AI assistant (bot). Final information is confirmed at the counter.',
    langSwitch: 'हिंदी',
    close: 'Close',
    welcome: 'नमस्ते, मैं नेत्रा AI हूँ — प्रयागी स्टोर एंड सर्विसेज़ की सहायक। Hi, I am Netra AI, the assistant for Prayagi Store & Services. Ask me about services, documents, fees, login, house number search, deleted voters list, or starting a token. Which work do you need help with?',
    placeholder: 'Type in Hindi, English, or Hinglish…',
    send: 'Send',
    thinking: 'Netra AI is checking…',
    chips: [
      'Services & fees',
      'How to get a token?',
      'How to log in?',
      'Find house number',
      'Check deleted voters list',
    ],
    flowTitle: 'Real Token Flow (/token/)',
    flowDesc: 'Netra does not create tokens or invent token numbers. Open /token/ to receive a real token number.',
    flowHere: 'Open here — Get Token (/token/) →',
    flowNewTab: 'Open in new tab',
    flowAlreadyHere: 'You are already on the /token/ page — use the form above to generate your token.',
    privacyNote: 'For your safety, please never type Aadhaar, PAN, card numbers, passwords, or OTPs in chat. Sensitive details were removed and not stored.',
    netErr: 'Could not reach Netra AI right now. Please call 92359 39809 or visit the shop (Mon–Sat 9:30–2:00 & 4:30–8:00).',
  },
};

const SAFE_ROUTE_RE = /(\/(?:token|tools|house-number|sir-list|ac260|staff|customer|link|cm-kamal-yojana|meet-the-team|netra-eco|netra-hub|KBC|-Battery-Sentinel-Pro-Netra)\/?|\/(?:portfolio|privacy|terms)\.html)/g;

function makeEl(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Mirror of server-side redactor so sensitive values never enter browser history or leave the page.
function redactClientInput(input) {
  let text = String(input || '');
  let redacted = false;

  text = text.replace(/\b(password|passwd|pwd|पासवर्ड)\s*(?:is|hai|हैं|है|:|=|-)?\s*([^\s,।!?]{4,40})/gi, (_, label) => {
    redacted = true;
    return `${label} [REDACTED]`;
  });
  text = text.replace(/\b(otp|ओटीपी|email\s*code|verification\s*code|pin|पिन)\s*(?:is|hai|है|:|=|-)?\s*(\d{4,12})/gi, (_, label) => {
    redacted = true;
    return `${label} [REDACTED]`;
  });
  text = text.replace(/\b[A-Za-z]{5}\d{4}[A-Za-z]\b/g, () => {
    redacted = true;
    return '[REDACTED]';
  });
  text = text.replace(/\b(?:\d[ -]?){13,19}\b/g, (m) => {
    const d = m.replace(/\D/g, '');
    if (d.length >= 13 && d.length <= 19) {
      redacted = true;
      return '[REDACTED]';
    }
    return m;
  });
  text = text.replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, (m) => {
    if (m.replace(/\D/g, '').length === 12) {
      redacted = true;
      return '[REDACTED]';
    }
    return m;
  });

  return { text, redacted };
}

function appendLinkedText(target, text) {
  target.replaceChildren();
  const str = String(text || '');
  let lastIndex = 0;
  let match;
  SAFE_ROUTE_RE.lastIndex = 0;
  while ((match = SAFE_ROUTE_RE.exec(str)) !== null) {
    if (match.index > lastIndex) {
      target.appendChild(document.createTextNode(str.slice(lastIndex, match.index)));
    }
    const route = match[0];
    const a = makeEl('a', route, 'pc-inline-link');
    a.href = route;
    target.appendChild(a);
    lastIndex = match.index + route.length;
  }
  if (lastIndex < str.length) {
    target.appendChild(document.createTextNode(str.slice(lastIndex)));
  }
}

function initNetraWidget() {
  if (document.getElementById('pc-launcher')) return;

  // Netra AI ALWAYS defaults to simple Hindi in Devanagari per owner specification.
  let netraLang = 'hi';
  try {
    const saved = localStorage.getItem('netra_chat_lang');
    if (saved === 'en' || saved === 'hi') netraLang = saved;
  } catch {}

  let history = [];
  let isBusy = false;

  const tr = (key) => COPY[netraLang]?.[key] ?? COPY.hi[key] ?? key;

  // Floating launcher button
  const launcher = makeEl('button', undefined, 'pc-launcher');
  launcher.id = 'pc-launcher';
  launcher.type = 'button';
  launcher.setAttribute('aria-expanded', 'false');
  launcher.setAttribute('aria-controls', 'pc-panel');

  const iconSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  iconSvg.setAttribute('viewBox', '0 0 24 24');
  iconSvg.setAttribute('fill', 'none');
  iconSvg.setAttribute('stroke', 'currentColor');
  iconSvg.setAttribute('stroke-width', '2');
  iconSvg.setAttribute('aria-hidden', 'true');
  const iconPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  iconPath.setAttribute('d', 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z');
  iconSvg.appendChild(iconPath);

  const launchLabel = makeEl('span', tr('launch'));
  launcher.append(iconSvg, launchLabel);

  // Chat dialog panel
  const panel = makeEl('section', undefined, 'pc-panel');
  panel.id = 'pc-panel';
  panel.hidden = true;
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', tr('title'));

  const head = makeEl('div', undefined, 'pc-head');
  const headTitle = makeEl('div', undefined, 'pc-head-title');
  const titleEl = makeEl('strong', tr('title'));
  const subEl = makeEl('span', tr('sub'));
  headTitle.append(titleEl, subEl);

  const headActions = makeEl('div', undefined, 'pc-head-actions');
  const langBtn = makeEl('button', tr('langSwitch'), 'pc-icon-btn');
  langBtn.type = 'button';
  langBtn.addEventListener('click', () => {
    netraLang = netraLang === 'hi' ? 'en' : 'hi';
    try { localStorage.setItem('netra_chat_lang', netraLang); } catch {}
    refreshLocale();
  });

  const closeBtn = makeEl('button', '×', 'pc-icon-btn');
  closeBtn.type = 'button';
  closeBtn.setAttribute('aria-label', tr('close'));
  headActions.append(langBtn, closeBtn);
  head.append(headTitle, headActions);

  // Visible AI label & counter confirmation disclaimer
  const disclaimerBar = makeEl('div', tr('disclaimer'), 'pc-disclaimer');

  const body = makeEl('div', undefined, 'pc-body');
  const welcomeMsg = makeEl('div', tr('welcome'), 'pc-msg is-bot');
  const chipsWrap = makeEl('div', undefined, 'pc-chips');
  body.append(welcomeMsg, chipsWrap);

  const form = makeEl('form', undefined, 'pc-form');
  const input = document.createElement('input');
  input.type = 'text';
  input.className = 'pc-input';
  input.maxLength = 1000;
  input.autocomplete = 'off';
  input.placeholder = tr('placeholder');

  const sendBtn = makeEl('button', tr('send'), 'pc-send');
  sendBtn.type = 'submit';
  form.append(input, sendBtn);

  panel.append(head, disclaimerBar, body, form);
  document.body.append(launcher, panel);

  function renderChips() {
    chipsWrap.replaceChildren();
    for (const q of tr('chips')) {
      const chip = makeEl('button', q, 'pc-chip');
      chip.type = 'button';
      chip.addEventListener('click', () => {
        input.value = q;
        submitMessage(q);
        if (q.includes('टोकन') || q.toLowerCase().includes('token')) {
          renderTokenFlowCard();
        } else if (q.includes('मकान') || q.toLowerCase().includes('house')) {
          const card = makeEl('div', undefined, 'pc-token-card');
          card.appendChild(makeEl('h4', netraLang === 'en' ? 'House Number Finder' : 'मकान नंबर फाइंडर'));
          const link = makeEl('a', netraLang === 'en' ? 'Open House Number Finder (/house-number/) →' : 'मकान नंबर खोजें खोलें (/house-number/) →', 'pc-btn pc-btn-teal');
          link.href = '/house-number/';
          card.appendChild(link);
          body.appendChild(card);
          scrollBottom();
        }
      });
      chipsWrap.appendChild(chip);
    }
  }

  function refreshLocale() {
    launchLabel.textContent = tr('launch');
    titleEl.textContent = tr('title');
    subEl.textContent = tr('sub');
    disclaimerBar.textContent = tr('disclaimer');
    langBtn.textContent = tr('langSwitch');
    closeBtn.setAttribute('aria-label', tr('close'));
    panel.setAttribute('aria-label', tr('title'));
    welcomeMsg.textContent = tr('welcome');
    input.placeholder = tr('placeholder');
    sendBtn.textContent = tr('send');
    renderChips();
  }

  function scrollBottom() {
    body.scrollTop = body.scrollHeight;
  }

  function appendMsg(text, kind = 'bot', withLinks = false) {
    const cls = kind === 'user' ? 'pc-msg is-user' : kind === 'error' ? 'pc-msg is-error' : kind === 'warn' ? 'pc-msg is-warn' : 'pc-msg is-bot';
    const node = makeEl('div', undefined, cls);
    if (withLinks) appendLinkedText(node, text);
    else node.textContent = text;
    body.appendChild(node);
    scrollBottom();
    return node;
  }

  function renderTokenFlowCard() {
    const card = makeEl('div', undefined, 'pc-token-card');
    card.appendChild(makeEl('h4', tr('flowTitle')));
    const alreadyOnToken = window.location.pathname.startsWith('/token');
    if (alreadyOnToken) {
      card.appendChild(makeEl('p', tr('flowAlreadyHere'), 'pc-note'));
    } else {
      card.appendChild(makeEl('p', tr('flowDesc'), 'pc-note'));
      const acts = makeEl('div', undefined, 'pc-token-actions');
      const hereLink = makeEl('a', tr('flowHere'), 'pc-btn pc-btn-teal');
      hereLink.href = '/token/';

      const tabLink = makeEl('a', tr('flowNewTab'), 'pc-btn pc-btn-ghost');
      tabLink.href = '/token/';
      tabLink.target = '_blank';
      tabLink.rel = 'noopener noreferrer';

      acts.append(hereLink, tabLink);
      card.appendChild(acts);
    }
    body.appendChild(card);
    scrollBottom();
  }

  async function submitMessage(rawText) {
    const trimmed = String(rawText || '').trim();
    if (!trimmed || isBusy) return;

    const clean = redactClientInput(trimmed);
    const displayText = clean.text;

    isBusy = true;
    sendBtn.disabled = true;
    input.value = '';
    appendMsg(displayText, 'user', false);
    if (clean.redacted) {
      appendMsg(tr('privacyNote'), 'warn', false);
    }
    const pendingNode = appendMsg(tr('thinking'), 'bot', false);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: displayText,
          lang: netraLang,
          history,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        pendingNode.className = 'pc-msg is-error';
        pendingNode.textContent = data.error || tr('netErr');
        return;
      }

      if (data.privacyWarning && !clean.redacted) {
        appendMsg(data.privacyWarning, 'warn', false);
      }

      const replyText = data.reply || '';
      appendLinkedText(pendingNode, replyText);

      // Keep only redacted safe text in ephemeral in-memory history.
      history.push({ role: 'user', text: displayText });
      if (replyText) history.push({ role: 'model', text: replyText });
      if (history.length > 10) history = history.slice(-10);

      if (data.tokenFlow?.start) {
        renderTokenFlowCard();
      }
    } catch {
      pendingNode.className = 'pc-msg is-error';
      pendingNode.textContent = tr('netErr');
    } finally {
      isBusy = false;
      sendBtn.disabled = false;
      scrollBottom();
    }
  }

  function setOpen(open) {
    panel.hidden = !open;
    launcher.setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) {
      input.focus();
      scrollBottom();
    }
  }

  launcher.addEventListener('click', () => setOpen(panel.hidden));
  closeBtn.addEventListener('click', () => setOpen(false));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !panel.hidden) setOpen(false);
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitMessage(input.value);
  });

  function syncBottomOffset() {
    const consent = document.getElementById('netra-consent');
    const pad = window.innerWidth <= 520 ? 12 : 18;
    const h = consent ? Math.ceil(consent.getBoundingClientRect().height) : 0;
    const visible = consent && getComputedStyle(consent).display !== 'none' && h > 0;
    const extra = visible ? h : 0;
    launcher.style.bottom = `${extra + pad}px`;
    panel.style.bottom = `${extra + pad + 60}px`;
  }

  window.addEventListener('resize', syncBottomOffset);
  const obs = new MutationObserver(syncBottomOffset);
  obs.observe(document.body, { childList: true, subtree: false });
  setTimeout(syncBottomOffset, 150);
  syncBottomOffset();
  renderChips();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initNetraWidget);
} else {
  initNetraWidget();
}
