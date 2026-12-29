import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  getFirebase,
  getWorkspaceToken,
  googleSignIn,
  handleFirestoreError,
  logout,
  OperationType,
  requestWorkspaceAccess,
  watchAuthState,
} from '../firebase/core.js';
import { sendTokenWhatsappNotification } from '../firebase/whatsapp-notify.js';
import {
  buildWhatsAppSlipUrl,
  canAccessStaff,
  cleanMobile,
  DEFAULT_SERVICES,
  formatIstDate,
  isValidMobile,
  makeTokenDocId,
  normalizeEmail,
  summarizeTokens,
  tokensToCsv,
  validateBookingInput,
  validateTokenInput,
} from '../firebase/domain.js';
import { createdInHoldWindow, fetchServerNowMs, holdActiveServer, holdSendText, holdText, inHoldWindow, timeMs } from '../firebase/token-hold.js';
import { announceErrorText, speakToken } from '../firebase/token-announce.js';
import {
  confirmAction,
  createGoogleSignInButton,
  el,
  fmtBytes,
  getLang,
  mountLangToggle,
} from '../firebase/ui.js';
import {
  createCalendarEvent,
  createTask,
  deleteCalendarEvent,
  deleteDriveFile,
  deleteTask,
  findOrCreateAppFolder,
  listCalendarEvents,
  listDriveFiles,
  listTaskLists,
  listTasks,
  openDrivePicker,
  updateTaskStatus,
  uploadDriveFile,
} from '../firebase/workspace.js';

const COPY = {
  hi: {
    brand: 'प्रयागी स्टाफ डैशबोर्ड',
    sub: 'लाइव टोकन, अपॉइंटमेंट, Drive और Calendar',
    navAdmin: 'CMS एडमिन',
    navToken: 'ग्राहक टोकन',
    loading: 'अनुमति जाँची जा रही है…',
    authTitle: 'स्टाफ और मालिक साइन इन',
    authDesc: 'केवल मालिक (owner) और Firestore allowlist में सक्रिय स्टाफ ईमेल ही यह डैशबोर्ड खोल सकते हैं।',
    authB1: 'लाइव टोकन कॉल, पूर्ण और भुगतान मार्किंग',
    authB2: 'अपॉइंटमेंट प्रबंधन और Google Calendar सिंक',
    authB3: 'ग्राहक दस्तावेज़ (Google Drive और Picker)',
    authB4: 'दैनिक कार्य सूची (Google Tasks)',
    signInBtn: 'Google से साइन इन करें',
    deniedTitle: 'एक्सेस प्रतिबंधित है',
    deniedDesc: 'यह ईमेल अभी स्टाफ allowlist में सक्रिय नहीं है। कृपया मालिक से अपना Google ईमेल जुड़वाएँ।',
    deniedRules: 'अनुमति नहीं मिली — Firestore rules publish करना बाकी है। मालिक के publish करने के बाद दोबारा कोशिश करें।',
    deniedTimeout: 'अनुमति की जाँच समय पर पूरी नहीं हो पाई। नेटवर्क जाँचें और दोबारा कोशिश करें।',
    tokensDenied: 'टोकन सूची नहीं खुल पाई — Firestore rules publish होना बाकी है।',
    goCustomer: 'ग्राहक खाता खोलें',
    logout: 'लॉग आउट',
    openAnnounce: 'आवाज़ स्क्रीन',
    tabTokens: 'लाइव टोकन',
    tabBookings: 'अपॉइंटमेंट और कैलेंडर',
    tabDrive: 'ग्राहक दस्तावेज़ (Drive)',
    tabTasks: 'कार्य सूची (Tasks)',
    tabAdmin: 'स्टाफ और बंद दिन',
    statNext: 'अगला टोकन',
    statCalled: 'अभी कॉल किया',
    statWaiting: 'इंतज़ार में',
    statTotal: 'कुल टोकन',
    issueTitle: 'नया टोकन जारी करें (वॉक-इन)',
    lblDate: 'तारीख',
    lblName: 'नाम',
    lblMobile: 'मोबाइल (10 अंक)',
    lblMobileOpt: 'मोबाइल (वैकल्पिक, 10 अंक)',
    lblService: 'सेवा',
    lblTime: 'समय',
    lblNote: 'नोट',
    lblCategory: 'श्रेणी',
    lblReason: 'कारण',
    lblSearch: 'फ़ाइल खोजें',
    lblUpload: 'नई फ़ाइल अपलोड करें',
    btnIssue: 'टोकन जारी करें',
    queueList: 'आज की टोकन सूची',
    newBooking: 'नई बुकिंग जोड़ें',
    emergLbl: 'इमरजेंसी बुकिंग (₹50)',
    calSync: 'Google Calendar में जोड़ें',
    btnSaveBooking: 'बुकिंग सहेजें',
    bookingsTitle: 'सभी अपॉइंटमेंट',
    loadCal: 'Google Calendar देखें',
    upcomingCal: 'आगामी Google Calendar इवेंट',
    reconnectGoogle: 'Google दोबारा जोड़ें',
    calNeedAccess: 'Calendar के लिए Google की अनुमति चाहिए — नीचे बटन दबाएँ।',
    driveNeedAccess: 'Drive दस्तावेज़ों के लिए Google की अनुमति चाहिए — नीचे बटन दबाएँ।',
    tasksNeedAccess: 'Google Tasks के लिए Google की अनुमति चाहिए — नीचे बटन दबाएँ।',
    driveTitle: 'ग्राहक दस्तावेज़ (Google Drive)',
    driveDesc: '“Prayagi Customer Docs” फ़ोल्डर से दस्तावेज़ ब्राउज़, अपलोड या Pick करें।',
    btnPicker: 'Google Picker',
    refresh: 'ताज़ा करें',
    btnUpload: 'Drive में अपलोड',
    staffAllowlistTitle: 'स्टाफ Allowlist (केवल मालिक)',
    btnAddStaff: 'स्टाफ जोड़ें',
    closuresTitle: 'दुकान बंद रहने के दिन (Closures)',
    btnAddClosure: 'बंद दिन जोड़ें',
    custTitle: 'ग्राहक रिकॉर्ड',
    btnAddCust: 'ग्राहक जोड़ें',
    backHome: '← मुख्य वेबसाइट पर वापस जाएँ',
    emptyTokens: 'इस दिन अभी कोई टोकन नहीं है।',
    emptyBookings: 'अभी कोई अपॉइंटमेंट नहीं है।',
    emptyFiles: 'कोई फ़ाइल नहीं मिली।',
    emptyCal: 'कोई आगामी इवेंट नहीं मिला।',
    tasksTitle: 'Google Tasks (कार्य सूची)',
    tasksDesc: 'दुकान के फॉलो-अप और दस्तावेज़ जाँच कार्यों को Google Tasks में देखें व प्रबंधित करें।',
    lblTaskTitle: 'कार्य *',
    lblDue: 'अंतिम तिथि',
    btnAddTask: 'कार्य जोड़ें',
    emptyTasks: 'इस सूची में अभी कोई कार्य नहीं है।',
    markDone: 'पूर्ण करें',
    reopenTask: 'फिर खोलें',
    taskDoneBadge: 'पूर्ण',
    taskOpenBadge: 'लंबित',
    taskAdded: 'Google Task जोड़ा गया।',
    taskToggleConfirm: 'Google Task की स्थिति बदलें?',
    taskDeleteConfirm: 'यह Google Task हटाएँ?',
    call: 'कॉल करें',
    announce: 'आवाज़ में सुनाएँ',
    announceSpeaking: '🔊 बोल रहा है…',
    complete: 'पूर्ण',
    paidBtn: 'Paid मार्क',
    unpaidBtn: 'Unpaid',
    cancel: 'रद्द',
    confirm: 'पुष्टि',
    deleteBtn: 'हटाएँ',
    btnCsv: 'CSV डाउनलोड',
    waSlip: 'WhatsApp',
    summaryFmt: (s) => `पूर्ण: ${s.completed} · रद्द: ${s.cancelled} · Paid: ${s.paidCount} (अनुमानित ₹${s.paidEstimate})`,
  },
  en: {
    brand: 'Prayagi Staff Dashboard',
    sub: 'Live Tokens, Bookings, Drive & Calendar',
    navAdmin: 'CMS Admin',
    navToken: 'Customer Token',
    loading: 'Checking permissions…',
    authTitle: 'Staff & Owner Sign In',
    authDesc: 'Only owner emails and active staff emails in the Firestore allowlist can access this dashboard.',
    authB1: 'Live token calling, completion, and payment tracking',
    authB2: 'Appointment management & Google Calendar sync',
    authB3: 'Customer documents via Google Drive & Picker',
    authB4: 'Daily checklist via Google Tasks',
    signInBtn: 'Sign in with Google',
    deniedTitle: 'Access Restricted',
    deniedDesc: 'This email is not active in the staff allowlist yet. Ask the owner to add your Google email.',
    deniedRules: 'Permission denied — Firestore rules are not published yet. Retry after the owner publishes them.',
    deniedTimeout: 'The permission check did not finish in time. Check the network and retry.',
    tokensDenied: 'Token list could not load — Firestore rules are not published yet.',
    goCustomer: 'Open Customer Account',
    logout: 'Sign out',
    openAnnounce: 'Announcement Screen',
    tabTokens: 'Live Tokens',
    tabBookings: 'Bookings & Calendar',
    tabDrive: 'Customer Docs (Drive)',
    tabTasks: 'Tasks (Google Tasks)',
    tabAdmin: 'Staff & Closures',
    statNext: 'Next Token',
    statCalled: 'Now Calling',
    statWaiting: 'Waiting',
    statTotal: 'Total Tokens',
    issueTitle: 'Issue Walk-In Token',
    lblDate: 'Date',
    lblName: 'Name',
    lblMobile: 'Mobile (10 digits)',
    lblMobileOpt: 'Mobile (optional, 10 digits)',
    lblService: 'Service',
    lblTime: 'Time',
    lblNote: 'Note',
    lblCategory: 'Category',
    lblReason: 'Reason',
    lblSearch: 'Search files',
    lblUpload: 'Upload new file',
    btnIssue: 'Issue Token',
    queueList: 'Token Queue',
    newBooking: 'Add New Booking',
    emergLbl: 'Emergency booking (Rs 50)',
    calSync: 'Save to Google Calendar',
    btnSaveBooking: 'Save Booking',
    bookingsTitle: 'All Appointments',
    loadCal: 'Refresh Calendar',
    upcomingCal: 'Upcoming Google Calendar Events',
    reconnectGoogle: 'Reconnect Google',
    calNeedAccess: 'Calendar needs Google permission — tap the button below.',
    driveNeedAccess: 'Drive documents need Google permission — tap the button below.',
    tasksNeedAccess: 'Google Tasks need Google permission — tap the button below.',
    driveTitle: 'Customer Documents (Google Drive)',
    driveDesc: 'Browse, upload, or pick files in “Prayagi Customer Docs”.',
    btnPicker: 'Google Picker',
    refresh: 'Refresh',
    btnUpload: 'Upload to Drive',
    staffAllowlistTitle: 'Staff Allowlist (Owner Only)',
    btnAddStaff: 'Add Staff',
    closuresTitle: 'Shop Closed Days (Closures)',
    btnAddClosure: 'Add Closed Day',
    custTitle: 'Customer Records',
    btnAddCust: 'Save Customer',
    backHome: '← Back to main website',
    emptyTokens: 'No tokens for this day yet.',
    emptyBookings: 'No appointments yet.',
    emptyFiles: 'No files found.',
    emptyCal: 'No upcoming events found.',
    tasksTitle: 'Google Tasks',
    tasksDesc: 'View and manage shop follow-ups and document checklists in Google Tasks.',
    lblTaskTitle: 'Task *',
    lblDue: 'Due date',
    btnAddTask: 'Add Task',
    emptyTasks: 'No tasks in this list yet.',
    markDone: 'Mark Completed',
    reopenTask: 'Reopen',
    taskDoneBadge: 'Completed',
    taskOpenBadge: 'Needs Action',
    taskAdded: 'Added to Google Tasks.',
    taskToggleConfirm: 'Update Google Task status?',
    taskDeleteConfirm: 'Delete this Google Task?',
    call: 'Call',
    announce: 'Announce',
    announceSpeaking: '🔊 Announcing…',
    complete: 'Complete',
    paidBtn: 'Mark Paid',
    unpaidBtn: 'Mark Unpaid',
    cancel: 'Cancel',
    confirm: 'Confirm',
    deleteBtn: 'Delete',
    btnCsv: 'Export CSV',
    waSlip: 'WhatsApp',
    summaryFmt: (s) => `Completed: ${s.completed} · Cancelled: ${s.cancelled} · Paid: ${s.paidCount} (est. ₹${s.paidEstimate})`,
  },
};

