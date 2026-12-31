/* Client-side Google Workspace API helpers: Drive, Calendar, and Google Picker.
 * All requests use the in-memory OAuth access token from firebase/core.js.
 * Picker uses NO developer key per workspace-integration/references/picker.md.
 */
import { buildCalendarEventPayload, sanitizeDriveQuery } from './domain.js';

const DRIVE_FOLDER_NAME = 'Prayagi Customer Docs';
let gapiLoadPromise = null;

function authHeaders(accessToken, extra = {}) {
  return {
    Authorization: `Bearer ${accessToken}`,
    ...extra,
  };
}

function handleApiError(res, fallback) {
  if (res.status === 401) {
    const err = new Error('Google session expired. Please reconnect Google Drive / Calendar.');
    err.status = 401;
    throw err;
  }
  const err = new Error(fallback || `Google API error (${res.status})`);
  err.status = res.status;
  throw err;
}

/* ---------- Google Drive ---------- */

export async function findOrCreateAppFolder(accessToken) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const q = encodeURIComponent(
    `name = '${DRIVE_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&pageSize=5`,
    { headers: authHeaders(accessToken) }
  );
  if (!res.ok) handleApiError(res, 'Could not search Google Drive folders.');
  const data = await res.json();
  if (data.files && data.files.length > 0) return data.files[0];

  const createRes = await fetch('https://www.googleapis.com/drive/v3/files?fields=id,name', {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      name: DRIVE_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createRes.ok) handleApiError(createRes, 'Could not create Drive folder.');
  return createRes.json();
}

export async function listDriveFiles(accessToken, options = {}) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const pageSize = Math.min(Math.max(Number(options.pageSize) || 25, 1), 100);
  const clauses = ['trashed = false'];
  if (options.folderId) {
    clauses.push(`'${sanitizeDriveQuery(options.folderId)}' in parents`);
  }
  const term = sanitizeDriveQuery(options.query);
  if (term) {
    clauses.push(`name contains '${term}'`);
  }
  const q = encodeURIComponent(clauses.join(' and '));
  const fields = encodeURIComponent('files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink)');
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&orderBy=modifiedTime%20desc&pageSize=${pageSize}&fields=${fields}`,
    { headers: authHeaders(accessToken) }
  );
  if (!res.ok) handleApiError(res, 'Could not load Google Drive files.');
  const data = await res.json();
  return data.files || [];
}

export async function uploadDriveFile(accessToken, file, options = {}) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  let folderId = options.folderId;
  if (!folderId && options.useAppFolder !== false) {
    const folder = await findOrCreateAppFolder(accessToken);
    folderId = folder.id;
  }
  const metadata = {
    name: options.name || file.name || 'prayagi-upload',
    mimeType: file.type || 'application/octet-stream',
  };
  if (folderId) metadata.parents = [folderId];

  const form = new FormData();
  form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
  form.append('file', file);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink',
    {
      method: 'POST',
      headers: authHeaders(accessToken),
      body: form,
    }
  );
  if (!res.ok) handleApiError(res, 'Could not upload file to Google Drive.');
  return res.json();
}

export async function downloadDriveFileBlob(accessToken, fileId) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    { headers: authHeaders(accessToken) }
  );
  if (!res.ok) handleApiError(res, 'Could not download file from Google Drive.');
  return res.blob();
}

export async function deleteDriveFile(accessToken, fileId) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    }
  );
  if (!res.ok && res.status !== 204) handleApiError(res, 'Could not delete file from Google Drive.');
  return true;
}

/* ---------- Google Calendar ---------- */

export async function listCalendarEvents(accessToken, options = {}) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const timeMin = options.timeMin || new Date(Date.now() - 3600000).toISOString();
  const maxResults = Math.min(Math.max(Number(options.maxResults) || 20, 1), 50);
  const url = `https://www.googleapis.com/calendar/v3/calendars/primary/events?singleEvents=true&orderBy=startTime&timeMin=${encodeURIComponent(timeMin)}&maxResults=${maxResults}`;
  const res = await fetch(url, { headers: authHeaders(accessToken) });
  if (!res.ok) handleApiError(res, 'Could not load Google Calendar events.');
  const data = await res.json();
  return data.items || [];
}

export async function createCalendarEvent(accessToken, booking) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const payload = buildCalendarEventPayload(booking);
  const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) handleApiError(res, 'Could not create Google Calendar event.');
  return res.json();
}

