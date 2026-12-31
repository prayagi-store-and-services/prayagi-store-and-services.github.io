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
  makeGuestTokenDocId,
  makeTokenDocId,
  normalizeEmail,
  summarizeTokens,
  tokensToCsv,
  validateBookingInput,
  validateTokenInput,
} from '../firebase/domain.js';
import { createdInHoldWindow, fetchServerNowMs, holdActiveServer, holdSendText, holdText, inHoldWindow, timeMs } from '../firebase/token-hold.js';
import { announceErrorText, speakToken } from '../firebase/token-announce.js';
import { TOKEN_DAY_LIMIT, nextTokenSeq, tokenQuotaState } from '../firebase/token-quota.js';
import { bumpTokenCount } from '../firebase/token-counter.js';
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
import { createTokenTask, makeTokenTaskStore } from '../firebase/token-task.js';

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
    taskBadge: 'Task ✓',
    taskSkipPerm: 'task नहीं बना — Google Tasks की अनुमति नहीं है (टोकन बन गया है)।',
    taskSkipErr: 'task नहीं बना (टोकन बन गया है)।',
    taskRetry: 'Task बनाएँ',
    taskMade: 'Google Tasks में कार्य बन गया।',
    taskExists: 'इस टोकन का कार्य Google Tasks में पहले से बना है।',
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
    pendingBtn: 'पेंडिंग',
    noShowBtn: 'नो शो',
    statusPending: 'पेंडिंग',
    statusNoShow: 'नो शो',
    statusCarried: 'ले जाया',
    pendingTitle: 'पेंडिंग टोकन (काम अधूरा)',
    pendingHint: 'अगले दिन सबसे पहले चलेंगे — नया नंबर लेने की ज़रूरत नहीं।',
    carryNow: 'आज टोकन दो',
    carryBadge: (n) => `पिछला #${n}`,
    pendingDone: (n) => `#${n} पेंडिंग में डाल दिया — कारण सहेज लिया।`,
    noShowDone: (n) => `#${n} नो शो मार्क हुआ — अब नया टोकन लेना होगा।`,
    carriedDone: (from, to) => `पेंडिंग #${from} का टोकन आज #${to} बना — कतार में सबसे ऊपर।`,
    remarkTitlePending: 'पेंडिंग में डालें',
    remarkTitleNoShow: 'नो शो मार्क करें',
    remarkNotePending: 'कारण लिखें। यह टोकन अगले दिन सबसे पहले चलेगा।',
    remarkNoteNoShow: 'यह टोकन carry forward नहीं होगा — ग्राहक को नया टोकन लेना होगा।',
    remarkLabel: 'कारण (ज़रूरी, 120 अक्षर तक)',
    remarkLabelOpt: 'कारण (वैकल्पिक, 120 अक्षर तक)',
    remarkRequired: 'पेंडिंग का कारण लिखें।',
    remarkChips: ['दस्तावेज़ अधूरे', 'ग्राहक बीच में उठ गए', 'काम अगले दिन', 'बैंक/सर्वर दिक्कत'],
    remarkBack: 'वापस',
    remarkSavePending: 'पेंडिंग में डालें',
    remarkSaveNoShow: 'नो शो मार्क करें',
    remarkLine: 'कारण',
    quotaFmt: (used, limit) => `इस नंबर से आज ${used}/${limit} टोकन हो चुके हैं`,
    quotaFull: 'इस मोबाइल से आज 3 टोकन हो चुके हैं। चौथा टोकन नहीं बन सकता — नए सदस्य का अपना नंबर दें।',
    quotaConfirm: (used, limit) => `इस नंबर से आज ${used}/${limit} टोकन हैं। नया टोकन दें?`,
    summaryFmt: (s) => `पूर्ण: ${s.completed} · रद्द: ${s.cancelled} · पेंडिंग: ${s.pending} · नो शो: ${s.noShow} · Paid: ${s.paidCount} (अनुमानित ₹${s.paidEstimate})`,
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
    taskBadge: 'Task ✓',
    taskSkipPerm: 'task not created — no Google Tasks permission (token is saved).',
    taskSkipErr: 'task not created (token is saved).',
    taskRetry: 'Make task',
    taskMade: 'Task created in Google Tasks.',
    taskExists: 'A task for this token already exists in Google Tasks.',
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
    pendingBtn: 'Pending',
    noShowBtn: 'No Show',
    statusPending: 'Pending',
    statusNoShow: 'No Show',
    statusCarried: 'Carried',
    pendingTitle: 'Pending tokens (work not finished)',
    pendingHint: 'These go first the next day — the customer does not take a new number.',
    carryNow: "Give today's token",
    carryBadge: (n) => `previous #${n}`,
    pendingDone: (n) => `#${n} marked pending — reason saved.`,
    noShowDone: (n) => `#${n} marked no show — a new token will be needed.`,
    carriedDone: (from, to) => `Pending #${from} is now today's #${to} — top of the queue.`,
    remarkTitlePending: 'Mark pending',
    remarkTitleNoShow: 'Mark no show',
    remarkNotePending: 'Write the reason. This token goes first the next day.',
    remarkNoteNoShow: 'This token will not carry forward — the customer must take a new token.',
    remarkLabel: 'Reason (required, up to 120 characters)',
    remarkLabelOpt: 'Reason (optional, up to 120 characters)',
    remarkRequired: 'Please write the reason.',
    remarkChips: ['Documents incomplete', 'Customer left mid-way', 'Work continues next day', 'Bank/server problem'],
    remarkBack: 'Back',
    remarkSavePending: 'Mark pending',
    remarkSaveNoShow: 'Mark no show',
    remarkLine: 'Reason',
    quotaFmt: (used, limit) => `${used}/${limit} tokens already issued to this number today`,
    quotaFull: "This mobile already has 3 tokens today. A fourth token cannot be issued — use the other person's own number.",
    quotaConfirm: (used, limit) => `${used}/${limit} tokens already issued to this number today. Issue another token?`,
    summaryFmt: (s) => `Completed: ${s.completed} · Cancelled: ${s.cancelled} · Pending: ${s.pending} · No show: ${s.noShow} · Paid: ${s.paidCount} (est. ₹${s.paidEstimate})`,
  },
};

