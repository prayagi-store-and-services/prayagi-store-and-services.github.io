'use strict';
// CM KAMAL: token-portal service is ₹0 in the Apps Script tables and drops out of the
// token list by itself after 22 Dec 2026 (23 Dec 00:00 IST). Since 26 Dec 2026 the
// counter charges a ₹50 centre fee, which the public homepage and the scheme page state.
// The decision must come from the server clock, so this test drives the extracted
// helper with a fake Date instead of the machine clock.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const zz = fs.readFileSync('apps-script/token/ZzForm.gs', 'utf8');
const staff = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
const home = fs.readFileSync('index.html', 'utf8');

// 1. amount is zero in both service tables and on the homepage rate list
assert(/id: 'kamal', name: 'CM कमल योजना', amount: '₹0/.test(zz), 'customer app kamal is free');
assert(/id: 'kamal', name: 'CM कमल योजना', amount: '₹0/.test(staff), 'staff backend kamal is free');
assert(home.includes('<span>CM कमल योजना</span><b>₹50</b>'), 'homepage rate row shows the Rs 50 centre fee');
assert(home.includes('26 दिसंबर 2026 से CM कमल योजना के आवेदन पर ₹50 केंद्र शुल्क'), 'homepage notice states the fee from 26 Dec 2026');

// 2. the expiry helper exists in both files with the same cut-off
assert(zz.includes("var ZZ_KAMAL_UNTIL_MS = Date.parse('2026-12-23T00:00:00+05:30');"), 'customer app cut-off');
assert(staff.includes("var TOKEN_KAMAL_UNTIL_MS = Date.parse('2026-12-23T00:00:00+05:30');"), 'staff cut-off');

function runHelper(src, name, constName, iso) {
  const fnSrc = src.match(new RegExp('var ' + constName + " = Date\\.parse\\('([^']+)'\\);\\nfunction " + name + '\\(\\) \\{[^}]+\\}'))[0];
  const fixed = Date.parse(iso);
  class FakeDate extends Date {
    constructor() { super(fixed); }
    getTime() { return fixed; }
  }
  const ctx = { Date: FakeDate };
  vm.createContext(ctx);
  vm.runInContext(fnSrc, ctx);
  return ctx[name]();
}

// 3. open through 22 Dec 2026 23:59 IST, closed from 23 Dec 2026 00:00 IST
const cases = [
  ['2026-12-22T23:59:00+05:30', true],
  ['2026-12-23T00:00:00+05:30', false],
  ['2026-12-23T00:00:01+05:30', false],
  ['2027-01-15T10:00:00+05:30', false]
];
for (const [iso, want] of cases) {
  assert.equal(runHelper(zz, 'zzKamalOpen_', 'ZZ_KAMAL_UNTIL_MS', iso), want, 'customer app at ' + iso);
  assert.equal(runHelper(staff, 'tokenKamalOpen_', 'TOKEN_KAMAL_UNTIL_MS', iso), want, 'staff panel at ' + iso);
}

// 4. the service list drops kamal once closed, and a direct pick is refused
assert(/if \(s\.id === 'kamal' && !zzKamalOpen_\(\)\) continue;/.test(zz), 'getServices skips kamal after the cut-off');
assert(/if \(want === 'kamal' && !zzKamalOpen_\(\)\) return null;/.test(zz), 'zzService_ refuses kamal after the cut-off');
assert(/if \(TOKEN_SERVICES\[i\]\.id === 'kamal' && !tokenKamalOpen_\(\)\) continue;/.test(staff), 'staff list skips kamal after the cut-off');
assert(/ZZ_SERVICES=ZZ_SERVICES\.filter\(function\(s\)\{return !\(s\.kamal&&Date\.now\(\)>=ZZ_KAMAL_UNTIL\);\}\);/.test(zz), 'offline fallback filters kamal too');

console.log('kamal free + auto-expiry tests passed');
