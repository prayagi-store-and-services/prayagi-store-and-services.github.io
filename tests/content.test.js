// Content CMS: server-side validation, publish filtering, admin-only routing, fallback content hygiene.
const fs = require('node:fs'), assert = require('node:assert/strict');
const code = fs.readFileSync('apps-script/Code.gs', 'utf8'), content = fs.readFileSync('apps-script/Content.gs', 'utf8');

// 1. Every content write/list action is behind admin_() and a session; only 'content' GET is public.
for (const a of ['contentList', 'contentSave', 'contentSetStatus', 'contentDelete'])
  assert(new RegExp("case '" + a + "': return out_\\(admin_\\(s\\) \\|\\|").test(code), a + ' must be admin-only');
const postStart = code.indexOf('function doPost'), pre = code.slice(postStart, code.indexOf('var s = session_(b.token)'));
assert(!/content[A-Z]/.test(pre), 'no content action may run before the session check');
assert(/a === 'content'/.test(code.slice(0, postStart)), 'public GET content missing');

// 2. Load the functions with stubs and exercise them.
const rows = [['id', 'kind', 'data', 'status', 'updated', 'by']], cache = {}, audits = [];
const sh = { getDataRange: () => ({ getValues: () => rows.map(r => r.slice()) }), appendRow: r => rows.push(r),
  getRange: (r, c, n, m) => ({ setValues: v => { rows[r - 1] = v[0]; }, setValue: v => { rows[r - 1][c - 1] = v; } }), deleteRow: i => rows.splice(i - 1, 1) };
const env = { sheet_: () => sh, audit_: (a, b, c) => audits.push([a, b, c]), rand_: (() => { let c = 0; return () => 'x' + (c++); })(), validEmail_: v => /^[^@\s]+@[^@\s]+\.[a-z]+$/.test(v),
  CacheService: { getScriptCache: () => ({ get: k => cache[k], put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
  Utilities: { formatDate: () => '2026-11-30' } };
const f = new Function(...Object.keys(env), content + '; return {contentSave_, contentSetStatus_, contentDelete_, contentPublic_, contentList_, validateContent_};')(...Object.values(env));
const S = { email: 'admin@example.com' };
assert.equal(f.contentSave_({ kind: 'service', data: { title: '', text: 'x' } }, S).ok, false);
assert.equal(f.contentSave_({ kind: 'bogus', data: {} }, S).ok, false);
assert.equal(f.contentSave_({ kind: 'social', data: { platform: 'facebook', url: 'http://facebook.com/x' } }, S).ok, false, 'http rejected');
assert.equal(f.contentSave_({ kind: 'social', data: { platform: 'facebook', url: 'https://evil.example/x' } }, S).ok, false, 'wrong host rejected');
assert.equal(f.contentSave_({ kind: 'social', data: { platform: 'instagram', url: 'https://www.instagram.com/prayagijanseva/' } }, S).ok, true);
assert.equal(f.contentSave_({ kind: 'gallery', data: { image: 'assets/gallery/a.jpg', alt: '' } }, S).ok, false, 'alt required');
assert.equal(f.contentSave_({ kind: 'gallery', data: { image: 'javascript:alert(1)', alt: 'x' } }, S).ok, false);
assert.equal(f.contentSave_({ kind: 'hero', data: { headline: 'H', ctaLink: 'javascript:alert(1)' } }, S).ok, false);
assert.equal(f.contentSave_({ kind: 'notice', data: { title: 'T', date: '30-11-2026' } }, S).ok, false);
const n = f.contentSave_({ kind: 'notice', data: { title: 'Closed Sunday', text: 'x', date: '2026-11-29' } }, S);
assert(n.ok && n.status === 'draft');
assert.equal(f.contentPublic_().notices.length, 0, 'drafts are never public');
assert.equal(f.contentSetStatus_({ id: n.id, status: 'published' }, S).ok, true);
assert.equal(f.contentPublic_().notices.length, 1);
assert.equal(f.contentSetStatus_({ id: n.id, status: 'draft' }, S).ok, true);
assert.equal(f.contentPublic_().notices.length, 0, 'unpublish removes it (cache busted)');
assert.equal(f.contentDelete_({ id: n.id }, S).ok, true);
assert.equal(f.contentList_().items.some(i => i.id === n.id), false);
assert(audits.length >= 4, 'writes are audited');
// A hand-edited bad row cannot be published.
rows.push(['bad1', 'social', JSON.stringify({ platform: 'facebook', url: 'http://x' }), 'draft', '', '']);
assert.equal(f.contentSetStatus_({ id: 'bad1', status: 'published' }, S).ok, false);

// 3. Fallback content: valid, https links only, no mobile number, no Aadhaar/banking ads, no prices.
const fb = JSON.parse(fs.readFileSync('content.json', 'utf8'));
const txt = JSON.stringify(fb);
assert(!/9235939809|9336557781/.test(txt), 'no mobile numbers');
assert(!/आधार|aadhaar|bank|बैंक/i.test(txt), 'no Aadhaar/banking ads');
assert(!/₹|rs\.? ?\d/i.test(txt), 'no prices without owner approval');
for (const s of fb.social) assert(/^https:\/\//.test(s.url));
assert(fb.services.length >= 5 && fb.hours.length >= 1);
console.log('content tests passed');
