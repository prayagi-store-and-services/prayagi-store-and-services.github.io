'use strict';
// Booking UPI QR: the amount in the QR must be the amount the page already prints.
// Nothing is invented here, and services without a fixed price get no amount.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const pay = require(path.join(root, 'assets/upi-pay.js'));

// 1. The pay box and its scripts are wired into the booking form.
assert(/<div class="pay-box" hidden id="pay-box">/.test(html), 'pay box missing from the booking form');
assert(/id="pay-qr"/.test(html) && /id="pay-btn"/.test(html) && /id="pay-line"/.test(html), 'pay box parts missing');
assert(/<script src="assets\/upi-pay\.js\?v=\d+" defer><\/script>/.test(html), 'upi-pay.js not loaded');
assert(/<script src="assets\/vendor\/qrcode-generator-1\.4\.4\.js" defer><\/script>/.test(html), 'local QR library not loaded');
assert(/id="pay-box"/.test(html) && html.indexOf('id="pay-box"') < html.indexOf('Appointment का उद्देश्य / Purpose'), 'pay box must sit inside the booking form, before the purpose field');

// 2. No QR service is called: the QR is drawn in the page from a vendored library.
const own = html + fs.readFileSync(path.join(root, 'assets/upi-pay.js'), 'utf8');
assert(!/(api\.qrserver|chart\.googleapis|quickchart|goqr\.me|api\.qr-code)/i.test(own), 'an external QR service is referenced');

// 3. Every booking service, with the price the dropdown prints, and what the QR may carry.
//    amount: null = no amount in the QR (price depends on the work).
const expected = {
  'Voter ID सेवा': { amount: 50, mustPrint: '₹50' },
  'PAN कार्ड सेवा': { amount: 150, mustPrint: '₹150' },
  'रेल टिकट बुकिंग': { amount: null, mustPrint: 'MRP' },
  'बीमा सेवा': { amount: null, kind: 'none', mustPrint: 'extra charge नहीं' },
  'आयुष्मान सहायता': { amount: null, mustPrint: 'आयुष्मान' },
  'पासपोर्ट आवेदन सहायता': { amount: 3000, mustPrint: '₹3000' },
  'वाहन प्रदूषण / PUC': { amount: null, mustPrint: 'printed price' },
  'ड्राइविंग लाइसेंस व RTO': { amount: null, mustPrint: '₹50-₹200' },
  'अन्य': { amount: null, mustPrint: 'अन्य' },
  'Print out': { amount: null, mustPrint: '₹10/page' },
  'Consulting': { amount: 50, mustPrint: 'advance ₹50' },
  'Police Verification Application (UP)': { amount: 100, mustPrint: '₹100' },
  'Caste Certificate': { amount: 100, mustPrint: '₹100' },
  'Income Certificate': { amount: 100, mustPrint: '₹100' },
  'Domicile Certificate': { amount: 100, mustPrint: '₹100' },
  'PM उज्ज्वला 3.0 (फॉर्म भरना)': { amount: 100, mustPrint: '₹100' }
};

const select = html.match(/<select id="booking-service"[\s\S]*?<\/select>/);
assert(select, 'booking service dropdown missing');
const options = [...select[0].matchAll(/<option([^>]*)>([^<]*)<\/option>/g)].map((m) => {
  const value = (m[1].match(/value="([^"]*)"/) || [])[1];
  return { value: value === undefined ? m[2].trim() : value, label: m[2].trim() };
}).filter((o) => o.value !== '');

assert.equal(options.length, Object.keys(expected).length, 'booking service list changed: update this test with the new service and its price');
for (const opt of options) {
  const want = expected[opt.value];
  assert(want, 'service not covered by this test: ' + opt.value);
  assert(opt.label.includes(want.mustPrint), 'price text changed for ' + opt.value + ' (expected to contain "' + want.mustPrint + '")');
  const got = pay.parseAmount(opt.label);
  if (want.amount === null) {
    assert.equal(got.kind, want.kind || 'variable', opt.value + ' must not carry a fixed amount');
  } else {
    assert.deepEqual(got, { kind: 'fixed', amount: want.amount }, opt.value + ' amount mismatch');
  }
  const uri = pay.buildUpiUri({ amount: got.kind === 'fixed' ? got.amount : 0, note: 'Prayagi X' });
  assert(/^upi:\/\/pay\?/.test(uri), 'URI must be a upi:// intent');
  assert(uri.includes('pa=paytm.s578bp1@pty'), 'payee VPA wrong: ' + uri);
  assert(uri.includes('cu=INR'), 'currency missing: ' + uri);
  assert(/[?&]tn=/.test(uri), 'note (tn) missing: ' + uri);
  if (want.amount === null) {
    assert(!/[?&]am=/.test(uri), opt.value + ' must not pre-fill an amount: ' + uri);
  } else {
    assert(uri.includes('am=' + want.amount.toFixed(2)), opt.value + ' QR amount wrong: ' + uri);
  }
}

// 4. The vendored library really encodes, and it encodes this payload.
const libSrc = fs.readFileSync(path.join(root, 'assets/vendor/qrcode-generator-1.4.4.js'), 'utf8');
const sandbox = { window: {} };
vm.createContext(sandbox);
vm.runInContext(libSrc, sandbox);
assert.equal(typeof sandbox.qrcode, 'function', 'vendored QR library did not expose qrcode()');
const qr = sandbox.qrcode(0, 'M');
qr.addData(pay.buildUpiUri({ amount: 50, note: 'Prayagi CONSULTING' }));
qr.make();
const n = qr.getModuleCount();
assert(n >= 21 && n <= 177, 'unexpected QR module count ' + n);
let dark = 0;
for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) dark++;
assert(dark > n, 'QR matrix looks empty');

// 5. Payment is still verified by hand.
assert(/verify hone ke baad hi slot confirm hoga/.test(fs.readFileSync(path.join(root, 'assets/upi-pay.js'), 'utf8')), 'manual verification note missing');

console.log('upi-pay ok (' + options.length + ' services)');
