/* भर्ती कार्ड रेंडरर — सिर्फ़ DOM बनाता है, कोई Firebase import नहीं.
 * इसलिए यही फ़ाइल /jobs/, homepage और local test तीनों में चलती है.
 *
 * Deepak का लेआउट (31 Dec 2026, 13:12 वॉइस नोट): title, description, आवेदन शुरू +
 * अंतिम तिथि, फीस, फिर वैकल्पिक (एडमिट कार्ड / रिजल्ट / परीक्षा तिथि) — जो भरा है
 * वही दिखता है — और अंत में लिंक (Registration / Admit Card / Result).
 * कार्ड पर किसी स्टाफ का नाम नहीं आता — हमेशा "दुकान की टीम".
 */

export const VAC_TYPE_LABEL = { job: 'भर्ती', admit: 'एडमिट कार्ड', result: 'रिजल्ट' };
export const VAC_TYPES = ['job', 'admit', 'result'];
export const EDUCATION_LABEL = {
  '10': '10वीं पास',
  '12': '12वीं पास',
  graduate: 'ग्रेजुएट',
  postgraduate: 'पोस्ट ग्रेजुएट',
  iti: 'ITI / डिप्लोमा',
  any: 'कोई शर्त नहीं',
};

export const LINK_KINDS = [
  { key: 'registrationUrl', kind: 'job', tab: 'Registration', button: 'ऑनलाइन आवेदन करें →', dateKey: 'applyStart' },
  { key: 'admitCardUrl', kind: 'admit', tab: 'Admit Card', button: 'एडमिट कार्ड डाउनलोड करें →', dateKey: 'admitCardDate' },
  { key: 'resultUrl', kind: 'result', tab: 'Result', button: 'रिजल्ट देखें →', dateKey: 'resultDate' },
];

/* लिंक तभी दिखता है जब उसकी तारीख आ जाए (Deepak, 31 Dec 14:18).
 * तारीख नहीं दी गई हो तो लिंक दिखता है; तारीख future हो तो सिर्फ़ तारीख दिखती है. */
export function linkIsOpen(item, link, today = istTodayKey()) {
  const d = isoDay(item[link.dateKey]);
  return !d || d <= today;
}

const MONTHS = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई',
  'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];

/* आज की तारीख भारतीय समय (IST) में, YYYY-MM-DD. */
export function istTodayKey(now = new Date()) {
  const ist = new Date(now.getTime() + 330 * 60000);
  return ist.toISOString().slice(0, 10);
}

export function isoDay(value) {
  return (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) ? value : '';
}

/* साइट पर तारीख हमेशा dd/mm/yyyy (Deepak, 31 Dec 13:21 — भारत का format). */
export function formatDay(iso) {
  const d = isoDay(iso);
  if (!d) return '';
  const [y, m, day] = d.split('-').map(Number);
  if (!y || !m || !day || m < 1 || m > 12 || day < 1 || day > 31) return '';
  return `${String(day).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`;
}

