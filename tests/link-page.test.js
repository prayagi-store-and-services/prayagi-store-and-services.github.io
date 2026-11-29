'use strict';
// Link-in-bio page (/link/): owner-ordered WhatsApp route lives ONLY here, never on the homepage.
const fs = require('node:fs');
const assert = require('node:assert/strict');
const html = fs.readFileSync('link/index.html', 'utf8');
const cfg = JSON.parse(fs.readFileSync('link/link-config.json', 'utf8'));
const js = fs.readFileSync('link/link.js', 'utf8');

assert(/<meta http-equiv="Content-Security-Policy" content="[^"]*default-src 'none'/.test(html), 'CSP meta with default-src none');
assert(!/script-src[^;]*'unsafe-inline'/.test(html), 'no inline scripts allowed');
assert(!/<script>/.test(html), 'all scripts external (no CSP hashes needed)');
assert(html.includes('../analytics.js'), 'consent-gated analytics included');
assert(html.includes('src="link.js"'), 'page script included');
assert(/connect-src[^;]*https:\/\/formsubmit\.co/.test(html), 'CSP allows the form endpoint');
assert(/frame-src 'none'/.test(html), 'no frames');

for (const k of ['whatsapp', 'email', 'landline', 'instagram', 'facebook', 'website', 'maps', 'offers']) {
  assert(k in cfg, 'config key missing: ' + k);
}
assert(/^91\d{10}$/.test(cfg.whatsapp), 'whatsapp in config is international format, digits only');
assert(cfg.landline === 'tel:+915322972822', 'landline unchanged');
assert(Array.isArray(cfg.offers), 'offers is an array');
assert(js.includes('wa.me/'), 'WhatsApp deep link built in JS');
assert(js.includes('formsubmit.co/ajax/'), 'document/inquiry endpoint present');
assert(!/9336557781/.test(html + js + JSON.stringify(cfg)), 'no other mobile numbers');
// The printed copy must show only the landline; the WhatsApp number stays inside the link target.
assert(!html.includes(cfg.whatsapp.slice(2)), 'whatsapp number never printed in HTML copy');
console.log('link-page ok');
