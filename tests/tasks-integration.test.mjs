import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  listTaskLists,
  listTasks,
  createTask,
  updateTaskStatus,
  deleteTask,
} from '../firebase/workspace.js';

test('WORKSPACE_SCOPES preserves existing Drive & Calendar scopes and adds both Google Tasks scopes', () => {
  const coreSrc = fs.readFileSync('firebase/core.js', 'utf8');
  for (const scope of [
    'https://www.googleapis.com/auth/drive.file',
    'https://www.googleapis.com/auth/drive.metadata.readonly',
    'https://www.googleapis.com/auth/drive',
    'https://www.googleapis.com/auth/calendar.events',
    'https://www.googleapis.com/auth/calendar.readonly',
    'https://www.googleapis.com/auth/calendar',
    'https://www.googleapis.com/auth/tasks',
    'https://www.googleapis.com/auth/tasks.readonly',
  ]) {
    assert.ok(coreSrc.includes(scope), `Missing scope in WORKSPACE_SCOPES: ${scope}`);
  }
});

test('Google Tasks helpers call tasks.googleapis.com with Bearer token and handle CRUD safely', async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url, method: init.method || 'GET', headers: init.headers || {}, body: init.body });
    if (String(url).endsWith('/users/@me/lists?maxResults=50')) {
      return new Response(JSON.stringify({ items: [{ id: 'list_1', title: 'Shop Checklist' }] }), { status: 200 });
    }
    if (String(url).includes('/lists/list_1/tasks?')) {
      return new Response(JSON.stringify({ items: [{ id: 't_1', title: 'Verify PAN docs', status: 'needsAction' }] }), { status: 200 });
    }
    if (init.method === 'POST') {
      return new Response(JSON.stringify({ id: 't_2', ...JSON.parse(init.body) }), { status: 200 });
    }
    if (init.method === 'PATCH') {
      return new Response(JSON.stringify({ id: 't_1', ...JSON.parse(init.body) }), { status: 200 });
    }
    if (init.method === 'DELETE') {
      return new Response(null, { status: 204 });
    }
    return new Response('{}', { status: 404 });
  };

  try {
    const lists = await listTaskLists('tok_abc');
    assert.equal(lists.length, 1);
    assert.equal(lists[0].title, 'Shop Checklist');

    const tasks = await listTasks('tok_abc', 'list_1');
    assert.equal(tasks.length, 1);
    assert.equal(tasks[0].title, 'Verify PAN docs');

    const created = await createTask('tok_abc', { title: 'Passport check', due: '2026-12-28', notes: 'Bring Aadhaar' }, 'list_1');
    assert.equal(created.id, 't_2');
    assert.equal(created.due, '2026-12-28T00:00:00.000Z');

    const patched = await updateTaskStatus('tok_abc', 'list_1', 't_1', true);
    assert.equal(patched.status, 'completed');

    const removed = await deleteTask('tok_abc', 'list_1', 't_1');
    assert.equal(removed, true);

    assert.equal(calls.length, 5);
    for (const c of calls) {
      assert.match(c.url, /^https:\/\/tasks\.googleapis\.com\/tasks\/v1\//);
      assert.equal(c.headers.Authorization, 'Bearer tok_abc');
    }

    // Missing access token fails with 401 before network call
    await assert.rejects(() => listTasks(''), (err) => err.status === 401);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Staff and customer Tasks UI enforce explicit confirmation dialogs before mutating or deleting tasks', () => {
  for (const file of ['staff/staff.js', 'customer/customer.js']) {
    const src = fs.readFileSync(file, 'utf8');
    assert.match(src, /confirmAction\([\s\S]*taskToggleConfirm/);
    assert.match(src, /confirmAction\([\s\S]*taskDeleteConfirm/);
    assert.match(src, /updateTaskStatus\(/);
    assert.match(src, /deleteTask\(/);
  }
  for (const htmlFile of ['staff/index.html', 'customer/index.html']) {
    const html = fs.readFileSync(htmlFile, 'utf8');
    assert.ok(html.includes('data-tab="tasks"'), `${htmlFile} missing tasks tab`);
    assert.ok(html.includes('data-panel="tasks"'), `${htmlFile} missing tasks panel`);
    assert.ok(html.includes('id="tasks-list"'), `${htmlFile} missing tasks list`);
    assert.ok(/connect-src[^;]*https:\/\/\*\.googleapis\.com/.test(html), `${htmlFile} CSP allows googleapis.com`);
  }
});
