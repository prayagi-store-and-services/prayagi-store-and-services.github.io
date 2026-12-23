'use strict';
// House-number records (house-number/) - owner's order 23 Dec 2026 13:12/13:17:
// on every record, one click copies the house number and opens the municipal
// portal, and the record itself can be printed. The municipal search is a POST
// form, so nothing can be filled from the URL: the page must say "copy and paste",
// never promise that the number fills itself in.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const js = fs.readFileSync('house-number/app.js', 'utf8');
const html = fs.readFileSync('house-number/index.html', 'utf8');

// 1. Both buttons on every record, named records and AGYAT records alike.
assert(/function actions\(house, pn, owner, father, moh, agyat\)/.test(js), 'actions() builds the two buttons');
assert(/actions\(r\[H\], r\[P\], r\[N\], r\[F\], MOH\[r\[M\]\], false\)/.test(js), 'named record has the buttons');
assert(/actions\(r\[AH\], r\[AP\], '', '', MOH\[r\[AM\]\], true\)/.test(js), 'AGYAT record has the buttons');
assert(js.includes('नगर निगम पर बिल खोलें'), 'bill button label');
assert(js.includes('Know Your Property ID खोलें'), 'property-ID button label');
assert(js.includes('यह रिकॉर्ड प्रिंट करें'), 'print button label');

// 2. The official portal, and the honest order: tab opens inside the click, copy after.
assert(js.includes('PropertyBillPayment.html?propertyBillPrint&propBillPaymentDto.assNo='), 'property bill page with the number in the URL');
assert(js.includes('PropertyBillPayment.html?propertyDetailSearchHome'), 'Know Your Property ID page kept as the second button');
assert(js.includes('पहले से भरा हुआ है'), 'says the number is already in the box on the bill page');
assert(js.includes('कोई captcha नहीं है'), 'says the bill page asks for no captcha');
const openAt = js.indexOf('window.open(url');
const copyAt = js.indexOf('copyText(copyVal)');
assert(openAt > 0 && copyAt > openAt, 'the tab opens before the async copy, so no popup block');
const sayAt = js.indexOf('say(box, help, true)');
assert(sayAt > 0 && sayAt < copyAt, 'the "copied, press Search" line shows at once, not after the clipboard promise');
assert(/if \(legacyCopy\(text\)\) return Promise\.resolve\(true\)/.test(js), 'copy tries the synchronous path first');

// 3. The line under the button tells the truth: paste it, and which zone/ward.
assert(/कॉपी हो गया/.test(js), 'says the number was copied');
assert(/paste करके Search दबाएँ/.test(js), 'says to paste and press Search on the property-ID page');
assert(/बस <b>Search<\/b> दबाएँ/.test(js), 'says only Search is left on the bill page');
assert(/5-NAINI/.test(js) && /47-ARAIL/.test(js), 'names the zone and ward to pick');
assert(/कोई captcha नहीं है/.test(js), 'says this portal asks for no captcha');

// 4. No false promise anywhere that the portal fills itself in.
for (const bad of ['apne aap bhar', 'अपने आप भर', 'auto-fill', 'autoFill', 'autofill']) {
  assert(!js.includes(bad) && !html.includes(bad), 'no auto-fill claim: ' + bad);
}

// 5. Print view: our own record, printable, and it says what the record is.
for (const field of ['मकान नंबर', 'संपत्ति नंबर', 'मालिक का नाम', 'मोहल्ला', 'वार्ड', 'ज़ोन']) {
  assert(js.includes(field), 'print view has ' + field);
}
assert(js.includes('गृहकर रिकॉर्ड है — मालिकाना या निवास का सरकारी सबूत नहीं'), 'print view keeps the honest caveat');
assert(html.includes('id="printview"'), 'print container exists');
assert(/@media print\{/.test(html), 'print stylesheet present');
assert(/\.wrap>\*:not\(#printview\)\{display:none !important\}/.test(html), 'print shows only the record, not the page');

// 6. A link can open a search straight away: #q=47/4086 or #m=house&q=47/4086
assert(/#m=house&q=/.test(js), 'deep link with mode and number');
assert(/applyMode\(\);\s*\n\s*\/\/ a link can point straight at a search/.test(js), 'deep link runs after the form reset');

console.log('house-number: copy + open portal, print view, honest paste line (test passed)');