const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentRole = 'guest';
let tokenUnsub = null;
let allTokens = [];
let serverNowMs = 0;
let appFolderId = null;
/* queue_status/{date} ka live doc: "आज बंद" button ka label aur token counter
   isi se sach leta hai. Pehle yeh variable kabhi declare hi nahi hua tha, isliye
   todayQueueClosed() page init par ReferenceError deta tha aur spinner atak jata tha. */
let selectedDayQueue = null;
let queueUnsub = null;

function tr(k) {
  return COPY[getLang()][k] || COPY.hi[k] || k;
}

function setMsg(id, text, kind = '') {
  const n = $(id);
  if (!n) return;
  n.textContent = text || '';
  n.className = 'p-msg' + (kind ? ` is-${kind}` : '');
}

function applyCopy() {
  document.querySelectorAll('[data-i18n]').forEach((node) => {
    const k = node.getAttribute('data-i18n');
    if (COPY[getLang()][k]) node.textContent = tr(k);
  });
  const sel = $('t-service');
  const prev = sel.value;
  sel.replaceChildren();
  for (const s of DEFAULT_SERVICES) {
    const o = document.createElement('option');
    o.value = s.id;
    o.textContent = `${getLang() === 'en' ? s.nameEn : s.name} — ${s.amount}`;
    sel.appendChild(o);
  }
  if (prev) sel.value = prev;
  const gsiBtn = $('gsi-slot')?.querySelector('.gsi-material-button-contents');
  if (gsiBtn) gsiBtn.textContent = tr('signInBtn');
  paintTokens();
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
  if (name === 'bookings') {
    loadBookings();
    loadCalendarEvents();
  }
  if (name === 'drive') loadDriveDocs();
  if (name === 'tasks') loadGoogleTasks();
  if (name === 'admin' && currentRole === 'owner') {
    loadStaff();
    loadClosures();
    loadCustomers();
  }
}

