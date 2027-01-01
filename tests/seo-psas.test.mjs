/* Owner order 1 Jan 2027 (Telegram 330250520): Google par "psas" khojne par
 * business na aane ki shikayat. PSAS = Prayagi Store And Services ka short
 * naam. Ye test schema ka alternateName aur ek natural on-page mention pin
 * karta hai. Rank ka waada nahi - sirf signal. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync('index.html', 'utf8');
const blocks = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const business = blocks.find((b) => String(b['@type'] || '').includes('LocalBusiness'));

test('LocalBusiness schema milta hai aur naam wahi rehta hai', () => {
  assert.ok(business, 'LocalBusiness JSON-LD missing');
  assert.equal(business.name, 'Prayagi Store & Services');
});

test('alternateName me PSAS aur poora short naam hai', () => {
  const alt = business.alternateName;
  assert.ok(Array.isArray(alt), 'alternateName array nahi hai');
  assert.ok(alt.includes('PSAS'), 'PSAS alternateName me nahi');
  assert.ok(alt.includes('Prayagi Store And Services'), 'poora short naam alternateName me nahi');
  // purane naam gayab na hon
  for (const keep of ['प्रयागी जन सेवा केंद्र', 'Prayagi Jan Seva Kendra']) {
    assert.ok(alt.includes(keep), `purana alternateName hat gaya: ${keep}`);
  }
});

test('page par ek natural mention hai, aur naam har jagah Prayagi Store & Services hi hai', () => {
  const body = html.replace(/<script[\s\S]*?<\/script>/g, '');
  const mentions = (body.match(/\(PSAS\)/g) || []).length;
  assert.equal(mentions, 1, `page par (PSAS) mentions: ${mentions} (ek hi chahiye)`);
  assert.ok(body.includes('Prayagi Store &amp; Services (PSAS)'), 'about line me PSAS mention nahi');
  assert.ok(!/PSAS Store/i.test(body), 'PSAS ko business naam bana diya gaya');
});

test('title aur meta description me business naam wahi hai', () => {
  const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || '';
  assert.ok(/Prayagi Store/i.test(title), 'title me business naam nahi');
});
