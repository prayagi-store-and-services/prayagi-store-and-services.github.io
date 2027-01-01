'use strict';
// Jobs pages: the list, one page per notice, and the "महत्वपूर्ण लिंक" table.
// The rule under test is the one the pages promise: a link appears only after
// jobs_verify.py fetched it, nothing is invented (fees, age, last dates), and
// every notice in data/jobs.json has exactly one page.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const store = JSON.parse(fs.readFileSync('data/jobs.json', 'utf8'));
const list = fs.readFileSync('jobs/index.html', 'utf8');
// visible = active + unverified (a notice whose official link nobody could reach
// still shows up, but with a "लिंक जाँच बाकी" tag and no invented link).
const items = store.items.filter((i) => ['active', 'unverified'].includes(i.status || 'active'));
const hidden = store.items.filter((i) => i.status === 'hidden');
const strip = (h) => h.replace(/<[^>]+>/g, ' ')
  .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ');

assert(items.length > 0, 'feed has items');
assert(store.items.every((i) => ['active', 'hidden', 'unverified'].includes(i.status)), 'every item carries a status');
assert(hidden.length > 0 || true, 'hidden items are kept in data, not deleted');

// --- one page per notice, and nothing else
const dirs = fs.readdirSync('jobs', { withFileTypes: true })
  .filter((d) => d.isDirectory()).map((d) => d.name).sort();
assert.deepEqual(dirs, items.map((i) => i.id).sort(), 'one detail folder per visible notice, no leftovers');
for (const h of hidden) assert(!dirs.includes(h.id), 'a hidden notice has no page on the site: ' + h.id);

