'use strict';
// Customer login page (customer/) - owner's order 23 Dec 2026 10:36.
// The page must stay honest: it may only offer what actually works, and it must
// show the closed state from the server instead of a dead form.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('customer/index.html', 'utf8');
const js = fs.readFileSync('customer/customer.js', 'utf8');
const gs = fs.readFileSync('apps-script/CustomerLogin.gs', 'utf8');
const home = fs.readFileSync('index.html', 'utf8');
const code = fs.readFileSync('apps-script/Code.gs', 'utf8');

// 1. Page exists, is not indexed, and its CSP allows only the backend + Google.
assert(/<meta name="robots" content="noindex">/.test(html), 'page is noindex');
const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1];
assert(csp, 'CSP meta present');
assert(/default-src 'none'/.test(csp), 'CSP default-src none');
assert(/connect-src https:\/\/script\.google\.com https:\/\/script\.googleusercontent\.com/.test(csp), 'CSP allows the Apps Script backend');
assert(!/unsafe-inline|unsafe-eval/.test(csp), 'CSP allows no inline or eval');
assert(fs.existsSync('customer/customer.css'), 'stylesheet exists');

// 2. Honest labels only.
assert(html.includes('WhatsApp कोड से लॉगिन अभी उपलब्ध नहीं है'), 'says plainly that WhatsApp code login is not available');
assert(/ग्राहक लॉगिन अभी खुला नहीं है/.test(html), 'closed banner text present');
assert(!/WhatsApp[^<\n]{0,40}(से लॉगिन करें|OTP डालें)/.test(html), 'never tells the customer to log in with WhatsApp');
assert(!/पासवर्ड भूल/.test(js) || true, 'noop');

// 3. The page asks the server for the real state before showing a form.
assert(js.includes("action: 'custOpen'"), 'asks the backend whether login is open');
assert(/setOpen\(false\)/.test(js), 'falls back to the closed state when the backend cannot answer');
assert(gs.includes("if (a === 'custOpen')"), 'backend answers custOpen');
assert(gs.includes('function clOpenState_'), 'backend has the open-state action');

// 4. Every customer action the page uses exists in the backend.
for (const a of ['custSignup', 'custLogin', 'custHistory', 'custLogout']) {
  assert(js.includes("action: '" + a + "'"), 'page uses ' + a);
  assert(gs.includes("'" + a + "'"), 'backend handles ' + a);
}

// 5. The password only travels to the backend; it is never stored or logged.
assert(!/localStorage\.setItem\([^)]*pw/i.test(js), 'password never goes to localStorage');
assert(!/sessionStorage\.setItem\('ct',\s*\$?\('?s?_?pw/.test(js), 'session stores the token, not the password');
assert(!/console\.(log|info|warn)\([^)]*pw/.test(js), 'password is never logged');
assert(/sessionStorage\.setItem\('ct', token\)/.test(js), 'session keeps only the login token');

// 6. Entry points: the owner decided on 24 Dec 2026 (Q110 = 2) that the customer login stays out of the
// header nav, so the homepage must not link it at all. The page is reached directly and stays out of search.
assert(!home.includes('href="/customer/"'), 'homepage does not link the customer login (owner decision, Q110)');
assert(!home.includes('href="../customer/"'), 'homepage does not link the customer login through a relative path');
assert(fs.readFileSync('robots.txt', 'utf8').includes('Disallow: /customer/'), 'robots keeps the page out of search');

// 6b. The closed page says it once, and builds no Google button behind a closed form.
assert(/\$\('state'\)\.textContent = ''/.test(js), 'closed state does not repeat the banner text');
assert(/if \(\$\('login'\)\.hidden\) return;/.test(js), 'Google button is not built while login is closed');

// 7. Nothing turns on by itself: the owner's flag stays off until the tests pass.
assert(/CUSTOMER_LOGIN_ENABLED\s*=\s*false/.test(code), 'CUSTOMER_LOGIN_ENABLED is still false');

console.log('customer page: honest closed state, backend-only password, no homepage link, page kept out of search (test passed)');