/* dd/mm/yyyy → yyyy-mm-dd (गलत तारीख पर खाली). */
export function dmyToIso(value) {
  const m = String(value || '').trim().match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/);
  if (!m) return '';
  const day = Number(m[1]); const mon = Number(m[2]); const year = Number(m[3]);
  if (mon < 1 || mon > 12 || day < 1 || day > 31 || year < 1900 || year > 2100) return '';
  const d = new Date(Date.UTC(year, mon - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== mon - 1 || d.getUTCDate() !== day) return '';
  return `${year}-${String(mon).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function isoToDmy(iso) {
  const d = isoDay(iso);
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}

export function safeUrl(value) {
  try {
    const u = new URL(String(value || ''));
    return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : '';
  } catch {
    return '';
  }
}

export function domainOf(value) {
  const u = safeUrl(value);
  if (!u) return '';
  try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/* कितने दिन बाकी (आज = 0). तारीख न हो तो null. */
export function daysLeft(lastDate, today = istTodayKey()) {
  const d = isoDay(lastDate);
  if (!d) return null;
  const a = Date.parse(`${d}T00:00:00+05:30`);
  const b = Date.parse(`${today}T00:00:00+05:30`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.round((a - b) / 86400000);
}

/* अंतिम तिथि बीत गई तो साइट पर नहीं दिखेगा (Deepak, Q224 = 3). */
export function isLiveNow(item, today = istTodayKey()) {
  if (!item || item.status !== 'published') return false;
  const d = isoDay(item.lastDate);
  return !d || d >= today;
}

/* सूचना का प्रकार लिंक से निकलता है: registration → भर्ती, admit → एडमिट कार्ड, result → रिजल्ट. */
export function kindsOf(item) {
  const out = [];
  for (const l of LINK_KINDS) if (safeUrl(item[l.key])) out.push(l.kind);
  return out.length ? out : ['job'];
}

export function primaryType(item) {
  const kinds = kindsOf(item);
  if (kinds.includes('job')) return 'job';
  return kinds[0];
}

/* पहला उपलब्ध लिंक — स्रोत दिखाने के लिए. */
export function firstLink(item) {
  for (const l of LINK_KINDS) {
    const u = safeUrl(item[l.key]);
    if (u) return u;
  }
  return '';
}

/* ---------- लिंक भरोसा (domain guard) ----------
 * Deepak का नियम: लिंक देना ज़रूरी नहीं, पर जो लिंक है वह official होना चाहिए.
 * official: सरकारी TLD. risky: free/look-alike TLD (जैसे .com.cm) — ऐसे लिंक पर
 * card पर साफ चेतावनी दिखती है. बाकी सब 'unknown' — चेतावनी, पर रोक नहीं.
 */
const OFFICIAL_SUFFIXES = [
  '.gov.in', '.nic.in', '.ac.in', '.edu.in', '.res.in', '.gov', '.mil',
  '.nic', '.gob.in', '.up.in', '.rajasthan.in', '.mp.gov.in',
];
const OFFICIAL_DOMAINS = [
  'ibps.in', 'sbi.co.in', 'iob.in', 'bankofbaroda.in', 'canarabank.com', 'unionbankofindia.co.in',
  'indianrailways.gov.in', 'rrbapply.gov.in', 'joinindianarmy.nic.in', 'joinindiannavy.gov.in',
  'indianairforce.nic.in', 'upsc.gov.in', 'ssc.gov.in', 'upsrtc.up.in', 'sugamyatra.up.in',
];
const RISKY_SUFFIXES = ['.tk', '.ml', '.ga', '.cf', '.gq', '.com.cm', '.gov.in.com', '.nic.in.com', '.com.co', '.cm'];

export function domainTrust(url) {
  const host = domainOf(url).toLowerCase();
  if (!host) return 'none';
  if (RISKY_SUFFIXES.some((s) => host.endsWith(s))) return 'risky';
  if (OFFICIAL_DOMAINS.some((d) => host === d || host.endsWith(`.${d}`))) return 'official';
  if (OFFICIAL_SUFFIXES.some((s) => host.endsWith(s))) return 'official';
  return 'unknown';
}

export const TRUST_NOTE = {
  official: '',
  unknown: 'यह official साइट नहीं लगती — आवेदन से पहले जाँच लें.',
  risky: 'चेतावनी: यह official साइट नहीं है (नकली/क्लोन हो सकती है) — यहाँ पैसा न भेजें.',
  none: '',
};

/* आयु: min/max dono bhare hon to "18–30 वर्ष", ek ho to "18 वर्ष से" / "30 वर्ष तक". */
export function ageText(item) {
  const a = Number(item && item.ageMin) || 0;
  const b = Number(item && item.ageMax) || 0;
  if (a > 0 && b > 0) return `${a}–${b} वर्ष`;
  if (a > 0) return `${a} वर्ष से`;
  if (b > 0) return `${b} वर्ष तक`;
  return '';
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function fact(label, value, hot) {
  if (!value) return null;
  const box = el('div', hot ? 'vac-fact is-hot' : 'vac-fact');
  box.append(el('b', '', label), document.createTextNode(String(value)));
  return box;
}

function timeChip(item, today) {
  const left = daysLeft(item.lastDate, today);
  if (left === null || left < 0) return null;
  if (left === 0) return el('span', 'vac-chip is-soon', 'आज अंतिम दिन');
  if (left <= 7) return el('span', 'vac-chip is-soon', `${left} दिन बाकी`);
  return null;
}

/* स्टेटस chip: आवेदन शुरू होने से पहले "Coming Soon", उसके बाद "आवेदन शुरू है". */
function statusChip(item, today) {
  const start = isoDay(item.applyStart);
  const hasReg = Boolean(safeUrl(item.registrationUrl));
  if (hasReg && start && start > today) return el('span', 'vac-chip is-soon', 'Coming Soon');
  if (hasReg) return el('span', 'vac-chip is-live', 'आवेदन शुरू है');
  return timeChip(item, today);
}

/* एक कार्ड. सारा टेक्स्ट textContent से जाता है, कहीं innerHTML नहीं. */
export function buildVacancyCard(item, today = istTodayKey()) {
  const card = el('article', 'vac-card');

  const top = el('div', 'vac-top');
  const left = el('div');
  left.append(el('h3', 'vac-title', item.title || ''));
  if (item.org) left.append(el('p', 'vac-org', item.org));
  const chips = el('div', 'vac-chips');
  for (const kind of kindsOf(item)) chips.append(el('span', 'vac-chip is-type', VAC_TYPE_LABEL[kind]));
  const tc = statusChip(item, today);
  if (tc) chips.append(tc);
  top.append(left, chips);
  card.append(top);

  if (item.description) card.append(el('p', 'vac-desc', item.description));

  const facts = el('div', 'vac-facts');
  const rows = [
    fact('आवेदन शुरू', formatDay(item.applyStart), false),
    fact('अंतिम तिथि', formatDay(item.lastDate), true),
    fact('फीस', item.fees, false),
    fact('कुल पद', item.posts, false),
    fact('शिक्षा', EDUCATION_LABEL[item.education] || item.education, false),
    fact('आयु', ageText(item), false),
    fact('अन्य पात्रता', item.eligibilityExtra, false),
    fact('एडमिट कार्ड', formatDay(item.admitCardDate), false),
    fact('रिजल्ट', formatDay(item.resultDate), false),
    fact('परीक्षा तिथि', formatDay(item.examDate), false),
  ].filter(Boolean);
  if (rows.length) { rows.forEach((r) => facts.append(r)); card.append(facts); }

  const actions = el('div', 'vac-actions');
  for (const link of LINK_KINDS) {
    const url = safeUrl(item[link.key]);
    if (!url) continue;
    if (!linkIsOpen(item, link, today)) continue;  // तारीख आने तक लिंक छिपा
    const a = el('a', link.key === 'registrationUrl' ? 'vac-btn is-primary' : 'vac-btn is-soft', link.button);
    a.href = url; a.rel = 'noopener noreferrer'; a.target = '_blank';
    actions.append(a);
  }
  if (actions.children.length) {
    card.append(actions);
  } else if (!LINK_KINDS.some((l) => safeUrl(item[l.key]))) {
    /* कोई लिंक ही नहीं — तभी यह लाइन. (लिंक है पर तारीख आने तक छिपा है तो नहीं.) */
    card.append(el('p', 'vac-hint', 'आवेदन की जानकारी दुकान पर'));
  }

  /* जो लिंक card पर दिख रहे हैं, उनमें से कोई official न हो तो चेतावनी. */
  const shownTrust = LINK_KINDS
    .filter((l) => safeUrl(item[l.key]) && linkIsOpen(item, l, today))
    .map((l) => domainTrust(item[l.key]));
  if (shownTrust.includes('risky') || shownTrust.includes('unknown')) {
    const worst = shownTrust.includes('risky') ? 'risky' : 'unknown';
    const warn = el('p', worst === 'risky' ? 'vac-warn is-risky' : 'vac-warn', TRUST_NOTE[worst]);
    card.append(warn);
  }

  const src = el('div', 'vac-src');
  const notice = firstLink(item);
  const host = domainOf(notice);
  if (host) {
    const s = el('span', '', 'स्रोत: ');
    const a = el('a', '', host);
    a.href = notice; a.rel = 'noopener noreferrer'; a.target = '_blank';
    s.append(a); src.append(s);
  }
  const checked = Number(item.verifiedAtMs || 0);
  if (checked > 0) {
    src.append(el('span', 'vac-ok', `✔ जाँचा: ${formatDay(istTodayKey(new Date(checked)))}`));
  }
  src.append(el('span', '', 'डाला: दुकान की टीम'));
  card.append(src);

  return card;
}

/* mount में कार्ड भरता है. limit = 0 या न हो तो सब. */
export function renderVacancies(mount, items, opts = {}) {
  if (!mount) return 0;
  const limit = Number(opts.limit || 0);
  const today = opts.today || istTodayKey();
  const live = (Array.isArray(items) ? items : [])
    .filter((it) => isLiveNow(it, today))
    .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
  const list = limit > 0 ? live.slice(0, limit) : live;

  mount.replaceChildren();
  for (const item of list) mount.append(buildVacancyCard(item, today));

  if (!list.length && opts.emptyText) {
    mount.append(el('p', 'vac-empty', opts.emptyText));
  }
  return list.length;
}
