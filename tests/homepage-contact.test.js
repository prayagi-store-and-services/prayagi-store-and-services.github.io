'use strict';
const fs = require('node:fs');
const assert = require('node:assert/strict');
const html = fs.readFileSync('index.html', 'utf8');
const legacy = fs.readFileSync('site.js', 'utf8');
assert(!/id="voter-drive"|VOTER ID DRIVE|Drive 31 October 2026|data-drive/.test(html), 'Expired drive markup/timer must be removed');
assert(!/wa\.me|api\.whatsapp\.com/.test(html + legacy), 'No mobile WhatsApp routes');
assert(html.includes('href="tel:+919235939809"'), 'Mobile contact link (owner instruction 2 Dec 18:16: landline removed everywhere, mobile replaces it)');
assert(html.includes('9235939809@okbizaxis'), 'Payment identifier is deliberately preserved');
assert(html.includes('src="assets/upi-qr.jpg"'), 'Payment QR is deliberately preserved');
const nonpayment = html.replaceAll('9235939809@okbizaxis', 'PAYMENT_ID');
assert(!/9336557781/.test(nonpayment), 'No other owner mobile in contact copy');
assert(!/5322972822|0532-2972822/.test(html + legacy), 'Landline removed from homepage copy and scripts (maps share id 0532PX532 is not a phone number)');
assert(!html.includes('POSP Registration (owner-stated)'), 'Retain approved POSP mobile-row removal');
assert(legacy.includes("const contactPhone = 'tel:+919235939809'"));
assert(!html.includes('2700'), 'Old passport price removed from all homepage locations');
// 4 since 16 Dec 2026: the token panel's service/rate list repeats the passport rate
assert.equal((html.match(/₹3000/g) || []).length, 4, 'New price in option, service section, dynamic charge note and token rate list');
console.log('homepage contact, passport price and expired-drive tests passed');
