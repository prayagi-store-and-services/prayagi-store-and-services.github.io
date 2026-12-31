/* भर्ती फ़ॉर्म — /staff/ ("भर्ती पोस्ट करें") और /admin/ ("भर्ती / नौकरी") दोनों में.
 *
 * लेआउट Deepak के 31 Dec 13:12 वॉइस नोट से:
 *   1. Title  2. Description  3. आवेदन शुरू + अंतिम तिथि  4. फीस
 *   5. वैकल्पिक (एडमिट कार्ड कब / रिजल्ट कब / परीक्षा कब) — भरने पर दिखें
 *   6. लिंक: tabs Registration / Admit Card / Result — जो जोड़ दिया वह tab बंद,
 *      बाकी खुले रहते हैं.
 *
 * नियम: स्टाफ पब्लिश करते ही सूचना लाइव (Q222 = 1); official लिंक + जाँच टिक ज़रूरी;
 * स्टाफ सिर्फ़ अपनी पोस्ट बदल/हटा सकता है, मालिक सब कुछ; कार्ड पर नाम नहीं जाता.
 */
import { getFirebase, watchAuthState } from '../firebase/core.js';
import {
  addDoc,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  EDUCATION_LABEL,
  LINK_KINDS,
  TRUST_NOTE,
  domainTrust,
  dmyToIso,
  isoToDmy,
  VAC_TYPE_LABEL,
  firstLink,
  formatDay,
  isLiveNow,
  istTodayKey,
  kindsOf,
  safeUrl,
} from './vacancies-render.js';

const COLLECTION = 'vacancies';
const AUDIT = 'vacancy_audit';

const ACTION_LABEL = {
  'create-publish': 'पोस्ट की — लाइव',
  'create-draft': 'ड्राफ्ट में सेव',
  'update-publish': 'बदली — लाइव',
  'update-draft': 'बदली — ड्राफ्ट',
  unpublish: 'लाइव रोका',
  republish: 'फिर लाइव किया',
  delete: 'हटाई',
};

const LINK_TABS = LINK_KINDS.map((l) => `
  <button type="button" class="vac-tab" data-kind="${l.key}">${l.tab}</button>`).join('');

