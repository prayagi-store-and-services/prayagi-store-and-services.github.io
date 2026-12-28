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

for (const k of ['whatsapp', 'email', 'call', 'call_label', 'instagram', 'facebook', 'x', 'youtube', 'review', 'website', 'maps', 'offers', 'hours']) {
  assert(k in cfg, 'config key missing: ' + k);
}
assert(/^91\d{10}$/.test(cfg.whatsapp), 'whatsapp in config is international format, digits only');
assert(!('landline' in cfg), 'landline key removed (owner instruction 2 Dec 18:16)');
// Owner instruction 29 Nov 13:29: Call button on /link/ uses his mobile; timings shown on the page.
// Owner instruction 2 Dec 18:16: landline removed everywhere, mobile 9235939809 replaces it (homepage included).
assert(cfg.call === 'tel:+919235939809', 'call button uses owner mobile per his 13:29 instruction');
assert(Array.isArray(cfg.hours) && cfg.hours.length === 2, 'shop hours present');
assert(/Closed|बंद/.test(cfg.hours[1].t), 'Sunday closed shown');
assert(html.includes('id="hours-list"') && js.includes('hours-list'), 'hours panel rendered');
assert(html.includes('id="status-banner"'), 'status banner present');
assert(Array.isArray(cfg.offers), 'offers is an array');
assert(js.includes('wa.me/'), 'WhatsApp deep link built in JS');
assert(js.includes('formsubmit.co/ajax/'), 'document/inquiry endpoint present');
assert(!/9336557781/.test(html + js + JSON.stringify(cfg)), 'no other mobile numbers');
// The number appears only as link targets / JS-built subtitles, never hard-coded in HTML copy.
assert(!html.includes(cfg.whatsapp.slice(2)), 'whatsapp number never printed in HTML copy');
console.log('link-page ok');

