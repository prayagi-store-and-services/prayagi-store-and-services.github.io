'use strict';
// Customer account page (/customer/) — Firebase edition (migration of 25 Dec 2026).
// The page is a Google sign-in account area: tokens, appointments and Drive documents.
// NOT covered here: a real signed-in session and the data it shows.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('customer/index.html', 'utf8');
const js = fs.readFileSync('customer/customer.js', 'utf8');

// 1. The page is the account page, and it stays out of search results.
assert(/मेरा खाता|My Account/.test(html), 'account page title present');
assert(/name="robots" content="noindex"/.test(html), 'account page stays out of search results');

// 2. Strict CSP: Firebase hosts only, no inline scripts.
const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1];
assert(csp, 'CSP meta present');
assert(/default-src 'none'/.test(csp), 'CSP default-src none');
assert(/connect-src[^;]*https:\/\/firestore\.googleapis\.com/.test(csp), 'CSP allows Firestore');
assert(/connect-src[^;]*https:\/\/identitytoolkit\.googleapis\.com/.test(csp), 'CSP allows Firebase Auth');
assert(!/script-src[^;]*'unsafe-inline'/.test(csp) && !/unsafe-eval/.test(csp), 'CSP allows no inline scripts or eval');

// 3. Sign-in is Google, and the page says so plainly.
assert(html.includes('id="gsi-slot"'), 'Google sign-in slot present');
assert(/Google से साइन इन|Sign in with Google/.test(html), 'page asks for Google sign-in');
assert(/googleSignIn/.test(js), 'the page signs in with Google');
assert(!/WhatsApp[^<\n]{0,40}(से लॉगिन करें|OTP डालें)/.test(html), 'never tells the customer to log in with WhatsApp');

// 4. The account shows the three things it promises.
for (const id of ['token-list', 'booking-form', 'user-email', 'sign-out']) {
  assert(html.includes('id="' + id + '"'), 'account element missing: ' + id);
}
assert(/tokens/.test(js) && /bookings/.test(js), 'the account reads tokens and bookings');
assert(/Drive|drive/.test(html), 'the account mentions the Drive documents');

// 5. No key or secret in the page or its script.
assert(!/AIza[0-9A-Za-z_-]{20,}/.test(html + js), 'no API key in the customer page');
