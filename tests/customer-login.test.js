'use strict';
// Customer login backend (apps-script/CustomerLogin.gs) - owner's order 23 Dec 2026 10:36.
// Static checks only: the file runs inside Apps Script, so the test reads it and
// asserts the rules that must not quietly change.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const src = fs.readFileSync('apps-script/CustomerLogin.gs', 'utf8');

// 1. It is valid JavaScript (same trick the repo uses for the other .gs files).
new Function(src);

// 2. Everything is behind the owner's flag: while CUSTOMER_LOGIN_ENABLED is false
//    no customer action may run.
assert(/function clOpen_\(\)\s*\{\s*return typeof CUSTOMER_LOGIN_ENABLED !== 'undefined' && CUSTOMER_LOGIN_ENABLED === true;/.test(src),
  'clOpen_ reads CUSTOMER_LOGIN_ENABLED');
for (const fn of ['clSignup_', 'clLogin_', 'clHistory_']) {
  const body = src.slice(src.indexOf('function ' + fn), src.indexOf('function ' + fn) + 400);
  assert(body.includes('clOpen_()'), fn + ' refuses while customer login is closed');
}

// 3. Passwords are never stored or returned in plain text.
assert(!/appendRow\(\[[^\]]*password/i.test(src), 'signup never writes the raw password');
assert(/clHash_\(salt, pw\)/.test(src), 'signup stores a salted hash');
assert(/if \(clHash_\(salt, String\(b\.password/.test(src), 'login compares the hash, not the password');
assert(!/return \{ ok: true[^}]*password/.test(src), 'no response echoes a password');

// 4. First login creates the account by itself (auto sign-up), and Google needs a
//    mobile only when the record does not exist yet.
assert(/sh\.appendRow\(\[mobile, clean_\(b\.name, 60\), 'active'/.test(src), 'email signup creates the customer row');
assert(/needMobile: true/.test(src), 'google first login asks for the mobile instead of failing');

// 5. History is the customer's own rows only, read from the Tokens sheet.
assert(/sheet_\('Tokens'\)/.test(src), 'history reads the Tokens sheet');
assert(/String\(rows\[i\]\[2\]\) !== String\(s\.mobile\)/.test(src), 'history filters by the session mobile');
assert(/clCheck_\(b\.token\)/.test(src), 'history needs a live customer session');

// 6. The account locks for 24 hours after three wrong passwords (owner rule).
assert(/fails >= PW_FAILS/.test(src), 'three wrong passwords lock the account');
assert(/LOCK_MS/.test(src), 'lock uses the shared 24-hour lock');

// 7. WhatsApp OTP is not promised: no response ever offers it, and the header says it is not built.
assert(!/whatsapp\s*:/i.test(src), 'no response field offers WhatsApp OTP');
assert(/WhatsApp OTP is NOT built yet/.test(src), 'header states WhatsApp OTP is not built');

// 8. It wraps doPost in the same order as the other add-ons: capture first, override second.
const cap = src.indexOf('var clPrevDoPost_');
const over = src.indexOf('doPost = function');
assert(cap > 0 && over > cap, 'previous doPost captured before the override');
assert(src.includes('if (clPrevDoPost_) return clPrevDoPost_(e);'), 'falls through to the previous doPost');

console.log('customer login backend: flag-guarded, hashed passwords, auto sign-up, own history (test passed)');
