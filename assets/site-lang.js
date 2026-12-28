/* Homepage one-click bilingual switcher (Default: English, toggle: Hindi).
 * Preserves the original Hindi DOM text on first load and swaps cleanly using
 * textContent only — zero innerHTML, zero layout breakage, instant single click.
 */
import { getLang, mountLangToggle } from '../firebase/ui.js';

const TEXT_SELECTORS = [
  ['.skip-link', 'Skip to main content'],
  ['.ts-brand', 'Naini, Prayagraj (Allahabad), Uttar Pradesh'],
  ['#strip-hours', 'Mon–Sat: 9:30–2:00 · 4:30–8:00'],
  ['.topstrip .ts-item:nth-of-type(3)', 'Sunday closed'],
  ['.brand-sub', 'CSC Jan Seva Kendra, Naini, Prayagraj'],
  ['.nav-toggle', 'Menu'],
  ['.site-nav a[href="#main"]', 'Home'],
  ['.site-nav a[href="#services"]', 'Services'],
  ['.site-nav a[href="#booking"]', 'Appointment'],
  ['.site-nav a[href="#updates"]', 'Updates'],
  ['.site-nav a[href="#contact"]', 'Contact'],
  ['.site-nav a[href="https://prayagi-store-and-services.github.io/pocketfm/"]', 'Stories'],
  ['.nav-more summary', 'More'],
  ['.nav-more a[href="/tools/"]', 'Free Tools'],
  ['.nav-more a[href="#about"]', 'About Us'],
  ['.nav-more a[href="#tools"]', 'Search'],
  ['.nav-more a[href="#status"]', 'Status'],
  ['.nav-more a[href="#forms"]', 'Forms'],
  ['.nav-more a[href="#age"]', 'Age'],
  ['.nav-more a[href="#gallery"]', 'Gallery'],
  ['.nav-more a[href="#faq"]', 'FAQ'],
  ['.nav-more a[href="/app/"]', 'App'],
  ['.nav-more a[href="/customer/"]', 'My Account / Tokens'],
  ['.nav-more a[href="/staff/"]', 'Staff Login'],
  ['.hero-copy .eyebrow', 'Registered CSC Jan Seva Kendra · Since 2017'],
  ['.hero-copy .lead', 'Prayagi Store & Services — your trusted CSC Jan Seva Kendra in Naini, Prayagraj. Assistance for PAN, rail tickets, insurance, passport, and certificates with transparent fees and document checklists.'],
  ['.hero-actions a[href="token/"]', 'Get Today\'s Token'],
  ['.hero-actions a[href="#services"]', 'View Our Services'],
  ['.hero-art .file-caption', 'Illustrative image — not an actual photo of the shop.'],
  ['#services .section-head .eyebrow', 'Our Services'],
  ['#services .section-head h2', 'Digital Services & Documentation Help'],
  ['#services .section-head p', 'Click any service to see documents required, fees, and preparation notes.'],
  ['#svc-01 .svc-title', 'PAN Card Service'],
  ['#svc-02 .svc-title', 'Rail Ticket Booking'],
  ['#svc-03 .svc-title', 'Insurance Service'],
  ['#svc-04 .svc-title', 'Ayushman Card Help'],
  ['#svc-05 .svc-title', 'Passport Application Help'],
  ['#svc-06 .svc-title', 'Vehicle Pollution / PUC'],
  ['#svc-07 .svc-title', 'Driving License & RTO'],
  ['#svc-08 .svc-title', 'Voter ID Service'],
  ['#svc-09 .svc-title', 'Print Out'],
  ['#svc-10 .svc-title', 'Consulting'],
  ['#svc-11 .svc-title', 'Police Verification Application (UP)'],
  ['#svc-12 .svc-title', 'Caste Certificate'],
  ['#svc-13 .svc-title', 'Income Certificate'],
  ['#svc-14 .svc-title', 'Domicile Certificate'],
  ['.trust-item:nth-of-type(1) strong', 'Trusted Service'],
  ['.trust-item:nth-of-type(1) span > span', 'Local, transparent & secure'],
  ['.trust-item:nth-of-type(2) strong', 'Digital Convenience'],
  ['.trust-item:nth-of-type(2) span > span', 'Online applications & document help'],
  ['.trust-item:nth-of-type(3) strong', 'Experienced Guidance'],
  ['.trust-item:nth-of-type(3) span > span', 'Support across forms & processes'],
  ['.trust-item:nth-of-type(4) strong', 'Near You'],
  ['.trust-item:nth-of-type(4) span > span', 'Naini, Prayagraj'],
  ['.booking-card h2', 'Appointment / Token Booking'],
  ['.booking-card .bk-row:nth-of-type(1) .bk-label', 'Next available date'],
  ['.booking-card .bk-row:nth-of-type(2) .bk-label', 'Today\'s booking status'],
  ['.booking-card a.btn-teal', 'Book Token / Appointment →'],
  ['#services .panel .panel-head h2', 'Our Key Services'],
  ['#services .panel .panel-head a.panel-link', 'View all services →'],
  ['#availability h2', '7-Day Availability'],
  ['#booking .section-head h2', 'Appointment Request'],
  ['#booking-form-card h3', 'Send Appointment Request'],
  ['#booking-form-card .form-note', 'This is an appointment request, not a confirmed booking. Final confirmation is shared by email or counter.'],
  ['#booking-form button[type="submit"]', 'Submit Request'],
  ['#token h2', 'Today\'s Token'],
  ['#contact .section-head h2', 'Contact & Location'],
  ['#faq .section-head h2', 'Frequently Asked Questions'],
  ['#updates .section-head h2', 'Latest Updates'],
  ['#about .section-head h2', 'About Us'],
  ['#forms .section-head h2', 'Forms & Checklists'],
  ['#status .section-head h2', 'Check Application Status'],
  ['#age .section-head h2', 'Age Calculator'],
  ['#gallery .section-head h2', 'Gallery'],
];

