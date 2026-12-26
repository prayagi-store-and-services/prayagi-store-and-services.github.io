import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getFirebase,
  googleSignIn,
  handleFirestoreError,
  logout,
  OperationType,
  watchAuthState,
} from '../firebase/core.js';
import {
  DEFAULT_SITE_CONTENT,
  validateCmsDraft,
} from '../firebase/domain.js';
import { fetchLogins, recordLogin } from '../firebase/login-log.js';
import {
  confirmAction,
  createGoogleSignInButton,
  el,
  getLang,
  mountLangToggle,
} from '../firebase/ui.js';

const COPY = {
  hi: {
    brand: 'प्रयागी CMS एडमिन',
    sub: 'लाइव वेबसाइट सामग्री प्रबंधन (Firestore)',
    navStaff: 'स्टाफ',
    viewSite: 'साइट देखें',
    loading: 'मालिक अनुमति जाँची जा रही है…',
    authTitle: 'मालिक (Owner) साइन इन',
    authDesc: 'सिर्फ़ अधिकृत मालिक Google खाते से वेबसाइट की मुख्य सामग्री, समय और सूचनाएँ सीधे लाइव पब्लिश की जा सकती हैं।',
    signInBtn: 'Google से साइन इन करें',
    deniedTitle: 'केवल मालिक के लिए',
    deniedDesc: 'यह CMS पैनल केवल अधिकृत मालिक ईमेल से खोला जा सकता है।',
    logout: 'लॉग आउट',
    btnDraft: 'ड्राफ़्ट सेव करें',
    btnPublish: 'लाइव पब्लिश करें',
    tabHero: 'होम हीरो',
    tabHours: 'समय',
    tabNews: 'सूचनाएँ',
    tabContact: 'संपर्क और SEO',
    tabAudit: 'इतिहास',
    backHome: '← मुख्य वेबसाइट पर वापस जाएँ',
    draftSaved: 'ड्राफ़्ट Firestore में सेव हुआ।',
    published: 'मुख्य वेबसाइट पर लाइव पब्लिश हो गया।',
    publishTitle: 'वेबसाइट पर लाइव पब्लिश करें?',
    publishMsg: 'यह बदलाव तुरंत मुख्य वेबसाइट (/) पर सभी ग्राहकों को दिखने लगेगा।',
  },
  en: {
    brand: 'Prayagi CMS Admin',
    sub: 'Live Website Content Manager (Firestore)',
    navStaff: 'Staff',
    viewSite: 'View Site',
    loading: 'Checking owner access…',
    authTitle: 'Owner Sign In',
    authDesc: 'Only authorized owner Google accounts can save drafts and publish live homepage content.',
    signInBtn: 'Sign in with Google',
    deniedTitle: 'Owner Only',
    deniedDesc: 'This CMS panel is restricted to authorized owner emails.',
    logout: 'Sign out',
    btnDraft: 'Save Draft',
    btnPublish: 'Publish Live',
    tabHero: 'Home Hero',
    tabHours: 'Hours',
    tabNews: 'Announcements',
    tabContact: 'Contact & SEO',
    tabAudit: 'Audit Log',
    backHome: '← Back to main website',
    draftSaved: 'Draft saved to Firestore.',
    published: 'Published live to the homepage.',
    publishTitle: 'Publish live to website?',
    publishMsg: 'Changes will immediately be visible on the public homepage (/).',
  },
};

const $ = (id) => document.getElementById(id);
let currentUser = null;
let draft = structuredClone(DEFAULT_SITE_CONTENT);

function tr(k) {
  return COPY[getLang()][k] || COPY.hi[k] || k;
}

function setMsg(text, kind = '') {
  const n = $('cms-msg');
  n.textContent = text || '';
  n.className = 'p-msg' + (kind ? ` is-${kind}` : '');
}

function applyCopy() {
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (COPY[getLang()][k]) node.textContent = tr(k);
  });
  const gsiBtn = $('gsi-slot')?.querySelector('.gsi-material-button-contents');
  if (gsiBtn) gsiBtn.textContent = tr('signInBtn');
}

