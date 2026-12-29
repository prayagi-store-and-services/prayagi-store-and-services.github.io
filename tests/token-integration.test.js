'use strict';
// Token & booking intake rules inside the business website + staff panel:
// - Customers never sign in with Google, email, or password on /token/ or /#booking.
// - Indian mobile (10 digits starting 6-9) is strictly required for customers.
// - Staff walk-ins may still omit mobile when issued from /staff/.
const fs = require('node:fs');
const assert = require('node:assert/strict');

const TOKEN_URL = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';

const home = fs.readFileSync('index.html', 'utf8');
const bookingJs = fs.readFileSync('booking.js', 'utf8');
const tokenJs = fs.readFileSync('token/token.js', 'utf8');
const tokenHtml = fs.readFileSync('token/index.html', 'utf8');
const siteCss = fs.readFileSync('assets/site-2026.css', 'utf8');
const staffHtml = fs.readFileSync('staff/index.html', 'utf8');
const staffJs = fs.readFileSync('staff/staff.js', 'utf8');
const appJs = fs.readFileSync('app/app-firebase.js', 'utf8');
const counterJs = fs.readFileSync('firebase/token-counter.js', 'utf8');
const rules = fs.readFileSync('firestore.rules', 'utf8');
const linkJs = fs.readFileSync('link/link.js', 'utf8');
const linkCfg = JSON.parse(fs.readFileSync('link/link-config.json', 'utf8'));
const codeGs = fs.readFileSync('apps-script/Code.gs', 'utf8');
const tokensGs = fs.readFileSync('apps-script/Tokens.gs', 'utf8');
const tokenAppGs = fs.readFileSync('apps-script/token/Tokens.gs', 'utf8');

// --- public website: the local token page, entered from the hero and the token panel ---
assert.equal((home.match(/href="token\/"/g) || []).length, 2,
  'homepage links the local token page exactly twice (hero and token panel)');