// App deep links: every button opens the dedicated app on tap, web fallback (owner ask 29 Nov 13:28).
const { appUrl, shopStatus } = require(process.cwd() + '/link/link.js');
const AND = 'Mozilla/5.0 (Linux; Android 13)', IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', WIN = 'Mozilla/5.0 (Windows NT 10.0)';
const igW = cfg.instagram, fbW = cfg.facebook, mapW = cfg.maps;
// Owner 11 Dec 2026 12:54-12:59 (WhatsApp): new business handles, same on every page.
assert(cfg.instagram === 'https://www.instagram.com/prayagidigital/', 'link page Instagram uses @prayagidigital');
assert(cfg.facebook === 'https://www.facebook.com/prayagidigital/', 'link page Facebook uses @prayagidigital');
assert(cfg.x === 'https://x.com/prayagidigital', 'link page X uses @prayagidigital');
assert(cfg.youtube === 'https://www.youtube.com/@prayagidigital', 'link page YouTube uses @prayagidigital');
assert(cfg.review === 'https://g.page/r/Cb-auT1nZLC5EBM/review', 'link page carries the Google review link');
assert(/\['X \(Twitter\)',cfg\.x/.test(js) && /\['YouTube',cfg\.youtube/.test(js) && /\['Google review',cfg\.review/.test(js), 'X, YouTube and Google review buttons rendered');
assert(!/instagram\.com\/prayagijanseva|facebook\.com\/prayagijanseva/.test(JSON.stringify(cfg)), 'no stale @prayagijanseva social handle left in link config');
assert(appUrl('Instagram', igW, AND).startsWith('intent://user?username=prayagidigital#Intent;scheme=instagram;package=com.instagram.android;'), 'android instagram intent');
assert(appUrl('Instagram', igW, AND).includes('browser_fallback_url=' + encodeURIComponent(igW)), 'android instagram web fallback');
assert(appUrl('Instagram', igW, IOS) === 'instagram://user?username=prayagidigital', 'ios instagram scheme');
assert(appUrl('Facebook', fbW, AND).startsWith('intent://facewebmodal/f?href='), 'android facebook facewebmodal');
assert(appUrl('Facebook', fbW, AND).includes('package=com.facebook.katana'), 'android facebook package');
assert(appUrl('Facebook', fbW, IOS) === 'fb://facewebmodal/f?href=' + encodeURIComponent(fbW), 'ios facebook facewebmodal');
assert(appUrl('Location', mapW, AND).includes('package=com.google.android.apps.maps'), 'android maps intent');
assert(appUrl('Location', mapW, IOS) === null, 'ios location stays web (maps web offers app open)');
assert(appUrl('Instagram', igW, WIN) === null, 'desktop stays web');
assert(appUrl('WhatsApp', 'https://wa.me/x', AND) === null, 'wa.me already opens the WhatsApp app');
assert(appUrl('Call', cfg.call, AND) === null, 'tel: opens the dialer natively');
assert(appUrl('Email', 'mailto:' + cfg.email, IOS) === null, 'mailto: opens the mail app natively');
assert(js.includes('visibilitychange'), 'fallback timer cancelled when the app opens');
console.log('app deep links ok');

// Live status (Asia/Kolkata) + manual override. Times below are UTC instants; IST = UTC+5:30.
const at = (iso) => new Date(iso);
const S = (iso, c) => shopStatus(Object.assign({}, cfg, c || {}), at(iso));
// Sunday 29 Nov 2026 13:30 IST = 08:00Z -> closed, next Monday 9:30
let r = S('2026-11-29T08:00:00Z'); assert(!r.open && r.text === 'Closed now' && /Kal 9:30 AM/.test(r.sub), 'Sunday closed, opens tomorrow (Monday)');
// Monday 30 Nov 10:00 IST = 04:30Z -> open until 2 PM
r = S('2026-11-30T04:30:00Z'); assert(r.open && r.text === 'Open now' && /2:00 PM/.test(r.sub), 'weekday morning open');
// Monday 14:30 IST = 09:00Z -> closed, reopens today 4:30 PM
r = S('2026-11-30T09:00:00Z'); assert(!r.open && /Aaj 4:30 PM/.test(r.sub), 'afternoon break closed');
// Monday 20:30 IST = 15:00Z -> closed, reopens tomorrow
r = S('2026-11-30T15:00:00Z'); assert(!r.open && /Kal 9:30 AM/.test(r.sub), 'evening closed, opens tomorrow');
// Saturday 20:30 IST -> opens Monday (Sunday closed)
r = S('2026-11-28T15:00:00Z'); assert(!r.open && /Somvar 9:30 AM/.test(r.sub), 'Saturday night skips Sunday');
// Timezone: 20:00 IST boundary and a UTC-late-evening instant that is already next day in IST
r = S('2026-11-30T14:30:00Z'); assert(!r.open, '20:00 IST is closed');
r = S('2026-11-30T19:00:00Z'); // 00:30 IST Tuesday
assert(/Aaj 9:30 AM/.test(r.sub), '00:30 IST Tuesday -> opens today 9:30');
// Overrides beat the schedule
r = S('2026-11-29T08:00:00Z', { override: { state: 'open', date: '2026-11-29', note: 'Aaj Sunday ko bhi khuli hai' } });
assert(r.open && r.manual && /Sunday/.test(r.sub), 'open override on Sunday');
r = S('2026-11-30T04:30:00Z', { override: { state: 'closed', date: '', note: 'Aaj chhutti' } });
assert(!r.open && r.manual && r.sub === 'Aaj chhutti', 'closed override on weekday');
r = S('2026-11-30T04:30:00Z', { override: { state: 'open', date: '2026-11-29', note: 'x' } });
assert(r.open && !r.manual, 'dated override expires after its day');
assert(cfg.override && (
  cfg.override.state === 'auto' ||
  ((cfg.override.state === 'open' || cfg.override.state === 'closed') && /^\d{4}-\d{2}-\d{2}$/.test(cfg.override.date || ''))
), 'shipped config uses auto schedule or a date-scoped override');
console.log('shop status ok');
