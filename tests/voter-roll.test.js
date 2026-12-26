/* Offline voter-roll search - the matching rules the card must not break.
 * Run: node tests/voter-roll.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../assets/voter-roll-core.js');

const rows = [
  { n: 'सुनील तिवारी', nr: 'suneel tivaaree', r: 'रामशंकर', rr: 'raamashnkar', t: 'f', a: 51, g: 'm', e: 'AFF7491624', h: '000', s: 1, part: 1,
    k: C.key('सुनील तिवारी'), kl: C.key('सुनील तिवारी', true), rk: C.key('रामशंकर'), rkl: C.key('रामशंकर', true) },
  { n: 'खुशबू यादव', nr: 'khushaboo yaadav', r: 'जीत लाल यादव', rr: 'jeet laal yaadav', t: 'h', a: 25, g: 'f', e: 'AFF7069883', h: '00', s: 5, part: 1,
    k: C.key('खुशबू यादव'), kl: C.key('खुशबू यादव', true), rk: C.key('जीत लाल यादव'), rkl: C.key('जीत लाल यादव', true) },
  { n: 'सुनीता देवी', nr: 'suneeta devee', r: 'रामलाल', rr: 'raamalaal', t: 'h', a: 44, g: 'f', e: 'UP/56/276/0405630', h: '3', s: 9, part: 2,
    k: C.key('सुनीता देवी'), kl: C.key('सुनीता देवी', true), rk: C.key('रामलाल'), rkl: C.key('रामलाल', true) }
];

test('Hindi and English spellings land on the same key', () => {
  assert.equal(C.key('सुनील तिवारी'), C.key('Sunil Tiwari'));
  assert.equal(C.key('सुनील तिवारी'), 'suniltivari');
  assert.equal(C.key('  SUNIL   tiwari '), 'suniltivari');
});

test('transliteration keeps names readable', () => {
  assert.equal(C.translit('सुनील तिवारी'), 'suneel tivaaree');
  assert.equal(C.translit('राम'), 'raam');
});

test('a wrong spelling still finds the name', () => {
  const a = C.search(rows, { mode: 'name', text: 'Sunil Tewari' });
  assert.equal(a[0].row.n, 'सुनील तिवारी');
  assert.ok(a[0].score >= 80);
  const b = C.search(rows, { mode: 'name', text: 'sunil tiwary' });
  assert.equal(b[0].row.n, 'सुनील तिवारी');
  const c = C.search(rows, { mode: 'name', text: 'सुनील तिवारी' });
  assert.equal(c[0].kind, 'exact');
});

test('half a name still finds it', () => {
  const r = C.search(rows, { mode: 'name', text: 'tiwari' });
  assert.equal(r[0].row.n, 'सुनील तिवारी');
});

test('relative name search uses the father/husband field', () => {
  const r = C.search(rows, { mode: 'rel', text: 'Ramshankar' });
  assert.equal(r.length, 1);
  assert.equal(r[0].row.n, 'सुनील तिवारी');
});

test('EPIC ignores case, spaces and slashes', () => {
  assert.equal(C.search(rows, { mode: 'epic', text: 'aff 7491624' })[0].row.n, 'सुनील तिवारी');
  assert.equal(C.search(rows, { mode: 'epic', text: 'up/56/276/0405630' })[0].row.n, 'सुनीता देवी');
});

test('age comes from the roll date, not today', () => {
  assert.equal(C.ageFromDob('17/04/1995'), 31);
  assert.equal(C.ageFromDob('01-01-2000'), 27);
  assert.equal(C.ageFromDob('2000-12-31'), 26);
  assert.equal(C.ageFromDob('31/12/2026'), 0);
  assert.equal(C.ageFromDob('कुछ नहीं'), null);
});

test('age search shows the exact age first and keeps 2 years either side', () => {
  const r = C.search(rows, { mode: 'age', age: '51' });
  assert.equal(r[0].row.a, 51);
  assert.equal(r[0].kind, 'exact');
  assert.ok(r.every((x) => Math.abs(x.row.a - 51) <= 2));
});

test('part filter keeps other parts out', () => {
  const r = C.search(rows, { mode: 'name', text: 'suneeta', part: '1' });
  assert.equal(r.length, 0);
  const r2 = C.search(rows, { mode: 'name', text: 'suneeta', part: '2' });
  assert.equal(r2.length, 1);
});