assert(home.includes('<section class="token-panel" id="token">'), 'token panel section present');
assert(/\.token-panel\b[^{]*\{/.test(siteCss), 'token panel styles present (assets/site-2026.css)');

// --- token page: Firestore, NO Google sign-in, Indian mobile required, Step B OTP wired ---
assert(/runTransaction\(/.test(tokenJs), 'token page issues tokens in a Firestore transaction');
assert(/doc\(db, 'tokens'/.test(tokenJs), 'token page writes the tokens collection');
assert(/doc\(db, 'queue_status'/.test(tokenJs), 'token page updates the live queue document');
assert(!/script\.google\.com/.test(tokenJs), 'token page no longer posts to the Apps Script backend');
assert(!/googleSignIn|watchAuthState/.test(tokenJs), 'token page requires no Google sign-in or login gate');
assert(!/id="guest-bar"|id="gsi-slot"|id="user-bar"/.test(tokenHtml), 'token page removes login bars');
assert(/<input[^>]*id="mobile"[^>]*required/.test(tokenHtml), 'token page requires mobile input');
assert(/isValidIndianMobile/.test(tokenJs) && /lastTokenId:\s*tokenId/.test(tokenJs), 'token page enforces Indian mobile and atomic lastTokenId');
assert(/signInWithOtpToken/.test(tokenJs) && /verifyOtpGuarded/.test(tokenJs), 'token page wires Step B OTP custom token verification');
assert(/default-src 'none'/.test(tokenHtml) && /script-src[^;]*'self'/.test(tokenHtml), 'token page keeps its strict CSP');
assert(!/script-src[^;]*'unsafe-inline'/.test(tokenHtml), 'token page CSP forbids inline scripts');

// --- homepage booking: NO Google sign-in, Indian mobile required, Step B OTP wired ---
assert(!/googleSignIn|watchAuthState/.test(bookingJs), 'homepage booking requires no Google sign-in gate');
assert(/isValidMobile/.test(bookingJs), 'homepage booking strictly enforces Indian mobile');
assert(/signInWithOtpToken/.test(bookingJs) && /verifyOtpGuarded/.test(bookingJs), 'homepage booking wires Step B OTP custom token verification');

// --- firestore.rules security invariants ---
assert(/function isOtpGateLive\(\)/.test(rules), 'firestore.rules defines Step A/B OTP gate switch');
assert(/function isValidIndianMobile\(m\)[\s\S]*\^\[6-9\]\[0-9\]\{9\}\$/.test(rules), 'firestore.rules enforces 10-digit 6-9 mobile pattern');
assert(/existsAfter\(\/databases\/\$\(database\)\/documents\/tokens\/\$\(tokenId\)\)/.test(rules), 'queue_status requires atomic token creation');
assert(/resource\.data\.todayOpen == true/.test(rules), 'queue_status customer updates require open queue');
/* Owner order 29 Dec 2026: pending / no show / remark / 3 token per mobile per day. */
assert(/match \/token_counts\/\{countId\}/.test(rules), 'rules me 3-token counter collection hai');
assert(/request\.resource\.data\.count <= 3/.test(rules), 'counter 3 se upar nahi ja sakta');
/* 29 Dec 2026 security audit: pehle yahan getAfter(...).count <= 3 tha, jo
   hamesha sach hota tha (counter 3 se upar ja hi nahi sakta) - 4th token rules se
   kabhi nahi rukta tha. Ab maujooda counter value dekhi jati hai. */
assert(/get\(\/databases\/\$\(database\)\/documents\/token_counts\/\$\(request\.resource\.data\.date \+ '_' \+ request\.resource\.data\.mobile\)\)\.data\.count < 3/.test(rules),
  '3-token limit rule me sach me lagti hai (count < 3)');
assert(!/getAfter\(\/databases\/\$\(database\)\/documents\/token_counts/.test(rules),
  'purana always-true getAfter check wapas nahi aaya');
/* token_counts par auth: public poisoning band. */
assert(/allow get: if isSignedIn\(\) && isValidId\(countId\)/.test(rules), 'counter padhne ke liye login chahiye');
assert(!/allow get: if true;\s*\n\s*allow list: if isStaff\(\);/.test(rules), 'counter public read nahi hai');
assert(/isOtpVerifiedFor\(request\.resource\.data\.mobile\) \|\| isStaffOtp\(\) \|\| isStaff\(\)/.test(rules),
  'counter likhne par staff/OTP auth lagti hai (doosre ke number ka counter koi nahi chhed sakta)');
assert(/'pending', 'no_show', 'carried'/.test(rules), 'naye status rules me allowed hain');
assert(/hasOnly\(\['status', 'paid', 'note', 'remark', 'carriedTo', 'updatedAt'\]\)/.test(rules), 'staff update allowlist me remark/carriedTo hai');
assert(/status: 'pending'/.test(staffJs) && /status: 'no_show'/.test(staffJs), 'staff panel pending aur no show likhta hai');
assert(/askRemark\(/.test(staffJs), 'pending par karan (remark) poocha jata hai');
assert(/callToken\(t, bCall\)/.test(staffJs), 'Call button par awaaz khud bajti hai');
assert(/carriedFrom:/.test(staffJs), 'pending token agle din carry forward hota hai');
assert(/bumpTokenCount\(db/.test(tokenJs) && /bumpTokenCount\(db/.test(appJs) && /bumpTokenCount\(db/.test(staffJs),
  'counter token banne ke baad likha jata hai (best effort)');
assert(/readTokenCount/.test(tokenJs) && /readTokenCount/.test(appJs), 'limit counter padh ke lagti hai');
/* 29 Dec 2026 ka sabak: rules deploy hone se pehle counter write fail hui aur
   token transaction ke andar hone se naya token hi nahi bana. Counter ab
   transaction ke andar nahi hona chahiye. */
assert(!/tx\.set\(countRef/.test(tokenJs + appJs + staffJs), 'counter token transaction ke andar nahi hai');
assert(/catch \(err\) \{[\s\S]{0,120}token count write failed/.test(counterJs), 'counter fail ho to token par asar nahi (warning)');

// --- link-in-bio page: still the old token app, unchanged ---
assert(linkCfg.token === TOKEN_URL + '?src=website', 'link-config carries the token URL with src=website');
assert(linkJs.includes("['Token',cfg.token,"), 'link page renders the token button');

// --- staff panel: Firebase portal, same rules ---
assert(staffHtml.includes('staff.js'), 'staff panel loads its script');
assert(/default-src 'none'/.test(staffHtml), 'staff panel CSP starts from none');
assert(!/script-src[^;]*'unsafe-inline'/.test(staffHtml), 'staff panel CSP forbids inline scripts');
assert(!/<script>/.test(staffHtml), 'staff panel keeps scripts external');
assert(/href="\/token\/"/.test(staffHtml), 'staff panel links to the customer token page');
assert(/runTransaction\(/.test(staffJs), 'staff panel issues tokens in a Firestore transaction');
assert(/allowEmptyMobile:\s*true/.test(staffJs), 'staff walk-ins explicitly opt into optional mobile');
assert(/tokens/.test(staffJs), 'staff panel works on the tokens collection');

// --- no key or secret in any browser-side file ---
assert(!/[?&]key=/.test(staffJs + staffHtml + home + tokenJs + bookingJs), 'no API key in any browser-side file');
assert(!/tok-a7f3q9m2zk/.test(staffJs + staffHtml + home + linkJs + JSON.stringify(linkCfg) + codeGs + tokensGs), 'token JSON key never committed');
assert(!/AIza[0-9A-Za-z_-]{20,}/.test(home + tokenJs + bookingJs + staffJs + linkJs), 'no API key string in the browser files');

// --- the Apps Script backends still parse ---
assert(/SpreadsheetApp\.openById/.test(tokensGs), 'staff backend reads the token sheet directly (no API key, no new OAuth scope)');
assert(/doPost = function/.test(tokensGs), 'staff backend wraps doPost instead of editing it');
for (const [name, src] of [['Code.gs', codeGs], ['Tokens.gs', tokensGs], ['token/Tokens.gs', tokenAppGs]]) {
  new Function(src);
  assert(src.length > 200, name + ' looks empty');
}

// --- 25 Dec 2026: no ghost token without a mobile number ---
assert(!/mobile == '' \|\| isValidIndianMobile/.test(rules), 'rules no longer accept an empty mobile for everyone');
assert(/isValidIndianMobile\(request\.resource\.data\.mobile\) \|\| \(isStaff\(\) && request\.resource\.data\.mobile == ''\)/.test(rules),
  'a token needs a real mobile; only staff walk-ins may omit it');
assert(/export function isValidMobile\(raw\) \{\s*return \/\^\[6-9\]\[0-9\]\{9\}\$\//.test(fs.readFileSync('firebase/domain.js', 'utf8')),
  'client mobile validation matches the rules (10 digits, starts 6-9)');

// OTP verification cannot advance to Firestore without a Firebase session.
assert(/if \(!res\.customToken\)[\s\S]*errOtpTokenMissing/.test(tokenJs),
  'token page rejects verified OTP responses without a Firebase custom token');
assert(/signInWithOtpToken\(res\.customToken\)[\s\S]*if \(!uid\)/.test(tokenJs),
  'token page requires a successful Firebase custom-token sign-in');
assert(/userId: otpLive \? verifiedOtpState\.uid : 'guest'/.test(tokenJs),
  'token page never uses guest identity when OTP is configured');