const $ = (id) => document.getElementById(id);
let currentUser = null;
let currentRole = 'guest';
let tokenUnsub = null;
let allTokens = [];
let pendingUnsub = null;
let allPending = [];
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
  paintPending();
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

/* ---------- Pending / No Show / carry forward (owner order 29 Dec 2026) ----------
   Pending = kaam adhura; agle din wahi grahak sabse pehle chalega (kal ka naya
   number, par queue me sabse upar aur "pichla #N" badge). No Show = grahak aaya
   hi nahi, carry forward nahi - naya token lena hoga. Remark (karan) token ke
   saath save hota hai aur panel + CSV dono me dikhta hai. */

function tokenStatusLabel(status) {
  if (status === 'pending') return tr('statusPending');
  if (status === 'no_show') return tr('statusNoShow');
  if (status === 'carried') return tr('statusCarried');
  return String(status || '');
}

function carriedFromNumber(t) {
  const m = String((t && t.carriedFrom) || '').match(/#\s*(\d+)/);
  return m ? m[1] : '';
}

/* Sirf wahi fields jo firestore.rules ki allowlist me hain. UI ka naya key
   chup-chaap write fail karne ke bajaye saaf error de (mass assignment se bachav). */
const TOKEN_PATCH_KEYS = [
  'status', 'paid', 'amount', 'note', 'consent', 'remark', 'carriedTo',
  'whatsappStatus', 'whatsappTime', 'whatsappTemplate', 'whatsappMessageId', 'whatsappReason',
];

async function updateTokenFields(t, patch) {
  try {
    const bad = Object.keys(patch).filter((k) => !TOKEN_PATCH_KEYS.includes(k));
    if (bad.length) throw new Error(`Token update: ye field allowed nahi hai — ${bad.join(', ')}`);
    const { db } = await getFirebase();
    await updateDoc(doc(db, 'tokens', t.id), { ...patch, updatedAt: serverTimestamp() });
    /* Counter sirf usi din ke liye dobara likho jis din ki list khuli hai -
       warna pichle din ka queue_status galat ho jayega. */
    if (t.date && t.date === ($('tok-date')?.value || '')) {
      const nextList = allTokens.map((x) => (x.id === t.id ? { ...x, ...patch } : x));
      await syncQueueCounter(t.date, nextList);
    }
    return true;
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `tokens/${t.id}`);
    return false;
  }
}

