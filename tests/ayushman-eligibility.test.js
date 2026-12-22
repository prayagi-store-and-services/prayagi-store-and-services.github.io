'use strict';
// Ayushman eligibility block: the owner's three routes, with the 180-day condition
// inside the 6-member route only, and the official disclaimer at the end.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');
const start = html.indexOf('<div class="ayushman-elig">');
assert(start > 0, 'eligibility block exists');
const block = html.slice(start, html.indexOf('</div>', html.indexOf('अंतिम पात्रता सरकारी सूची')) + 6);

// Three routes, in the owner's words.
assert(/लाल कार्ड/.test(block), 'route 1: lal card');
assert(/6 या उससे ज़्यादा सदस्य/.test(block), 'route 2: six or more members');
assert(/70 साल या ज़्यादा/.test(block), 'route 3: 70 years or more');

// The 180-day condition sits inside the 6-member route, not on its own.
const items = [...block.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]);
assert.equal(items.length, 3, 'exactly three routes');
const sixItem = items.find((i) => /6 या उससे ज़्यादा/.test(i));
assert(sixItem, 'six-member route found');
assert(/180 दिन/.test(sixItem), '180-day condition is inside the six-member route');
assert(/नया कार्ड|नया सदस्य/.test(sixItem), 'the condition says a fresh card or member does not count yet');
for (const other of items.filter((i) => i !== sixItem)) {
  assert(!/180 दिन/.test(other), '180 days appears only in the six-member route');
}

// The 70+ route carries the official NHA position.
const seventyItem = items.find((i) => /70 साल या ज़्यादा/.test(i));
assert(/आय कितनी भी हो/.test(seventyItem), '70+ route says income does not matter');

// The block tells the customer how to check if the name is not on a list, and who decides.
assert(/सरकारी सूची में न दिखे/.test(block), 'fallback line for a missing name');
assert(/आरोग्य मित्र|CSC|जन सेवा केंद्र/.test(block), 'names the places to check');
assert(/1800 1800 4444/.test(block), 'SACHIS helpline given');
assert(/अंतिम पात्रता सरकारी सूची\/पोर्टल से तय होती है/.test(block), 'final eligibility is the government list, not the shop');

// The eligibility-check link, on the owner's official URL, opening in a new tab.
const linkTag = /<a[^>]+href="https:\/\/beneficiary\.nha\.gov\.in\/"[^>]*>([^<]*)<\/a>/.exec(block);
assert(linkTag, 'eligibility-check link present');
assert(/target="_blank"/.test(linkTag[0]) && /rel="noopener noreferrer"/.test(linkTag[0]), 'link opens in a new tab, safely');
assert(/अपनी पात्रता यहाँ जाँचें/.test(linkTag[1]), 'link text tells the customer what it does');
// Only what was actually seen on the page: mobile number + captcha, then Check Status.
assert(/मोबाइल नंबर और captcha/.test(block), 'says it asks for mobile number and captcha');
assert(/Check Status/.test(block), 'names the Check Status feature');
assert(!/OTP|आधार नंबर डाल|ration number/i.test(block), 'no unverified OTP/Aadhaar/ration step is claimed');

// The block makes no claim that routes 1 and 2 are published government rules.
assert(!/सरकारी नियम|सरकार का नियम|official rule/i.test(block), 'no official-rule claim for the owner routes');

// It sits inside the Ayushman service detail, above the documents line.
const svc = html.indexOf('id="service-04"');
assert(svc > 0 && start > svc, 'block lives in the Ayushman service detail');
assert(start < html.indexOf('Eligibility check के लिए साथ लाएँ'), 'block comes before the documents line');

console.log('Ayushman eligibility block passed (three routes, 180 days inside route 2, disclaimer present)');