async function syncQueueCounter(dateKey, tokens) {
  const { db } = await getFirebase();
  const maxNum = tokens.reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const calledNum = tokens.filter((t) => t.status === 'called').reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const waitingCount = tokens.filter((t) => t.status === 'waiting').length;
  await setDoc(doc(db, 'queue_status', dateKey), {
    date: dateKey,
    nextNumber: maxNum + 1,
    lastCalled: calledNum,
    waitingCount,
    todayOpen: selectedDayQueue && selectedDayQueue.date === dateKey
      ? selectedDayQueue.todayOpen !== false
      : true,
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

/* Owner order (main ka default, 28 Dec 2026): 4:00 ke hold tokens ko WhatsApp
   bhejne ka ek button. Hold window me bane tokens ko normal slip jati hai;
   dobara dabane par duplicate nahi (whatsappStatus === 'sent' wale chhod dete hain). */
/* TODO: hold window abhi 14:15-16:00 hardcoded hai (token-hold.js). Aage koi
   naya hold lagana ho to wahi window badalni hogi. */
function mountHoldWhatsappButton() {
  const host = document.getElementById('tok-summary');
  if (!host) return;
  const pending = allTokens.filter((t) => createdInHoldWindow(t.createdAt) && t.whatsappStatus !== 'sent');
  let btn = document.getElementById('hold-wa-btn');
  let out = document.getElementById('hold-wa-msg');
  if (!pending.length) {
    /* Bhejne layak kuch nahi - khali button chipka na rahe. */
    if (btn) btn.remove();
    if (out) out.remove();
    return;
  }
  if (!btn) {
    btn = el('button', '4:00 ke hold tokens ko WhatsApp bhejo', 'p-btn p-btn-teal p-btn-sm');
    btn.type = 'button';
    btn.id = 'hold-wa-btn';
    btn.style.marginTop = '10px';
    host.parentElement.insertBefore(btn, host.nextSibling);
  }
  if (!out) {
    out = el('p', '', 'p-hint');
    out.id = 'hold-wa-msg';
    host.parentElement.insertBefore(out, btn.nextSibling);
  }
  btn.textContent = `4:00 ke hold tokens ko WhatsApp bhejo (${pending.length})`;
  btn.onclick = async () => {
    btn.disabled = true;
    out.textContent = 'Bhej rahe hain…';
    try {
      const { db } = await getFirebase();
      let sent = 0;
      let failed = 0;
      let skipped = 0;
      let firstReason = '';
      for (const t of pending) {
        const res = await notifyTokenOnWhatsapp({
          db, tokenId: t.id, token: t, mobile: t.mobile, consent: Boolean(t.consent),
        });
        if (res.status === 'sent') sent += 1;
        else if (res.status === 'skipped') skipped += 1;
        else {
          failed += 1;
          if (!firstReason) firstReason = res.reason || '';
        }
      }
      out.textContent = holdSendText({ sent, failed, skipped, firstReason });
      paintTokens();
    } catch (e) {
      out.textContent = '0 bheje — kuch gadbad hui, dobara koshish karein';
    } finally {
      btn.disabled = false;
    }
  };
}

/* Announce button (owner order 28 Dec 2026): browser khud token number aur
   naam bolta hai. Fail hone par card me saaf message - chup-chaap kuch nahi. */
async function announceTokenOnce(t, btn) {
  const card = btn.closest('.p-item');
  const note = card ? card.querySelector('.p-announce-note') : null;
  const say = (text, kind) => {
    if (!note) return;
    note.textContent = text || '';
    note.className = 'p-msg p-announce-note' + (kind ? ` is-${kind}` : '');
  };
  const label = tr('announce');
  say('');
  btn.disabled = true;
  btn.textContent = tr('announceSpeaking');
  let res;
  try {
    res = await speakToken(t, getLang());
  } catch (err) {
    res = { ok: false, reason: 'error', error: String((err && err.message) || err) };
  }
  btn.disabled = false;
  btn.textContent = label;
  if (!res || !res.ok) say(announceErrorText((res && res.reason) || 'error', getLang()), 'bad');
}

/* Owner order 28 Dec 2026: staff "आज बंद" dabaye to queue_status/{date}.todayOpen=false
   ho jaye — sirf text nahi, asli Firestore gate band. Kal khud normal. */
async function setDayQueueOpen(dateKey, open) {
  const { db } = await getFirebase();
  const list = allTokens.filter((t) => t.date === dateKey);
  const maxNum = list.reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const calledNum = list.filter((t) => t.status === 'called').reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const waitingCount = list.filter((t) => t.status === 'waiting').length;
  await setDoc(doc(db, 'queue_status', dateKey), {
    date: dateKey,
    nextNumber: maxNum + 1,
    lastCalled: calledNum,
    waitingCount,
    todayOpen: Boolean(open),
    updatedAt: serverTimestamp(),
  }, { merge: true });
}

function todayQueueClosed() {
  const key = formatIstDate();
  return Boolean(selectedDayQueue && selectedDayQueue.date === key && selectedDayQueue.todayOpen === false);
}

function mountDayOpenButton() {
  const csv = $('tok-csv');
  if (!csv || document.getElementById('tok-open-toggle')) return;
  const btn = el('button', '', 'p-btn p-btn-ghost p-btn-sm');
  btn.type = 'button';
  btn.id = 'tok-open-toggle';
  btn.onclick = async () => {
    const closed = todayQueueClosed();
    const ok = await confirmAction({
      title: closed ? 'आज का टोकन खोलें' : 'आज का टोकन बंद करें',
      message: closed
        ? 'आज फिर से ऑनलाइन टोकन शुरू होंगे।'
        : 'आज के लिए ऑनलाइन टोकन बंद हो जाएंगे — काउंटर पर टोकन चलते रहेंगे। कल अपने आप खुल जाएंगे।',
      confirmLabel: tr('confirm'),
      cancelLabel: 'Back',
      danger: !closed,
    });
    if (!ok) return;
    btn.disabled = true;
    try {
      await setDayQueueOpen(formatIstDate(), closed);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `queue_status/${formatIstDate()}`);
    }
    btn.disabled = false;
    paintDayOpenButton();
  };
  csv.parentElement.insertBefore(btn, csv);
  paintDayOpenButton();
}

function paintDayOpenButton() {
  const btn = document.getElementById('tok-open-toggle');
  if (!btn) return;
  btn.textContent = todayQueueClosed() ? 'आज का टोकन खोलें' : 'आज का टोकन बंद करें';
}

function paintTokens() {
  const qStr = ($('tok-search')?.value || '').trim().toLowerCase();
  const box = $('tok-list');
  if (!box) return;
  const filtered = qStr
    ? allTokens.filter((t) => `${t.name} ${t.mobile} ${t.serviceName} ${t.tokenNumber}`.toLowerCase().includes(qStr))
    : allTokens;

  const maxNum = allTokens.reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const called = allTokens.filter((t) => t.status === 'called').reduce((m, t) => Math.max(m, t.tokenNumber || 0), 0);
  const waiting = allTokens.filter((t) => t.status === 'waiting').length;
  $('tok-next').textContent = `#${maxNum + 1}`;
  $('tok-called').textContent = called > 0 ? `#${called}` : '—';
  $('tok-waiting').textContent = String(waiting);
  $('tok-total').textContent = String(allTokens.length);
  const sumEl = $('tok-summary');
  if (sumEl) sumEl.textContent = tr('summaryFmt')(summarizeTokens(allTokens));
  mountHoldWhatsappButton();
  mountDayOpenButton();
  paintDayOpenButton();

  box.replaceChildren();
  if (!filtered.length) {
    box.appendChild(el('div', tr('emptyTokens'), 'p-empty'));
    return;
  }

  for (const t of filtered) {
    const card = el('div', undefined, 'p-item');
    const head = el('div', undefined, 'p-item-head');
    /* Hold window me bane token ka number list me bhi nahi dikhta. */
    const held = inHoldWindow(t.createdAt, serverNowMs || Date.now());
    const numLabel = held ? '4:00' : `#${t.tokenNumber}`;
    head.appendChild(el('span', `${numLabel} · ${t.name}${t.mobile ? ` (${t.mobile})` : ''}`, 'p-item-title'));
    const badges = el('div', undefined, 'p-row');
    badges.appendChild(el('span', t.status, `p-badge ${t.status === 'completed' ? 'is-ok' : t.status === 'cancelled' ? 'is-bad' : t.status === 'called' ? 'is-warn' : ''}`));
    badges.appendChild(el('span', t.paid ? 'Paid' : 'Unpaid', `p-badge ${t.paid ? 'is-ok' : 'is-warn'}`));
    if (t.whatsappStatus) {
      const waMap = getLang() === 'en'
        ? { sent: ['WA: Sent', 'is-ok'], queued: ['WA: Queued', 'is-warn'], failed: ['WA: Failed', 'is-bad'], not_configured: ['WA: Not sent', ''] }
        : { sent: ['WA: भेजा गया', 'is-ok'], queued: ['WA: कतार में', 'is-warn'], failed: ['WA: विफल', 'is-bad'], not_configured: ['WA: नहीं भेजा', ''] };
      const [waLbl, waCls] = waMap[t.whatsappStatus] || [String(t.whatsappStatus), ''];
      const waBadge = el('span', waLbl, `p-badge ${waCls}`);
      if (t.whatsappReason || t.whatsappTemplate) {
        waBadge.title = [t.whatsappReason || '', t.whatsappTemplate ? `(${t.whatsappTemplate})` : ''].filter(Boolean).join(' ');
      }
      badges.appendChild(waBadge);
    }
    head.appendChild(badges);
    card.appendChild(head);
    card.appendChild(el('div', `${t.serviceName}${t.amount ? ' · ' + t.amount : ''}${t.note ? ' · ' + t.note : ''}`, 'p-item-meta'));

    const actions = el('div', undefined, 'p-row');
    /* Sirf wahi fields jo rules ki allowlist me hain. UI ka naya key chup-chaap
       write fail karne ke bajaye saaf error de (mass assignment se bachav). */
    const TOKEN_PATCH_KEYS = [
      'status', 'paid', 'amount', 'note', 'consent',
      'whatsappStatus', 'whatsappTime', 'whatsappTemplate', 'whatsappMessageId', 'whatsappReason'
    ];
    const update = async (patch) => {
      try {
        const bad = Object.keys(patch).filter((k) => !TOKEN_PATCH_KEYS.includes(k));
        if (bad.length) throw new Error(`Token update: ye field allowed nahi hai — ${bad.join(', ')}`);
        const { db } = await getFirebase();
        await updateDoc(doc(db, 'tokens', t.id), { ...patch, updatedAt: serverTimestamp() });
        const nextList = allTokens.map((x) => (x.id === t.id ? { ...x, ...patch } : x));
        await syncQueueCounter(t.date, nextList);
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `tokens/${t.id}`);
      }
    };

    if (t.status === 'waiting') {
      if (!held) {
        const bCall = el('button', tr('call'), 'p-btn p-btn-primary p-btn-sm');
        bCall.onclick = () => update({ status: 'called' });
        actions.appendChild(bCall);
      }
    }
    /* Call alag rahega; uske saath alag Announce button - sirf awaaz, koi data write nahi. */
    const canAnnounce = !held && (t.status === 'waiting' || t.status === 'called');
    if (canAnnounce) {
      const bAnnounce = el('button', tr('announce'), 'p-btn p-btn-ghost p-btn-sm');
      bAnnounce.type = 'button';
      bAnnounce.onclick = () => announceTokenOnce(t, bAnnounce);
      actions.appendChild(bAnnounce);
    }
    if (t.status !== 'completed' && t.status !== 'cancelled') {
      const bDone = el('button', tr('complete'), 'p-btn p-btn-teal p-btn-sm');
      bDone.onclick = () => update({ status: 'completed' });
      actions.appendChild(bDone);
    }
    const bPaid = el('button', t.paid ? tr('unpaidBtn') : tr('paidBtn'), 'p-btn p-btn-ghost p-btn-sm');
    bPaid.onclick = () => update({ paid: !t.paid });
    actions.appendChild(bPaid);
    const bWa = el('a', tr('waSlip'), 'p-btn p-btn-ghost p-btn-sm');
    bWa.href = buildWhatsAppSlipUrl(t, getLang());
    bWa.target = '_blank';
    bWa.rel = 'noopener noreferrer';
    actions.appendChild(bWa);
    if (t.status !== 'cancelled') {
      const bCancel = el('button', tr('cancel'), 'p-btn p-btn-ghost p-btn-sm');
      bCancel.onclick = async () => {
        const ok = await confirmAction({
          title: tr('cancel'),
          message: `#${t.tokenNumber} — ${t.name}`,
          confirmLabel: tr('confirm'),
          cancelLabel: 'Back',
          danger: true,
        });
        if (ok) update({ status: 'cancelled' });
      };
      actions.appendChild(bCancel);
    }
    card.appendChild(actions);
    if (canAnnounce) card.appendChild(el('div', '', 'p-msg p-announce-note'));
    box.appendChild(card);
  }
}

async function subscribeTokensForDate(dateKey) {
  if (tokenUnsub) {
    tokenUnsub();
    tokenUnsub = null;
  }
  subscribeQueueStatus(dateKey);
  const { db } = await getFirebase();
  const q = query(collection(db, 'tokens'), where('date', '==', dateKey), limit(150));
  tokenUnsub = onSnapshot(
    q,
    (snap) => {
      allTokens = snap.docs.map((d) => d.data()).sort((a, b) => (a.tokenNumber || 0) - (b.tokenNumber || 0));
      if (!serverNowMs) {
        fetchServerNowMs().then((ms) => { if (ms) { serverNowMs = ms; paintTokens(); } }).catch(() => {});
      }
      paintTokens();
    },
    (err) => {
      /* Rules publish hone tak permission-denied aata hai: page zinda rahe, saaf
         message dikhe, aur console me structured detail bhi rahe. */
      const box = $('tok-list');
      if (box) box.replaceChildren(el('div', tr('tokensDenied'), 'p-empty'));
      try {
        handleFirestoreError(err, OperationType.LIST, 'tokens');
      } catch (e) {
        /* handleFirestoreError sirf console detail ke liye - message upar dikh chuka */
      }
    }
  );
}

/* "आज बंद" button ke liye queue_status/{date} ka live snapshot. Read fail ho
   (rules publish pending) to button apne default label par rehta hai - page kabhi
   nahi rukta. */
async function subscribeQueueStatus(dateKey) {
  if (queueUnsub) {
    queueUnsub();
    queueUnsub = null;
  }
  selectedDayQueue = null;
  try {
    const { db } = await getFirebase();
    queueUnsub = onSnapshot(
      doc(db, 'queue_status', dateKey),
      (snap) => {
        selectedDayQueue = snap.exists() ? { date: dateKey, ...snap.data() } : null;
        paintDayOpenButton();
      },
      (err) => {
        console.info('queue_status read skipped:', (err && err.code) || err);
      }
    );
  } catch (err) {
    console.info('queue_status read skipped:', (err && err.message) || err);
  }
}

function istTimeNow() {
  try {
    return new Date().toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
    });
  } catch {
    return '';
  }
}

