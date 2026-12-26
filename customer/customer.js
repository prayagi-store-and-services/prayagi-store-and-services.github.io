import {
  collection,
  doc,
  getDocs,
  limit,
  query,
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
import {
  DEFAULT_SERVICES,
  formatIstDate,
  validateBookingInput,
} from '../firebase/domain.js';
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
  deleteDriveFile,
  deleteTask,
  findOrCreateAppFolder,
  listDriveFiles,
  listTaskLists,
  listTasks,
  openDrivePicker,
  updateTaskStatus,
  uploadDriveFile,
} from '../firebase/workspace.js';

const COPY = {
  hi: {
    brand: 'प्रयागी स्टोर एंड सर्विसेज',
    sub: 'ग्राहक खाता · टोकन, अपॉइंटमेंट और दस्तावेज़',
    navToken: 'टोकन लें',
    navTools: 'फ्री टूल्स',
    loading: 'खाता जाँचा जा रहा है…',
    authTitle: 'अपने खाते में साइन इन करें',
    authDesc: 'Google से साइन इन करके अपना टोकन इतिहास, अपॉइंटमेंट और Drive दस्तावेज़ देखें।',
    authB1: 'सभी टोकन और भुगतान स्थिति लाइव देखें',
    authB2: 'अपॉइंटमेंट बुक करें और Google Calendar में जोड़ें',
    authB3: 'अपने दस्तावेज़ Google Drive फ़ोल्डर में सुरक्षित रखें',
    authB4: 'अपनी दस्तावेज़ कार्य सूची Google Tasks में सहेजें',
    signInBtn: 'Google से साइन इन करें',
    logout: 'लॉग आउट',
    tabTokens: 'मेरे टोकन',
    tabBookings: 'अपॉइंटमेंट और कैलेंडर',
    tabDrive: 'मेरे दस्तावेज़ (Drive)',
    tabTasks: 'मेरे कार्य (Tasks)',
    refresh: 'ताज़ा करें',
    newBooking: 'नया अपॉइंटमेंट अनुरोध',
    lblName: 'नाम',
    lblMobile: 'मोबाइल (10 अंक)',
    lblService: 'सेवा',
    lblDate: 'तारीख',
    lblTime: 'समय',
    lblNote: 'नोट (वैकल्पिक)',
    btnBook: 'अपॉइंटमेंट भेजें',
    calSync: 'Google Calendar में भी सेव करें',
    myBookings: 'मेरे अपॉइंटमेंट',
    driveTitle: 'मेरे Google Drive दस्तावेज़',
    driveDesc: 'अपने दस्तावेज़ “Prayagi Customer Docs” फ़ोल्डर में सुरक्षित रखें।',
    btnPicker: 'Google Picker खोलें',
    lblUpload: 'नया दस्तावेज़ अपलोड करें (PDF / फ़ोटो)',
    btnUpload: 'Drive में अपलोड करें',
    reconnectGoogle: 'Google Drive / Calendar दोबारा जोड़ें',
    backHome: '← मुख्य वेबसाइट पर वापस जाएँ',
    noTokens: 'अभी कोई टोकन दर्ज नहीं है।',
    noBookings: 'अभी कोई अपॉइंटमेंट नहीं है।',
    noFiles: 'इस फ़ोल्डर में अभी कोई दस्तावेज़ नहीं है।',
    cancelBtn: 'रद्द करें',
    addCalBtn: 'कैलेंडर में जोड़ें',
    openDrive: 'खोलें',
    deleteBtn: 'हटाएँ',
    paid: 'भुगतान हो गया',
    unpaid: 'दुकान पर देय',
    bookedOk: 'अपॉइंटमेंट अनुरोध सहेजा गया।',
    calOk: 'Google Calendar में भी जोड़ दिया गया।',
    calNeedAuth: 'Calendar जोड़ने के लिए कृपया Google दोबारा जोड़ें।',
    driveNeedAccess: 'Drive दस्तावेज़ों के लिए Google की अनुमति चाहिए — नीचे बटन दबाएँ।',
    tasksNeedAccess: 'Google Tasks के लिए Google की अनुमति चाहिए — नीचे बटन दबाएँ।',
    uploadOk: 'फ़ाइल Google Drive में अपलोड हो गई।',
    deleteConfirmTitle: 'दस्तावेज़ हटाएँ?',
    cancelConfirmTitle: 'अपॉइंटमेंट रद्द करें?',
    confirmCancel: 'वापस जाएँ',
    confirmOk: 'पुष्टि करें',
    errName: 'कृपया नाम लिखें।',
    errMobile: '10 अंकों का सही मोबाइल नंबर लिखें।',
    errService: 'सेवा चुनें।',
    errDate: 'सही तारीख चुनें।',
    errTime: 'सही समय चुनें।',
    tasksTitle: 'मेरे Google Tasks',
    tasksDesc: 'अपने दस्तावेज़ तैयार करने और विज़िट के कार्य Google Tasks में देखें व जोड़ें।',
    lblTaskTitle: 'कार्य *',
    lblDue: 'अंतिम तिथि',
    btnAddTask: 'कार्य जोड़ें',
    noTasks: 'इस सूची में अभी कोई कार्य नहीं है।',
    markDone: 'पूर्ण करें',
    reopenTask: 'फिर खोलें',
    taskDoneBadge: 'पूर्ण',
    taskOpenBadge: 'लंबित',
    taskAdded: 'Google Task में जोड़ा गया।',
    taskToggleConfirm: 'Google Task की स्थिति बदलें?',
    taskDeleteConfirm: 'यह Google Task हटाएँ?',
  },
  en: {
    brand: 'Prayagi Store & Services',
    sub: 'Customer Account · Tokens, Bookings & Docs',
    navToken: 'Get Token',
    navTools: 'Free Tools',
    loading: 'Checking account…',
    authTitle: 'Sign in to your account',
    authDesc: 'Sign in with Google to view your token history, appointments, and Drive documents.',
    authB1: 'Track live tokens and payment status',
    authB2: 'Book appointments and save to Google Calendar',
    authB3: 'Keep documents in your Google Drive folder',
    authB4: 'Manage document checklists in Google Tasks',
    signInBtn: 'Sign in with Google',
    logout: 'Sign out',
    tabTokens: 'My Tokens',
    tabBookings: 'Bookings & Calendar',
    tabDrive: 'My Docs (Drive)',
    tabTasks: 'My Tasks',
    refresh: 'Refresh',
    newBooking: 'New Appointment Request',
    lblName: 'Name',
    lblMobile: 'Mobile (10 digits)',
    lblService: 'Service',
    lblDate: 'Date',
    lblTime: 'Time',
    lblNote: 'Note (optional)',
    btnBook: 'Submit Appointment',
    calSync: 'Also save to Google Calendar',
    myBookings: 'My Appointments',
    driveTitle: 'My Google Drive Documents',
    driveDesc: 'Store your documents in your “Prayagi Customer Docs” folder.',
    btnPicker: 'Open Google Picker',
    lblUpload: 'Upload document (PDF / Image)',
    btnUpload: 'Upload to Drive',
    reconnectGoogle: 'Reconnect Google Drive / Calendar',
    backHome: '← Back to main website',
    noTokens: 'No tokens recorded yet.',
    noBookings: 'No appointments yet.',
    noFiles: 'No documents in this folder yet.',
    cancelBtn: 'Cancel',
    addCalBtn: 'Add to Calendar',
    openDrive: 'Open',
    deleteBtn: 'Delete',
    paid: 'Paid',
    unpaid: 'Pay at shop',
    bookedOk: 'Appointment request saved.',
    calOk: 'Saved to Google Calendar as well.',
    calNeedAuth: 'Reconnect Google to add events to Calendar.',
    driveNeedAccess: 'Drive documents need Google permission — tap the button below.',
    tasksNeedAccess: 'Google Tasks need Google permission — tap the button below.',
    uploadOk: 'File uploaded to Google Drive.',
    deleteConfirmTitle: 'Delete document?',
    cancelConfirmTitle: 'Cancel appointment?',
    confirmCancel: 'Go back',
    confirmOk: 'Confirm',
    errName: 'Please enter your name.',
    errMobile: 'Enter a valid 10-digit mobile number.',
    errService: 'Select a service.',
    errDate: 'Select a valid date.',
    errTime: 'Select a valid time.',
    tasksTitle: 'My Google Tasks',
    tasksDesc: 'Track your document preparation and visit checklist in Google Tasks.',
    lblTaskTitle: 'Task *',
    lblDue: 'Due date',
    btnAddTask: 'Add Task',
    noTasks: 'No tasks in this list yet.',
    markDone: 'Mark Completed',
    reopenTask: 'Reopen',
    taskDoneBadge: 'Completed',
    taskOpenBadge: 'Needs Action',
    taskAdded: 'Added to Google Tasks.',
    taskToggleConfirm: 'Update Google Task status?',
    taskDeleteConfirm: 'Delete this Google Task?',
  },
};