/* Karan likhne ki chhoti window. resolve: string (khaali = koi karan nahi) ya null (band). */
function askRemark({ title, note, required, saveLabel }) {
  return new Promise((resolve) => {
    const dialog = el('dialog', undefined, 'p-modal');
    dialog.setAttribute('aria-modal', 'true');
    dialog.appendChild(el('h3', title, 'p-modal-title'));
    if (note) dialog.appendChild(el('p', note, 'p-modal-body'));
    dialog.appendChild(el('label', required ? tr('remarkLabel') : tr('remarkLabelOpt'), 'p-item-meta'));

    const chips = el('div', undefined, 'p-row');
    chips.style.margin = '8px 0';
    const input = document.createElement('input');
    input.type = 'text';
    input.maxLength = 120;
    input.style.width = '100%';
    for (const c of (tr('remarkChips') || [])) {
      const chip = el('button', c, 'p-btn p-btn-ghost p-btn-sm');
      chip.type = 'button';
      chip.onclick = () => {
        input.value = input.value ? `${input.value}, ${c}` : c;
        input.focus();
      };
      chips.appendChild(chip);
    }
    if (chips.childElementCount) dialog.appendChild(chips);
    dialog.appendChild(input);

    const err = el('p', '', 'p-msg is-bad');
    dialog.appendChild(err);

    const actions = el('div', undefined, 'p-modal-actions');
    const cancelBtn = el('button', tr('remarkBack'), 'p-btn p-btn-ghost');
    cancelBtn.type = 'button';
    const okBtn = el('button', saveLabel || tr('confirm'), 'p-btn p-btn-primary');
    okBtn.type = 'button';
    actions.append(cancelBtn, okBtn);
    dialog.appendChild(actions);

    const close = (val) => {
      try { dialog.close(); } catch {}
      dialog.remove();
      resolve(val);
    };
    cancelBtn.onclick = () => close(null);
    okBtn.onclick = () => {
      const remark = input.value.replace(/\s+/g, ' ').trim().slice(0, 120);
      if (required && !remark) {
        err.textContent = tr('remarkRequired');
        input.focus();
        return;
      }
      close(remark);
    };
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); close(null); });
    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal();
    input.focus();
  });
}

async function markPending(t) {
  const remark = await askRemark({
    title: `${tr('remarkTitlePending')} — #${t.tokenNumber} ${t.name}`,
    note: tr('remarkNotePending'),
    required: true,
    saveLabel: tr('remarkSavePending'),
  });
  if (remark === null) return;
  const ok = await updateTokenFields(t, { status: 'pending', remark });
  if (ok) setMsg('tok-msg', tr('pendingDone')(t.tokenNumber), 'ok');
}

async function markNoShow(t) {
  const remark = await askRemark({
    title: `${tr('remarkTitleNoShow')} — #${t.tokenNumber} ${t.name}`,
    note: tr('remarkNoteNoShow'),
    required: false,
    saveLabel: tr('remarkSaveNoShow'),
  });
  if (remark === null) return;
  const patch = { status: 'no_show' };
  if (remark) patch.remark = remark;
  const ok = await updateTokenFields(t, patch);
  if (ok) setMsg('tok-msg', tr('noShowDone')(t.tokenNumber), 'ok');
}

/* Call = status called + turant awaaz (ek hi baar: status badalte hi button chala jata hai).
   Awaaz fail ho to token par koi asar nahi - sirf saaf message. */
async function callToken(t, btn) {
  if (btn) btn.disabled = true;
  const ok = await updateTokenFields(t, { status: 'called' });
  if (!ok) {
    if (btn) btn.disabled = false;
    return;
  }
  const res = await speakToken({ ...t, status: 'called' }, getLang());
  if (!res || !res.ok) {
    const text = announceErrorText((res && res.reason) || 'error', getLang());
    setMsg('tok-msg', text, 'bad');
    const live = document.querySelector(`.p-item[data-token-id="${t.id}"] .p-announce-note`);
    if (live) live.textContent = text;
  }
}

async function subscribePendingTokens() {
  if (pendingUnsub) { pendingUnsub(); pendingUnsub = null; }
  const { db } = await getFirebase();
  pendingUnsub = onSnapshot(
    query(collection(db, 'tokens'), where('status', '==', 'pending'), limit(50)),
    (snap) => {
      allPending = snap.docs.map((d) => d.data())
        .sort((a, b) => String(a.date || '').localeCompare(String(b.date || ''))
          || (a.tokenNumber || 0) - (b.tokenNumber || 0));
      paintPending();
    },
    (err) => handleFirestoreError(err, OperationType.LIST, 'tokens')
  );
}

