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

for (const k of ['whatsapp', 'email', 'landline', 'call', 'call_label', 'instagram', 'facebook', 'website', 'maps', 'offers', 'hours']) {
  assert(k in cfg, 'config key missing: ' + k);
}
assert(/^91\d{10}$/.test(cfg.whatsapp), 'whatsapp in config is international format, digits only');
assert(cfg.landline === 'tel:+915322972822', 'landline unchanged');
// Owner instruction 29 Nov 13:29: Call button on /link/ uses his mobile; timings shown on the page.
// The landline-only rule keeps applying to the HOMEPAGE only (homepage-contact.test.js owns that).
assert(cfg.call === 'tel:+919235939809', 'call button uses owner mobile per his 13:29 instruction');
assert(Array.isArray(cfg.hours) && cfg.hours.length === 2, 'shop hours present');
assert(/Closed|बंद/.test(cfg.hours[1].t), 'Sunday closed shown');
assert(html.includes('id="hours-list"') && js.includes('hours-list'), 'hours panel rendered');
assert(js.includes('dy!==0&&((mn>=570&&mn<840)||(mn>=990&&mn<1200))'), 'live open/closed status matches stated hours');
assert(Array.isArray(cfg.offers), 'offers is an array');
assert(js.includes('wa.me/'), 'WhatsApp deep link built in JS');
assert(js.includes('formsubmit.co/ajax/'), 'document/inquiry endpoint present');
assert(!/9336557781/.test(html + js + JSON.stringify(cfg)), 'no other mobile numbers');
// The number appears only as link targets / JS-built subtitles, never hard-coded in HTML copy.
assert(!html.includes(cfg.whatsapp.slice(2)), 'whatsapp number never printed in HTML copy');
console.log('link-page ok');

// App deep links: every button opens the dedicated app on tap, web fallback (owner ask 29 Nov 13:28).
const { appUrl } = require(process.cwd() + '/link/link.js');
const AND = 'Mozilla/5.0 (Linux; Android 13)', IOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', WIN = 'Mozilla/5.0 (Windows NT 10.0)';
const igW = cfg.instagram, fbW = cfg.facebook, mapW = cfg.maps;
assert(appUrl('Instagram', igW, AND).startsWith('intent://user?username=prayagijanseva#Intent;scheme=instagram;package=com.instagram.android;'), 'android instagram intent');
assert(appUrl('Instagram', igW, AND).includes('browser_fallback_url=' + encodeURIComponent(igW)), 'android instagram web fallback');
assert(appUrl('Instagram', igW, IOS) === 'instagram://user?username=prayagijanseva', 'ios instagram scheme');
assert(appUrl('Facebook', fbW, AND).startsWith('intent://facewebmodal/f?href='), 'android facebook facewebmodal');
assert(appUrl('Facebook', fbW, AND).includes('package=com.facebook.katana'), 'android facebook package');
assert(appUrl('Facebook', fbW, IOS) === 'fb://facewebmodal/f?href=' + encodeURIComponent(fbW), 'ios facebook facewebmodal');
assert(appUrl('Location', mapW, AND).includes('package=com.google.android.apps.maps'), 'android maps intent');
assert(appUrl('Location', mapW, IOS) === null, 'ios location stays web (maps web offers app open)');
assert(appUrl('Instagram', igW, WIN) === null, 'desktop stays web');
assert(appUrl('WhatsApp', 'https://wa.me/x', AND) === null, 'wa.me already opens the WhatsApp app');
assert(appUrl('Call', cfg.landline, AND) === null, 'tel: opens the dialer natively');
assert(appUrl('Email', 'mailto:' + cfg.email, IOS) === null, 'mailto: opens the mail app natively');
assert(js.includes('visibilitychange'), 'fallback timer cancelled when the app opens');
console.log('app deep links ok');
