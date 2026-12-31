/* Live homepage CMS & public queue status hydrator.
 * Reads public Firestore documents (/site_content/live, /queue_status/{today},
 * /closures) and updates the static homepage gracefully with zero PII exposure.
 * Falls back cleanly to static HTML when offline or when Firestore docs do not exist yet.
 */
import { fetchServerNowMs, holdActiveServer, holdText } from '../firebase/token-hold.js';
import {
  doc,
  getDoc,
  onSnapshot,
  collection,
  getDocs,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { getFirebase } from '../firebase/core.js';
import {
  DEFAULT_SITE_CONTENT,
  dayOverrideState,
  fetchDayOverride,
  formatIstDate,
  isShopOpenNow,
  liveAnnouncements,
  nextOpenDays,
  isSafeUrl,
} from '../firebase/domain.js';
import { getLang } from '../firebase/ui.js';

let lastCmsData = null;
let dayOverride = null;
let lastStatusData = null;
let lastClosures = [];

function setText(sel, value) {
  if (typeof value !== 'string' || !value.trim()) return;
  const el = document.querySelector(sel);
  if (el) el.textContent = value;
}

function applySeasonHours(content) {
  const season = content.season === 'summer' ? 'summer' : 'winter';
  const summerBox = document.getElementById('season-summer');
  const winterBox = document.getElementById('season-winter');

  if (summerBox) summerBox.classList.toggle('is-active', season === 'summer');
  if (winterBox) winterBox.classList.toggle('is-active', season === 'winter');

  const updateBox = (box, hoursObj) => {
    if (!box || !Array.isArray(hoursObj?.rows)) return;
    const ul = box.querySelector('ul');
    if (!ul) return;
    ul.replaceChildren();
    for (const row of hoursObj.rows.slice(0, 4)) {
      if (!Array.isArray(row) || row.length < 2) continue;
      const li = document.createElement('li');
      const sp = document.createElement('span');
      sp.textContent = String(row[0]);
      const b = document.createElement('b');
      b.textContent = String(row[1]);
      li.append(sp, b);
      ul.appendChild(li);
    }
  };

  updateBox(summerBox, content.hours?.summer);
  updateBox(winterBox, content.hours?.winter);

  const activeSlots = content.hours?.[season]?.slots;
  if (Array.isArray(activeSlots) && activeSlots.length >= 2) {
    const strip = document.getElementById('strip-hours');
    if (strip) {
      const prefix = getLang() === 'en' ? 'Mon–Sat:' : 'सोम–शनि:';
      strip.textContent = `${prefix} ${activeSlots[0][0]}–${activeSlots[0][1]} · ${activeSlots[1][0]}–${activeSlots[1][1]}`;
    }
  }

  const isEn = getLang() === 'en';
  const openInfo = isShopOpenNow(content, new Date(), dayOverride);
  const openPill = document.getElementById('open-now');
  const openText = document.getElementById('open-now-text');
  /* Island (live-status-pill.js) pehle se status dikha raha ho to use overwrite mat karo:
     wahi dayOverrides (holiday / der se khulna) samajhta hai. */
  const islandOwnsStatus = Boolean(document.querySelector('.ps-island'));
  if (openPill && openText && !islandOwnsStatus) {
    if (openInfo.open) {
      openPill.classList.add('is-open');
      openPill.classList.remove('is-closed');
      openText.textContent = openInfo.closesAt
        ? (isEn ? `Open now (until ${openInfo.closesAt})` : `अभी खुला है (${openInfo.closesAt} तक)`)
        : (isEn ? 'Open now' : 'अभी खुला है');
    } else {
      openPill.classList.add('is-closed');
      openPill.classList.remove('is-open');
      openText.textContent = isEn
        ? (openInfo.reason === 'sunday'
            ? 'Closed today (Sunday)'
            : (openInfo.reason === 'override' ? 'Shop closed today' : 'Closed right now'))
        : (openInfo.reason === 'sunday'
            ? 'आज रविवार — बंद'
            : (openInfo.reason === 'override' ? 'आज दुकान बंद है' : 'अभी बंद है'));
    }
  }
}

function applyAnnouncements(content) {
  const active = liveAnnouncements(content.announcements || []);
  const notice = document.getElementById('ts-notice');
  if (!notice || active.length === 0) return;

  const first = active[0];
  notice.replaceChildren();
  const strong = document.createElement('strong');
  strong.textContent = (first.label ? first.label + ': ' : '') + first.text;
  notice.appendChild(strong);

  if (first.link && isSafeUrl(first.link)) {
    const sp = document.createTextNode(' ');
    const a = document.createElement('a');
    a.href = first.link;
    a.textContent = first.link_text || 'विवरण देखें';
    if (/^https?:/i.test(first.link)) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
    notice.append(sp, a);
  }
  notice.hidden = false;
}

function applyCmsContent(data) {
  const content = {
    ...DEFAULT_SITE_CONTENT,
    ...data,
    hero: { ...DEFAULT_SITE_CONTENT.hero, ...(data.hero || {}) },
    hours: { ...DEFAULT_SITE_CONTENT.hours, ...(data.hours || {}) },
    seo: { ...DEFAULT_SITE_CONTENT.seo, ...(data.seo || {}) },
  };

  if (content.seo.title) document.title = content.seo.title;
  if (content.seo.description) {
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', content.seo.description);
  }

  setText('.hero-copy .eyebrow', content.hero.eyebrow);
  const h1 = document.querySelector('.hero-copy h1');
  if (h1 && content.hero.heading) {
    h1.replaceChildren();
    h1.appendChild(document.createTextNode(content.hero.heading));
    if (content.hero.highlight) {
      const hl = document.createElement('span');
      hl.className = 'hl';
      hl.textContent = content.hero.highlight;
      h1.appendChild(hl);
    }
  }
  setText('.hero-copy .lead', content.hero.lead);

  applySeasonHours(content);
  applyAnnouncements(content);
}

let serverNowMs = 0;

function refreshServerTime() {
  fetchServerNowMs().then((ms) => {
    if (!ms) return;
    serverNowMs = ms;
    /* Server ka samay aane ke baad board dobara paint karo - warna pehla paint
       purane stamp par ho chuka hota hai aur hold chipka reh jata hai. */
    if (lastStatusData) renderQueueSummary(lastStatusData, lastClosures);
  }).catch(() => {});
}

function renderQueueSummary(statusData, closures) {
  const boardRows = document.getElementById('board-rows');
  const boardNote = document.getElementById('board-note');
  const nextAvail = document.getElementById('next-available');
  const statusText = document.getElementById('booking-status-text');
  const statusPill = document.getElementById('booking-status');

  const isEn = getLang() === 'en';
  const todayKey = formatIstDate();
  const isClosedToday = closures.some((c) => c.date === todayKey) || statusData?.todayOpen === false
    || dayOverrideState(dayOverride, todayKey) === 'closed';
  const upcoming = nextOpenDays(closures, 1, new Date(), getLang());

  if (nextAvail && upcoming.length) {
    nextAvail.textContent = upcoming[0].label;
  }
  if (statusText && statusPill) {
    statusPill.classList.toggle('is-closed', isClosedToday);
    statusPill.classList.toggle('is-open', !isClosedToday);
    statusText.textContent = isClosedToday
      ? (isEn ? 'Closed today' : 'आज बंद')
      : (isEn ? 'Tokens open' : 'टोकन खुला है');
  }

  if (!boardRows) return;
  const waiting = Number(statusData?.waitingCount) || 0;
  const lastCalled = Number(statusData?.lastCalled) || 0;
  const nextNo = Number(statusData?.nextNumber) || 1;
  const issued = Math.max(0, nextNo - 1);

  boardRows.replaceChildren();
  const summary = document.createElement('div');
  summary.style.cssText = 'display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;';

  /* Owner order 28 Dec 2026: 16:00 se pehle token number kisi ko nahi dikhna
     chahiye - board par bhi nahi. Isliye hold ke dauran waiting/issued ginti
     chhup jati hai (usme hold wale token bhi shamil hain); "abhi bulaya gaya"
     wahi rehta hai kyunki wo pehle bulaaye gaye token hain. */
  const hold = holdActiveServer(serverNowMs || statusData?.updatedAt);
  const holdCopy = holdText(isEn ? 'en' : 'hi');
  const cards = isEn
    ? [
        ['Now Calling', lastCalled > 0 ? `#${lastCalled}` : '—'],
        ['Waiting', hold ? '—' : String(waiting)],
        ['Issued Today', hold ? '—' : String(issued)],
      ]
    : [
        ['अभी बुलाया गया', lastCalled > 0 ? `#${lastCalled}` : '—'],
        ['प्रतीक्षा में', hold ? '—' : String(waiting)],
        ['आज के कुल टोकन', hold ? '—' : String(issued)],
      ];
  for (const [label, value] of cards) {
    const box = document.createElement('div');
    box.style.cssText = 'background:#f4f8fc;border:1px solid #d7e3f0;border-radius:12px;padding:12px;text-align:center;';
    const v = document.createElement('div');
    v.style.cssText = 'font-size:24px;font-weight:800;color:#12365c;line-height:1.1;';
    v.textContent = value;
    const l = document.createElement('div');
    l.style.cssText = 'font-size:12.5px;color:#4a6078;margin-top:4px;font-weight:600;';
    l.textContent = label;
    box.append(v, l);
    summary.appendChild(box);
  }
  boardRows.appendChild(summary);

  if (boardNote) {
    boardNote.replaceChildren();
    const link = document.createElement('a');
    link.href = '/token/';
    link.textContent = isEn ? 'Get your live token or view queue →' : 'अपना लाइव टोकन लें या कतार देखें →';
    link.style.fontWeight = '700';
    boardNote.appendChild(link);
    if (hold) {
      /* Hindi pehle (counter par Hindi bolne wale customer), English chhoti line neeche. */
      const holdHi = document.createElement('p');
      holdHi.style.cssText = 'margin:10px 0 0;font-weight:700;color:#12365c;';
      holdHi.textContent = holdText('hi').lead;
      const holdEn = document.createElement('p');
      holdEn.className = 'file-caption';
      holdEn.style.cssText = 'margin:4px 0 0;font-size:12px;';
      holdEn.textContent = holdText('en').lead;
      boardNote.append(holdHi, holdEn);
    }
  }
}

async function init() {
  /* Manual override (link-config.json) — schedule se pehle owner ka faisla.
     Load hote hi status dobara paint karo, warna pehla paint purane schedule par
     ho chuka hota hai aur "khuli hai" chip chipki reh jati hai. */
  fetchDayOverride().then((ov) => {
    dayOverride = ov;
    if (!dayOverride) return;
    if (lastCmsData) applyCmsContent(lastCmsData);
    else applySeasonHours(DEFAULT_SITE_CONTENT);
    renderQueueSummary(lastStatusData, lastClosures);
  });
  refreshServerTime();
  setInterval(refreshServerTime, 5 * 60 * 1000);
  try {
    const { db } = await getFirebase();
    const todayKey = formatIstDate();

    // Load live CMS content
    try {
      const liveSnap = await getDoc(doc(db, 'site_content', 'live'));
      if (liveSnap.exists()) {
        lastCmsData = liveSnap.data();
        applyCmsContent(lastCmsData);
      }
    } catch {
      // Static HTML fallback remains active
    }

    // Load public closures
    try {
      const cSnap = await getDocs(collection(db, 'closures'));
      lastClosures = cSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
    } catch {
      lastClosures = [];
    }

    // Real-time non-PII queue summary listener
    onSnapshot(
      doc(db, 'queue_status', todayKey),
      (snap) => {
        lastStatusData = snap.exists() ? snap.data() : {};
        renderQueueSummary(lastStatusData, lastClosures);
      },
      () => {
        // Leave static HTML fallback intact on error
      }
    );
  } catch {
    // Offline or blocked — static homepage continues normally
  }
}

window.addEventListener('prayagi:lang-change', () => {
  if (lastCmsData) applyCmsContent(lastCmsData);
  else applySeasonHours(DEFAULT_SITE_CONTENT);
  if (lastStatusData !== null) renderQueueSummary(lastStatusData, lastClosures);
});

init();