// Capture original Hindi strings once so toggling back to Hindi restores verbatim text.
const originals = new Map();

function saveOriginalText(el) {
  if (!el || originals.has(el)) return;
  const textNodes = [];
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE && node.nodeValue.trim()) {
      textNodes.push({ node, original: node.nodeValue });
    }
  }
  originals.set(el, { textNodes, fallback: el.textContent });
}

function setNodeText(el, nextText, useOriginal) {
  const saved = originals.get(el);
  if (!saved) return;
  if (saved.textNodes.length === 1) {
    saved.textNodes[0].node.nodeValue = useOriginal ? saved.textNodes[0].original : nextText;
  } else if (saved.textNodes.length === 0) {
    // Icon-less or nested case — only skip if element has complex interactive children
    if (!el.querySelector('svg, button, input, select, ul, details')) {
      el.textContent = useOriginal ? saved.fallback : nextText;
    }
  } else if (el.children.length > 0 && el.querySelector('svg')) {
    // Preserve inline SVG icon and replace the trailing text node
    const last = saved.textNodes[saved.textNodes.length - 1];
    last.node.nodeValue = useOriginal ? last.original : ' ' + nextText;
  }
}

function applyHeroHeading(lang) {
  const h1 = document.querySelector('.hero-copy h1');
  if (!h1) return;
  if (!originals.has(h1)) {
    originals.set(h1, { htmlNodes: [...h1.childNodes].map((n) => n.cloneNode(true)) });
  }
  const saved = originals.get(h1);
  if (!saved.htmlNodes) return;

  h1.replaceChildren();
  if (lang === 'en') {
    /* SEO: English mode me bhi H1 me "CSC Jan Seva Kendra, Naini, Prayagraj" rahe. */
    h1.appendChild(document.createTextNode('CSC Jan Seva Kendra, Naini, Prayagraj '));
    const hl = document.createElement('span');
    hl.className = 'hl';
    hl.textContent = 'Digital Services & Document Help — All in One Place';
    h1.appendChild(hl);
  } else {
    for (const node of saved.htmlNodes) {
      h1.appendChild(node.cloneNode(true));
    }
  }
}

function applyServiceToggleButtons(lang) {
  document.querySelectorAll('.service-toggle').forEach((btn) => {
    const expanded = btn.getAttribute('aria-expanded') === 'true';
    if (!originals.has(btn)) originals.set(btn, { text: btn.textContent });
    if (lang === 'en') {
      btn.textContent = expanded ? 'Hide details −' : 'View details +';
    } else {
      btn.textContent = expanded ? 'जानकारी बंद करें −' : 'जानकारी देखें +';
    }
  });
}

export function applySiteLanguage(lang) {
  const isEn = lang === 'en';
  document.documentElement.lang = lang;

  // Keep title & meta synced
  if (!originals.has(document.head)) {
    originals.set(document.head, { title: document.title });
  }
  document.title = isEn
    ? 'CSC Jan Seva Kendra, Naini, Prayagraj — Prayagi Store & Services | PAN, CSC Services & Print'
    : originals.get(document.head).title;

  for (const [sel, enText] of TEXT_SELECTORS) {
    const el = document.querySelector(sel);
    if (!el) continue;
    saveOriginalText(el);
    setNodeText(el, enText, !isEn);
  }

  applyHeroHeading(lang);
  applyServiceToggleButtons(lang);
}

function mountHeaderToggle() {
  const headWrap = document.querySelector('.site-head .wrap');
  if (!headWrap || document.getElementById('site-lang-slot')) return;

  const slot = document.createElement('div');
  slot.id = 'site-lang-slot';
  slot.className = 'site-lang-slot';

  const navToggle = headWrap.querySelector('.nav-toggle');
  if (navToggle) {
    headWrap.insertBefore(slot, navToggle);
  } else {
    headWrap.appendChild(slot);
  }

  mountLangToggle(slot, (nextLang) => {
    applySiteLanguage(nextLang);
  });
}

function init() {
  mountHeaderToggle();
  applySiteLanguage(getLang());
  window.addEventListener('prayagi:lang-change', (e) => {
    if (e?.detail?.lang) applySiteLanguage(e.detail.lang);
  });
  document.addEventListener('click', (e) => {
    if (e.target && e.target.closest && e.target.closest('.service-toggle')) {
      setTimeout(() => applyServiceToggleButtons(getLang()), 0);
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
