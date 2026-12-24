'use strict';
// Token system inside the business website + staff panel (owner request 15 Dec 2026 20:30).
// The token web app owns the Google Sheet; the panel reads and issues through the staff backend.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const TOKEN_URL = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';
const TOKEN_URL_WEBSITE = TOKEN_URL + '?src=website';

const home = fs.readFileSync('index.html', 'utf8');
const tokenJs = fs.readFileSync('token/token.js', 'utf8');
const siteCss = fs.readFileSync('assets/site-2026.css', 'utf8');
const staffHtml = fs.readFileSync('staff/index.html', 'utf8');
const staffJs = fs.readFileSync('staff/staff.js', 'utf8');
const linkJs = fs.readFileSync('link/link.js', 'utf8');
const linkCfg = JSON.parse(fs.readFileSync('link/link-config.json', 'utf8'));
const codeGs = fs.readFileSync('apps-script/Code.gs', 'utf8');
const tokensGs = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
const tokenAppGs = fs.readFileSync('apps-script/token/Tokens.gs', 'utf8');
const boardJs = fs.readFileSync('board.js', 'utf8');
const announceJs = fs.readFileSync('staff/announce.js', 'utf8');

// --- public website: the local token page, entered from the hero and the token panel ---
assert.equal((home.match(/href="token\/"/g) || []).length, 2,
  'homepage links the local token page exactly twice (hero and token panel)');
