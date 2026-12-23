'use strict';
// Status-check section: official links only, PAN split into UTI and NSDL, and every
// entry tells the customer what to type. Each URL below was fetched on 22 Dec 2026
// (or confirmed through the owning government site) before it was added; the test
// fails if a new URL appears that is not on this verified list.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const VERIFIED = {
  'https://trackpan.utiitsl.com/PANONLINE/forms/TrackPan/trackApp': 'PAN — UTI (UTIITSL)',
  'https://tin.tin.proteantech.in/tan/servlet/PanStatusTrack': 'PAN — NSDL / Protean',
  'https://voters.eci.gov.in/': 'Voter ID',
  'https://myaadhaar.uidai.gov.in/check-aadhaar-validity/en': 'Aadhaar validity / linked mobile',
  'https://www.passportindia.gov.in/psp/trackApplicationService': 'Passport',
  'https://sarathi.parivahan.gov.in/sarathiservice/stateSelection.do': 'Driving licence / RTO',
  'https://www.indianrail.gov.in/enquiry/PNR/PnrEnquiry.html': 'Rail PNR',
  'https://indianrail.gov.in/enquiry/TBIS/TrainBetweenImportantStations.html': 'Train search between stations',
  'https://cmkamal.up.gov.in/Status.aspx': 'CM KAMAL status page',
  'https://pfms.gov.in/SitePages/DBT_StatusTracker.aspx': 'PFMS DBT payment-status tracker',
  'https://pfms.gov.in/': 'PFMS portal',
  'https://pfms.nic.in/': 'PFMS payment (DBT) status, NIC address',
  'https://jeevanpramaan.gov.in/': 'Jeevan Pramaan',
  'https://edistrict.up.gov.in/': 'UP e-District certificates'
};

const home = fs.readFileSync('index.html', 'utf8');
const start = home.indexOf('<section class="section" id="status">');
assert(start > 0, 'status section exists');
const end = home.indexOf('</section>', home.indexOf('status-grid'));
const section = home.slice(start, home.length);

// Collect the links inside the status grid only.
const gridStart = home.indexOf('id="status-grid"');
const gridEnd = home.indexOf('</div>\n  <p class="file-caption">', gridStart);
const grid = home.slice(gridStart, gridEnd > 0 ? gridEnd : gridStart + 12000);
const links = [...grid.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);

assert(links.length === Object.keys(VERIFIED).length, 'one link per verified service, got ' + links.length);
for (const url of links) {
  assert(VERIFIED[url], 'link is on the verified official list: ' + url);
  assert(/^https:\/\//.test(url), 'https only: ' + url);
}
for (const url of Object.keys(VERIFIED)) {
  assert(links.includes(url), 'verified link is published: ' + url);
}

// Official domains only: no blog, shortener, aggregator or http://.
const OFFICIAL = /^https:\/\/([a-z0-9-]+\.)*(gov\.in|nic\.in|utiitsl\.com|nsdl\.com|proteantech\.in|eci\.gov\.in|uidai\.gov\.in|passportindia\.gov\.in|parivahan\.gov\.in|indianrail\.gov\.in)\//;
for (const url of links) assert(OFFICIAL.test(url), 'official domain only: ' + url);
assert(!/http:\/\//.test(grid), 'no plain-http link in the status grid');

// PAN is two separate entries, each with its own link.
const uti = links.filter((u) => u.includes('utiitsl.com'));
const nsdl = links.filter((u) => u.includes('nsdl.com') || u.includes('proteantech.in'));
assert.equal(uti.length, 1, 'one UTIITSL link');
assert.equal(nsdl.length, 1, 'one NSDL link');
assert(grid.includes('PAN — UTI (UTIITSL)') && grid.includes('PAN — NSDL / Protean'), 'both PAN portals are named separately');
// one Aadhaar row only, on the owner's URL
assert.equal(links.filter((u) => u.includes('myaadhaar.uidai.gov.in')).length, 1, 'exactly one Aadhaar row');
assert(grid.includes('check-aadhaar-validity/en'), 'Aadhaar row uses the owner\'s URL');
assert(!/जाँचे गए|verified/i.test(grid), 'no row claims the link was verified');
assert(grid.indexOf('PAN — UTI') < grid.indexOf('PAN — NSDL'), 'UTI and NSDL are separate rows');

// Every row carries a two-line instruction: what to enter.
const rows = [...grid.matchAll(/<li data-k="[^"]+">([\s\S]*?)<\/li>/g)].map((m) => m[1]);
assert.equal(rows.length, links.length, 'every link sits in its own row');
for (const row of rows) {
  const text = row.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  assert(text.length > 60, 'row explains what to enter: ' + text.slice(0, 60));
  assert(/नंबर|number|ID|तिथि|date|नाम|EPIC|PNR|EID|URN|File/i.test(text), 'row names the value to enter: ' + text.slice(0, 80));
  assert(/target="_blank"/.test(row) && /rel="noopener noreferrer"/.test(row), 'official link opens safely in a new tab');
}

// The section never asks for the customer's own data.
assert(!/type="text"|type="tel"|type="number"/.test(grid), 'no field asks for an application number');
assert(/सिर्फ़ <b>सरकारी<\/b>/.test(home), 'section says official links only');
assert(home.includes('id="status-q"'), 'search box present');
assert(home.includes('assets/status-search.js'), 'search script loaded');
assert(home.includes('<a href="#status">स्टेटस</a>'), 'nav points at the status section');

// The search script only filters: it never fetches anything.
const js = fs.readFileSync('assets/status-search.js', 'utf8');
assert(!/fetch\(|XMLHttpRequest|localStorage/.test(js), 'search is local filtering only');
assert(/input.addEventListener\('input'/.test(js), 'search reacts to typing');

console.log('status-check section: ' + links.length + ' official links, PAN split, instructions present (test passed)');