export async function deleteCalendarEvent(accessToken, eventId) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const res = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(eventId)}`,
    {
      method: 'DELETE',
      headers: authHeaders(accessToken),
    }
  );
  if (!res.ok && res.status !== 204) handleApiError(res, 'Could not delete Google Calendar event.');
  return true;
}

/* ---------- Google Tasks ---------- */

export async function listTaskLists(accessToken) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const res = await fetch('https://tasks.googleapis.com/tasks/v1/users/@me/lists?maxResults=50', {
    headers: authHeaders(accessToken),
  });
  if (!res.ok) handleApiError(res, 'Could not load Google Task lists.');
  const data = await res.json();
  return data.items || [];
}

export async function listTasks(accessToken, taskListId = '@default', options = {}) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const listId = encodeURIComponent(String(taskListId || '@default'));
  const maxResults = Math.min(Math.max(Number(options.maxResults) || 50, 1), 100);
  const showCompleted = options.showCompleted !== false ? 'true' : 'false';
  const url = `https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks?maxResults=${maxResults}&showCompleted=${showCompleted}&showHidden=false`;
  const res = await fetch(url, { headers: authHeaders(accessToken) });
  if (!res.ok) handleApiError(res, 'Could not load Google Tasks.');
  const data = await res.json();
  return data.items || [];
}

/* Token se Google Task ka title/notes banata hai - ek hi jagah, taaki staff
   panel aur test dono same text dekhein. tokenId note me marker ke roop me
   jaata hai, jisse dobara task na bane. */
export function buildTokenTask(token = {}) {
  const t = token || {};
  const num = Number(t.tokenNumber) > 0 ? `#${Number(t.tokenNumber)}` : '';
  const service = String(t.serviceName || '').trim();
  const name = String(t.name || '').trim();
  const head = [service, name].filter(Boolean).join(' — ');
  const title = ([head, num].filter(Boolean).join(' ') || `टोकन कार्य ${num}`.trim()).slice(0, 120);
  const lines = [];
  if (t.tokenNumber) lines.push(`टोकन: #${t.tokenNumber}`);
  if (t.date) lines.push(`तारीख: ${t.date}`);
  if (name) lines.push(`नाम: ${name}`);
  if (t.mobile) lines.push(`मोबाइल: ${t.mobile}`);
  if (service) lines.push(`सेवा: ${service}`);
  if (t.amount) lines.push(`राशि: ${t.amount}`);
  if (t.note) lines.push(`नोट: ${t.note}`);
  if (t.id) lines.push(`tokenId: ${t.id}`);
  return { title, notes: lines.join('\n').slice(0, 500) };
}

/* Usi token ka task pehle se bana hai ya nahi - notes ke tokenId marker se. */
export function findTokenTask(tasks = [], tokenId = '') {
  const id = String(tokenId || '').trim();
  if (!id) return null;
  const marker = `tokenId: ${id}`;
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (String(task?.notes || '').includes(marker)) return task;
  }
  return null;
}

export async function createTask(accessToken, task, taskListId = '@default') {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const listId = encodeURIComponent(String(taskListId || '@default'));
  const title = String(task?.title || '').trim().slice(0, 120);
  if (!title) throw new Error('Task title is required.');
  const payload = { title };
  const notes = String(task?.notes || '').trim().slice(0, 500);
  if (notes) payload.notes = notes;
  const dueDate = String(task?.due || '').trim();
  if (/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(dueDate)) {
    payload.due = `${dueDate}T00:00:00.000Z`;
  }
  const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks`, {
    method: 'POST',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) handleApiError(res, 'Could not create Google Task.');
  return res.json();
}

export async function updateTaskStatus(accessToken, taskListId = '@default', taskId, completed = true) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const listId = encodeURIComponent(String(taskListId || '@default'));
  const id = encodeURIComponent(String(taskId || ''));
  if (!id) throw new Error('Task ID is required.');
  const payload = completed
    ? { status: 'completed', completed: new Date().toISOString() }
    : { status: 'needsAction', completed: null };
  const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks/${id}`, {
    method: 'PATCH',
    headers: authHeaders(accessToken, { 'Content-Type': 'application/json' }),
    body: JSON.stringify(payload),
  });
  if (!res.ok) handleApiError(res, 'Could not update Google Task.');
  return res.json();
}

