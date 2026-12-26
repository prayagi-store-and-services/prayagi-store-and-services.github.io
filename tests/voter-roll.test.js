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
  const a = C.search(rows, { name: 'Sunil Tewari' }).list;
  assert.equal(a[0].row.n, 'सुनील तिवारी');
  assert.equal(a[0].hit.name, true);
  const b = C.search(rows, { name: 'sunil tiwary' }).list;
  assert.equal(b[0].row.n, 'सुनील तिवारी');
  const c = C.search(rows, { name: 'सुनील तिवारी' }).list;
  assert.equal(c[0].row.n, 'सुनील तिवारी');
});

test('half a name still finds it', () => {
  const r = C.search(rows, { name: 'tiwari' }).list;
  assert.equal(r[0].row.n, 'सुनील तिवारी');
});

test('relative name narrows the same list', () => {
  const r = C.search(rows, { rel: 'Ramshankar' }).list;
  assert.equal(r.length, 1);
  assert.equal(r[0].row.n, 'सुनील तिवारी');
  assert.equal(r[0].hit.rel, true);
});

test('fields combine with AND', () => {
  const only = C.search(rows, { name: 'suneel' }).list;
  assert.ok(only.length >= 1);
  const both = C.search(rows, { name: 'suneel', age: '51' }).list;
  assert.equal(both.length, 1);
  assert.equal(both[0].row.n, 'सुनील तिवारी');
  assert.equal(both[0].hit.age, 'exact');
  const none = C.search(rows, { name: 'suneel', rel: 'ramlal' }).list;
  assert.equal(none.length, 0);
});

test('EPIC is exact and says when nothing matches', () => {
  assert.equal(C.search(rows, { epic: 'aff 7491624' }).list[0].row.n, 'सुनील तिवारी');
  assert.equal(C.search(rows, { epic: 'up/56/276/0405630' }).list[0].row.n, 'सुनीता देवी');
  const miss = C.search(rows, { epic: 'ZZZ0000000' });
  assert.equal(miss.list.length, 0);
  assert.equal(miss.epicMiss, true);
});

test('EPIC formats from the roll are accepted, junk is not', () => {
  // the roll has exactly two shapes: AFF7491624 (7687) and UP/56/276/0405630 (1059)
  assert.equal(C.epicKind('AFF7491624').ok, true);
  assert.equal(C.epicKind('aff 7491624').ok, true);
  assert.equal(C.epicKind('AFF-7491624').kind, 'std');
  assert.equal(C.epicKind('UP/56/276/0405630').kind, 'series');
  assert.equal(C.epicKind('up 56 276 0405630').norm, 'UP/56/276/0405630');
  assert.equal(C.epicKind('UP562760405630').norm, 'UP/56/276/0405630');
  assert.equal(C.epicKind('AFF').ok, false);
  assert.equal(C.epicKind('12/34').ok, false);
  assert.equal(C.epicKind('---').ok, false);
  assert.equal(C.epicKind('').ok, false);
});

test('a series EPIC typed without slashes still finds the voter', () => {
  const r = C.search(rows, { epic: 'UP562760405630' }).list;
  assert.equal(r.length, 1);
  assert.equal(r[0].row.n, 'सुनीता देवी');
});

test('age comes from the roll date, not today', () => {
  assert.equal(C.ageFromDob('17/04/1995'), 31);
  assert.equal(C.ageFromDob('01-01-2000'), 27);
  assert.equal(C.ageFromDob('2000-12-31'), 26);
  assert.equal(C.ageFromDob('31/12/2026'), 0);
  assert.equal(C.ageFromDob('कुछ नहीं'), null);
});

test('age keeps two years either side and marks how far', () => {
  const r = C.search(rows, { age: '51' }).list;
  assert.equal(r[0].row.a, 51);
  assert.equal(r[0].hit.age, 'exact');
  assert.ok(r.every((x) => Math.abs(x.row.a - 51) <= 2));
  const dob = C.search(rows, { dob: '01/01/1976' }).list;
  assert.ok(dob.length >= 1);
});

test('age or date of birth - only one is needed', () => {
  const byAge = C.search(rows, { age: '51' }).list;
  assert.equal(byAge[0].row.a, 51);
  const byDob = C.search(rows, { dob: '01/01/1976' }).list;   // 51 on 01-01-2027
  assert.ok(byDob.length >= 1);
  assert.ok(byDob.every((x) => Math.abs(x.row.a - 51) <= 2));
  // both filled: the date of birth decides
  const both = C.search(rows, { age: '25', dob: '01/01/1976' }).list;
  assert.ok(both.length >= 1);
  assert.ok(both.every((x) => Math.abs(x.row.a - 51) <= 2));
  // neither: no age filter at all
  const none = C.search(rows, { name: 'suneel' }).list;
  assert.ok(none.length >= 1);
});

test('part filter keeps other parts out', () => {
  assert.equal(C.search(rows, { name: 'suneeta', part: '1' }).list.length, 0);
  assert.equal(C.search(rows, { name: 'suneeta', part: '2' }).list.length, 1);
});

test('nonsense does not match the middle of a name', () => {
  const r = C.search(rows, { name: 'zzzzqqq' }).list;
  assert.equal(r.length, 0);
  const short = C.search(rows, { name: 'jk' }).list;
  assert.equal(short.length, 0);
});

test('an empty form searches nothing', () => {
  const r = C.search(rows, { name: '', rel: '', age: '', dob: '', epic: '', part: '' });
  assert.equal(r.list.length, 0);
  assert.equal(r.epicMiss, false);
});