/**
 * Token banane ke baad customer ko WhatsApp par jaankari bhejta hai.
 * Fire-and-forget: token ka status isse nahi badalta; result token doc me likh diya jaata hai.
 */
async function notifyTokenOnWhatsapp({ db, tokenId, token, mobile, consent }) {
  /* Status wapas deta hai: 'sent' | 'failed' | 'skipped' (reason ke saath), taaki
     caller sach gine - jhoota success kabhi na dikhe. */
  try {
    // Worker /notify/token sirf verified staff token leta hai (public site me secret nahi).
    const { auth } = await getFirebase();
    const idToken = auth?.currentUser ? await auth.currentUser.getIdToken() : '';
    if (!idToken) {
      return { status: 'skipped', reason: 'staff_session' };
    }
    const when = [token.date || '', istTimeNow()].filter(Boolean).join(' ').trim() + ' IST';
    const record = await sendTokenWhatsappNotification({
      tokenNumber: token.tokenNumber,
      mobile,
      consent: Boolean(consent),
      idToken,
      name: token.name || '',
      service: token.serviceName || '',
      when,
    });
    if (!record || !record.whatsappStatus) {
      return { status: 'failed', reason: 'no_response' };
    }
    try {
      await updateDoc(doc(db, 'tokens', tokenId), {
        whatsappStatus: record.whatsappStatus,
        whatsappTime: record.whatsappTime || '',
        whatsappTemplate: record.whatsappTemplate || '',
        whatsappMessageId: record.whatsappMessageId || '',
        whatsappReason: record.whatsappReason || '',
        updatedAt: serverTimestamp(),
      });
    } catch (e) {
      console.warn('whatsapp status write failed', e?.code || '');
    }
    if (record.whatsappStatus === 'failed') {
      setMsg('tok-msg', `Token #${token.tokenNumber} bana; WhatsApp nahi gaya (${record.whatsappReason || 'reason pata nahi'})`, 'bad');
      return { status: 'failed', reason: record.whatsappReason || 'failed' };
    }
    return { status: 'sent', reason: '' };
  } catch (e) {
    console.warn('whatsapp notify failed', e?.message || '');
    return { status: 'failed', reason: 'error' };
  }
}