function paintPending() {
  const box = $('tok-pending');
  const card = $('tok-pending-card');
  if (!box || !card) return;
  const today = formatIstDate();
  const list = allPending.filter((t) => t.date !== today);
  card.hidden = list.length === 0;
  box.replaceChildren();
  if (!list.length) return;
  for (const t of list) {
    const item = el('div', undefined, 'p-item');
    item.style.borderLeft = '4px solid #ff9800';
    const head = el('div', undefined, 'p-item-head');
    head.appendChild(el('span', `${tr('carryBadge')(t.tokenNumber)} · ${t.name}${t.mobile ? ` (${t.mobile})` : ''}`, 'p-item-title'));
    const badges = el('div', undefined, 'p-row');
    badges.appendChild(el('span', tr('statusPending'), 'p-badge is-warn'));
    badges.appendChild(el('span', t.date || '', 'p-badge'));
    head.appendChild(badges);
    item.appendChild(head);
    item.appendChild(el('div', `${t.serviceName || ''}${t.amount ? ' · ' + t.amount : ''}`, 'p-item-meta'));
    if (taskState && taskState.status === 'skipped') {
      const tl = el('div', taskState.reason === 'permission' ? tr('taskSkipPerm') : tr('taskSkipErr'), 'p-msg is-warn');
      tl.style.marginTop = '8px';
      card.appendChild(tl);
    }
    if (t.remark) {
      const rl = el('div', `${tr('remarkLine')}: ${t.remark}`, 'p-msg is-info');
      rl.style.marginTop = '8px';
      item.appendChild(rl);
    }
    const actions = el('div', undefined, 'p-row');
    actions.style.marginTop = '10px';
    const bCarry = el('button', tr('carryNow'), 'p-btn p-btn-primary p-btn-sm');
    bCarry.type = 'button';
    bCarry.onclick = () => carryForwardPending(t, bCarry);
    const bNo = el('button', tr('noShowBtn'), 'p-btn p-btn-ghost p-btn-sm');
    bNo.type = 'button';
    bNo.onclick = () => markNoShow(t);
    actions.append(bCarry, bNo);
    item.appendChild(actions);
    box.appendChild(item);
  }
}

/* Pending token ko aaj ke queue me sabse upar le aao: aaj ka naya number,
   priority = true, aur "pichla #N" yaad rahe. Ye naya customer nahi hai,
   isliye 3-token ginti me nahi aata. */
async function carryForwardPending(p, btn) {
  if (btn) btn.disabled = true;
  const today = formatIstDate();
  try {
    const { db } = await getFirebase();
    const queueRef = doc(db, 'queue_status', today);
    const tokenId = makeGuestTokenDocId(today);
    const tokenRef = doc(db, 'tokens', tokenId);
    const res = await runTransaction(db, async (tx) => {
      const qSnap = await tx.get(queueRef);
      const nextNum = qSnap.exists() ? qSnap.data().nextNumber : 1;
      const waitCnt = qSnap.exists() ? qSnap.data().waitingCount : 0;
      const keepOpen = qSnap.exists() ? qSnap.data().todayOpen !== false : true;
      const docData = {
        id: tokenId,
        tokenNumber: nextNum,
        name: p.name,
        mobile: p.mobile || '',
        serviceId: p.serviceId,
        serviceName: p.serviceName,
        amount: p.amount || '',
        date: today,
        note: p.note || '',
        consent: Boolean(p.consent),
        status: 'waiting',
        paid: false,
        priority: true,
        carriedFrom: `${p.date} #${p.tokenNumber}`,
        remark: p.remark || '',
        source: 'staff',
        issuedByEmail: currentUser.email || '',
        userId: currentUser.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      tx.set(tokenRef, docData);
      tx.set(queueRef, {
        date: today,
        nextNumber: nextNum + 1,
        lastCalled: qSnap.exists() ? qSnap.data().lastCalled : 0,
        waitingCount: waitCnt + 1,
        todayOpen: keepOpen,
        updatedAt: serverTimestamp(),
      });
      return docData;
    });
    await updateTokenFields(p, { status: 'carried', carriedTo: tokenId });
    setMsg('tok-msg', tr('carriedDone')(p.tokenNumber, res.tokenNumber), 'ok');
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `tokens/${today}`);
  } finally {
    if (btn) btn.disabled = false;
  }
}

