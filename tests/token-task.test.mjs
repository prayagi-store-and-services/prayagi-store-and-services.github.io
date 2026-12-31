import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { buildTokenTask, findTokenTask } from '../firebase/workspace.js';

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

test('buildTokenTask: title me seva, naam aur token number aata hai', () => {
  const { title } = buildTokenTask(token);
  assert.equal(title, 'PAN कार्ड — Ramesh Kumar #3');
});

test('buildTokenTask: notes me mobile, seva, tarikh aur tokenId marker hai', () => {
  const { notes } = buildTokenTask(token);
  assert.match(notes, /टोकन: #3/);
  assert.match(notes, /तारीख: 2026-12-31/);
  assert.match(notes, /मोबाइल: 9235939809/);
  assert.match(notes, /सेवा: PAN कार्ड/);
  assert.match(notes, /राशि: ₹150/);
  assert.ok(notes.includes(`tokenId: ${token.id}`), 'tokenId marker missing');
});

test('buildTokenTask: khaali token par bhi crash nahi, title khaali nahi', () => {
  const { title, notes } = buildTokenTask({});
  assert.equal(typeof title, 'string');
  assert.ok(title.length > 0);
  assert.equal(notes, '');
  assert.equal(buildTokenTask().title.length > 0, true);
});

test('buildTokenTask: 120 se lamba title cut ho jata hai (Google Tasks limit)', () => {
  const { title } = buildTokenTask({ ...token, name: 'अ'.repeat(200) });
  assert.ok(title.length <= 120, `title ${title.length} chars`);
});

test('findTokenTask: sirf usi token ka task milta hai', () => {
  const { notes } = buildTokenTask(token);
  const tasks = [
    { id: 't1', title: 'kuch aur', notes: 'koi marker nahi' },
    { id: 't2', title: 'PAN', notes },
  ];
  assert.equal(findTokenTask(tasks, token.id)?.id, 't2');
  assert.equal(findTokenTask(tasks, 'tok-does-not-exist'), null);
  assert.equal(findTokenTask([], token.id), null);
  assert.equal(findTokenTask(tasks, ''), null);
});

test('staff panel: token card se task banne ka raasta juda hua hai', () => {
  const src = fs.readFileSync('staff/staff.js', 'utf8');
  assert.ok(src.includes('async function makeTokenTask'), 'makeTokenTask missing');
  assert.ok(src.includes("el('button', tr('taskBtn')"), 'token card par task button missing');
  assert.ok(src.includes('buildTokenTask(t)'), 'buildTokenTask use nahi hota');
  assert.ok(src.includes('findTokenTask(existing, t.id)'), 'duplicate check missing');
  assert.ok(src.includes('await createTask(tok, { title, notes, due: t.date }, listId)'), 'createTask call missing');
  assert.ok(src.includes("taskBtn: 'Task बनाएँ'") && src.includes("taskBtn: 'Make task'"), 'hi/en copy missing');
});
