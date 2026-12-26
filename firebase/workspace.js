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
    };

    if (window.gapi) {
      startPicker();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://apis.google.com/js/api.js';
    script.async = true;
    script.defer = true;
    script.onload = startPicker;
    script.onerror = () => reject(new Error('Failed to load Google Picker script.'));
    document.head.appendChild(script);
  });

  return gapiLoadPromise;
}

export async function openDrivePicker(accessToken, onPicked, options = {}) {
  if (!accessToken) throw Object.assign(new Error('No Google access token.'), { status: 401 });
  await loadPickerLibrary();

  const pickerOrigin =
    window.location.ancestorOrigins && window.location.ancestorOrigins.length > 0
      ? window.location.ancestorOrigins[window.location.ancestorOrigins.length - 1]
      : window.location.origin;

  const docsView = new window.google.picker.DocsView(window.google.picker.ViewId.DOCS);
  if (options.mimeTypes) {
    docsView.setMimeTypes(options.mimeTypes);
  }
  docsView.setIncludeFolders(true);

  const builder = new window.google.picker.PickerBuilder()
    .addView(docsView)
    .addView(new window.google.picker.DocsUploadView())
    .setOAuthToken(accessToken)
    .setOrigin(pickerOrigin)
    .setCallback((data) => {
      if (data.action === window.google.picker.Action.PICKED && Array.isArray(data.docs) && data.docs.length) {
        onPicked(data.docs[0], data.docs);
      }
    });

  if (options.multiSelect) {
    builder.enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED);
  }
  const picker = builder.build();
  picker.setVisible(true);
  return picker;
}
