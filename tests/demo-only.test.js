'use strict';
// Test (b): demo rows exist only for ?demo=1. A production page load must never
// show a made-up customer, token or status.
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const src = fs.readFileSync('board.js', 'utf8');

// Static shape: the sample rows sit inside the DEMO branch and nowhere else.
const demoAt = src.indexOf('if (DEMO) {');
assert(demoAt > 0, 'demo branch exists');
const demoEnd = src.indexOf('return;', demoAt);
const demoBlock = src.slice(demoAt, demoEnd);
assert(demoBlock.includes('demo rows'), 'demo branch labels its rows as demo');
for (const sample of ['Xerox', 'Voter ID \u0938\u0947\u0935\u093e', '\u0905\u0928\u094d\u092f / Other']) {
  assert(demoBlock.includes(sample), 'sample row lives inside the demo branch: ' + sample);
  assert(src.indexOf(sample) >= demoAt, 'no sample service outside the demo branch: ' + sample);
}
// Every hardcoded row object sits inside the demo branch.
const outside = src.slice(0, demoAt) + src.slice(demoEnd);
assert(!/\{\s*n:\s*\d+\s*,/.test(outside), 'no hardcoded token row outside the demo branch');

// Runtime: run board.js twice with a tiny DOM stub, with and without ?demo=1.
function load(search, fetchResult) {
  const rows = [];
  function el(tag) {
    return {
      tagName: tag, className: '', textContent: '', children: [],
      appendChild(c) { this.children.push(c); return c; },
      get style() { return {}; }
    };
  }
  const box = el('div');
  const note = el('p');
  box.appendChild = function (c) { rows.push(c); this.children.push(c); return c; };
  const document = {
    hidden: false,
    getElementById: (id) => (id === 'board-rows' ? box : id === 'board-note' ? note : null),
    createElement: el,
    addEventListener: () => {}
  };
  const ctx = {
    document,
    location: { search },
    setInterval: () => 0,
    fetch: () => Promise.resolve({ json: () => Promise.resolve(fetchResult) }),
    JSON, String, Promise, RegExp, console
  };
  vm.createContext(ctx);
  vm.runInContext(src, ctx);
  return { rows, note, box };
}

(async () => {
  // Production: empty queue from the server, nothing invented.
  const prod = load('', { ok: true, updated: '06:00 PM', tokens: [] });
  await new Promise((r) => setTimeout(r, 10));
  const flat = (rows) => rows.map((r) => [r.textContent, ...(r.children || []).map((c) => c.textContent)].join(' ')).join(' | ');
  const prodText = flat(prod.rows);
  assert(!/Xerox|Voter ID|CM \u0915\u092e\u0932/.test(prodText), 'production page shows no sample service: ' + prodText);
  assert(!/[0-9]/.test(prodText), 'production page shows no sample token: ' + prodText);
  assert(prodText.includes('\u091f\u094b\u0915\u0928 \u0928\u0939\u0940\u0902'), 'empty queue says so honestly: ' + prodText);

  // Real server rows render as sent, no sample data mixed in.
  const real = load('', { ok: true, updated: '06:00 PM', tokens: [{ n: 7, name: 'D\u2022\u2022\u2022', mobile: '98\u2022\u2022\u2022\u2022\u2022\u202209', service: 'PAN \u2014 \u0928\u092f\u093e', status: 'waiting' }] });
  await new Promise((r) => setTimeout(r, 10));
  const realText = flat(real.rows);
  assert(realText.includes('D\u2022\u2022\u2022') && realText.includes('98\u2022\u2022\u2022\u2022\u2022\u202209'), 'real row rendered: ' + realText);
  assert(!/Xerox/.test(realText), 'no demo row next to real rows: ' + realText);

  // Demo mode: sample rows, clearly labelled.
  const demo = load('?demo=1', { ok: true, tokens: [] });
  const demoText = flat(demo.rows);
  assert(demoText.includes('Xerox'), 'demo mode shows sample rows: ' + demoText);
  assert(/demo/i.test(demo.note.textContent), 'demo mode says demo: ' + demo.note.textContent);

  console.log('demo rows appear only with ?demo=1 (test b) passed');
})();