function switchTab(name) {
  document.querySelectorAll('.p-tab').forEach((b) => {
    const active = b.dataset.tab === name;
    b.classList.toggle('is-active', active);
    b.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  document.querySelectorAll('[data-panel]').forEach((p) => {
    p.hidden = p.dataset.panel !== name;
  });
  if (name === 'audit') loadAudit();
}

function fillForm() {
  $('h-eyebrow').value = draft.hero?.eyebrow || '';
  $('h-heading').value = draft.hero?.heading || '';
  $('h-highlight').value = draft.hero?.highlight || '';
  $('h-lead').value = draft.hero?.lead || '';

  const season = draft.season === 'summer' ? 'summer' : 'winter';
  document.querySelectorAll('input[name="season"]').forEach((r) => { r.checked = r.value === season; });
  const ws = draft.hours?.winter?.slots || DEFAULT_SITE_CONTENT.hours.winter.slots;
  const ss = draft.hours?.summer?.slots || DEFAULT_SITE_CONTENT.hours.summer.slots;
  $('w-s0-0').value = ws[0][0]; $('w-s0-1').value = ws[0][1];
  $('w-s1-0').value = ws[1][0]; $('w-s1-1').value = ws[1][1];
  $('s-s0-0').value = ss[0][0]; $('s-s0-1').value = ss[0][1];
  $('s-s1-0').value = ss[1][0]; $('s-s1-1').value = ss[1][1];

  $('c-phone-display').value = draft.contact?.phone_display || '';
  $('c-phone').value = draft.contact?.phone || '';
  $('c-email').value = draft.contact?.email || '';
  $('c-maps').value = draft.contact?.maps || '';
  $('c-address').value = draft.contact?.address || '';
  $('seo-title').value = draft.seo?.title || '';
  $('seo-desc').value = draft.seo?.description || '';
  renderNews();
}

function readForm() {
  const seasonEl = document.querySelector('input[name="season"]:checked');
  return {
    ...draft,
    season: seasonEl ? seasonEl.value : 'winter',
    hero: {
      eyebrow: $('h-eyebrow').value,
      heading: $('h-heading').value,
      highlight: $('h-highlight').value,
      lead: $('h-lead').value,
    },
    hours: {
      winter: {
        label: draft.hours?.winter?.label || 'शीतकालीन समय',
        slots: [[$('w-s0-0').value, $('w-s0-1').value], [$('w-s1-0').value, $('w-s1-1').value]],
      },
      summer: {
        label: draft.hours?.summer?.label || 'ग्रीष्मकालीन समय',
        slots: [[$('s-s0-0').value, $('s-s0-1').value], [$('s-s1-0').value, $('s-s1-1').value]],
      },
      sunday_closed: true,
    },
    contact: {
      phone_display: $('c-phone-display').value,
      phone: $('c-phone').value,
      email: $('c-email').value,
      maps: $('c-maps').value,
      address: $('c-address').value,
    },
    seo: {
      title: $('seo-title').value,
      description: $('seo-desc').value,
    },
  };
}

function renderNews() {
  const box = $('news-list');
  box.replaceChildren();
  const list = Array.isArray(draft.announcements) ? draft.announcements : [];
  if (!list.length) {
    box.appendChild(el('div', 'No announcements configured.', 'p-empty'));
    return;
  }
  list.forEach((item, idx) => {
    const card = el('div', undefined, 'p-item');
    card.innerHTML =
      '<div class="p-form-grid">' +
        '<div class="p-field"><label>Label</label><input data-k="label" maxlength="80"></div>' +
        '<div class="p-field"><label>Link (optional)</label><input data-k="link" maxlength="240"></div>' +
        '<div class="p-field"><label>From</label><input data-k="from" type="date"></div>' +
        '<div class="p-field"><label>To</label><input data-k="to" type="date"></div>' +
      '</div>' +
      '<div class="p-field"><label>Message</label><textarea data-k="text" rows="2" maxlength="300"></textarea></div>' +
      '<div class="p-row"><button type="button" class="p-btn p-btn-danger p-btn-sm" data-rm>Remove</button></div>';
    card.querySelector('[data-k="label"]').value = item.label || '';
    card.querySelector('[data-k="link"]').value = item.link || '';
    card.querySelector('[data-k="from"]').value = item.from || '';
    card.querySelector('[data-k="to"]').value = item.to || '';
    card.querySelector('[data-k="text"]').value = item.text || '';
    card.addEventListener('input', () => {
      item.label = card.querySelector('[data-k="label"]').value;
      item.link = card.querySelector('[data-k="link"]').value;
      item.from = card.querySelector('[data-k="from"]').value;
      item.to = card.querySelector('[data-k="to"]').value;
      item.text = card.querySelector('[data-k="text"]').value;
    });
    card.querySelector('[data-rm]').addEventListener('click', () => {
      draft.announcements.splice(idx, 1);
      renderNews();
    });
    box.appendChild(card);
  });
}

async function loadCmsContent() {
  try {
    const { db } = await getFirebase();
    const [dSnap, lSnap] = await Promise.all([
      getDoc(doc(db, 'site_content', 'draft')),
      getDoc(doc(db, 'site_content', 'live')),
    ]);
    if (dSnap.exists()) {
      draft = { ...structuredClone(DEFAULT_SITE_CONTENT), ...dSnap.data() };
      $('cms-state').textContent = 'Draft';
      $('cms-state').className = 'p-badge is-warn';
    } else if (lSnap.exists()) {
      draft = { ...structuredClone(DEFAULT_SITE_CONTENT), ...lSnap.data() };
      $('cms-state').textContent = 'Live';
      $('cms-state').className = 'p-badge is-ok';
    } else {
      const localJson = await fetch('/content.json').then((r) => r.json()).catch(() => DEFAULT_SITE_CONTENT);
      draft = { ...structuredClone(DEFAULT_SITE_CONTENT), ...localJson };
      $('cms-state').textContent = 'Seeded';
      $('cms-state').className = 'p-badge';
    }
    fillForm();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'site_content');
  }
}

async function saveContent(targetDoc) {
  const checked = validateCmsDraft(readForm());
  if (!checked.ok) {
    setMsg(checked.error, 'bad');
    return;
  }
  const { db } = await getFirebase();
  const payload = {
    ...checked.value,
    updatedBy: currentUser.email,
    updatedAt: serverTimestamp(),
  };
  try {
    await setDoc(doc(db, 'site_content', targetDoc), payload);
    const auditId = `aud_${Date.now()}`;
    await setDoc(doc(db, 'cms_audit', auditId), {
      action: targetDoc === 'live' ? 'publish' : 'save_draft',
      by: currentUser.email,
      summary: `${targetDoc === 'live' ? 'Published live' : 'Saved draft'} (season: ${payload.season}, notes: ${payload.announcements.length})`,
      createdAt: serverTimestamp(),
    });
    draft = checked.value;
    $('cms-state').textContent = targetDoc === 'live' ? 'Live' : 'Draft';
    $('cms-state').className = targetDoc === 'live' ? 'p-badge is-ok' : 'p-badge is-warn';
    setMsg(targetDoc === 'live' ? tr('published') : tr('draftSaved'), 'ok');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `site_content/${targetDoc}`);
  }
}

