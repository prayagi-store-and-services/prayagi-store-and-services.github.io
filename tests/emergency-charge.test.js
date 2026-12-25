'use strict';
// Emergency booking charge switches by APPOINTMENT date: Rs 50 up to 31 Dec
// 2026, Rs 100 from 1 Jan 2027 (owner rule 25 Dec 2026), non-refundable.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const src = fs.readFileSync('firebase/domain.js', 'utf8');
const m = src.match(/export function emergencyChargeRupees[\s\S]*?\n}\n/);
assert(m, 'helper exists');
const body = m[0]
  .replace('export function emergencyChargeRupees', 'function emergencyChargeRupees')
  .replace('EMERGENCY_CHARGE.switchDateIst', "'2027-01-01'")
  .replace(/EMERGENCY_CHARGE\.fromSwitchRupees/g, '100')
  .replace(/EMERGENCY_CHARGE\.beforeSwitchRupees/g, '50');
const fn = new Function(body + '; return emergencyChargeRupees;')();
assert.equal(fn('2026-12-25'), 50, 'today is Rs 50');
assert.equal(fn('2026-12-31'), 50, '31 Dec is Rs 50');
assert.equal(fn('2027-01-01'), 100, '1 Jan is Rs 100');
assert.equal(fn('2027-03-10'), 100, 'later dates are Rs 100');
assert.equal(fn(''), 50, 'missing date falls back to Rs 50');
assert(src.includes('nonRefundable: true'), 'marked non-refundable');
console.log('emergency charge ok');
