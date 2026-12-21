'use strict';
// Public token board: the server must send masked name and mobile only.
// The functions are pure, so they are loaded into a VM and called directly.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const src = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
function pick(name) {
  const i = src.indexOf('function ' + name + '(');
  assert(i >= 0, name + ' missing');
  let depth = 0, j = src.indexOf('{', i);
  for (let k = j; k < src.length; k++) {
    if (src[k] === '{') depth++;
    else if (src[k] === '}') { depth--; if (depth === 0) return src.slice(i, k + 1); }
  }
  throw new Error('unbalanced ' + name);
}
const ctx = { module: { exports: {} } };
vm.createContext(ctx);
vm.runInContext(pick('tokMaskName_') + '\n' + pick('tokMaskMobile_') + '\nthis.maskName = tokMaskName_; this.maskMobile = tokMaskMobile_;', ctx);

const nameCases = [
  ['Ramesh Kumar', 'R\u2022\u2022\u2022'],
  ['Gudiya', 'G\u2022\u2022\u2022'],
  ['A', 'A\u2022\u2022\u2022'],
  ['', ''],
  ['  Sneha Nishad ', 'S\u2022\u2022\u2022'],
  ['rahul kumar', 'R\u2022\u2022\u2022'],
  ['\u0917\u0941\u0921\u093c\u093f\u092f\u093e', '\u0917\u2022\u2022\u2022']
];
for (const [input, want] of nameCases) {
  const got = ctx.maskName(input);
  assert.equal(got, want, 'name masking for ' + JSON.stringify(input));
  assert(!/\s/.test(got) || got === '', 'no second word survives: ' + got);
}

const mobileCases = [
  ['9876543209', '98\u2022\u2022\u2022\u2022\u2022\u202209'],
  ['+91 98765 43209', '98\u2022\u2022\u2022\u2022\u2022\u202209'],
  ['12345', ''],
  ['', '']
];
for (const [input, want] of mobileCases) {
  const got = ctx.maskMobile(input);
  assert.equal(got, want, 'mobile masking for ' + input);
  assert(got.replace(/[^0-9]/g, '').length <= 4, 'at most four digits survive: ' + got);
}

// The board payload must be built from the masked helpers and carry nothing else.
const board = src.slice(src.indexOf('function tokBoard_('), src.indexOf('// Wrap the existing doPost'));
for (const field of ['n:', 'name: tokMaskName_(e.name)', 'mobile: tokMaskMobile_(e.mobile)', 'service: e.service', 'status: e.status']) {
  assert(board.includes(field), 'board payload has ' + field);
}
for (const leak of ['e.name,', 'e.mobile,', 'time_ist', 'by:', 'amount:', 'payment:']) {
  assert(!board.includes(leak), 'board payload must not send ' + leak);
}
// The browser no longer masks: it would mangle the server value.
const page = fs.readFileSync('board.js', 'utf8');
assert(!/function maskName/.test(page), 'board.js does not mask locally any more');
assert(page.includes('safeName(t.name)') && page.includes('safeMobile(t.mobile)'), 'board.js displays the server values, guarded against unmasked data');

console.log('public board masking tests passed');