const FORM_HTML = `
  <div class="vac-form">
    <label class="p-field">Title — सूचना की हेडिंग <span class="vac-req">*</span>
      <input id="vac-title" maxlength="140" placeholder="जैसे UPSSSC Junior Assistant / Clerk 2027 — 1,247 पद">
    </label>

    <label class="p-field">Description — भर्ती की पूरी बात
      <textarea id="vac-desc" rows="4" maxlength="600" placeholder="जैसे योग्यता, आयु, किसे आवेदन करना है, क्या साथ लाना है"></textarea>
    </label>

    <div class="vac-two">
      <label class="p-field">आवेदन कब से शुरू <span class="vac-req">*</span>
        <span class="vac-date"><input id="vac-apply-start" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"><button type="button" class="vac-date-btn" data-date-for="vac-apply-start" aria-label="कैलेंडर से चुनें"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v9h14v-9zM5 8h14V6H5v2z"/></svg></button></span>
      </label>
      <label class="p-field">अंतिम तिथि <span class="vac-req">*</span>
        <span class="vac-date"><input id="vac-last-date" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"><button type="button" class="vac-date-btn" data-date-for="vac-last-date" aria-label="कैलेंडर से चुनें"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v9h14v-9zM5 8h14V6H5v2z"/></svg></button></span>
      </label>
    </div>

    <label class="p-field">फीस (सरकारी शुल्क)
      <input id="vac-fees" maxlength="160" placeholder="जैसे सामान्य/OBC ₹185 · SC/ST/महिला ₹95">
    </label>

    <h3>Eligibility — कौन आवेदन कर सकता है</h3>
    <div class="vac-two">
      <label class="p-field">Education (शिक्षा)
        <select id="vac-education">
          <option value="">चुनें</option>
          <option value="10">10वीं पास</option>
          <option value="12">12वीं पास</option>
          <option value="graduate">ग्रेजुएट</option>
          <option value="postgraduate">पोस्ट ग्रेजुएट</option>
          <option value="iti">ITI / डिप्लोमा</option>
          <option value="any">कोई शर्त नहीं</option>
        </select>
      </label>
      <label class="p-field">Minimum age (कम से कम उम्र)
        <input id="vac-age-min" type="number" inputmode="numeric" min="14" max="70" placeholder="जैसे 18">
      </label>
      <label class="p-field">Maximum age (ज़्यादा से ज़्यादा उम्र)
        <input id="vac-age-max" type="number" inputmode="numeric" min="14" max="70" placeholder="जैसे 30">
      </label>
    </div>
    <label class="p-field">बाकी शर्तें (जैसे टाइपिंग, अनुभव, दस्तावेज़)
      <input id="vac-eligibility-extra" maxlength="300" placeholder="जैसे हिंदी टाइपिंग 25 शब्द/मिनट, CCC">
    </label>

    <h3>वैकल्पिक — जो भरोगे वही साइट पर दिखेगा</h3>
    <div class="vac-two">
      <label class="p-field">एडमिट कार्ड कब आएगा
        <span class="vac-date"><input id="vac-admit-card-date" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"><button type="button" class="vac-date-btn" data-date-for="vac-admit-card-date" aria-label="कैलेंडर से चुनें"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v9h14v-9zM5 8h14V6H5v2z"/></svg></button></span>
      </label>
      <label class="p-field">रिजल्ट कब आएगा
        <span class="vac-date"><input id="vac-result-date" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"><button type="button" class="vac-date-btn" data-date-for="vac-result-date" aria-label="कैलेंडर से चुनें"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v9h14v-9zM5 8h14V6H5v2z"/></svg></button></span>
      </label>
      <label class="p-field">परीक्षा कब होगी
        <span class="vac-date"><input id="vac-exam-date" inputmode="numeric" maxlength="10" placeholder="dd/mm/yyyy"><button type="button" class="vac-date-btn" data-date-for="vac-exam-date" aria-label="कैलेंडर से चुनें"><svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M7 2h2v2h6V2h2v2h2a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2V2zm12 8H5v9h14v-9zM5 8h14V6H5v2z"/></svg></button></span>
      </label>

      <label class="p-field">कुल पद<input id="vac-posts" maxlength="40" placeholder="जैसे 1247"></label>
      <label class="p-field">विभाग / संस्था<input id="vac-org" maxlength="120" placeholder="जैसे UPSSSC"></label>
    </div>

    <h3>लिंक — कौन सा लिंक दे रहे हो</h3>
    <p class="vac-note">जो tab एक बार जोड़ दिया, वह बंद हो जाता है; बाकी दोनों खुले रहते हैं. कम से कम एक official लिंक ज़रूरी है.</p>
    <div class="vac-tabs" id="vac-link-tabs">${LINK_TABS}</div>
    <div class="vac-link-entry" id="vac-link-entry">
      <label class="p-field">
        <span id="vac-link-label">लिंक</span>
        <input id="vac-link-url" inputmode="url" maxlength="400" placeholder="https://">
      </label>
      <button type="button" class="p-btn p-btn-ghost p-btn-sm" id="vac-link-add">जोड़ें</button>
    </div>
    <div class="vac-links" id="vac-link-list"></div>

    <label class="vac-check">
      <input type="checkbox" id="vac-verified">
      <span><b>मैंने official साइट पर सूचना खोलकर देख लिया है</b> — तिथि, फीस और लिंक official सूचना से मिलते हैं.</span>
    </label>

    <div class="vac-bar">
      <button type="button" class="p-btn p-btn-teal" id="vac-save">पब्लिश करें — साइट पर लाइव</button>
      <button type="button" class="p-btn p-btn-ghost" id="vac-draft">ड्राफ्ट सेव करें</button>
      <button type="button" class="p-btn p-btn-ghost" id="vac-cancel" hidden>नई पोस्ट</button>
    </div>
    <p class="vac-msg" id="vac-msg" role="status"></p>
  </div>
`;

const LEGACY_CLEAR = {
  ageGroup: deleteField(),
  qualification: deleteField(),
  ageLimit: deleteField(),
  noticeUrl: deleteField(),
  applyUrl: deleteField(),
  feeLastDate: deleteField(),
  createdByEmail: deleteField(),
  createdByName: deleteField(),
  updatedByEmail: deleteField(),
  verifiedByEmail: deleteField(),
};

const TEXT_FIELDS = {
  title: 'vac-title', description: 'vac-desc', fees: 'vac-fees', posts: 'vac-posts',
  org: 'vac-org', education: 'vac-education', ageMin: 'vac-age-min', ageMax: 'vac-age-max',
  eligibilityExtra: 'vac-eligibility-extra',
};
const DATE_FIELDS = {
  applyStart: 'vac-apply-start', lastDate: 'vac-last-date', admitCardDate: 'vac-admit-card-date',
  resultDate: 'vac-result-date', examDate: 'vac-exam-date',
};

