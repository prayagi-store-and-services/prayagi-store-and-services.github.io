'use strict';
// Performance + WCAG guard for the homepage (brief sections 10 and 11).
// Fails if the homepage starts shipping heavy images again, or loses the
// WebP/responsive hero, or the duplicate <dl> comes back.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const html = fs.readFileSync('index.html', 'utf8');

// 1. Hero must offer a WebP source with a responsive srcset and keep a fallback <img>.
const hero = html.match(/<picture>[\s\S]{0,600}?editorial-480\.webp[\s\S]{0,600}?<\/picture>/);
assert(hero, 'hero picture with a WebP srcset is missing');
assert(/type="image\/webp"/.test(hero[0]), 'hero picture has no image/webp source');
assert(/srcset="[^"]*editorial-480\.webp 480w[^"]*editorial-768\.webp 768w/.test(hero[0]), 'hero srcset lost its 480w/768w candidates');
assert(/<img [^>]*src="assets\/editorial-960\.jpg"/.test(hero[0]), 'hero fallback <img> removed');
assert(/width="959" height="1198"/.test(hero[0]), 'hero lost its intrinsic size (CLS guard)');

// 2. No local image referenced by the homepage may be larger than 400 KB.
const refs = new Set();
for (const m of html.matchAll(/(?:src|srcset|data-full)="([^"]+)"/g)) {
  for (const part of m[1].split(',')) {
    const file = part.trim().split(/\s+/)[0];
    if (!file || /^(https?:)?\/\//.test(file) || file.startsWith('data:')) continue;
    if (/\.(jpg|jpeg|png|webp|avif|gif)$/i.test(file)) refs.add(file);
  }
}
assert(refs.size > 0, 'no local images found in index.html');
const heavy = [];
let total = 0;
for (const ref of refs) {
  const p = ref.replace(/^\//, '');
  if (!fs.existsSync(p)) continue; // other pages/assets are checked by their own tests
  const size = fs.statSync(p).size;
  total += size;
  if (size > 400 * 1024) heavy.push(`${p} ${Math.round(size / 1024)} KB`);
}
assert.deepEqual(heavy, [], `homepage ships images over 400 KB: ${heavy.join(', ')}`);
// Budget covers every image the homepage can reference, including <picture> fallbacks
// and lightbox originals; what a browser actually downloads is ~85 KB (see docs audit).
assert(total < 1200 * 1024, `homepage image payload too heavy: ${Math.round(total / 1024)} KB`);

// 3. Registered-ID panel must keep one <dl>, not the nested duplicate.
assert(!/<dl class="file-facts"><dl class="file-facts">/.test(html), 'duplicate <dl class="file-facts"> is back');

// 4. Structured data must not advertise cash payment (brief section 6).
assert(!/"paymentAccepted":"[^"]*Cash/i.test(html), 'structured data advertises cash payment again');

// 5. The top strip must sit inside a landmark (axe "region" rule).
assert(/class="topstrip"[^>]*role="region"/.test(html), 'top strip is outside any landmark');

console.log('image-weight: ok');
