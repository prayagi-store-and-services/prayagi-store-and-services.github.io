'use strict';
// Test (a): a production board response must never carry a full name or a full
// mobile number, and the page must refuse to display one if it ever arrives.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const src = fs.readFileSync('apps-script/Tokens.gs', 'utf8');

function pick(name) {
  const i = src.indexOf('function ' + name + '(');
  assert(i >= 0, name + ' missing');
  let depth = 0;
  for (let k = src.indexOf('{', i); k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}

// Run the real tokBoard_ against a stubbed sheet state.
const entries = [
  { token: 1, name: 'Deepak Kushwaha', mobile: '9876543209', service: 'PAN — नया', status: 'waiting' },
  { token: 2, name: 'Gudiya', mobile: '+919812345678', service: 'Voter ID सेवा', status: 'progress' },
  { token: 3, name: 'Ramesh Kumar Verma', mobile: '09876543210', service: 'CM कमल योजना', status: 'done' }
];
const ctx = {
  Date, JSON, String, Array, Number, Math, RegExp,
  tokState_: () => ({ entries: entries.map((e) => ({ ...e })) }),
  tokDayStr_: () => '2026-12-21',
  Utilities: { formatDate: () => '06:00 PM' }
};
vm.createContext(ctx);
vm.runInContext(
  [pick('tokMaskName_'), pick('tokMaskMobile_'), pick('tokBoard_'), 'this.board = tokBoard_;'].join('\n'),
  ctx
);
const payload = ctx.board();
const json = JSON.stringify(payload);

// No full mobile number anywhere in the payload.
assert(!/[0-9]{10}/.test(json.replace(/[^0-9]/g, ' ')), 'no 10-digit run: ' + json);
for (const e of entries) {
  const digits = e.mobile.replace(/[^0-9]/g, '').slice(-10);
  assert(!json.includes(digits), 'full mobile leaked: ' + digits);
  assert(!json.includes(e.name), 'full name leaked: ' + e.name);
}
// Each row keeps only the masked shape.
for (const row of payload.tokens) {
  assert.equal(row.name, row.name.charAt(0) + '\u2022\u2022\u2022', 'name is first letter + mask: ' + row.name);
  assert(!/\s/.test(row.name), 'no surname survives: ' + row.name);
  assert.equal((row.mobile.match(/[0-9]/g) || []).length, 4, 'mobile keeps four digits: ' + row.mobile);
  assert(row.service && row.status && row.n, 'row keeps token, service and status');
}
// The payload carries no field the board does not need.
for (const row of payload.tokens) {
  assert.deepEqual(Object.keys(row).sort(), ['mobile', 'n', 'name', 'service', 'status'], 'only board fields');
}

// The page must never print an unmasked value, even if the server regresses.
const page = fs.readFileSync('board.js', 'utf8');
assert(page.includes('function safeName(') && page.includes('function safeMobile('), 'page guards both fields');
assert(page.includes('safeName(t.name)') && page.includes('safeMobile(t.mobile)'), 'page uses the guards');
const pageCtx = { window: {} };
vm.createContext(pageCtx);
const guards = page.slice(page.indexOf('function shown('), page.indexOf('function render('));
vm.runInContext(guards + '\nthis.sn = safeName; this.sm = safeMobile;', pageCtx);
assert.equal(pageCtx.sn('D\u2022\u2022\u2022'), 'D\u2022\u2022\u2022', 'masked name is shown');
assert.equal(pageCtx.sn('Deepak Kushwaha'), '\u2014', 'full name is hidden');
assert.equal(pageCtx.sm('98\u2022\u2022\u2022\u2022\u2022\u202209'), '98\u2022\u2022\u2022\u2022\u2022\u202209', 'masked mobile is shown');
assert.equal(pageCtx.sm('9876543209'), '\u2014', 'full mobile is hidden');

console.log('production payload carries no full name or mobile (test a) passed');