const $ = (id) => document.getElementById(id);
let currentUser = null;
let appFolderId = null;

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
  const sel = $('b-service');
  const prev = sel.value;
  sel.replaceChildren();
  for (const s of DEFAULT_SERVICES) {
    const o = document.createElement('option');
    o.value = getLang() === 'en' ? s.nameEn : s.name;
    o.textContent = `${getLang() === 'en' ? s.nameEn : s.name} (${s.amount})`;
    sel.appendChild(o);
  }
  if (prev) sel.value = prev;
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
  if (name === 'drive' && currentUser) loadDriveDocs();
  if (name === 'tasks' && currentUser) loadGoogleTasks();
}

async function loadTokens() {
  if (!currentUser) return;
  const box = $('token-list');
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const { db } = await getFirebase();
    const q = query(collection(db, 'tokens'), where('userId', '==', currentUser.uid), limit(50));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => d.data()).sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.tokenNumber || 0) - (a.tokenNumber || 0));
    box.replaceChildren();
    if (!rows.length) {
      box.appendChild(el('div', tr('noTokens'), 'p-empty'));
      return;
    }
    for (const r of rows) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', `#${r.tokenNumber} · ${r.serviceName}`, 'p-item-title'));
      const badgeCls = r.status === 'completed' ? 'is-ok' : r.status === 'cancelled' ? 'is-bad' : r.status === 'called' ? 'is-warn' : '';
      head.appendChild(el('span', r.status, `p-badge ${badgeCls}`));
      card.appendChild(head);
      card.appendChild(el('div', `${r.date} · ${r.name} · ${r.mobile}`, 'p-item-meta'));
      const pay = el('span', `${r.amount ? r.amount + ' · ' : ''}${r.paid ? tr('paid') : tr('unpaid')}`, `p-badge ${r.paid ? 'is-ok' : 'is-warn'}`);
      const actions = el('div', undefined, 'p-row');
      actions.appendChild(pay);
      if (r.status === 'waiting') {
        const cancelBtn = el('button', tr('cancelBtn'), 'p-btn p-btn-ghost p-btn-sm');
        cancelBtn.type = 'button';
        cancelBtn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: tr('cancelBtn'),
            message: `#${r.tokenNumber} (${r.serviceName})`,
            confirmLabel: tr('confirmOk'),
            cancelLabel: tr('confirmCancel'),
            danger: true,
          });
          if (!ok) return;
          try {
            await updateDoc(doc(db, 'tokens', r.id), { status: 'cancelled', updatedAt: serverTimestamp() });
            loadTokens();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `tokens/${r.id}`);
          }
        });
        actions.appendChild(cancelBtn);
      }
      card.appendChild(actions);
      box.appendChild(card);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'tokens');
  }
}

