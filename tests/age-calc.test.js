'use strict';
// Age calculator: years/months/days, total days, leap-day birthdays, future dates.
const assert = require('node:assert/strict');
const { computeAge, parseInput, daysInMonth } = require('../assets/age-calc.js');

const D = (y, m, d) => new Date(y, m - 1, d);

// --- plain cases ---
let r = computeAge(D(1995, 4, 17), D(2026, 12, 22));
assert.equal(r.ok, true);
assert.deepEqual([r.years, r.months, r.days], [31, 8, 5], '1995-04-17 to 2026-12-22');
assert.equal(r.totalDays, Math.round((Date.UTC(2026, 11, 22) - Date.UTC(1995, 3, 17)) / 86400000));

// same day -> zero
r = computeAge(D(2026, 12, 22), D(2026, 12, 22));
assert.deepEqual([r.years, r.months, r.days, r.totalDays], [0, 0, 0, 0], 'born today');

// birthday today
r = computeAge(D(2000, 12, 22), D(2026, 12, 22));
assert.deepEqual([r.years, r.months, r.days], [26, 0, 0], 'birthday today');

// day-of-month borrow across a 31-day month
r = computeAge(D(2001, 1, 31), D(2026, 3, 1));
assert.deepEqual([r.years, r.months, r.days], [25, 1, 1], 'Jan 31 -> Mar 1');

// --- 29 February birthdays ---
// 29 Feb 2000, on 28 Feb 2025 (non-leap): the anniversary is clamped to 28 Feb.
r = computeAge(D(2000, 2, 29), D(2025, 2, 28));
assert.deepEqual([r.years, r.months, r.days], [25, 0, 0], '29 Feb born, 28 Feb 2025');
// 27 Feb 2025 is still one day short
r = computeAge(D(2000, 2, 29), D(2025, 2, 27));
assert.deepEqual([r.years, r.months, r.days], [24, 11, 29], '29 Feb born, 27 Feb 2025');
// on 1 Mar 2025 one day has passed since the clamped anniversary
r = computeAge(D(2000, 2, 29), D(2025, 3, 1));
assert.deepEqual([r.years, r.months, r.days], [25, 0, 1], '29 Feb born, 1 Mar 2025');
// leap year: exact birthday
r = computeAge(D(2000, 2, 29), D(2024, 2, 29));
assert.deepEqual([r.years, r.months, r.days], [24, 0, 0], '29 Feb born, 29 Feb 2024');
// the day before the leap birthday
r = computeAge(D(2000, 2, 29), D(2024, 2, 28));
assert.deepEqual([r.years, r.months, r.days], [23, 11, 31], '29 Feb born, 28 Feb 2024');
// a 31st-born keeps the month end, not a roll into the next month
r = computeAge(D(2001, 1, 31), D(2026, 2, 28));
assert.deepEqual([r.years, r.months, r.days], [25, 1, 0], '31 Jan born, 28 Feb 2026');

// --- future and invalid input ---
assert.equal(computeAge(D(2027, 1, 1), D(2026, 12, 22)).ok, false, 'future date refused');
assert.equal(computeAge(D(2027, 1, 1), D(2026, 12, 22)).error, 'future');
assert.equal(computeAge(new Date('nope'), D(2026, 12, 22)).ok, false, 'invalid date refused');

// --- typing and the date picker both parse ---
assert.equal(parseInput('1995-04-17').getTime(), D(1995, 4, 17).getTime(), 'picker value');
assert.equal(parseInput('17/04/1995').getTime(), D(1995, 4, 17).getTime(), 'typed dd/mm/yyyy');
assert.equal(parseInput('17-04-1995').getTime(), D(1995, 4, 17).getTime(), 'typed with dashes');
assert.equal(parseInput(''), null, 'empty input');
assert.equal(parseInput('31/02/2000'), null, 'a date that does not exist is refused, not rolled into March');
assert.equal(parseInput('29/02/2023'), null, '29 Feb in a non-leap year is refused');
assert.equal(parseInput('29/02/2024').getTime(), D(2024, 2, 29).getTime(), '29 Feb in a leap year is accepted');
assert.equal(parseInput('2000-02-29').getTime(), D(2000, 2, 29).getTime(), 'picker value on a leap day');

// --- month lengths used by the borrow ---
assert.equal(daysInMonth(2024, 1), 29, 'Feb 2024');
assert.equal(daysInMonth(2025, 1), 28, 'Feb 2025');
assert.equal(daysInMonth(2026, 11), 31, 'Dec 2026');

console.log('age calculator maths passed (leap day, month ends, future date)');