function $(id) { return document.getElementById(id); }

/* dd/mm/yyyy टाइप करते ही स्लैश अपने आप — भारत का format (Deepak, 13:21). */
function wireDateInput(id) {
  const node = $(id);
  if (!node) return;
  node.addEventListener('input', () => {
    const digits = node.value.replace(/\D/g, '').slice(0, 8);
    let out = digits.slice(0, 2);
    if (digits.length > 2) out += `/${digits.slice(2, 4)}`;
    if (digits.length > 4) out += `/${digits.slice(4, 8)}`;
    node.value = out;
  });
}


const CAL_MONTHS = ['जनवरी', 'फरवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई',
  'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
const CAL_DOW = ['र', 'सो', 'मं', 'बु', 'गु', 'शु', 'श'];

/* छोटा कैलेंडर पिकर — dd/mm/yyyy ही भरता है (native date input mm/dd दिखाता है).
 * टाइपिंग भी चलती रहती है; यह सिर्फ़ दूसरा रास्ता है. */
function attachCalendar(id) {
  const input = $(id);
  const btn = document.querySelector(`[data-date-for="${id}"]`);
  if (!input || !btn) return;
  let pop = null;

  function onDoc(e) {
    if (!pop) return;
    if (pop.contains(e.target) || btn.contains(e.target)) return;
    close();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  function close() {
    if (!pop) return;
    pop.remove(); pop = null;
    document.removeEventListener('mousedown', onDoc, true);
    document.removeEventListener('keydown', onKey, true);
  }
  function mkBtn(label, fn, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (cls) b.className = cls;
    b.addEventListener('click', (e) => { e.preventDefault(); fn(); });
    return b;
  }

  function placePopup() {
    if (!pop) return;
    pop.classList.remove('is-up', 'is-right');
    const anchor = input.getBoundingClientRect();
    const box = pop.getBoundingClientRect();
    const margin = 12;
    if (window.innerHeight - anchor.bottom < box.height + margin && anchor.top > box.height + margin) {
      pop.classList.add('is-up');
    }
    const wrap = input.parentElement.getBoundingClientRect();
    if (wrap.left + box.width > window.innerWidth - 8) pop.classList.add('is-right');
  }

  function open() {
    if (pop) { close(); return; }
    const seed = dmyToIso(input.value) || istTodayKey();
    let [year, month] = seed.split('-').map(Number);
    month -= 1;

    pop = document.createElement('div');
    pop.className = 'vac-cal';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'तारीख चुनें');
    input.parentElement.appendChild(pop);
    document.addEventListener('mousedown', onDoc, true);
    document.addEventListener('keydown', onKey, true);

    /* जगह देखकर popup की दिशा: नीचे जगह न हो तो ऊपर, दाईं तरफ़ कटे तो बाएँ. */
    placePopup();

    function render() {
      pop.replaceChildren();
      const head = document.createElement('div');
      head.className = 'vac-cal-head';
      const title = document.createElement('strong');
      title.textContent = `${CAL_MONTHS[month]} ${year}`;
      head.append(
        mkBtn('‹', () => { month -= 1; if (month < 0) { month = 11; year -= 1; } render(); }, 'vac-cal-nav'),
        title,
        mkBtn('›', () => { month += 1; if (month > 11) { month = 0; year += 1; } render(); }, 'vac-cal-nav'),
      );

      const grid = document.createElement('div');
      grid.className = 'vac-cal-grid';
      for (const d of CAL_DOW) {
        const c = document.createElement('span');
        c.className = 'vac-cal-dow';
        c.textContent = d;
        grid.append(c);
      }
      const startDow = new Date(Date.UTC(year, month, 1)).getUTCDay();
      const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
      for (let i = 0; i < startDow; i += 1) grid.append(document.createElement('span'));
      const selected = dmyToIso(input.value);
      const todayIso = istTodayKey();
      for (let d = 1; d <= days; d += 1) {
        const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        const day = mkBtn(String(d), () => {
          input.value = isoToDmy(iso);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          close();
          input.focus();
        }, 'vac-cal-day');
        if (iso === todayIso) day.classList.add('is-today');
        if (iso === selected) day.classList.add('is-sel');
        grid.append(day);
      }

      const foot = document.createElement('div');
      foot.className = 'vac-cal-foot';
      foot.append(
        mkBtn('आज', () => {
          input.value = isoToDmy(istTodayKey());
          input.dispatchEvent(new Event('input', { bubbles: true }));
          close();
        }, 'vac-mini'),
        mkBtn('हटाएँ', () => { input.value = ''; close(); }, 'vac-mini is-danger'),
      );
      pop.append(head, grid, foot);
    }
    render();
  }

  btn.addEventListener('click', (e) => { e.preventDefault(); open(); });
}

function readDate(id) {
  const raw = ($(id)?.value || '').trim();
  if (!raw) return { iso: '', raw, ok: true };
  const iso = dmyToIso(raw);
  return { iso, raw, ok: Boolean(iso) };
}

export async function initVacancyPanel({ root, mode = 'staff' }) {
  if (!root) return;
  const isOwner = mode === 'owner';
  const state = { user: null, role: 'guest', editingId: '', posts: [], loaded: false, activeKind: 'registrationUrl', links: {} };

  root.innerHTML = `
    <div class="p-between">
      <h2>${isOwner ? 'भर्ती / नौकरी — सारी पोस्ट' : 'भर्ती / सूचना पोस्ट करें'}</h2>
      <span class="p-badge">${isOwner ? 'मालिक' : 'स्टाफ'}</span>
    </div>
    <p class="p-hint">${isOwner
      ? 'स्टाफ और मालिक की सारी भर्तियाँ यहाँ हैं. किसी को भी बदलो, लाइव रोको या हटाओ. अंतिम तिथि बीतते ही सूचना साइट से अपने आप हट जाती है.'
      : 'जो भरोगे वही साइट के नौकरी सेक्शन में उसी समय दिखने लगेगा. भरने से पहले official सूचना खोलकर तिथि और फीस मिला लो.'}</p>
    <p class="p-msg" id="vac-gate">अनुमति जाँची जा रही है…</p>
    <div id="vac-body" hidden>${FORM_HTML}
      <div id="vac-list-wrap" style="margin-top:18px"></div>
      ${isOwner ? '<div id="vac-audit-wrap" style="margin-top:18px"></div>' : ''}
    </div>
  `;

  await watchAuthState(({ user, role }) => {
    state.user = user;
    state.role = role;
    const gate = $('vac-gate');
    const body = $('vac-body');
    const allowed = Boolean(user) && (isOwner ? role === 'owner' : (role === 'owner' || role === 'staff'));
    if (!allowed) {
      if (gate) gate.textContent = user ? 'इस पेज के लिए अनुमति नहीं है.' : 'साइन इन करने पर यहाँ भर्ती पोस्ट करने का फ़ॉर्म दिखेगा.';
      if (body) body.hidden = true;
      return;
    }
    if (gate) gate.textContent = '';
    if (body) body.hidden = false;
    if (!state.loaded) { state.loaded = true; wireForm(); }
    refreshList();
  });

  /* ---------- links ---------- */

  function linkFor(kind) { return safeUrl(state.links[kind] || ''); }

  function renderLinks() {
    const tabs = $('vac-link-tabs');
    const list = $('vac-link-list');
    if (!tabs || !list) return;
    tabs.querySelectorAll('.vac-tab').forEach((btn) => {
      const kind = btn.dataset.kind;
      const has = Boolean(linkFor(kind));
      btn.classList.toggle('is-on', kind === state.activeKind && !has);
      btn.classList.toggle('is-done', has);
      btn.disabled = has;
      const label = LINK_KINDS.find((l) => l.key === kind).tab;
      btn.textContent = has ? `${label} ✓` : label;
    });

    list.replaceChildren();
    for (const l of LINK_KINDS) {
      const url = linkFor(l.key);
      if (!url) continue;
      const row = document.createElement('div');
      row.className = 'vac-link-row';
      const name = document.createElement('b');
      name.textContent = l.tab;
      const link = document.createElement('a');
      link.href = url; link.target = '_blank'; link.rel = 'noopener noreferrer';
      link.textContent = url.length > 52 ? `${url.slice(0, 52)}…` : url;
      const trust = domainTrust(url);
      if (trust !== 'official') {
        const warn = document.createElement('span');
        warn.className = trust === 'risky' ? 'vac-warn is-risky is-inline' : 'vac-warn is-inline';
        warn.textContent = trust === 'risky' ? '⚠ official साइट नहीं (क्लोन हो सकती है)' : '⚠ official साइट नहीं लगती';
        row.append(warn);
      }
      const edit = document.createElement('button');
      edit.type = 'button'; edit.className = 'vac-mini'; edit.textContent = 'बदलें';
      edit.addEventListener('click', () => {
        state.links[l.key] = '';
        state.activeKind = l.key;
        const input = $('vac-link-url');
        if (input) input.value = url;
        renderLinks();
      });
      const del = document.createElement('button');
      del.type = 'button'; del.className = 'vac-mini is-danger'; del.textContent = 'हटाएँ';
      del.addEventListener('click', () => {
        state.links[l.key] = '';
        const input = $('vac-link-url');
        if (input) input.value = '';
        renderLinks();
      });
      row.append(name, link, edit, del);
      list.append(row);
    }

    const label = $('vac-link-label');
    const current = LINK_KINDS.find((l) => l.key === state.activeKind);
    if (label) label.textContent = `${current ? current.tab : 'लिंक'} का official लिंक`;
    const entry = $('vac-link-entry');
    if (entry) entry.hidden = Boolean(linkFor(state.activeKind));
  }

  function selectKind(kind) {
    if (linkFor(kind)) return;
    state.activeKind = kind;
    const input = $('vac-link-url');
    if (input) { input.value = ''; input.focus(); }
    renderLinks();
  }

  function addLink() {
    const input = $('vac-link-url');
    const url = safeUrl(input?.value || '');
    if (!url || !url.startsWith('https://')) {
      setMsg('लिंक https:// से शुरू होना चाहिए.', 'bad');
      return;
    }
    state.links[state.activeKind] = url;
    if (input) input.value = '';
    const next = LINK_KINDS.find((l) => !linkFor(l.key));
    if (next) state.activeKind = next.key;
    setMsg('');
    renderLinks();
  }

  /* ---------- form ---------- */

  function values() {
    const out = { links: {}, dateErrors: [] };
    for (const [key, id] of Object.entries(TEXT_FIELDS)) out[key] = ($(id)?.value || '').trim();
    for (const [key, id] of Object.entries(DATE_FIELDS)) {
      const d = readDate(id);
      out[key] = d.iso;
      if (!d.ok) out.dateErrors.push(d.raw);
    }
    for (const l of LINK_KINDS) out.links[l.key] = linkFor(l.key);
    return out;
  }

  function fill(item) {
    for (const [key, id] of Object.entries(TEXT_FIELDS)) {
      const node = $(id); if (node) node.value = item[key] || '';
    }
    for (const [key, id] of Object.entries(DATE_FIELDS)) {
      const node = $(id); if (node) node.value = isoToDmy(item[key] || '');
    }
    state.links = {};
    for (const l of LINK_KINDS) state.links[l.key] = safeUrl(item[l.key]) || '';
    state.activeKind = (LINK_KINDS.find((l) => !state.links[l.key]) || LINK_KINDS[0]).key;
    const input = $('vac-link-url'); if (input) input.value = '';
    $('vac-verified').checked = Number(item.verifiedAtMs || 0) > 0;
    $('vac-cancel').hidden = !item.id;
    state.editingId = item.id || '';
    renderLinks();
    setMsg(item.id ? 'पुरानी पोस्ट बदली जा रही है — बदलकर सेव करें.' : '');
    $('vac-body')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  function clearForm() {
    for (const id of Object.values(TEXT_FIELDS)) { const n = $(id); if (n) n.value = ''; }
    for (const id of Object.values(DATE_FIELDS)) { const n = $(id); if (n) n.value = ''; }
    state.links = {};
    state.activeKind = LINK_KINDS[0].key;
    const input = $('vac-link-url'); if (input) input.value = '';
    $('vac-verified').checked = false;
    $('vac-cancel').hidden = true;
    state.editingId = '';
    renderLinks();
    setMsg('');
  }

  function setMsg(text, kind) {
    const box = $('vac-msg');
    if (!box) return;
    box.textContent = text || '';
    box.className = `vac-msg${kind ? ` is-${kind}` : ''}`;
  }

  function validate(v, publishing) {
    if (v.dateErrors.length) return `तारीख dd/mm/yyyy में डालें (जैसे 27/01/2027) — यह ठीक नहीं: ${v.dateErrors[0]}`;
    if (!v.title || v.title.length < 3) return 'Title लिखें (कम से कम 3 अक्षर).';
    if (!v.lastDate) return 'अंतिम तिथि डालें.';
    if (v.applyStart && v.lastDate && v.applyStart > v.lastDate) return 'आवेदन शुरू की तारीख अंतिम तिथि से बाद की नहीं हो सकती.';
    const ageMin = Number(v.ageMin) || 0;
    const ageMax = Number(v.ageMax) || 0;
    if (ageMin && ageMax && ageMin > ageMax) return 'Minimum age, maximum age से बड़ी नहीं हो सकती.';
    if ((ageMin && (ageMin < 14 || ageMin > 70)) || (ageMax && (ageMax < 14 || ageMax > 70))) return 'आयु 14 से 70 के बीच लिखें.';

    if (v.description.length > 600) return 'Description 600 अक्षर से ज़्यादा नहीं हो सकती.';
    if (publishing && !$('vac-verified').checked) return 'पब्लिश करने से पहले "मैंने official साइट पर जाँच लिया" टिक करें.';
    return '';
  }

  function payload(v, publishing) {
    const now = Date.now();
    const user = state.user;
    const data = {
      title: v.title,
      org: v.org,
      description: v.description,
      applyStart: v.applyStart,
      lastDate: v.lastDate,
      fees: v.fees,
      posts: v.posts,
      education: v.education,
      ageMin: Number(v.ageMin) || 0,
      ageMax: Number(v.ageMax) || 0,
      eligibilityExtra: v.eligibilityExtra,
      admitCardDate: v.admitCardDate,
      resultDate: v.resultDate,
      examDate: v.examDate,
      registrationUrl: v.links.registrationUrl || '',
      admitCardUrl: v.links.admitCardUrl || '',
      resultUrl: v.links.resultUrl || '',
      type: (kindsOf(v.links)[0] || 'job'),
      status: publishing ? 'published' : 'draft',
      updatedAt: serverTimestamp(),
      updatedAtMs: now,
    };
    /* Published vacancy sabke padhne layak hai, isliye isme sirf tithi rakhte hain —
     * kisne jaancha, uska naam/email sirf vacancy_audit (owner-only) me jata hai. */
    if ($('vac-verified').checked) data.verifiedAtMs = now;
    return data;
  }

  async function save(publishing) {
    const v = values();
    const problem = validate(v, publishing);
    if (problem) { setMsg(problem, 'bad'); return; }
    const btn = $(publishing ? 'vac-save' : 'vac-draft');
    if (btn) btn.disabled = true;
    let doneMsg = '';
    setMsg('सेव हो रहा है…');
    try {
      const { db } = await getFirebase();
      const data = payload(v, publishing);
      if (state.editingId) {
        /* पुराने docs में ये fields पड़े रह गए थे (ageGroup वगैरह). rules नए shape के हैं,
         * इसलिए save से पहले इन्हें मिटा देते हैं — वरना edit/withdraw हमेशा permission-denied. */
        await updateDoc(doc(db, COLLECTION, state.editingId), { ...data, ...LEGACY_CLEAR });
        await writeAudit(db, publishing ? 'update-publish' : 'update-draft', state.editingId, v.title);
        doneMsg = publishing ? 'बदलाव सेव हो गया — साइट पर लाइव है.' : 'ड्राफ्ट सेव हो गया.';
      } else {
        const user = state.user;
        /* Sirf uid — email/naam public doc me nahi (Deepak ka rule). */
        const ref = await addDoc(collection(db, COLLECTION), {
          ...data,
          createdByUid: user.uid,
          createdAt: serverTimestamp(),
          createdAtMs: Date.now(),
        });
        await writeAudit(db, publishing ? 'create-publish' : 'create-draft', ref.id, v.title);
        doneMsg = publishing ? 'पब्लिश हो गया — साइट पर अभी लाइव है.' : 'ड्राफ्ट सेव हो गया.';
      }
      clearForm();
      if (doneMsg) setMsg(doneMsg, 'ok');
      await refreshList();
    } catch (err) {
      setMsg(`सेव नहीं हुआ: ${err && err.code ? err.code : 'गड़बड़'}. फिर कोशिश करें.`, 'bad');
      console.warn('vacancy save failed', err);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  async function writeAudit(db, action, vacancyId, title) {
    const user = state.user;
    try {
      await addDoc(collection(db, AUDIT), {
        action,
        vacancyId: vacancyId || '',
        title: String(title || '').slice(0, 140),
        actorUid: user?.uid || '',
        actorEmail: (user?.email || '').toLowerCase(),
        actorName: user?.displayName || '',
        at: serverTimestamp(),
        atMs: Date.now(),
      });
    } catch (err) {
      console.warn('vacancy audit failed', err && err.code ? err.code : err);
    }
  }

  async function refreshList() {
    const wrap = $('vac-list-wrap');
    if (!wrap || !state.user) return;
    try {
      const { db } = await getFirebase();
      const q = isOwner
        ? query(collection(db, COLLECTION), limit(200))
        : query(collection(db, COLLECTION), where('createdByUid', '==', state.user.uid), limit(100));
      const snap = await getDocs(q);
      state.posts = snap.docs.map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => Number(b.createdAtMs || 0) - Number(a.createdAtMs || 0));
      wrap.replaceChildren(listNode(state.posts));
      if (isOwner) refreshAudit(db);
    } catch (err) {
      wrap.replaceChildren(note('लिस्ट नहीं खुली. फिर कोशिश करें.'));
      console.warn('vacancy list failed', err && err.code ? err.code : err);
    }
  }

  async function refreshAudit(db) {
    const wrap = $('vac-audit-wrap');
    if (!wrap) return;
    try {
      const snap = await getDocs(query(collection(db, AUDIT), limit(200)));
      const rows = snap.docs.map((d) => d.data())
        .sort((a, b) => Number(b.atMs || 0) - Number(a.atMs || 0)).slice(0, 25);
      const box = document.createElement('div');
      const h = document.createElement('h3');
      h.textContent = 'भर्ती का ऑडिट लॉग (सिर्फ़ मालिक को दिखता है)';
      box.append(h, note('किसने, कब, क्या किया — नाम सिर्फ़ यहाँ रहता है, साइट पर नहीं.'));
      const table = document.createElement('table');
      table.className = 'vac-table';
      const head = document.createElement('thead');
      const hr = document.createElement('tr');
      for (const label of ['समय', 'किसने', 'क्या']) {
        const th = document.createElement('th'); th.textContent = label; hr.append(th);
      }
      head.append(hr); table.append(head);
      const body = document.createElement('tbody');
      if (!rows.length) {
        const tr = document.createElement('tr');
        const td = document.createElement('td'); td.colSpan = 3; td.textContent = 'अभी कोई बदलाव दर्ज नहीं है.';
        tr.append(td); body.append(tr);
      }
      for (const r of rows) {
        const tr = document.createElement('tr');
        const when = document.createElement('td'); when.className = 'vac-who';
        when.textContent = new Date(Number(r.atMs || 0)).toLocaleString('hi-IN', { timeZone: 'Asia/Kolkata' });
        const who = document.createElement('td');
        who.textContent = `${r.actorName || ''} ${r.actorEmail ? `(${r.actorEmail})` : ''}`.trim() || '—';
        const what = document.createElement('td');
        what.textContent = `${ACTION_LABEL[r.action] || r.action}: ${r.title || ''}`;
        tr.append(when, who, what); body.append(tr);
      }
      table.append(body); box.append(table);
      wrap.replaceChildren(box);
    } catch (err) {
      wrap.replaceChildren(note('ऑडिट लॉग नहीं खुला.'));
      console.warn('vacancy audit read failed', err && err.code ? err.code : err);
    }
  }

  function note(text) {
    const p = document.createElement('p');
    p.className = 'vac-note';
    p.textContent = text;
    return p;
  }

  function button(label, onClick, danger) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    if (danger) b.className = 'is-danger';
    b.addEventListener('click', onClick);
    return b;
  }

  function listNode(posts) {
    const box = document.createElement('div');
    const h = document.createElement('h3');
    h.textContent = isOwner ? 'सारी भर्तियाँ' : 'मेरी पोस्ट की हुई भर्तियाँ';
    box.append(h);
    box.append(note(isOwner
      ? 'तिथि बीत गई वाली सूचना साइट पर नहीं दिखती — "बदलें" से तारीख बढ़ाकर फिर लाइव कर सकते हैं.'
      : 'स्टाफ अपनी पोस्ट बदल या हटा सकता है — दूसरे की नहीं.'));
    if (!posts.length) { box.append(note('अभी कोई पोस्ट नहीं.')); return box; }

    const today = istTodayKey();
    const table = document.createElement('table');
    table.className = 'vac-table';
    const head = document.createElement('thead');
    const hr = document.createElement('tr');
    const cols = ['सूचना', 'अंतिम तिथि', ...(isOwner ? ['किसने डाला', 'official लिंक'] : []), 'स्थिति', 'क्या करें'];
    for (const c of cols) { const th = document.createElement('th'); th.textContent = c; hr.append(th); }
    head.append(hr); table.append(head);

    const body = document.createElement('tbody');
    for (const p of posts) {
      const tr = document.createElement('tr');
      const title = document.createElement('td');
      const strong = document.createElement('b'); strong.textContent = p.title || '(बिना नाम)';
      const sub = document.createElement('div'); sub.className = 'vac-who';
      sub.textContent = [p.org, p.posts ? `${p.posts} पद` : '', kindsOf(p).map((k) => VAC_TYPE_LABEL[k]).join(' · ')].filter(Boolean).join(' · ');
      title.append(strong, sub);
      tr.append(title);

      const last = document.createElement('td');
      last.textContent = formatDay(p.lastDate) || '—';
      tr.append(last);

      if (isOwner) {
        const who = document.createElement('td');
        who.className = 'vac-who';
        /* doc me naam/email jaan-boojh kar nahi rakha — audit log me poora naam hai. */
        who.textContent = `स्टाफ · ${p.createdAtMs ? new Date(Number(p.createdAtMs)).toLocaleDateString('hi-IN', { timeZone: 'Asia/Kolkata' }) : ''}`;
        tr.append(who);
        const linkCell = document.createElement('td');
        const ok = Number(p.verifiedAtMs || 0) > 0;
        const badge = document.createElement('div');
        badge.textContent = ok ? '✔ जाँचा' : '⚠ जाँच दर्ज नहीं';
        badge.style.fontWeight = '800';
        badge.style.color = ok ? '#14532d' : '#b45309';
        const host = document.createElement('div');
        host.className = 'vac-who';
        host.textContent = firstLink(p) || '';
        linkCell.append(badge, host);
        tr.append(linkCell);
      }

      const status = document.createElement('td');
      const chip = document.createElement('span');
      const live = isLiveNow(p, today);
      chip.className = `vac-chip ${live ? 'is-live' : p.status === 'published' ? 'is-soon' : ''}`;
      chip.textContent = live ? 'लाइव' : p.status === 'published' ? 'तिथि बीत गई' : 'ड्राफ्ट';
      status.append(chip);
      tr.append(status);

      const act = document.createElement('td');
      const bar = document.createElement('div'); bar.className = 'vac-act';
      bar.append(button('बदलें', () => fill(p)));
      if (isOwner) {
        if (p.status === 'published') bar.append(button('लाइव रोकें', () => setStatus(p, 'withdrawn', 'unpublish')));
        else bar.append(button('लाइव करें', () => setStatus(p, 'published', 'republish')));
      }
      bar.append(button('हटाएँ', () => remove(p), true));
      act.append(bar);
      tr.append(act);
      body.append(tr);
    }
    table.append(body);
    box.append(table);
    return box;
  }

  async function setStatus(post, status, action) {
    try {
      const { db } = await getFirebase();
      await updateDoc(doc(db, COLLECTION, post.id), {
        status,
        updatedAt: serverTimestamp(),
        updatedAtMs: Date.now(),
      });
      await writeAudit(db, action, post.id, post.title);
      await refreshList();
    } catch (err) {
      setMsg('स्थिति नहीं बदली. फिर कोशिश करें.', 'bad');
      console.warn('vacancy status failed', err);
    }
  }

  async function remove(post) {
    if (!window.confirm(`"${post.title}" हटाना है? यह वापस नहीं आएगी.`)) return;
    try {
      const { db } = await getFirebase();
      await deleteDoc(doc(db, COLLECTION, post.id));
      await writeAudit(db, 'delete', post.id, post.title);
      if (state.editingId === post.id) clearForm();
      await refreshList();
    } catch (err) {
      setMsg('हटाई नहीं गई. फिर कोशिश करें.', 'bad');
      console.warn('vacancy delete failed', err);
    }
  }

  function wireForm() {
    Object.values(DATE_FIELDS).forEach((id) => { wireDateInput(id); attachCalendar(id); });
    $('vac-save').addEventListener('click', () => save(true));
    $('vac-draft').addEventListener('click', () => save(false));
    $('vac-cancel').addEventListener('click', clearForm);
    $('vac-link-add').addEventListener('click', addLink);
    $('vac-link-url').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } });
    $('vac-link-tabs').querySelectorAll('.vac-tab').forEach((btn) => {
      btn.addEventListener('click', () => selectKind(btn.dataset.kind));
    });
    renderLinks();
  }
}