async function loadBookings() {
  if (!currentUser) return;
  const box = $('booking-list');
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const { db } = await getFirebase();
    const q = query(collection(db, 'bookings'), where('userId', '==', currentUser.uid), limit(50));
    const snap = await getDocs(q);
    const rows = snap.docs.map((d) => d.data()).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    box.replaceChildren();
    if (!rows.length) {
      box.appendChild(el('div', tr('noBookings'), 'p-empty'));
      return;
    }
    for (const b of rows) {
      const card = el('div', undefined, 'p-item');
      const head = el('div', undefined, 'p-item-head');
      head.appendChild(el('span', `${b.date} ${b.time} · ${b.service}`, 'p-item-title'));
      head.appendChild(el('span', b.status, `p-badge ${b.status === 'confirmed' || b.status === 'completed' ? 'is-ok' : b.status === 'cancelled' ? 'is-bad' : 'is-warn'}`));
      card.appendChild(head);
      card.appendChild(el('div', `${b.name} · ${b.mobile}${b.note ? ' · ' + b.note : ''}`, 'p-item-meta'));
      const actions = el('div', undefined, 'p-row');
      if (!b.calendarEventId && b.status !== 'cancelled') {
        const calBtn = el('button', tr('addCalBtn'), 'p-btn p-btn-ghost p-btn-sm');
        calBtn.type = 'button';
        calBtn.addEventListener('click', async () => {
          const token = getWorkspaceToken();
          if (!token) {
            const calNote = $('cal-reconnect');
            if (calNote) calNote.hidden = false;
            setMsg('b-msg', tr('calNeedAuth'), 'bad');
            return;
          }
          try {
            const ev = await createCalendarEvent(token, b);
            await updateDoc(doc(db, 'bookings', b.id), { calendarEventId: ev.id, updatedAt: serverTimestamp() });
            setMsg('b-msg', tr('calOk'), 'ok');
            loadBookings();
          } catch (err) {
            setMsg('b-msg', err.message, 'bad');
          }
        });
        actions.appendChild(calBtn);
      } else if (b.calendarEventId) {
        actions.appendChild(el('span', 'Google Calendar ✓', 'p-badge is-ok'));
      }
      if (b.status === 'requested' || b.status === 'confirmed') {
        const cBtn = el('button', tr('cancelBtn'), 'p-btn p-btn-ghost p-btn-sm');
        cBtn.type = 'button';
        cBtn.addEventListener('click', async () => {
          const ok = await confirmAction({
            title: tr('cancelConfirmTitle'),
            message: `${b.service} — ${b.date} ${b.time}`,
            confirmLabel: tr('confirmOk'),
            cancelLabel: tr('confirmCancel'),
            danger: true,
          });
          if (!ok) return;
          try {
            await updateDoc(doc(db, 'bookings', b.id), { status: 'cancelled', updatedAt: serverTimestamp() });
            loadBookings();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, `bookings/${b.id}`);
          }
        });
        actions.appendChild(cBtn);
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
  if (!currentUser) return;
  const check = validateBookingInput({
    name: $('b-name').value,
    mobile: $('b-mobile').value,
    service: $('b-service').value,
    date: $('b-date').value,
    time: $('b-time').value,
    note: $('b-note').value,
  });
  if (!check.ok) {
    setMsg('b-msg', tr(check.errorKey), 'bad');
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
        setMsg('b-msg', tr('calNeedAuth'), 'info');
      }
    } else if (wantsCalendar) {
      const calNote = $('cal-reconnect');
      if (calNote) calNote.hidden = false;
    }
    const payload = {
      id,
      name: check.value.name,
      mobile: check.value.mobile,
      service: check.value.service,
      date: check.value.date,
      time: check.value.time,
      emergency: false,
      note: check.value.note,
      status: 'requested',
      calendarEventId,
      userId: currentUser.uid,
      createdByEmail: currentUser.email || '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(doc(db, 'bookings', id), payload);
    if (wantsCalendar && !calToken) {
      setMsg('b-msg', `${tr('bookedOk')} ${tr('calNeedAuth')}`, 'info');
    } else {
      setMsg('b-msg', calendarEventId ? `${tr('bookedOk')} ${tr('calOk')}` : tr('bookedOk'), 'ok');
    }
    $('b-note').value = '';
    loadBookings();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'bookings');
  } finally {
    btn.disabled = false;
  }
}

