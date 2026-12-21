'use strict';
// One shared countdown file, loaded on every page of this site.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const js = fs.readFileSync('assets/newyear-2027.js', 'utf8');

assert(js.includes("Date.parse('2027-01-01T00:00:00+05:30')"), 'fixed IST target');
assert(js.includes('headers.get(\'date\')'), 'device clock is corrected from the server Date header');
assert(js.includes("data-ny=\\\"d\\\"") || js.includes('data-ny="d"'), 'renders days');
assert(js.includes('Happy New Year 2027'), 'greeting after midnight');
assert(/@media\(max-width:560px\)/.test(js), 'mobile layout');

const pages = ['index.html', 'link/index.html', 'cm-kamal-yojana/index.html', 'kendra.html', 'portfolio.html'];
for (const p of pages) {
  const html = fs.readFileSync(p, 'utf8');
  assert(html.includes('newyear-2027.js'), p + ' loads the shared countdown');
  // CSP must allow the script's origin ('self')
  const csp = (html.match(/Content-Security-Policy" content="([^"]+)"/) || [])[1] || '';
  if (csp) assert(/script-src[^;]*'self'/.test(csp), p + ' CSP allows self scripts');
  assert((html.match(/newyear-2027\.js/g) || []).length === 1, p + ' includes it once');
}
console.log('new year countdown wiring passed');