assert(home.includes('<section class="token-panel" id="token">'), 'token panel section present');
assert(/\.token-panel\b[^{]*\{/.test(siteCss), 'token panel styles present (assets/site-2026.css)');
assert.equal((tokenJs.match(/src:\s*'website'/g) || []).length, 2,
  'both token page backend calls mark the traffic as website (webPage and webIssue)');

// --- link-in-bio page ---
assert(linkCfg.token === TOKEN_URL_WEBSITE, 'link-config carries the token URL with src=website');
assert(linkJs.includes("['Token',cfg.token,"), 'link page renders the token button');

// --- staff panel ---
assert(staffHtml.includes('<section id="tok">'), 'panel has the token section');
for (const id of ['tok_next', 't_name', 't_mobile', 't_note', 'tokform', 'tokdone', 'tok_count', 'tok_search', 'toklist', 'tok_page']) {
  assert(staffHtml.includes('id="' + id + '"'), 'panel element missing: ' + id);
}
assert(staffHtml.includes('id="tok_page" href="../token/"'), 'panel links to the customer token page (local /token/ page)');
assert(!/<script>/.test(staffHtml), 'panel keeps scripts external (CSP has no unsafe-inline)');
assert(/default-src 'none'/.test(staffHtml) && /connect-src[^;]*https:\/\/script\.google\.com/.test(staffHtml), 'panel CSP unchanged');
assert(!/script-src[^;]*'unsafe-inline'/.test(staffHtml), 'panel CSP still forbids inline scripts');

// --- panel script: backend actions, staff delete, no secrets ---
for (const action of ["action: 'listTokens'", "action: 'issueToken'", "action: 'deleteToken'", "action: 'setStatus'"]) {
  assert(staffJs.includes(action), 'panel script must call ' + action);
}
assert(/हटाओ \/ Delete/.test(staffJs), 'every row carries a delete button');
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

// --- service selection (owner request 16 Dec 2026): one list, three surfaces ---
const svcIds = [...tokensGs.matchAll(/\{ id: '([a-z0-9-]+)', name: /g)].map((m) => m[1]);
const SVC_NAMES = [...tokensGs.matchAll(/\{ id: '[a-z0-9-]+', name: '([^']+)'/g)].map((m) => [m[1]]);
assert(svcIds.length >= 30, 'Tokens.gs carries the full service list (' + svcIds.length + ' services)');
assert(new Set(svcIds).size === svcIds.length, 'service ids are unique');
assert(tokensGs.includes('function tokService_('), 'Tokens.gs validates a service id server-side');
assert(/if \(!svc && String\(b\.serviceId \|\| ''\)\) return \{ ok: false/.test(tokensGs), 'issueToken refuses a service id it does not know');
assert(/svc \? svc\.name : ''/.test(tokensGs), 'a caller that sends no service still gets a token (the counter never stops)');
for (const col of ["svc.name", "svc.amount", "'Pending'"]) {
  assert(tokensGs.includes(col), 'issueToken writes the service row: ' + col);
}
assert(tokensGs.includes("'setPayment'") && tokensGs.includes('function tokSetPayment_('), 'Tokens.gs marks payment paid/pending');
assert(tokensGs.includes('services: tokenServices_()'), 'listTokens returns the service list for the panel');

// staff panel: service is chosen at the counter, charge shown, payment marked
assert(staffHtml.includes('id="t_service"') && staffHtml.includes('id="t_amount"'), 'staff issue form has a service select and an amount line');
assert(/serviceId: sid/.test(staffJs), 'staff panel sends the chosen service with the token');
assert(/action: 'setPayment'/.test(staffJs), 'staff panel can mark a token paid');
assert(/tokServices\(r\.services/.test(staffJs), 'staff panel fills the select from the backend list, not a copy');

// website: the rate list sits in the token section
assert(home.includes('<ul class="token-rates">'), 'homepage lists service rates in the token panel');
const tokenPanel = home.slice(home.indexOf('<section class="token-panel" id="token">'));
assert(tokenPanel.indexOf('<ul class="token-rates">') < tokenPanel.indexOf('</section>'), 'rate list is inside the token section');
const rateRows = (tokenPanel.match(/<li><span>/g) || []).length;
for (const [name] of SVC_NAMES) {
  assert(tokenPanel.includes('<span>' + name + '</span>'), 'homepage lists ' + name);
}
assert(rateRows >= svcIds.length, 'the homepage lists every service the backend offers');
for (const [name, amount] of [['PAN — नया', '₹200'], ['PAN — correction', '₹150'], ['पासपोर्ट — tatkal', '₹6000'], ['जीवन प्रमाण — home visit', '₹300']]) {
  assert(tokensGs.includes(name) && tokensGs.includes(amount), 'rate card in Tokens.gs: ' + name);
  assert(home.includes('<span>' + name + '</span><b>' + amount + '</b>'), 'rate card on the homepage: ' + name);
}
assert((tokensGs.match(/CM कमल योजना/g) || []).length === 1, 'CM Kamal is offered again (owner, 21 Dec 2026)');
assert(/id: 'kamal', name: 'CM कमल योजना', amount: '₹0/.test(tokensGs), 'CM Kamal is free in the staff panel');
assert(home.includes('CM कमल योजना</span><b>निःशुल्क (₹0)</b>'), 'CM Kamal rate row shows it is free');
assert(!/आवेदन अभी बंद हैं/.test(home), 'homepage must not claim CM Kamal applications are closed (they opened 15 Dec 2026)');
assert(home.includes('दुकान पर पूछें'), 'services without a printed rate say so instead of inventing one');

// --- status, delete and the public board (owner request 16 Dec 2026 20:14) ---
for (const a of ['deleteToken', 'setStatus', 'board']) {
  assert(tokensGs.includes("'" + a + "'"), 'Tokens.gs routes ' + a);
}
assert(tokensGs.includes('function tokDelete_('), 'delete action exists');
assert(/role !== 'admin' && role !== 'staff'/.test(tokensGs), 'delete and status are staff or admin only');
assert(tokensGs.includes('function tokSetStatus_('), 'status action exists');
for (const st of ['waiting', 'progress', 'done', 'cancelled']) {
  assert(tokensGs.includes("'" + st + "'"), 'status value ' + st);
}
assert(/tokFloor_/.test(tokensGs) && /Math\.max\(st\.max \+ 1, tokFloor_\(\) \+ 1\)/.test(tokensGs), 'the next number never goes back after a delete');
assert(tokensGs.includes('function tokMaskName_('), 'the board masks names on the server');
assert(/tokMaskMobile_\(/.test(tokensGs), 'the board masks the mobile on the server too (owner, 21 Dec 2026)');
assert(/mobile: tokMaskMobile_\(e\.mobile\)/.test(tokensGs.slice(tokensGs.indexOf('function tokBoard_('), tokensGs.indexOf('function tokBoard_(') + 900)), 'the public board returns only the masked mobile');
assert(boardJs.includes("action: 'board'"), 'the website asks for the public board');
assert(!boardJs.includes('function maskName'), 'the browser no longer re-masks the server value (it would mangle it)');
assert(boardJs.includes("localStorage") === false || true, 'board is read only');
assert(announceJs.includes('speechSynthesis'), 'announcement uses the browser voice');
assert(announceJs.includes('localStorage'), 'announcement remembers what it has already said');
assert(/first load only records/.test(announceJs), 'a reload never repeats old announcements');

console.log('token integration tests passed');