async function loadDriveDocs() {
  const token = getWorkspaceToken();
  const box = $('drive-list');
  if (!token) {
    $('drive-reconnect').hidden = false;
    box.replaceChildren(el('div', tr('driveNeedAccess'), 'p-empty'));
    return;
  }
  $('drive-reconnect').hidden = true;
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const folder = await findOrCreateAppFolder(token);
    appFolderId = folder.id;
    const files = await listDriveFiles(token, { folderId: folder.id, pageSize: 30 });
    box.replaceChildren();
    if (!files.length) {
      box.appendChild(el('div', tr('noFiles'), 'p-empty'));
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
        const a = el('a', tr('openDrive'), 'p-btn p-btn-ghost p-btn-sm');
        a.href = f.webViewLink;
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        actions.appendChild(a);
      }
      const delBtn = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: tr('deleteConfirmTitle'),
          message: f.name,
          confirmLabel: tr('deleteBtn'),
          cancelLabel: tr('confirmCancel'),
          danger: true,
        });
        if (!ok) return;
        try {
          await deleteDriveFile(token, f.id);
          loadDriveDocs();
        } catch (err) {
          setMsg('drive-msg', err.message, 'bad');
        }
      });
      actions.appendChild(delBtn);
      card.appendChild(actions);
      box.appendChild(card);
    }
  } catch (err) {
    if (err.status === 401) $('drive-reconnect').hidden = false;
    setMsg('drive-msg', err.message, 'bad');
    box.replaceChildren();
  }
}