async function handleIssueWalkIn(e) {
  e.preventDefault();
  const dateKey = $('tok-date').value || formatIstDate();
  const check = validateTokenInput({
    name: $('t-name').value,
    mobile: $('t-mobile').value,
    serviceId: $('t-service').value,
    date: dateKey,
    note: $('t-note').value,
  }, { allowEmptyMobile: true });
  if (!check.ok) {
    setMsg('tok-msg', 'कृपया नाम और सेवा सही भरें। (मोबाइल डाल रहे हैं तो 10 अंक लिखें।)', 'bad');
    return;
  }
  const d = check.value;
  const consentGiven = Boolean($('t-consent')?.checked);
  const btn = $('t-submit');
  btn.disabled = true;
  try {
    const { db } = await getFirebase();
    const tokenId = makeTokenDocId(d.date, d.mobile);
    const tokenRef = doc(db, 'tokens', tokenId);
    const queueRef = doc(db, 'queue_status', d.date);

    let serverStamp = 0;
    const res = await runTransaction(db, async (tx) => {
      if (d.mobile) {
        const existing = await tx.get(tokenRef);
        if (existing.exists()) return { existing: true, token: existing.data() };
      }
      const qSnap = await tx.get(queueRef);
      serverStamp = qSnap.exists() ? qSnap.data()?.updatedAt : 0;
      const nextNum = qSnap.exists() ? qSnap.data().nextNumber : 1;
      const waitCnt = qSnap.exists() ? qSnap.data().waitingCount : 0;
      /* Counter walk-in se "aaj band" chup-chaap khula na ho. */
      const keepOpen = qSnap.exists() ? qSnap.data().todayOpen !== false : true;
      const docData = {
        id: tokenId,
        tokenNumber: nextNum,
        name: d.name,
        mobile: d.mobile,
        serviceId: d.serviceId,
        serviceName: d.serviceName,
        amount: d.amount,
        date: d.date,
        note: d.note,
        consent: consentGiven,
        status: 'waiting',
        paid: false,
        source: 'staff',
        issuedByEmail: currentUser.email || '',
        userId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(tokenRef, docData);
      tx.set(queueRef, {
        date: d.date,
        nextNumber: nextNum + 1,
        lastCalled: qSnap.exists() ? qSnap.data().lastCalled : 0,
        waitingCount: waitCnt + 1,
        todayOpen: keepOpen,
        updatedAt: serverTimestamp(),
      });
      return { existing: false, token: docData };
    });

    /* Owner order 28 Dec 2026: 16:00 se pehle counter par bhi number nahi
       batate - number system me kram se surakshit hai, customer ko 4:00 baje
       milega. WhatsApp slip bhi hold ke dauran nahi jati. */
    serverNowMs = await fetchServerNowMs();
    const hold = holdActiveServer(serverNowMs || serverStamp);
    const holdCopy = holdText('hi');
    if (hold) {
      /* Hold ke dauran purana token bhi number nahi dikhata. */
      setMsg('tok-msg', `${holdCopy.badge} — ${holdCopy.lead} (${res.token.name || ''})`, 'ok');
    } else if (res.existing) {
      setMsg('tok-msg', `Existing token #${res.token.tokenNumber}`, 'ok');
    } else {
      setMsg('tok-msg', `Issued token #${res.token.tokenNumber}`, 'ok');
    }
    $('t-name').value = '';
    $('t-mobile').value = '';
    $('t-note').value = '';
    if ($('t-consent')) $('t-consent').checked = false;

    // WhatsApp jaankari — token ban jaane ke baad, fail hone par token par koi asar nahi.
    if (!res.existing && d.mobile && consentGiven && !hold) {
      notifyTokenOnWhatsapp({ db, tokenId, token: res.token, mobile: d.mobile, consent: consentGiven });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'tokens');
  } finally {
    btn.disabled = false;
  }
}

async function loadBookings() {
  const box = $('book-list');
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const { db } = await getFirebase();
    const snap = await getDocs(query(collection(db, 'bookings'), limit(80)));
    const rows = snap.docs.map((d) => d.data()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    box.replaceChildren();
    if (!rows.length) {
      box.appendChild(el('div', tr('emptyBookings'), 'p-empty'));
      return;
    }
    for (const b of rows) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', `${b.date} ${b.time} · ${b.service}`, 'p-item-title'));
      const headBadges = el('div', undefined, 'p-row');
      headBadges.appendChild(el('span', b.status, `p-badge ${b.status === 'confirmed' || b.status === 'completed' ? 'is-ok' : b.status === 'cancelled' ? 'is-bad' : 'is-warn'}`));
      if (b.whatsappStatus) {
        const waMap = getLang() === 'en'
          ? { sent: ['WA: Sent', 'is-ok'], queued: ['WA: Queued', 'is-warn'], failed: ['WA: Failed', 'is-bad'], not_configured: ['WA: Not sent', ''] }
          : { sent: ['WA: भेजा गया', 'is-ok'], queued: ['WA: कतार में', 'is-warn'], failed: ['WA: विफल', 'is-bad'], not_configured: ['WA: नहीं भेजा', ''] };
        const [waLbl, waCls] = waMap[b.whatsappStatus] || [String(b.whatsappStatus), ''];
        const waBadge = el('span', waLbl, `p-badge ${waCls}`);
        if (b.whatsappReason || b.whatsappTemplate) {
          waBadge.title = [b.whatsappReason || '', b.whatsappTemplate ? `(${b.whatsappTemplate})` : ''].filter(Boolean).join(' ');
        }
        headBadges.appendChild(waBadge);
      }
      head.appendChild(headBadges);
      card.appendChild(head);
      card.appendChild(el('div', `${b.name} · ${b.mobile}${b.emergency ? ' · Emergency' : ''}${b.note ? ' · ' + b.note : ''}`, 'p-item-meta'));

      const actions = el('div', undefined, 'p-row');
      if (b.status === 'requested') {
        const cf = el('button', tr('confirm'), 'p-btn p-btn-teal p-btn-sm');
        cf.onclick = async () => {
          await updateDoc(doc(db, 'bookings', b.id), { status: 'confirmed', updatedAt: serverTimestamp() });
          loadBookings();
        };
        actions.appendChild(cf);
      }
      if (!b.calendarEventId && b.status !== 'cancelled') {
        const cal = el('button', 'Calendar +', 'p-btn p-btn-ghost p-btn-sm');
        cal.onclick = async () => {
          const tok = getWorkspaceToken();
          if (!tok) { $('cal-reconnect').hidden = false; setMsg('b-msg', tr('calNeedAccess'), 'bad'); return; }
          try {
            const ev = await createCalendarEvent(tok, b);
            await updateDoc(doc(db, 'bookings', b.id), { calendarEventId: ev.id, updatedAt: serverTimestamp() });
            loadBookings();
            loadCalendarEvents();
          } catch (err) {
            setMsg('b-msg', err.message, 'bad');
          }
        };
        actions.appendChild(cal);
      } else if (b.calendarEventId) {
        actions.appendChild(el('span', 'Calendar ✓', 'p-badge is-ok'));
      }
      if (b.status !== 'cancelled') {
        const cx = el('button', tr('cancel'), 'p-btn p-btn-danger p-btn-sm');
        cx.onclick = async () => {
          const ok = await confirmAction({
            title: tr('cancel'),
            message: `${b.name} — ${b.service} (${b.date} ${b.time})`,
            confirmLabel: tr('confirm'),
            cancelLabel: 'Back',
            danger: true,
          });
          if (!ok) return;
          if (b.calendarEventId && getWorkspaceToken()) {
            try { await deleteCalendarEvent(getWorkspaceToken(), b.calendarEventId); } catch {}
          }
          await updateDoc(doc(db, 'bookings', b.id), { status: 'cancelled', updatedAt: serverTimestamp() });
          loadBookings();
          loadCalendarEvents();
        };
        actions.appendChild(cx);
      }
      card.appendChild(actions);
      box.appendChild(card);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'bookings');
  }
}