async function renderLoginHistory() {
  const box = $('login-log-list');
  if (!box) return;
  try {
    const { db } = await getFirebase();
    const rows = await fetchLogins(db, 50);
    box.replaceChildren();
    if (!rows.length) {
      box.appendChild(el('div', 'No logins recorded yet.', 'p-empty'));
      return;
    }
    for (const r of rows) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', r.role || 'user', 'p-badge'));
      head.appendChild(el('span', r.email || r.uid || '', 'p-item-meta'));
      card.appendChild(head);
      card.appendChild(el('div', (r.zone || '') + ' · ' + (r.stamp || r.at || ''), 'p-item-meta'));
      if (r.page) card.appendChild(el('div', 'page: ' + r.page, 'p-item-meta'));
      box.appendChild(card);
    }
  } catch (err) {
    box.replaceChildren(el('div', 'Login history load nahi hui (rules check karein).', 'p-empty'));
  }
}

async function loadAudit() {
  const box = $('audit-list');
  try {
    const { db } = await getFirebase();
    const snap = await getDocs(query(collection(db, 'cms_audit'), orderBy('createdAt', 'desc'), limit(25)));
    box.replaceChildren();
    if (snap.empty) {
      box.appendChild(el('div', 'No audit entries yet.', 'p-empty'));
      return;
    }
    for (const d of snap.docs) {
      const a = d.data();
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', a.action, 'p-badge'));
      head.appendChild(el('span', a.by, 'p-item-meta'));
      card.appendChild(head);
      card.appendChild(el('div', a.summary || '', 'p-item-meta'));
      box.appendChild(card);
    }
  } catch (err) {
    box.replaceChildren(el('div', 'No audit entries yet.', 'p-empty'));
  }
}

async function init() {
  mountLangToggle($('lang-toggle'), () => applyCopy());
  const gsiBtn = createGoogleSignInButton(tr('signInBtn'), async () => {
    setMsg('');
    try { await googleSignIn(); } catch (err) { setMsg(err.message, 'bad'); }
  });
  $('gsi-slot').appendChild(gsiBtn);

  document.querySelectorAll('.p-tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('sign-out').addEventListener('click', () => logout());
  $('denied-logout').addEventListener('click', () => logout());

  $('news-add').addEventListener('click', () => {
    if (!Array.isArray(draft.announcements)) draft.announcements = [];
    draft.announcements.unshift({ id: `n_${Date.now()}`, label: '', text: '', from: '', to: '', link: '' });
    renderNews();
  });

  $('btn-save-draft').addEventListener('click', () => saveContent('draft'));
  $('btn-publish').addEventListener('click', async () => {
    const ok = await confirmAction({
      title: tr('publishTitle'),
      message: tr('publishMsg'),
      confirmLabel: tr('btnPublish'),
      cancelLabel: 'Cancel',
    });
    if (ok) saveContent('live');
  });

  applyCopy();

  await watchAuthState(({ user, role }) => {
    $('loading-line').hidden = true;
    currentUser = user;
    if (!user) {
      $('auth-gate').hidden = false;
      $('denied-gate').hidden = true;
      $('cms-app').hidden = true;
      return;
    }
    if (role !== 'owner') {
      $('auth-gate').hidden = true;
      $('denied-gate').hidden = false;
      $('cms-app').hidden = true;
      $('denied-email').textContent = user.email || '';
      return;
    }
    $('auth-gate').hidden = true;
    $('denied-gate').hidden = true;
    $('cms-app').hidden = false;
    $('owner-email').textContent = user.email || '';
    if (db) recordLogin(db, user, role, 'admin');
    loadCmsContent();
    renderLoginHistory();
  });
}

init();