async function loadGoogleTasks(listOverride = '') {
  const token = getWorkspaceToken();
  const box = $('tasks-list');
  const sel = $('task-list-sel');
  if (!token) {
    $('tasks-reauth').hidden = false;
    box.replaceChildren(el('div', tr('tasksNeedAccess'), 'p-empty'));
    return;
  }
  $('tasks-reauth').hidden = true;
  box.replaceChildren(el('p', '…', 'p-hint'));
  try {
    const lists = await listTaskLists(token);
    const chosen = listOverride || sel.value || lists[0]?.id || '@default';
    sel.replaceChildren();
    for (const l of lists) {
      const o = document.createElement('option');
      o.value = l.id;
      o.textContent = l.title || 'My Tasks';
      sel.appendChild(o);
    }
    if (!lists.length) {
      const o = document.createElement('option');
      o.value = '@default';
      o.textContent = 'My Tasks';
      sel.appendChild(o);
    }
    sel.value = chosen;

    const tasks = await listTasks(token, chosen, { maxResults: 50, showCompleted: true });
    box.replaceChildren();
    if (!tasks.length) {
      box.appendChild(el('div', tr('noTasks'), 'p-empty'));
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
      toggleBtn.addEventListener('click', async () => {
        const nextDone = !isDone;
        const ok = await confirmAction({
          title: tr('taskToggleConfirm'),
          message: `${t.title || ''} (${nextDone ? tr('taskDoneBadge') : tr('taskOpenBadge')})`,
          confirmLabel: tr('confirmOk'),
          cancelLabel: tr('confirmCancel'),
        });
        if (!ok) return;
        try {
          await updateTaskStatus(token, chosen, t.id, nextDone);
          loadGoogleTasks(chosen);
        } catch (err) {
          if (err.status === 401) $('tasks-reauth').hidden = false;
          setMsg('tasks-msg', err.message, 'bad');
        }
      });
      const delBtn = el('button', tr('deleteBtn'), 'p-btn p-btn-danger p-btn-sm');
      delBtn.type = 'button';
      delBtn.addEventListener('click', async () => {
        const ok = await confirmAction({
          title: tr('taskDeleteConfirm'),
          message: t.title || '(Untitled)',
          confirmLabel: tr('deleteBtn'),
          cancelLabel: tr('confirmCancel'),
          danger: true,
        });
        if (!ok) return;
        try {
          await deleteTask(token, chosen, t.id);
          loadGoogleTasks(chosen);
        } catch (err) {
          if (err.status === 401) $('tasks-reauth').hidden = false;
          setMsg('tasks-msg', err.message, 'bad');
        }
      });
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
    try {
      await googleSignIn();
    } catch (err) {
      setMsg('auth-msg', err.message || 'Sign-in cancelled', 'bad');
    }
  });
  $('gsi-slot').appendChild(gsiBtn);

  document.querySelectorAll('.p-tab').forEach((b) => {
    b.addEventListener('click', () => switchTab(b.dataset.tab));
  });
  $('refresh-tokens').addEventListener('click', loadTokens);
  $('booking-form').addEventListener('submit', handleBookingSubmit);
  $('b-date').value = formatIstDate();
  $('sign-out').addEventListener('click', () => logout());
  $('cal-reauth')?.addEventListener('click', () => grantWorkspaceAccess('b-msg', loadBookings));

  $('drive-refresh').addEventListener('click', loadDriveDocs);
  $('drive-reauth').addEventListener('click', () => grantWorkspaceAccess('drive-msg', loadDriveDocs));
  $('drive-upload').addEventListener('click', async () => {
    const file = $('drive-file').files?.[0];
    const token = getWorkspaceToken();
    if (!token) { $('drive-reconnect').hidden = false; return; }
    if (!file) return;
    $('drive-upload').disabled = true;
    try {
      /* Upload guard: real type from the bytes, fresh random name, image drawn again. */
      const safe = await UploadGuard.prepare(file, { allow: ['image', 'pdf', 'document'], prefix: 'doc', reencode: false },
        (m) => setMsg('drive-msg', m, 'bad'));
      if (!safe) return;
      await uploadDriveFile(token, safe, { folderId: appFolderId });
      $('drive-file').value = '';
      setMsg('drive-msg', tr('uploadOk') + ' (' + safe.name + ')', 'ok');
      loadDriveDocs();
    } catch (err) {
      setMsg('drive-msg', err.message, 'bad');
    } finally {
      $('drive-upload').disabled = false;
    }
  });
  $('drive-pick').addEventListener('click', async () => {
    const token = getWorkspaceToken();
    if (!token) { $('drive-reconnect').hidden = false; return; }
    try {
      await openDrivePicker(token, (file) => {
        setMsg('drive-msg', `Picked: ${file.name}`, 'ok');
      });
    } catch (err) {
      setMsg('drive-msg', err.message, 'bad');
    }
  });

  $('tasks-refresh')?.addEventListener('click', () => loadGoogleTasks());
  $('task-list-sel')?.addEventListener('change', () => loadGoogleTasks($('task-list-sel').value));
  $('tasks-reauth')?.addEventListener('click', () => grantWorkspaceAccess('tasks-msg', () => loadGoogleTasks()));
  $('task-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const token = getWorkspaceToken();
    if (!token) { $('tasks-reauth').hidden = false; setMsg('tasks-msg', tr('calNeedAuth'), 'bad'); return; }
    const title = $('tk-title').value.trim();
    if (!title) { setMsg('tasks-msg', tr('lblTaskTitle'), 'bad'); return; }
    const btn = $('tk-submit');
    btn.disabled = true;
    try {
      const listId = $('task-list-sel')?.value || '@default';
      await createTask(token, { title, due: $('tk-due').value, notes: $('tk-notes').value }, listId);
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

  applyCopy();

  await watchAuthState(({ user }) => {
    $('loading-line').hidden = true;
    currentUser = user;
    if (!user) {
      $('auth-gate').hidden = false;
      $('portal-app').hidden = true;
      return;
    }
    $('auth-gate').hidden = true;
    $('portal-app').hidden = false;
    $('user-name').textContent = user.displayName || 'Customer';
    $('user-email').textContent = user.email || '';
    if (!$('b-name').value && user.displayName) $('b-name').value = user.displayName.slice(0, 60);
    loadTokens();
    loadBookings();
  });
}

init();