async function handleBookingSubmit(e) {
  e.preventDefault();
  const check = validateBookingInput({
    name: $('b-name').value,
    mobile: $('b-mobile').value,
    service: $('b-service').value,
    date: $('b-date').value,
    time: $('b-time').value,
    emergency: $('b-emerg').checked,
    note: $('b-note').value,
  });
  if (!check.ok) {
    setMsg('b-msg', 'Fill all booking fields correctly.', 'bad');
    return;
  }
  const btn = $('b-submit');
  btn.disabled = true;
  try {
    const { db } = await getFirebase();
    const id = `bk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let calendarEventId = '';
    const calToken = getWorkspaceToken();
    const wantsCalendar = $('b-cal-sync').checked;
    if (wantsCalendar && calToken) {
      try {
        const ev = await createCalendarEvent(calToken, check.value);
        calendarEventId = ev.id || '';
      } catch (err) {
        setMsg('b-msg', err.message, 'info');
      }
    } else if (wantsCalendar) {
      $('cal-reconnect').hidden = false;
    }
    await setDoc(doc(db, 'bookings', id), {
      id,
      ...check.value,
      status: 'confirmed',
      calendarEventId,
      userId: currentUser.uid,
      createdByEmail: currentUser.email || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    if (wantsCalendar && !calToken) {
      setMsg('b-msg', `Booking saved. ${tr('calNeedAccess')}`, 'info');
    } else {
      setMsg('b-msg', calendarEventId ? 'Booking saved & synced to Calendar.' : 'Booking saved.', 'ok');
    }
    $('b-name').value = '';
    $('b-mobile').value = '';
    $('b-service').value = '';
    $('b-note').value = '';
    loadBookings();
    loadCalendarEvents();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'bookings');
  } finally {
    btn.disabled = false;
  }
}

async function loadCalendarEvents() {
  const tok = getWorkspaceToken();
  const box = $('cal-list');
  if (!tok) {
    $('cal-reconnect').hidden = false;
    box.replaceChildren(el('div', tr('calNeedAccess'), 'p-empty'));
    return;
  }
  $('cal-reconnect').hidden = true;
  try {
    const events = await listCalendarEvents(tok, { maxResults: 15 });
    box.replaceChildren();
    if (!events.length) {
      box.appendChild(el('div', tr('emptyCal'), 'p-empty'));
      return;
    }
    for (const ev of events) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', ev.summary || '(Untitled)', 'p-item-title'));
      if (ev.htmlLink) {
        const a = el('a', 'Open', 'p-btn p-btn-ghost p-btn-sm');
        a.href = ev.htmlLink; a.target = '_blank'; a.rel = 'noopener noreferrer';
        head.appendChild(a);
      }
      card.appendChild(head);
      const when = ev.start?.dateTime ? new Date(ev.start.dateTime).toLocaleString('en-IN') : ev.start?.date || '';
      card.appendChild(el('div', when, 'p-item-meta'));
      box.appendChild(card);
    }
  } catch (err) {
    if (err.status === 401) $('cal-reconnect').hidden = false;
    box.replaceChildren(el('div', err.message, 'p-empty'));
  }
}

async function loadDriveDocs() {
  const tok = getWorkspaceToken();
  const box = $('drive-list');
  if (!tok) {
    $('drive-reauth').hidden = false;
    box.replaceChildren(el('div', tr('driveNeedAccess'), 'p-empty'));
    return;
  }
  $('drive-reauth').hidden = true;
  try {
    const folder = await findOrCreateAppFolder(tok);
    appFolderId = folder.id;
    const files = await listDriveFiles(tok, {
      folderId: $('drive-search').value ? undefined : folder.id,
      query: $('drive-search').value,
      pageSize: 40,
    });
    box.replaceChildren();
    if (!files.length) {
      box.appendChild(el('div', tr('emptyFiles'), 'p-empty'));
      return;
    }
    for (const f of files) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', f.name, 'p-item-title'));
      head.appendChild(el('span', f.size ? fmtBytes(f.size) : 'Drive', 'p-badge'));
      card.appendChild(head);
      const actions = el('div', undefined, 'p-row');
      if (f.webViewLink) {
        const a = el('a', 'Open', 'p-btn p-btn-ghost p-btn-sm');
        a.href = f.webViewLink; a.target = '_blank'; a.rel = 'noopener noreferrer';
        actions.appendChild(a);
      }
      const del = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
      del.onclick = async () => {
        const ok = await confirmAction({
          title: tr('deleteBtn'),
          message: f.name,
          confirmLabel: tr('deleteBtn'),
          cancelLabel: 'Back',
          danger: true,
        });
        if (!ok) return;
        await deleteDriveFile(tok, f.id);
        loadDriveDocs();
      };
      actions.appendChild(del);
      card.appendChild(actions);
      box.appendChild(card);
    }
  } catch (err) {
    if (err.status === 401) $('drive-reauth').hidden = false;
    setMsg('drive-msg', err.message, 'bad');
  }
}

async function loadGoogleTasks(listOverride = '') {
  const tok = getWorkspaceToken();
  const box = $('tasks-list');
  const sel = $('task-list-sel');
  if (!tok) {
    $('tasks-reauth').hidden = false;
    box.replaceChildren(el('div', tr('tasksNeedAccess'), 'p-empty'));
    return;
  }
  $('tasks-reauth').hidden = true;
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const lists = await listTaskLists(tok);
    const chosen = listOverride || sel.value || lists[0]?.id || '@default';
    sel.replaceChildren();
    for (const l of lists) {
      const o = document.createElement('option');
      o.value = l.id;
      o.textContent = l.title || 'Tasks';
      sel.appendChild(o);
    }
    if (!lists.length) {
      const o = document.createElement('option');
      o.value = '@default';
      o.textContent = 'My Tasks';
      sel.appendChild(o);
    }
    sel.value = chosen;

    const tasks = await listTasks(tok, chosen, { maxResults: 50, showCompleted: true });
    box.replaceChildren();
    if (!tasks.length) {
      box.appendChild(el('div', tr('emptyTasks'), 'p-empty'));
      return;
    }
    for (const t of tasks) {
      const isDone = t.status === 'completed';
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', t.title || '(Untitled)', 'p-item-title'));
      head.appendChild(el('span', isDone ? tr('taskDoneBadge') : tr('taskOpenBadge'), `p-badge ${isDone ? 'is-ok' : 'is-warn'}`));
      card.appendChild(head);
      const dueStr = t.due ? String(t.due).slice(0, 10) : '';
      const meta = [dueStr ? `Due: ${dueStr}` : '', t.notes || ''].filter(Boolean).join(' · ');
      if (meta) card.appendChild(el('div', meta, 'p-item-meta'));

      const actions = el('div', undefined, 'p-row');
      const toggleBtn = el('button', isDone ? tr('reopenTask') : tr('markDone'), 'p-btn p-btn-ghost p-btn-sm');
      toggleBtn.type = 'button';
      toggleBtn.onclick = async () => {
        const nextDone = !isDone;
        const ok = await confirmAction({
          title: tr('taskToggleConfirm'),
          message: `${t.title || ''} (${nextDone ? tr('taskDoneBadge') : tr('taskOpenBadge')})`,
          confirmLabel: tr('confirm'),
          cancelLabel: 'Back',
        });
        if (!ok) return;
        try {
          await updateTaskStatus(tok, chosen, t.id, nextDone);
          loadGoogleTasks(chosen);
        } catch (err) {
          if (err.status === 401) $('tasks-reauth').hidden = false;
          setMsg('tasks-msg', err.message, 'bad');
        }
      };
      const delBtn = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
      delBtn.type = 'button';
      delBtn.onclick = async () => {
        const ok = await confirmAction({
          title: tr('taskDeleteConfirm'),
          message: t.title || '(Untitled)',
          confirmLabel: tr('deleteBtn'),
          cancelLabel: 'Back',
          danger: true,
        });
        if (!ok) return;
        try {
          await deleteTask(tok, chosen, t.id);
          loadGoogleTasks(chosen);
        } catch (err) {
          if (err.status === 401) $('tasks-reauth').hidden = false;
          setMsg('tasks-msg', err.message, 'bad');
        }
      };
      actions.append(toggleBtn, delBtn);
      card.appendChild(actions);
      box.appendChild(card);
    }
  } catch (err) {
    if (err.status === 401) $('tasks-reauth').hidden = false;
    setMsg('tasks-msg', err.message, 'bad');
    box.replaceChildren();
  }
}

async function loadStaff() {
  const { db } = await getFirebase();
  const snap = await getDocs(collection(db, 'staff_allowlist'));
  const box = $('staff-list');
  box.replaceChildren();
  const rows = snap.docs.map((d) => d.data());
  if (!rows.length) { box.appendChild(el('div', 'No staff added yet.', 'p-empty')); return; }
  for (const s of rows) {
    const card = el('div', undefined, 'p-item');
    const head = el('div', undefined, 'p-item-head');
    head.appendChild(el('span', `${s.name} (${s.email})`, 'p-item-title'));
    head.appendChild(el('span', `${s.category} · ${s.active ? 'active' : 'disabled'}`, `p-badge ${s.active ? 'is-ok' : 'is-bad'}`));
    card.appendChild(head);
    const actions = el('div', undefined, 'p-row');
    const toggle = el('button', s.active ? 'Disable' : 'Enable', 'p-btn p-btn-ghost p-btn-sm');
    toggle.onclick = async () => {
      await updateDoc(doc(db, 'staff_allowlist', s.email), { active: !s.active, updatedAt: serverTimestamp() });
      loadStaff();
    };
    const rm = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
    rm.onclick = async () => {
      const ok = await confirmAction({ title: tr('deleteBtn'), message: s.email, confirmLabel: tr('deleteBtn'), cancelLabel: 'Back', danger: true });
      if (!ok) return;
      await deleteDoc(doc(db, 'staff_allowlist', s.email));
      loadStaff();
    };
    actions.append(toggle, rm);
    card.appendChild(actions);
    box.appendChild(card);
  }
}

async function loadClosures() {
  const { db } = await getFirebase();
  const snap = await getDocs(collection(db, 'closures'));
  const box = $('close-list');
  box.replaceChildren();
  const rows = snap.docs.map((d) => d.data()).sort((a, b) => a.date.localeCompare(b.date));
  if (!rows.length) { box.appendChild(el('div', 'No closed days added.', 'p-empty')); return; }
  for (const c of rows) {
    const card = el('div', undefined, 'p-item');
    const head = el('div', undefined, 'p-item-head');
    head.appendChild(el('span', `${c.date} — ${c.reason}`, 'p-item-title'));
    const rm = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
    rm.onclick = async () => {
      const ok = await confirmAction({ title: tr('deleteBtn'), message: `${c.date} (${c.reason})`, confirmLabel: tr('deleteBtn'), cancelLabel: 'Back', danger: true });
      if (!ok) return;
      await deleteDoc(doc(db, 'closures', c.date));
      loadClosures();
    };
    head.appendChild(rm);
    card.appendChild(head);
    box.appendChild(card);
  }
}

async function loadCustomers() {
  const { db } = await getFirebase();
  const snap = await getDocs(query(collection(db, 'customers'), limit(50)));
  const box = $('cust-list');
  box.replaceChildren();
  const rows = snap.docs.map((d) => d.data());
  if (!rows.length) { box.appendChild(el('div', 'No customer records yet.', 'p-empty')); return; }
  for (const c of rows) {
    const card = el('div', undefined, 'p-item');
    card.appendChild(el('span', `${c.name} · ${c.mobile}`, 'p-item-title'));
    if (c.notes) card.appendChild(el('div', c.notes, 'p-item-meta'));
    box.appendChild(card);
  }
}

async function grantWorkspaceAccess(msgId, after) {
  try {
    await requestWorkspaceAccess();
    if (msgId) setMsg(msgId, '', '');
    if (after) await after();
  } catch (err) {
    if (msgId) setMsg(msgId, err.message || 'Google access not granted', 'bad');
  }
}

async function init() {
  mountLangToggle($('lang-toggle'), () => applyCopy());
  const gsiBtn = createGoogleSignInButton(tr('signInBtn'), async () => {
    setMsg('auth-msg', '', '');
    try { await googleSignIn(); } catch (err) { setMsg('auth-msg', err.message, 'bad'); }
  });
  $('gsi-slot').appendChild(gsiBtn);

  document.querySelectorAll('.p-tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('sign-out').addEventListener('click', () => logout());
  $('denied-logout').addEventListener('click', () => logout());

  $('tok-date').value = formatIstDate();
  $('b-date').value = formatIstDate();
  $('c-date').value = formatIstDate();

  $('tok-date').addEventListener('change', () => subscribeTokensForDate($('tok-date').value));
  $('tok-search').addEventListener('input', paintTokens);
  $('tok-form').addEventListener('submit', handleIssueWalkIn);
  $('book-form').addEventListener('submit', handleBookingSubmit);
  $('cal-refresh').addEventListener('click', loadCalendarEvents);
  $('cal-reauth').addEventListener('click', () => grantWorkspaceAccess('b-msg', loadCalendarEvents));

  $('drive-refresh').addEventListener('click', loadDriveDocs);
  $('drive-search').addEventListener('input', () => { clearTimeout(window._dsT); window._dsT = setTimeout(loadDriveDocs, 300); });
  $('drive-reauth').addEventListener('click', () => grantWorkspaceAccess('drive-msg', loadDriveDocs));
  $('drive-upload').addEventListener('click', async () => {
    const file = $('drive-file').files?.[0];
    const tok = getWorkspaceToken();
    if (!tok) { $('drive-reauth').hidden = false; return; }
    if (!file) return;
    /* Upload guard: real type from the bytes, fresh random name, image drawn again. */
    const safe = await UploadGuard.prepare(file, { allow: ['image', 'pdf', 'document'], prefix: 'doc', reencode: false },
      (m) => setMsg('drive-msg', m, 'bad'));
    if (!safe) { $('drive-file').value = ''; return; }
    await uploadDriveFile(tok, safe, { folderId: appFolderId });
    $('drive-file').value = '';
    setMsg('drive-msg', 'Uploaded to Drive as ' + safe.name + '.', 'ok');
    loadDriveDocs();
  });
  $('drive-pick').addEventListener('click', async () => {
    const tok = getWorkspaceToken();
    if (!tok) { $('drive-reauth').hidden = false; return; }
    await openDrivePicker(tok, (f) => setMsg('drive-msg', `Picked: ${f.name}`, 'ok'));
  });

  $('tasks-refresh')?.addEventListener('click', () => loadGoogleTasks());
  $('task-list-sel')?.addEventListener('change', () => loadGoogleTasks($('task-list-sel').value));
  $('tasks-reauth')?.addEventListener('click', () => grantWorkspaceAccess('tasks-msg', () => loadGoogleTasks()));
  $('task-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const tok = getWorkspaceToken();
    if (!tok) { $('tasks-reauth').hidden = false; setMsg('tasks-msg', tr('tasksNeedAccess'), 'bad'); return; }
    const title = $('tk-title').value.trim();
    if (!title) { setMsg('tasks-msg', tr('lblTaskTitle'), 'bad'); return; }
    const btn = $('tk-submit');
    btn.disabled = true;
    try {
      const listId = $('task-list-sel')?.value || '@default';
      await createTask(tok, { title, due: $('tk-due').value, notes: $('tk-notes').value }, listId);
      $('tk-title').value = '';
      $('tk-due').value = '';
      $('tk-notes').value = '';
      setMsg('tasks-msg', tr('taskAdded'), 'ok');
      loadGoogleTasks(listId);
    } catch (err) {
      if (err.status === 401) $('tasks-reauth').hidden = false;
      setMsg('tasks-msg', err.message, 'bad');
    } finally {
      btn.disabled = false;
    }
  });

  $('staff-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = normalizeEmail($('s-email').value);
    const name = $('s-name').value.trim();
    if (!email || !email.includes('@') || !name) { setMsg('staff-msg', 'Valid email and name required.', 'bad'); return; }
    const { db } = await getFirebase();
    await setDoc(doc(db, 'staff_allowlist', email), {
      email,
      name: name.slice(0, 60),
      category: $('s-cat').value,
      mobile: cleanMobile($('s-mobile').value),
      active: true,
      addedBy: currentUser.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    $('s-email').value = ''; $('s-name').value = ''; $('s-mobile').value = '';
    setMsg('staff-msg', `Added ${email}`, 'ok');
    loadStaff();
  });

  $('close-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const date = $('c-date').value;
    const reason = $('c-reason').value.trim();
    if (!date || !reason) { setMsg('close-msg', 'Date and reason required.', 'bad'); return; }
    const { db } = await getFirebase();
    await setDoc(doc(db, 'closures', date), {
      date,
      reason: reason.slice(0, 120),
      createdBy: currentUser.email,
      createdAt: serverTimestamp(),
    });
    $('c-reason').value = '';
    setMsg('close-msg', `Closed day saved: ${date}`, 'ok');
    loadClosures();
  });

  $('cust-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const mobile = cleanMobile($('cu-mobile').value);
    const name = $('cu-name').value.trim();
    if (!isValidMobile(mobile) || !name) { setMsg('cust-msg', 'Valid 10-digit mobile and name required.', 'bad'); return; }
    const { db } = await getFirebase();
    await setDoc(doc(db, 'customers', mobile), {
      id: mobile,
      mobile,
      name: name.slice(0, 60),
      notes: $('cu-notes').value.trim().slice(0, 200),
      userId: currentUser.uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    $('cu-mobile').value = ''; $('cu-name').value = ''; $('cu-notes').value = '';
    setMsg('cust-msg', `Saved customer ${mobile}`, 'ok');
    loadCustomers();
  });

  $('tok-csv')?.addEventListener('click', () => {
    const csv = tokensToCsv(allTokens);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `prayagi-tokens-${$('tok-date').value || formatIstDate()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });

  applyCopy();

  await watchAuthState(({ user, role, roleError }) => {
    /* Boot guard ko signal: permission check settle ho gaya, spinner band karo. */
    if (window.staffBootGuard) window.staffBootGuard.ready();
    $('loading-line').hidden = true;
    currentUser = user;
    currentRole = role;
    if (!user) {
      $('auth-gate').hidden = false;
      $('denied-gate').hidden = true;
      $('staff-app').hidden = true;
      return;
    }
    if (!canAccessStaff(role)) {
      $('auth-gate').hidden = true;
      $('denied-gate').hidden = false;
      $('staff-app').hidden = true;
      $('denied-email').textContent = user.email || user.phoneNumber || '';
      /* Role check fail hua (rules/timeout) ya user sach me allowlist me nahi -
         dono me se sach wala message dikhao, chup-chaap spinner nahi. */
      let why = $('denied-why');
      if (!why) {
        why = document.createElement('p');
        why.id = 'denied-why';
        why.className = 'p-msg is-bad';
        $('denied-email')?.insertAdjacentElement('afterend', why);
      }
      if (why) {
        const rulesProblem = roleError === 'permission-denied' || roleError === 'read-failed';
        why.hidden = !roleError;
        why.textContent = roleError ? tr(rulesProblem ? 'deniedRules' : 'deniedTimeout') : '';
      }
      return;
    }
    $('auth-gate').hidden = true;
    $('denied-gate').hidden = true;
    $('staff-app').hidden = false;
    $('who-name').textContent = user.displayName || 'Staff';
    $('who-email').textContent = user.email || '';
    $('who-role').textContent = role.toUpperCase();
    $('tab-admin').hidden = role !== 'owner';
    subscribeTokensForDate($('tok-date').value);
  });
}

/* init kabhi chup-chaap fail na ho: spinner hamesha ke liye na ghoome, error
   screen par dikhe (console me detail). */
init().catch((err) => {
  console.error('Staff dashboard init failed:', err);
  if (window.staffBootGuard) {
    window.staffBootGuard.fail((err && err.message) || 'JS error');
  } else {
    const line = $('loading-line');
    if (line) line.hidden = true;
  }
});
