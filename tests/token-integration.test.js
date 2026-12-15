'use strict';
// Token system inside the business website + staff panel (owner request 15 Dec 2026 20:30).
// The token web app owns the Google Sheet; the panel reads and issues through the staff backend.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const TOKEN_URL = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';
const TOKEN_URL_WEBSITE = TOKEN_URL + '?src=website';

const home = fs.readFileSync('index.html', 'utf8');
const staffHtml = fs.readFileSync('staff/index.html', 'utf8');
const staffJs = fs.readFileSync('staff/staff.js', 'utf8');
const linkJs = fs.readFileSync('link/link.js', 'utf8');
const linkCfg = JSON.parse(fs.readFileSync('link/link-config.json', 'utf8'));
const codeGs = fs.readFileSync('apps-script/Code.gs', 'utf8');
const tokensGs = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
const tokenAppGs = fs.readFileSync('apps-script/token/Tokens.gs', 'utf8');

// --- public website: three ways in, one URL ---
assert.equal((home.match(new RegExp(TOKEN_URL_WEBSITE.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'g')) || []).length, 3,
  'homepage links the token page exactly three times, all as website traffic (menu, hero, token panel)');
assert(home.includes('href="' + TOKEN_URL_WEBSITE + '" target="_blank" rel="noopener">आज का टोकन</a>'), 'menu entry carries src=website');
assert(home.includes('<section class="token-panel" id="token">'), 'token panel section present');
assert(/\.token-panel\{/.test(home), 'token panel styles present');

// --- link-in-bio page ---
assert(linkCfg.token === TOKEN_URL_WEBSITE, 'link-config carries the token URL with src=website');
assert(linkJs.includes("['Token',cfg.token,"), 'link page renders the token button');

// --- staff panel ---
assert(staffHtml.includes('<section id="tok">'), 'panel has the token section');
for (const id of ['tok_next', 't_name', 't_mobile', 't_note', 'tokform', 'tokdone', 'tok_count', 'tok_search', 'toklist', 'tok_page']) {
  assert(staffHtml.includes('id="' + id + '"'), 'panel element missing: ' + id);
}
assert(staffHtml.includes('id="tok_page" href="' + TOKEN_URL + '"'), 'panel links to the customer token page');
assert(!/<script>/.test(staffHtml), 'panel keeps scripts external (CSP has no unsafe-inline)');
assert(/default-src 'none'/.test(staffHtml) && /connect-src[^;]*https:\/\/script\.google\.com/.test(staffHtml), 'panel CSP unchanged');
assert(!/script-src[^;]*'unsafe-inline'/.test(staffHtml), 'panel CSP still forbids inline scripts');

// --- panel script: backend actions, admin-only cancel, no secrets ---
for (const action of ["action: 'listTokens'", "action: 'issueToken'", "action: 'cancelToken'"]) {
  assert(staffJs.includes(action), 'panel script must call ' + action);
}
assert(/if \(role === 'admin'\)/.test(staffJs), 'cancel button is admin-only');
assert(!/[?&]key=/.test(staffJs + staffHtml + home), 'no API key in any browser-side file');
assert(!/tok-a7f3q9m2zk/.test(staffJs + staffHtml + home + linkJs + JSON.stringify(linkCfg) + codeGs + tokensGs), 'token JSON key never committed');
assert(/SpreadsheetApp\.openById/.test(tokensGs), 'staff backend reads the token sheet directly (no API key, no new OAuth scope)');
assert(/doPost = function/.test(tokensGs), 'staff backend wraps doPost instead of editing it');
assert(/TOKEN_SHEET_ID/.test(tokensGs), 'staff backend pins the token sheet id');

// --- backends parse and route ---
for (const [name, src] of [['Code.gs', codeGs], ['Availability.gs', fs.readFileSync('apps-script/Availability.gs', 'utf8')], ['Tokens.gs', tokensGs], ['token/Tokens.gs', tokenAppGs]]) {
  new Function(src); // throws on a syntax error
  assert(src.length > 200, name + ' looks empty');
}
for (const action of ['listTokens', 'issueToken', 'cancelToken']) {
  assert(tokensGs.includes("'" + action + "'"), 'Tokens.gs must handle ' + action);
  assert(!codeGs.includes("case '" + action + "'"), 'Code.gs is untouched: ' + action + ' is routed by the wrapper');
}
assert(/submitEntry = function/.test(tokenAppGs), 'token app wraps submitEntry (per-day numbering, type)');
assert(/doGet = function/.test(tokenAppGs), 'token app wraps doGet to pass the source to the page');
assert(/src=website|'website'/.test(tokenAppGs), 'token app knows the website source');
assert(/\bself\b/.test(tokenAppGs) && /\bstaff\b/.test(tokenAppGs), 'three token types present');
assert(/tokenIssueToday_/.test(tokenAppGs) && /LockService/.test(tokenAppGs), 'token app issues under a lock');
assert(/TOKEN_DAY_CAP/.test(tokenAppGs), 'token app enforces a daily cap');
assert(/tokenDayOfRow_/.test(tokenAppGs), 'token app scopes numbering to one day');

console.log('token integration tests passed');