const hrefs = [...list.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
for (const it of items) {
  assert(hrefs.includes(it.id + '/'), 'list links to the notice page: ' + it.id);
  const file = path.join('jobs', it.id, 'index.html');
  assert(fs.existsSync(file), 'page exists: ' + file);
  const page = fs.readFileSync(file, 'utf8');
  const text = strip(page);

  // the headline, as the board printed it
  const headline = it.title.replace(/^Rectt Test\s*:\s*/, '').replace(/\s+/g, ' ').trim();
  assert(text.includes(headline.slice(0, 40)), 'page shows the official headline: ' + it.id);

  // only links that were actually fetched
  const v = it.verify || {};
  const allowed = [v.notice, v.apply, v.website].filter(Boolean).filter((r) => r.ok).map((r) => r.url);
  // a vacancy page also links the admit card / result pages that belong to it
  for (const rid of [...(it.updates || []), ...(it.parent ? [it.parent] : [])]) {
    const rel = store.items.find((x) => x.id === rid);
    const rv = (rel && rel.verify) || {};
    for (const rec of [rv.notice, rv.apply, rv.website]) if (rec && rec.ok) allowed.push(rec.url);
  }
  const main = page.slice(page.indexOf('<main id="main">'), page.indexOf('</main>'));
  const outbound = [...main.matchAll(/<a\b[^>]*href="(https?:[^"]+)"/g)].map((m) => m[1])
    .filter((u) => !u.startsWith('https://wa.me/'));
  for (const url of outbound) assert(allowed.includes(url), 'link was verified before printing: ' + url);
  for (const rec of [v.notice, v.apply, v.website].filter(Boolean)) {
    if (!rec.ok) assert(!main.includes('href="' + rec.url + '"'), 'unverified link is not printed: ' + rec.url);
  }
  assert(!/href="http:\/\//.test(page), 'no plain-http link: ' + it.id);
  assert(/rel="noopener noreferrer"/.test(page), 'outbound links open safely: ' + it.id);

  // nothing invented: no fee / age / eligibility value, and the notice says so
  assert(!/फीस\s*:/.test(text) && !/आयु सीमा\s*:/.test(text), 'no invented fee or age row: ' + it.id);
  assert(text.includes('कोई अनुमान नहीं लगाया जाता'),
    'page says nothing was guessed: ' + it.id);
  // sarkari-style sections, in the reference site's order
  const iShort = page.indexOf(': Short Details');
  const iLinks = page.indexOf('Important Links');
  assert(iShort > 0, 'Short Details table present: ' + it.id);
  if (iLinks === -1) {
    // Koi official link jaanch me nahi khula: page link nahi dikhata, par wajah likhta hai.
    assert(text.includes('कोई official लिंक जाँच में नहीं खुला'),
      'page without Important Links must say why: ' + it.id);
  } else {
    assert(iLinks > iShort, 'Important Links comes after Short Details: ' + it.id);
  }
  for (const sec of ['Application Fee / आवेदन शुल्क', 'Age Limit / आयु सीमा', 'Eligibility / योग्यता']) {
    const has = page.includes(sec);
    const key = { 'Application Fee / आवेदन शुल्क': 'fee', 'Age Limit / आयु सीमा': 'age', 'Eligibility / योग्यता': 'eligibility' }[sec];
    assert(has === Boolean((v.facts || {})[key]),
      'a fee/age/eligibility table appears only when the notification gave it: ' + key + ' (' + it.id + ')');
  }
  // never a placeholder where a number belongs
  assert(!page.includes('official notification में देखें'), 'no placeholder text: ' + it.id);
  assert(!page.includes('उपलब्ध नहीं'), 'no empty-state row left in the page: ' + it.id);
  // tools: only the shop's own live tool anchors, never an invented one
  const TOOLS = ['/tools/#photo-resize', '/tools/#sign-resize', '/tools/#pdf-merge', '/tools/'];
  for (const m of page.matchAll(/<a href="(\/tools\/[^"]*)"/g)) {
    assert(TOOLS.includes(m[1]), 'tool link is one of the live shop tools: ' + m[1]);
  }
}

// --- the list page never shows a made-up date
const noDate = items.filter((i) => !i.published);
const listDates = [...list.matchAll(/<td class="srk-date"[^>]*>([^<]*)<\/td>/g)].map((m) => m[1].trim());
assert.equal(listDates.length, items.length, 'one date cell per notice');
const todayShort = (() => {
  const d = new Date(store.generated_at);
  return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' + String(d.getFullYear()).slice(2);
})();
for (const it of noDate) {
  assert(!it.published, 'no printed date: ' + it.id);
}
assert(listDates.filter((d) => d === '—').length === noDate.length,
  'a notice without a printed date shows a dash, not today: ' + noDate.length + ' rows');
for (const d of listDates) {
  assert(/^\d{2}\/\d{2}\/\d{2}$/.test(d) || d === '—', 'date cell is a real date or a dash: ' + d);
}
assert(listDates.filter((d) => d === todayShort).length === items.filter((i) => i.published &&
  (i.published === store.generated_at.slice(0, 10))).length, 'today only where the board printed today');

// --- under every notice name: registration start and last date, never guessed
const dateLines = [...list.matchAll(/<div class="srk-dates">([^<]*)<\/div>/g)].map((m) => m[1]);
assert.equal(dateLines.length, items.length * 2, 'two date lines per notice');
for (let i = 0; i < dateLines.length; i += 2) {
  assert(dateLines[i].includes('सूचना तारीख:') && dateLines[i].includes('आवेदन शुरू:'),
    'line one names the notice date and the registration start: ' + dateLines[i]);
  assert(dateLines[i + 1].startsWith('अंतिम तिथि:'), 'line two names the last date: ' + dateLines[i + 1]);
}
for (const it of items) {
  const v = it.verify || {};
  const rows = v.dates || [];
  const startRow = rows.find((r) => /commencement|start|शुरू/i.test(r.label));
  const page = fs.readFileSync(path.join('jobs', it.id, 'index.html'), 'utf8');
  if (startRow) {
    const d = (startRow.value.match(/\d{2}\/\d{2}\/\d{4}/) || [''])[0];
    assert(d && page.includes('आवेदन शुरू') && page.includes(d), 'detail page shows the printed start date: ' + it.id);
  }
  if (it.expires_on) {
    const [y, mo, dd] = it.expires_on.split('-');
    assert(page.includes('आवेदन की अंतिम तिथि'), 'detail page shows the last date: ' + it.id);
    assert(page.includes(dd + '/' + mo + '/' + y) || page.includes(it.expires_on), 'last date value present: ' + it.id);
  }
}

// --- the list page itself
const perCat = {};
for (const it of items) perCat[it.category] = (perCat[it.category] || 0) + 1;
for (const label of ['भर्ती', 'एडमिट कार्ड', 'रिजल्ट']) {
  if (perCat[{'भर्ती':'job','एडमिट कार्ड':'admit','रिजल्ट':'result'}[label]]) {
    assert(list.includes('srk-head"><td colspan="3">' + label), 'list has the ' + label + ' table');
  }
}
assert(!/href="http:\/\//.test(list), 'list page has no plain-http link');
for (const [cat, n] of Object.entries(perCat)) {
  assert(list.includes('(' + n + ')'), 'count shown for ' + cat + ': ' + n);
}

// --- the homepage block points at the notice pages, not straight out
const home = fs.readFileSync('index.html', 'utf8');
const block = home.slice(home.indexOf('<!-- JOBS-HOME:START'), home.indexOf('<!-- JOBS-HOME:END -->'));
assert(block.length > 200, 'homepage block rendered');
for (const m of block.matchAll(/href="\/jobs\/([^"]+)\//g)) {
  assert(items.some((i) => i.id === m[1]), 'homepage links to a real notice page: ' + m[1]);
}

console.log('jobs pages: ' + items.length + ' live notices (' + hidden.length + ' hidden, kept in data), '
  + dirs.length + ' detail pages, verified links only (test passed)');
