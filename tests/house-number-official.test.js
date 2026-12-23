'use strict';
// House-number records (house-number/) - owner's orders, 23 Dec 2026:
//   13:12/13:17  one click copies the number and opens the municipal portal
//   13:40        no print view at all - it is not a valid document
//   13:40        the copy must never fail silently: synchronous copy first,
//                and on failure the number is shown large with a retry button
const fs = require('node:fs');
const assert = require('node:assert/strict');

const js = fs.readFileSync('house-number/app.js', 'utf8');
const html = fs.readFileSync('house-number/index.html', 'utf8');

// 1. The copy+open buttons are on every record, named and AGYAT alike.
assert(/function actions\(house, pn, owner, father, moh, agyat\)/.test(js), 'actions() builds the buttons');
assert(/actions\(r\[H\], r\[P\], r\[N\], r\[F\], MOH\[r\[M\]\], false\)/.test(js), 'named record has the buttons');
assert(/actions\(r\[AH\], r\[AP\], '', '', MOH\[r\[AM\]\], true\)/.test(js), 'AGYAT record has the buttons');
assert(js.includes('नगर निगम पर बिल खोलें'), 'bill button label');
assert(js.includes('Know Your Property ID खोलें'), 'property-ID button label');

// 2. No print button, no print view, no print stylesheet (owner: not a valid document).
assert(!/प्रिंट/.test(js), 'no print button in the page script');
assert(!/printview/.test(js) && !/printview/.test(html), 'no print view container or code');
assert(!/@media print/.test(html), 'no print stylesheet left behind');
assert(!/window\.print/.test(js), 'the page never calls print');

// 3. The official pages, and the honest order: tab opens inside the click, copy after.
assert(js.includes('PropertyBillPayment.html?propertyBillPrint&propBillPaymentDto.assNo='), 'property bill page with the number in the URL');
assert(js.includes('PropertyBillPayment.html?propertyDetailSearchHome'), 'Know Your Property ID page as the second button');
const openAt = js.indexOf('window.open(url');
const copyAt = js.indexOf('copyText(copyVal)');
assert(openAt > 0 && copyAt > openAt, 'the tab opens before the copy, so no popup block');

// 4. Copy is reliable: synchronous path first, and never a silent failure.
assert(/if \(legacyCopy\(text\)\) return Promise\.resolve\(true\)/.test(js), 'copy tries the synchronous path first');
assert(js.includes('function copyFailed'), 'a failed copy has its own path');
assert(js.includes('कॉपी नहीं हुआ'), 'says plainly when the copy did not happen');
assert(js.includes('class="bignum"'), 'shows the number large so it can be typed by hand');
assert(js.includes('फिर से कॉपी करें'), 'offers a retry button');
assert(/button\.retry/.test(js), 'the retry button is wired');
assert(html.includes('.bignum') && html.includes('button.retry'), 'retry styles exist');

// 5. What the visitor is told.
assert(js.includes('पहले से भरा हुआ है'), 'says the number is already in the box on the bill page');
assert(/बस <b>Search<\/b> दबाएँ/.test(js), 'says only Search is left on the bill page');
assert(js.includes('कोई captcha नहीं है'), 'says the bill page asks for no captcha');
assert(/paste करके Search दबाएँ/.test(js), 'says to paste on the property-ID page');
assert(/5-NAINI/.test(js) && /47-ARAIL/.test(js), 'names the zone and ward for the property-ID page');

// 6. No false promise that the portal fills itself in, and no claim the tab stayed shut.
for (const bad of ['apne aap bhar', 'अपने आप भर', 'auto-fill', 'autoFill', 'autofill']) {
  assert(!js.includes(bad) && !html.includes(bad), 'no auto-fill claim: ' + bad);
}
assert(!js.includes('नया tab नहीं खुला'), 'never claims the tab stayed shut');
assert(js.includes('अगर नया tab न खुला हो'), 'offers the link only as a fallback');

// 7. Results only on Search (owner 13:58): no live typeahead.
assert(html.includes('id="go"'), 'search button exists');
assert(js.includes('document.getElementById("go")'), 'search button is wired');
assert(!/qEl\.addEventListener\("input"/.test(js), 'typing no longer searches by itself');
assert(/e\.key === "Enter"/.test(js), 'Enter runs the search');
assert(/id="searchHint"/.test(html), 'the page tells the visitor to press Search');

// 8. Nearest match: closest records shown, with the reason, when nothing exact is found.
assert(js.includes('function nearRows'), 'nearest-match search exists');
assert(js.includes('function lev'), 'edit distance used for near numbers/names');
assert(js.includes('Exact match नहीं मिला — सबसे करीब ये रिकॉर्ड हैं'), 'honest heading when nothing exact matched');
assert(js.includes('करीबी: '), 'each near record says why it is close');
assert(js.includes('nearSectionHtml(cm, cq, cmoh, true)'), 'near list shown when there is no exact record');
assert(js.includes('nearSectionHtml(cm, cq, cmoh, false)'), 'near list shown below the exact records too');

// 9. A link can open a search straight away: #m=house&q=47/4086
assert(/#m=house&q=/.test(js), 'deep link with mode and number');
assert(/applyMode\(\);\s*\n\s*\/\/ a link can point straight at a search/.test(js), 'deep link runs after the form reset');

console.log('house-number: copy+open only, no print view, copy never fails silently (test passed)');
