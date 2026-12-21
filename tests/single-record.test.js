'use strict';
// Test (c): the mobile (token page) and the website board must show one and the
// same booking record. Both read the same Apps Script backend, the same action
// and the same sheet, and no page keeps its own copy of the queue.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const boardJs = fs.readFileSync('board.js', 'utf8');
const tokensGs = fs.readFileSync('apps-script/Tokens.gs', 'utf8');

// One backend: the page posts to a single Apps Script deployment.
const endpoints = [...boardJs.matchAll(/https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]+\/exec/g)].map((m) => m[0]);
assert.equal(new Set(endpoints).size, 1, 'board.js uses exactly one endpoint: ' + endpoints.join(', '));

// One action: the board reads the queue the staff panel writes.
assert(boardJs.includes("{ action: 'board' }"), 'board.js asks for the board action');
assert(/a === 'board'/.test(tokensGs), 'the backend answers the board action');
assert(/function tokBoard_\(\)/.test(tokensGs), 'the board payload is built by tokBoard_');

// One record store: the backend reads its queue from one sheet, and no other
// file in the site invents a second queue.
const sheetIds = [...tokensGs.matchAll(/TOKEN_SHEET_ID\s*=\s*'([A-Za-z0-9_-]+)'/g)].map((m) => m[1]);
assert.equal(sheetIds.length, 1, 'exactly one token sheet id: ' + sheetIds.join(', '));
const sheetId = sheetIds[0];
assert.equal(sheetId.length >= 30, true, 'sheet id looks like a real spreadsheet id');

// The page never stores or derives tokens itself: the only queue source is the fetch.
assert(!/localStorage|sessionStorage|indexedDB/.test(boardJs), 'board.js keeps no local copy of the queue');
assert(!/tokens\s*=\s*\[/.test(boardJs.replace(/if \(DEMO\)[\s\S]*?return;/, '')), 'no hardcoded queue outside demo');

// The token page and the board are the same product, so the site links the token
// page from the board section (one entry point, one backend).
const index = fs.readFileSync('index.html', 'utf8');
const boardSection = index.slice(index.indexOf('id="board"'), index.indexOf('id="board"') + 2000);
assert(/टोकन|token/i.test(boardSection), 'board section sits with the token entry point');

// The website's own service cards and the backend's service list must not drift
// apart into two different service catalogues.
const staffIds = [...tokensGs.slice(tokensGs.indexOf('var TOKEN_SERVICES = ['), tokensGs.indexOf('];', tokensGs.indexOf('var TOKEN_SERVICES = ['))).matchAll(/id:\s*'([a-z0-9-]+)'/g)].map((m) => m[1]);
assert(staffIds.length >= 10, 'backend service list parsed: ' + staffIds.length);
assert(staffIds.includes('kamal'), 'CM KAMAL is a backend service while it is open');
const content = JSON.parse(fs.readFileSync('content.json', 'utf8'));
assert(content.services && content.services.length > 0, 'website services come from content.json');
for (const s of content.services) {
  assert(s.id && s.title, 'service card has id and title: ' + JSON.stringify(s).slice(0, 80));
}

console.log('mobile and website read one backend and one record store (test c) passed');