/* Form me mobile daalte hi "is number se aaj x/3" - staff ko pehle hi pata rahe. */
async function paintQuotaHint() {
  const hint = $('t-quota');
  if (!hint) return;
  const mobile = cleanMobile($('t-mobile')?.value || '');
  if (!isValidMobile(mobile)) {
    hint.textContent = '';
    hint.className = 'p-hint';
    return;
  }
  const date = $('tok-date')?.value || formatIstDate();
  try {
    const { db } = await getFirebase();
    const snap = await getDocs(query(collection(db, 'tokens'), where('date', '==', date), where('mobile', '==', mobile)));
    const used = snap.docs.filter((x) => (x.data().status || '') !== 'cancelled').length;
    const state = tokenQuotaState(used);
    hint.textContent = state.full ? tr('quotaFull') : tr('quotaFmt')(state.used, state.limit);
    hint.className = state.full ? 'p-msg is-bad' : 'p-hint';
  } catch (err) {
    hint.textContent = '';
    hint.className = 'p-hint';
  }
}

/* Auto task ka state isi browser me token ke saath - Firestore rules me naya
   field jodne ki zaroorat nahi. */
const tokenTaskStore = makeTokenTaskStore(() => window.localStorage);

function tokenTaskApi() {
  return { listTasks, createTask };
}

function tokenTaskListId() {
  return $('task-list-sel')?.value || '@default';
}

/* Owner order 31 Dec 2026 (Q220 = AUTO): token book hote hi task bane.
   Kabhi throw nahi karta, awaited bhi nahi hota - booking isse rukti nahi. */
async function autoTokenTask(token) {
  try {
    await createTokenTask({
      token,
      accessToken: getWorkspaceToken(),
      listId: tokenTaskListId(),
      api: tokenTaskApi(),
      store: tokenTaskStore,
    });
  } catch (err) {
    console.info('token task skipped:', (err && err.message) || err);
  }
  try {
    paintTokens();
  } catch (err) {
    /* panel abhi render nahi hua ho to koi baat nahi */
  }
}

