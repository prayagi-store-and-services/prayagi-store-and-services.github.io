import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {
  buildTokenTask,
  createTokenTask,
  findTokenTask,
  makeTokenTaskStore,
  tokenTaskStateKey,
} from '../firebase/token-task.js';

const token = {
  id: 'tok-2026-12-31-3',
  tokenNumber: 3,
  name: 'Ramesh Kumar',
  mobile: '9235939809',
  serviceName: 'PAN कार्ड',
  amount: '₹150',
  date: '2026-12-31',
  note: 'documents laaye',
};

function fakeStore() {
  const map = new Map();
  return {
    get: (id) => map.get(id) || null,
    set: (id, state) => map.set(id, state),
    map,
  };
}

function fakeApi({ tasks = [], createResult = { id: 't_new' }, createError = null } = {}) {
  const calls = { list: 0, create: [] };
  return {
    calls,
    listTasks: async () => {
      calls.list += 1;
      return tasks;
    },
    createTask: async (tok, task, listId) => {
      calls.create.push({ tok, task, listId });
      if (createError) throw createError;
      return createResult;
    },
  };
}

test('buildTokenTask: title "SERVICE — NAAM (#token)" aur notes me mobile/seva/token/date', () => {
  const { title, notes } = buildTokenTask(token);
  assert.equal(title, 'PAN कार्ड — Ramesh Kumar #3');
  assert.match(notes, /टोकन: #3/);
  assert.match(notes, /तारीख: 2026-12-31/);
  assert.match(notes, /मोबाइल: 9235939809/);
  assert.match(notes, /सेवा: PAN कार्ड/);
  assert.ok(notes.includes(`tokenId: ${token.id}`), 'tokenId marker missing');
});

test('buildTokenTask: khaali token par bhi title khaali nahi, notes khaali', () => {
  const { title, notes } = buildTokenTask({});
  assert.ok(title.length > 0);
  assert.equal(notes, '');
});

test('buildTokenTask: title 120 char par cut (Google Tasks limit)', () => {
  assert.ok(buildTokenTask({ ...token, name: 'अ'.repeat(200) }).title.length <= 120);
});

test('findTokenTask: sirf usi token ka task (marker se)', () => {
  const { notes } = buildTokenTask(token);
  const tasks = [{ id: 't1', notes: 'kuch aur' }, { id: 't2', notes }];
  assert.equal(findTokenTask(tasks, token.id)?.id, 't2');
  assert.equal(findTokenTask(tasks, 'tok-other'), null);
  assert.equal(findTokenTask([], token.id), null);
  assert.equal(findTokenTask(tasks, ''), null);
});

test('createTokenTask: permission na ho to skipped=permission, koi API call nahi, throw nahi', async () => {
  const api = fakeApi();
  const store = fakeStore();
  const state = await createTokenTask({ token, accessToken: '', api, store });
  assert.deepEqual({ status: state.status, reason: state.reason }, { status: 'skipped', reason: 'permission' });
  assert.equal(api.calls.list + api.calls.create.length, 0);
  assert.equal(store.get(token.id)?.status, 'skipped');
});

test('createTokenTask: token book hone par task banta hai (title/notes/due/list)', async () => {
  const api = fakeApi({ createResult: { id: 't_new' } });
  const store = fakeStore();
  const state = await createTokenTask({ token, accessToken: 'ya29.x', listId: 'list_1', api, store });
  assert.equal(state.status, 'created');
  assert.equal(state.taskId, 't_new');
  assert.equal(api.calls.create.length, 1);
  const sent = api.calls.create[0];
  assert.equal(sent.task.title, 'PAN कार्ड — Ramesh Kumar #3');
  assert.equal(sent.task.due, '2026-12-31');
  assert.ok(sent.task.notes.includes(`tokenId: ${token.id}`));
  assert.equal(sent.listId, 'list_1');
  assert.equal(store.get(token.id)?.status, 'created');
});

test('createTokenTask: dobara task nahi banta (marker mil gaya to create skip)', async () => {
  const { notes } = buildTokenTask(token);
  const api = fakeApi({ tasks: [{ id: 't_old', title: 'purana', notes }] });
  const store = fakeStore();
  const state = await createTokenTask({ token, accessToken: 'ya29.x', api, store });
  assert.equal(state.status, 'created');
  assert.equal(state.existing, true);
  assert.equal(state.taskId, 't_old');
  assert.equal(api.calls.create.length, 0, 'duplicate createTask call hua');
});

test('createTokenTask: task fail ho to skipped, token flow nahi rukta (throw nahi)', async () => {
  const api = fakeApi({ createError: new Error('Google Tasks 500') });
  const store = fakeStore();
  const state = await createTokenTask({ token, accessToken: 'ya29.x', api, store });
  assert.equal(state.status, 'skipped');
  assert.match(state.reason, /500/);
  assert.equal(store.get(token.id)?.status, 'skipped');
});

test('createTokenTask: token id na ho to skipped, API call nahi', async () => {
  const api = fakeApi();
  const state = await createTokenTask({ token: { name: 'x' }, accessToken: 'ya29.x', api });
  assert.equal(state.status, 'skipped');
  assert.equal(api.calls.list, 0);
});

test('makeTokenTaskStore: set/get roundtrip, kharab JSON aur storage fail par bhi chalta hai', () => {
  const map = new Map();
  const storage = { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, v) };
  const store = makeTokenTaskStore(storage);
  store.set('tok1', { status: 'created', taskId: 't1' });
  assert.equal(store.get('tok1')?.taskId, 't1');
  assert.ok(map.has(tokenTaskStateKey('tok1')));
  map.set(tokenTaskStateKey('tok2'), '{not json');
  assert.equal(store.get('tok2'), null);
  const broken = makeTokenTaskStore(() => { throw new Error('private mode'); });
  assert.equal(broken.get('tok1'), null);
  assert.doesNotThrow(() => broken.set('tok1', { status: 'created' }));
});

test('staff panel: token banne par task khud bane, awaited na ho (booking na ruke)', () => {
  const src = fs.readFileSync('staff/staff.js', 'utf8');
  assert.ok(src.includes('async function autoTokenTask'), 'autoTokenTask missing');
  assert.ok(src.includes('autoTokenTask(res.token);'), 'token banne par auto call missing');
  assert.ok(!src.includes('await autoTokenTask('), 'auto call awaited hai - booking ruk sakti hai');
  assert.ok(src.includes("taskBadge: 'Task ✓'"), 'badge copy missing');
  assert.ok(src.includes("taskSkipPerm: 'task नहीं बना"), 'skip line missing');
  assert.ok(src.includes("tr('taskRetry')"), 'retry button missing');
});
