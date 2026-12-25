'use strict';
// CM KAMAL: the centre no longer does this work free. Owner rule 25 Dec 2026: Rs 50
// centre fee for form filling, government fees separate, stated publicly from 26 Dec
// 2026. The service therefore stays in every list - there is no date cut-off any more -
// and both Apps Script tables carry the Rs 50 amount.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const zz = fs.readFileSync('apps-script/token/ZzForm.gs', 'utf8');
const staff = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
const home = fs.readFileSync('index.html', 'utf8');
const scheme = fs.readFileSync('cm-kamal-yojana/index.html', 'utf8');
const domain = fs.readFileSync('firebase/domain.js', 'utf8');

// 1. Rs 50 in both Apps Script tables and in the shared service list
assert(/id: 'kamal', name: 'CM कमल योजना', amount: '₹50/.test(zz), 'customer app kamal is Rs 50');
assert(/id: 'kamal', name: 'CM कमल योजना', amount: '₹50/.test(staff), 'staff backend kamal is Rs 50');
assert(/id: '16', name: 'CM कमल योजना \(फॉर्म भरना\)'[\s\S]{0,120}amount: '₹50/.test(domain), 'token/booking list has kamal at Rs 50');
assert(!zz.includes('₹0 (निःशुल्क)'), 'no free amount left in the customer app');
assert(!staff.includes('₹0 (निःशुल्क)'), 'no free amount left in the staff panel');

// 2. the public pages state the fee and the reason, in both languages
assert(home.includes('<span>CM कमल योजना</span><b>₹50</b>'), 'homepage rate row shows the Rs 50 centre fee');
assert(home.includes('26 दिसंबर 2026 से CM कमल योजना के आवेदन पर ₹50 केंद्र शुल्क'), 'homepage notice states the fee from 26 Dec 2026');
assert(scheme.includes('सेवा शुल्क ₹50'), 'scheme page states Rs 50');
assert(scheme.includes('अब यह कार्य निःशुल्क नहीं किया जाएगा'), 'scheme page carries the owner sentence in Hindi');
assert(scheme.includes('no longer be done free of charge'), 'scheme page carries the owner sentence in English');

// 3. no date cut-off: the service stays listed in both Apps Script apps
assert(!zz.includes('ZZ_KAMAL_UNTIL_MS'), 'customer app cut-off removed');
assert(!staff.includes('TOKEN_KAMAL_UNTIL_MS'), 'staff cut-off removed');
assert(/function zzKamalOpen_\(\) \{ return true; \}/.test(zz), 'customer app keeps kamal open');
assert(/function tokenKamalOpen_\(\) \{ return true; \}/.test(staff), 'staff panel keeps kamal open');
assert(!/if \(s\.id === 'kamal' && !zzKamalOpen_\(\)\) continue;/.test(zz), 'customer app no longer skips kamal');
assert(!/if \(want === 'kamal' && !zzKamalOpen_\(\)\) return null;/.test(zz), 'direct kamal pick no longer refused');
assert(!/if \(TOKEN_SERVICES\[i\]\.id === 'kamal' && !tokenKamalOpen_\(\)\) continue;/.test(staff), 'staff list no longer skips kamal');
assert(!/ZZ_SERVICES=ZZ_SERVICES\.filter\(function\(s\)\{return !\(s\.kamal&&Date\.now\(\)>=ZZ_KAMAL_UNTIL\);\}\);/.test(zz), 'offline fallback no longer filters kamal');

console.log('kamal Rs 50 tests passed');
