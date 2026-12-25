'use strict';
// Prayagi app shell (/app/) — Firebase edition (migration of 25 Dec 2026).
// The shell now runs on Firebase Auth + Firestore (app/app-firebase.js); the legacy
// Apps Script shell (app/app.js) is still in the tree but is NOT loaded.
// What is NOT covered here: a real signed-in session, token issue and the live queue —
// those need a signed-in Google account and are not exercised by this test.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('app/index.html', 'utf8');
const shell = fs.readFileSync('app/app-firebase.js', 'utf8');
const core = fs.readFileSync('firebase/core.js', 'utf8');
const manifest = JSON.parse(fs.readFileSync('app/manifest.webmanifest', 'utf8'));

// --- installable shell ---
assert.equal(manifest.start_url, '/app/', 'start_url stays inside /app/');
assert.equal(manifest.scope, '/app/', 'scope stays inside /app/');
assert.equal(manifest.display, 'standalone', 'installs as a standalone app');
assert(manifest.icons.some(i => i.sizes === '192x192'), '192 icon declared');
assert(manifest.icons.some(i => i.sizes === '512x512'), '512 icon declared');
assert(manifest.icons.some(i => i.purpose === 'maskable'), 'maskable icon declared');
for (const i of manifest.icons) assert(fs.existsSync('app/' + i.src), 'icon file exists: ' + i.src);
assert(html.includes('<link rel="manifest" href="manifest.webmanifest">'), 'manifest linked');
assert(html.includes('name="theme-color"'), 'theme colour set');
assert(html.includes('name="robots" content="noindex"'), 'app shell stays out of search results');

// --- the shell that actually loads is the Firebase one ---
assert(/<script[^>]+type="module"[^>]+src="app-firebase\.js"/.test(html), 'the Firebase shell is the module the page loads');
assert(!/<script[^>]+src="app\.js"/.test(html), 'the legacy Apps Script shell is not loaded');

// --- CSP: no inline script, only the SDK and Google sign-in hosts ---
assert(/default-src 'none'/.test(html), 'CSP default-src none');
assert(/script-src[^;]*'self'/.test(html), 'own scripts allowed');
assert(/script-src[^;]*https:\/\/www\.gstatic\.com/.test(html), 'Firebase SDK host allowed');
assert(/script-src[^;]*https:\/\/accounts\.google\.com/.test(html), 'Google sign-in host allowed');
assert(/connect-src[^;]*https:\/\/firestore\.googleapis\.com/.test(html), 'Firestore reachable');
assert(/connect-src[^;]*https:\/\/identitytoolkit\.googleapis\.com/.test(html), 'Auth reachable');
assert(!/script-src[^;]*'unsafe-inline'/.test(html), 'no inline scripts allowed');
assert(!/<script>(.|\n)*?<\/script>/.test(html), 'no inline script block in the page');

// --- the loaded shell talks to Firebase, never to Apps Script ---
assert(!/script\.google\.com/.test(shell), 'the Firebase shell makes no Apps Script calls');
assert(/googleSignIn/.test(shell), 'the shell signs in with Google');
assert(/watchAuthState/.test(shell), 'the shell follows the auth state');
assert(/getFirestore|getFirebase/.test(core), 'the shared Firebase layer provides Firestore');

// --- the shared layer never keeps an access token on disk ---
assert(!/localStorage\.setItem\([^)]*token/i.test(core), 'no access token in localStorage');
assert(!/sessionStorage\.setItem\([^)]*token/i.test(core), 'no access token in sessionStorage');

// --- no key or secret shipped in the shell ---
assert(!/AIza[0-9A-Za-z_-]{20,}/.test(html + shell), 'no API key inside the app shell');

// --- language switch and the shell surface survive ---
for (const id of ['app-lang-toggle', 'view', 'tabs', 'shop-state']) {
  assert(html.includes('id="' + id + '"'), 'shell element missing: ' + id);
}
