/* निजी नौकरी (Private Jobs) कार्ड रेंडरर — सिर्फ़ DOM बनाता है, कोई Firebase import नहीं.
 *
 * सरकारी भर्ती (vacancies) से अलग: यहाँ employer बाहर की फर्म होती है, इसलिए
 *   - card पर "निजी" chip और फर्म का नाम दिखता है (सरकारी में "दुकान की टीम" था)
 *   - domain guard का नियम बदला हुआ: फर्म की अपनी साइट .com हो सकती है, वह चेतावनी नहीं.
 *     सिर्फ़ clone/free TLD (.com.cm, .tk …) पर चेतावनी दिखती है.
 *   - पैसा माँगने वाली बात पर हमेशा एक साफ़ चेतावनी (PJ_SAFETY) सेक्शन के ऊपर रहती है.
 */
import { istTodayKey, isoDay, formatDay, safeUrl, domainTrust } from './vacancies-render.js';

export const PJ_SAFETY =
  '⚠ ये नौकरियाँ निजी फर्म/कंपनी की हैं — सरकारी नहीं. आवेदन के लिए किसी को पैसा न भेजें. '
  + 'सैलरी, काम और फर्म की जानकारी खुद जाँच लें.';

export const PJ_STATUS = { pending: 'जाँच में', approved: 'लाइव', rejected: 'अस्वीकार' };

/* साइट पर सिर्फ़ approved और अंतिम तिथि बाकी वाली पोस्ट दिखती है. */
export function pjIsLive(item, today = istTodayKey()) {
  if (!item || item.status !== 'approved') return false;
  const d = isoDay(item.lastDate);
  return !d || d >= today;
}

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

function fact(label, value) {
  if (!value) return null;
  const box = el('div', 'pj-fact');
  box.append(el('span', '', label), el('b', '', value));
  return box;
}

export function buildPrivateCard(item, today = istTodayKey()) {
  const card = el('article', 'pj-card');

  const top = el('div', 'pj-top');
  const head = el('div', '');
  head.append(
    el('h3', 'pj-title', item.post || 'नौकरी'),
    el('div', 'pj-emp', [item.firm, item.city].filter(Boolean).join(' · ')),
  );
  top.append(head, el('span', 'pj-chip', 'निजी'));
  card.append(top);

  const facts = el('div', 'pj-facts');
  for (const f of [
    fact('सैलरी', item.salary),
    fact('योग्यता', item.qualification),
    fact('अंतिम तिथि', formatDay(item.lastDate)),
  ]) if (f) facts.append(f);
  if (facts.children.length) card.append(facts);

  if (item.description) card.append(el('p', 'pj-desc', item.description));

  const actions = el('div', 'pj-actions');
  const url = safeUrl(item.applyUrl);
  const startDay = isoDay(item.applyStart);
  const open = !startDay || startDay <= today;
  if (url) {
    const a = el('a', open ? 'pj-btn' : 'pj-btn is-off', open ? 'आवेदन करें →' : `आवेदन ${formatDay(startDay)} से`);
    if (open) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    else { a.setAttribute('aria-disabled', 'true'); }
    actions.append(a);
  }
  /* फर्म का फोन नंबर कार्ड पर दिखता है (Deepak, Q228 = 2) — लिंक हो या न हो. */
  if (item.phone) {
    const tel = el('a', 'pj-btn is-phone', `फोन करें: ${item.phone}`);
    tel.href = `tel:${String(item.phone).replace(/[^0-9+]/g, '')}`;
    actions.append(tel);
  }
  if (!url && !item.phone) {
    actions.append(el('span', 'pj-hint', 'आवेदन की जानकारी फर्म से लें'));
  }
  card.append(actions);

  /* फर्म की अपनी साइट normal है; सिर्फ़ clone जैसे domain पर चेतावनी. */
  if (domainTrust(url) === 'risky') {
    card.append(el('p', 'vac-warn is-risky',
      'चेतावनी: यह लिंक नकली/क्लोन साइट जैसा दिखता है — यहाँ पैसा न भेजें.'));
  }

  const foot = el('div', 'pj-src');
  foot.append(document.createTextNode(`डाला: ${item.firm || 'निजी फर्म'} · जाँचा: एडमिन ने`));
  card.append(foot);

  return card;
}

export function renderPrivateCards(mount, items, opts = {}) {
  if (!mount) return 0;
  const limit = Number(opts.limit || 0);
  const today = opts.today || istTodayKey();
  const live = (Array.isArray(items) ? items : [])
    .filter((it) => pjIsLive(it, today))
    .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
  const list = limit > 0 ? live.slice(0, limit) : live;

  mount.replaceChildren();
  for (const item of list) mount.append(buildPrivateCard(item, today));
  if (!list.length && opts.emptyText) mount.append(el('p', 'vac-empty', opts.emptyText));
  return list.length;
}
