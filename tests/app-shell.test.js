'use strict';
// Prayagi app shell (/app/) — owner rules of 23 Dec 2026.
// No login, no app. Google for every role. Role comes from the server record.
// Feed shows only checked items with a source and a checked date.
// Geo-fence is server-side and honest about what it cannot stop.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('app/index.html', 'utf8');
const js = fs.readFileSync('app/app.js', 'utf8');
const sw = fs.readFileSync('app/sw.js', 'utf8');
const css = fs.readFileSync('app/app.css', 'utf8');
const manifest = JSON.parse(fs.readFileSync('app/manifest.webmanifest', 'utf8'));
const gs = fs.readFileSync('apps-script/App.gs', 'utf8');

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

// --- CSP: external code limited to Google sign-in ---
assert(/default-src 'none'/.test(html), 'CSP default-src none');
assert(/script-src 'self' https:\/\/accounts\.google\.com/.test(html), 'only Google sign-in script is allowed');
assert(/connect-src[^;]*https:\/\/script\.google\.com/.test(html), 'backend reachable');
assert(!/script-src[^;]*'unsafe-inline'/.test(html), 'no inline scripts allowed');
assert(!/<script>(.|\n)*?<\/script>/.test(html), 'no inline script block in the page');

// --- login gate: nothing renders before a session ---
assert(js.includes('function renderGate'), 'gate exists');
assert(js.includes('लॉगिन ज़रूरी है'), 'gate states the rule in Hindi');
assert(/else if \(loadSession\(\)\) go\('home'\);/.test(js) && /else renderGate\(\);/.test(js), 'boot opens the gate when there is no session');
assert(!/localStorage\.(setItem|getItem)\(KEY/.test(js), 'the session is not kept in localStorage (closing the app logs out)');
assert(/sessionStorage\.setItem\(KEY/.test(js), 'the session lives in sessionStorage');
assert(/localStorage\.setItem\(LANGKEY/.test(js), 'only the language choice is kept on the device');
assert(js.includes("var KEY = 'papp'"), 'session key present');

// --- roles come from the server, not from the app ---
assert(js.includes("api('appLogin'"), 'login goes to the server');
assert(!/role\s*=\s*'admin'/.test(js), 'the app never grants a role itself');
assert(js.includes('session.sections'), 'sections come from the session payload');
assert(gs.includes('function appStaffRow_'), 'server reads the staff record');
assert(gs.includes('GL_ACCESS'), 'server reuses the existing category map');
assert(gs.includes("'appsess:'"), 'app sessions are stored apart from staff sessions');

// --- honest geo-fence ---
assert(gs.includes('APP_MAX_KM'), 'server enforces a distance limit');
assert(/APP_PINCODES = \[\];/.test(gs), 'pincode list ships empty until the verified list is filled');
assert(gs.includes('locationChecked'), 'the token records whether the location was checked');
assert(js.includes('स्थान की जाँच नहीं हुई'), 'the app says so when nothing was checked');
assert(!/पक्का ब्लॉक|pukka block|guaranteed/.test(js + gs), 'no overclaim about blocking');

// --- feed: only checked content, no invented data ---
assert(gs.includes("if (!source || !checked)"), 'server refuses an item without source and checked date');
assert(gs.includes("!== 'published'"), 'only published rows are returned');
assert(js.includes('अभी कोई नई verified सूचना नहीं है'), 'honest empty state');
assert(!/demo|sample|नमूना/i.test(js), 'no sample data ships in the app');

// --- no secrets, no full customer data in the browser ---
assert(!/[?&]key=/.test(js + html), 'no API key in the shell');
assert(!/Bearer\s+[A-Za-z0-9._-]{20,}/.test(js), 'no token baked into the file');
assert(js.includes('maskMobile'), 'mobile numbers are masked in the app');

// --- service worker: shell only ---
assert(sw.includes("var VERSION"), 'cache version present');
assert(!/script\.google\.com/.test(sw), 'the backend is never cached');
assert(/url\.origin !== location\.origin/.test(sw), 'cross-origin requests are left alone');

// --- backend file is valid JavaScript and additive ---
new Function(gs);
assert(/var appPrevDoPost_ = \(typeof doPost === 'function'\) \? doPost : null;/.test(gs), 'doPost is wrapped, not replaced');
assert(gs.includes("if (a === 'appLogin')"), 'wrapper routes its own actions');
assert(css.includes('.tabbar'), 'app frame styles present');

// --- one theme file: a new visual style is a change to app/theme.css only ---
const theme = fs.readFileSync('app/theme.css', 'utf8');
const i18n = fs.readFileSync('app/i18n.js', 'utf8');
assert(!/#[0-9a-fA-F]{3,6}\b/.test(css), 'app.css carries no colour of its own');
assert(/--blue:\s*#/.test(theme) && /--hero-grad:/.test(theme), 'theme.css defines the palette and gradients');
assert(/--t-press:\s*100ms/.test(theme) && /prefers-reduced-motion/.test(css), 'motion stays 100-200ms and respects reduced-motion');
assert(!/style="/.test(js), 'no inline styles in app.js — every value comes from theme.css');
assert(html.indexOf('theme.css') < html.indexOf('app.css'), 'theme loads before layout');
assert(theme.indexOf(manifest.theme_color) !== -1, 'manifest theme colour is one of the theme tokens');
assert(theme.indexOf(manifest.background_color) !== -1, 'manifest background colour is one of the theme tokens');

// --- language screen: before login, nothing preselected, choice remembered ---
assert(html.indexOf('i18n.js') < html.indexOf('app.js'), 'language layer loads before the app');
assert(/code: 'hi'/.test(i18n) && /code: 'en'/.test(i18n), 'Hindi and English are offered');
assert(/code: 'bn'/.test(i18n) && /code: 'mr'/.test(i18n) && /code: 'ta'/.test(i18n) && /code: 'te'/.test(i18n), 'first regional batch is offered');
assert((i18n.match(/'[^']*': '/g) || []).length > 100, 'English dictionary is filled in');
assert(!/': ''/.test(i18n), 'no empty translation');
assert(/if \(!lang\) renderLang\(true\);/.test(js), 'first launch opens the language screen');
const langFn = (js.match(/function renderLang[\s\S]{0,2000}/) || [''])[0];
assert(/aria-pressed/.test(langFn) && /'false'/.test(langFn) && /'true'/.test(langFn), 'selection is visible, nothing preselected');
assert(/disabled>/.test(langFn) && /goBtn\.disabled = false/.test(langFn), 'continue stays disabled until a language is picked');
assert(js.includes("localStorage.setItem(LANGKEY, code)"), 'the choice is kept on the device');
assert(js.includes("api('appSetLang'"), 'the choice is saved to the account');
assert(gs.includes('function appSetLang_'), 'server stores the language on the account');

// --- every offered language is complete: no half-translated block ---
const vm = require('node:vm');
const sandbox = { window: {}, document: { body: {} }, NodeFilter: { SHOW_TEXT: 4 } };
vm.runInNewContext(i18n, sandbox);
const I = sandbox.window.PI18N;
const enKeys = Object.keys(I.dict.en);
assert(enKeys.length > 130, 'English dictionary is complete');
for (const l of I.langs) {
  if (l.code === 'hi') continue;                       // Hindi is the source text
  assert(I.dict[l.code], 'offered language has a dictionary: ' + l.code);
  const keys = Object.keys(I.dict[l.code]);
  assert.equal(keys.length, enKeys.length, l.code + ': key count matches English');
  for (const k of enKeys) assert(I.dict[l.code][k], l.code + ' missing: ' + k);
  for (const v of Object.values(I.dict[l.code])) assert(String(v).trim().length > 0, l.code + ': empty translation');
}
// the strings the app actually shows are covered (no silent Hindi fallback in English)
const uiStrings = ['लॉगिन ज़रूरी है', 'टोकन बुक करें', 'अपडेट', 'मेरा खाता', 'स्टाफ पैनल', 'आगे बढ़ें', 'अपनी भाषा चुनें', 'लॉग आउट', 'खाली सरकारी फॉर्म', 'मेरा आज का टोकन'];
for (const k of uiStrings) assert(I.dict.en[k], 'English covers a shown string: ' + k);

// --- brief items that are easy to lose ---
assert(/tag-form|tag-notice|tag-job|tag-result/.test(css), 'update tags have their own colours');
assert(/chip tag-/.test(js), 'update cards carry the tag class');
assert(!/beforeinstallprompt[\s\S]{0,80}\.prompt\(\)/.test(js.replace(/ib\.onclick[\s\S]{0,220}/, '')), 'no install popup on first open — the button is the only path');
assert(/__prayagiInstall/.test(js) && /id="install"/.test(js), 'install is offered from the account screen');
assert(/prefers-reduced-motion/.test(css), 'reduced motion honoured');
assert(/--tap:\s*48px/.test(theme) && /--h-btn:\s*52px/.test(theme), '48px touch target and 52px button from the brief');
console.log('app shell tests passed');