/* Auto task fail hua ho to staff yahan se dobara koshish kar sakta hai. */
async function makeTokenTask(t, btn) {
  const oldLabel = btn.textContent;
  btn.disabled = true;
  btn.textContent = '…';
  const state = await createTokenTask({
    token: t,
    accessToken: getWorkspaceToken(),
    listId: tokenTaskListId(),
    api: tokenTaskApi(),
    store: tokenTaskStore,
  });
  if (state.status === 'created') {
    setMsg('tok-msg', state.existing ? tr('taskExists') : tr('taskMade'), 'ok');
    paintTokens();
    return;
  }
  btn.disabled = false;
  btn.textContent = oldLabel;
  setMsg('tok-msg', state.reason === 'permission' ? tr('taskSkipPerm') : tr('taskSkipErr'), 'bad');
  paintTokens();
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
    card.dataset.tokenId = t.id;
    const head = el('div', undefined, 'p-item-head');
    /* Hold window me bane token ka number list me bhi nahi dikhta. */
    const held = inHoldWindow(t.createdAt, serverNowMs || Date.now());
    const numLabel = held ? '4:00' : `#${t.tokenNumber}`;
    head.appendChild(el('span', `${numLabel} · ${t.name}${t.mobile ? ` (${t.mobile})` : ''}`, 'p-item-title'));
    const badges = el('div', undefined, 'p-row');
    badges.appendChild(el('span', tokenStatusLabel(t.status), `p-badge ${t.status === 'completed' ? 'is-ok' : (t.status === 'cancelled' || t.status === 'no_show') ? 'is-bad' : (t.status === 'called' || t.status === 'pending') ? 'is-warn' : ''}`));
    if (t.carriedFrom) badges.appendChild(el('span', tr('carryBadge')(carriedFromNumber(t)), 'p-badge is-warn'));
    badges.appendChild(el('span', t.paid ? 'Paid' : 'Unpaid', `p-badge ${t.paid ? 'is-ok' : 'is-warn'}`));
    const taskState = tokenTaskStore.get(t.id);
    if (taskState && taskState.status === 'created') {
      const tb = el('span', tr('taskBadge'), 'p-badge is-ok');
      if (taskState.title) tb.title = String(taskState.title);
      badges.appendChild(tb);
    }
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
    if (t.remark) {
      const rl = el('div', `${tr('remarkLine')}: ${t.remark}`, 'p-msg is-info');
      rl.style.marginTop = '8px';
      card.appendChild(rl);
    }

    const actions = el('div', undefined, 'p-row');
    /* Update module-level helper se - pending list bhi wahi use karti hai
       (same allowlist, same error, par ab success/fail wapas milta hai). */
    const update = (patch) => updateTokenFields(t, patch);

    if (t.status === 'waiting') {
      if (!held) {
        /* Owner order 29 Dec 2026: Call dabate hi awaaz bhi - alag button dabana nahi.
           Ek hi baar: status called hote hi ye button list se hat jata hai. */
        const bCall = el('button', tr('call'), 'p-btn p-btn-primary p-btn-sm');
        bCall.type = 'button';
        bCall.onclick = () => callToken(t, bCall);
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
    /* Pending aur No Show sirf un token par jo abhi chal rahe hain. */
    if (t.status === 'waiting' || t.status === 'called') {
      const bPending = el('button', tr('pendingBtn'), 'p-btn p-btn-ghost p-btn-sm');
      bPending.type = 'button';
      bPending.onclick = () => markPending(t);
      actions.appendChild(bPending);
      const bNoShow = el('button', tr('noShowBtn'), 'p-btn p-btn-ghost p-btn-sm');
      bNoShow.type = 'button';
      bNoShow.onclick = () => markNoShow(t);
      actions.appendChild(bNoShow);
    }
    if (!['completed', 'cancelled', 'pending', 'no_show', 'carried'].includes(t.status)) {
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
    if (t.status !== 'cancelled' && t.status !== 'carried') {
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
    if (taskState && taskState.status === 'skipped') {
      const bTask = el('button', tr('taskRetry'), 'p-btn p-btn-ghost p-btn-sm');
      bTask.type = 'button';
      bTask.onclick = () => makeTokenTask(t, bTask);
      actions.appendChild(bTask);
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
      /* Pending se aaye (priority) token queue me sabse upar. */
      allTokens = snap.docs.map((d) => d.data()).sort((a, b) =>
        (Number(b.priority === true) - Number(a.priority === true)) || ((a.tokenNumber || 0) - (b.tokenNumber || 0)));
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
    /* 3 token per din per mobile (owner order 29 Dec 2026). Staff pehle asli
       tokens ginta hai, isliye aaj se pehle bane token bhi gine jate hain. */
    let used = 0;
    let takenSeq = 0;
    if (d.mobile) {
      const usedSnap = await getDocs(query(collection(db, 'tokens'), where('date', '==', d.date), where('mobile', '==', d.mobile)));
      used = usedSnap.docs.filter((x) => (x.data().status || '') !== 'cancelled').length;
      /* Doc id ke liye saare doc ginte hain (cancelled bhi) - taaki naya token
         kabhi purane doc par na likhe. */
      takenSeq = usedSnap.docs.length;
      if (used >= TOKEN_DAY_LIMIT) {
        setMsg('tok-msg', tr('quotaFull'), 'bad');
        return;
      }
      if (used > 0) {
        const goAhead = await confirmAction({
          title: tr('quotaFmt')(used, TOKEN_DAY_LIMIT),
          message: tr('quotaConfirm')(used, TOKEN_DAY_LIMIT),
          confirmLabel: tr('confirm'),
          cancelLabel: tr('remarkBack'),
        });
        if (!goAhead) return;
      }
    }
    const tokenId = makeTokenDocId(d.date, d.mobile, nextTokenSeq(takenSeq));
    const tokenRef = doc(db, 'tokens', tokenId);
    const queueRef = doc(db, 'queue_status', d.date);

    let serverStamp = 0;
    const res = await runTransaction(db, async (tx) => {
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
    } else {
      setMsg('tok-msg', `Issued token #${res.token.tokenNumber}`, 'ok');
    }
    $('t-name').value = '';
    $('t-mobile').value = '';
    $('t-note').value = '';
    paintQuotaHint();
    if ($('t-consent')) $('t-consent').checked = false;

    /* Counter baad me, best effort - rules deploy na ho to bhi token banta rahe
       (29 Dec ka sabak). Fail ho to sirf console warning. */
    if (d.mobile) bumpTokenCount(db, d.date, d.mobile);

    // WhatsApp jaankari — token ban jaane ke baad, fail hone par token par koi asar nahi.
    if (d.mobile && consentGiven && !hold) {
      notifyTokenOnWhatsapp({ db, tokenId, token: res.token, mobile: d.mobile, consent: consentGiven });
    }
    /* AUTO task: token ban chuka hai, ab task. Fail ho to bhi token par koi asar nahi. */
    autoTokenTask(res.token);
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
  $('t-mobile')?.addEventListener('input', () => {
    clearTimeout(window._quotaT);
    window._quotaT = setTimeout(paintQuotaHint, 350);
  });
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
    subscribePendingTokens();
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