export async function deleteTask(accessToken, taskListId = '@default', taskId) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  const listId = encodeURIComponent(String(taskListId || '@default'));
  const id = encodeURIComponent(String(taskId || ''));
  if (!id) throw new Error('Task ID is required.');
  const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/${listId}/tasks/${id}`, {
    method: 'DELETE',
    headers: authHeaders(accessToken),
  });
  if (!res.ok && res.status !== 204) handleApiError(res, 'Could not delete Google Task.');
  return true;
}

/* ---------- Google Picker (No Developer Key) ---------- */

function loadPickerLibrary() {
  if (window.google && window.google.picker) return Promise.resolve();
  if (gapiLoadPromise) return gapiLoadPromise;

  gapiLoadPromise = new Promise((resolve, reject) => {
    const startPicker = () => {
      if (!window.gapi) {
        reject(new Error('Google API script did not initialize.'));
        return;
      }
      window.gapi.load('picker', {
        callback: () => resolve(),
        onerror: () => reject(new Error('Could not load Google Picker library.')),
      });
 * Token se Google Task — AUTO (owner order 31 Dec 2026, Q220).
 *
 * Token booking kabhi task par depend nahi karti: ye module kabhi throw nahi
 * karta, bas {status:'created'|'skipped', reason} wapas deta hai. Duplicate
 * task na bane isliye notes me `tokenId: <id>` marker jaata hai aur banane se
 * pehle list me wahi marker dhoonda jaata hai.
 */

export function buildTokenTask(token = {}) {
  const t = token || {};
  const num = Number(t.tokenNumber) > 0 ? `#${Number(t.tokenNumber)}` : '';
  const service = String(t.serviceName || '').trim();
  const name = String(t.name || '').trim();
  const head = [service, name].filter(Boolean).join(' — ');
  const title = ([head, num].filter(Boolean).join(' ') || `टोकन कार्य ${num}`.trim()).slice(0, 120);
  const lines = [];
  if (t.tokenNumber) lines.push(`टोकन: #${t.tokenNumber}`);
  if (t.date) lines.push(`तारीख: ${t.date}`);
  if (name) lines.push(`नाम: ${name}`);
  if (t.mobile) lines.push(`मोबाइल: ${t.mobile}`);
  if (service) lines.push(`सेवा: ${service}`);
  if (t.amount) lines.push(`राशि: ${t.amount}`);
  if (t.note) lines.push(`नोट: ${t.note}`);
  if (t.id) lines.push(`tokenId: ${t.id}`);
  return { title, notes: lines.join('\n').slice(0, 500) };
}

export function findTokenTask(tasks = [], tokenId = '') {
  const id = String(tokenId || '').trim();
  if (!id) return null;
  const marker = `tokenId: ${id}`;
  for (const task of Array.isArray(tasks) ? tasks : []) {
    if (String(task?.notes || '').includes(marker)) return task;
  }
  return null;
}

export function tokenTaskStateKey(tokenId) {
  return `prayagi:tokenTask:${String(tokenId || '')}`;
}

/* localStorage-backed per-token state (rules me naya field nahi jodna pada).
   Storage band ho ya kharab ho to bhi panel chalta rahe. */
export function makeTokenTaskStore(getStorage) {
  const storage = () => {
    try {
      return typeof getStorage === 'function' ? getStorage() : getStorage;
    } catch (e) {
      return null;
    }
  };
  return {
    get(tokenId) {
      try {
        const s = storage();
        const raw = s && s.getItem(tokenTaskStateKey(tokenId));
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return parsed && typeof parsed === 'object' ? parsed : null;
      } catch (e) {
        return null;
      }
    },
    set(tokenId, state) {
      try {
        const s = storage();
        if (!s || !tokenId) return;
        s.setItem(tokenTaskStateKey(tokenId), JSON.stringify({ ...state, at: Date.now() }));
      } catch (e) {
        /* quota/private mode - panel par koi asar nahi */
      }
    },
  };
}

/**
 * Token ka Google Task banao (ya pehle se bana ho to wahi lauta do).
 * Kuch bhi galat ho to {status:'skipped', reason} - caller ka flow kabhi nahi rukta.
 */
export async function createTokenTask({ token, accessToken, listId = '@default', api, store } = {}) {
  const save = (state) => {
    try {
      store?.set?.(token?.id, state);
    } catch (e) {
      /* store fail ho to bhi task ka result wapas jaata hai */
    }
    return state;
  };
  if (!token || !token.id) return { status: 'skipped', reason: 'no-token-id' };
  if (!accessToken) return save({ status: 'skipped', reason: 'permission' });
  try {
    const existing = await api.listTasks(accessToken, listId, { maxResults: 100, showCompleted: true });
    const hit = findTokenTask(existing, token.id);
    if (hit) return save({ status: 'created', taskId: hit.id || '', title: hit.title || '', existing: true });
    const { title, notes } = buildTokenTask(token);
    const created = await api.createTask(accessToken, { title, notes, due: token.date }, listId);
    return save({ status: 'created', taskId: (created && created.id) || '', title });
  } catch (err) {
    return save({ status: 'skipped', reason: String((err && err.message) || err || 'error') });
  }
}
