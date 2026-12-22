'use strict';
// Age calculator: years/months/days, total days, leap-day birthdays, future dates.
const assert = require('node:assert/strict');
const fs = require('node:fs');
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

// --- the field itself: dd/mm/yyyy, not the browser's mm/dd/yyyy ---
const html = fs.readFileSync('index.html', 'utf8');
const field = /<input id="age-dob"[^>]*>/.exec(html);
assert(field, 'age input exists');
assert(/type="text"/.test(field[0]), 'plain text field so the format is ours, not the browser locale');
assert(/placeholder="dd\/mm\/yyyy"/.test(field[0]), 'placeholder is dd/mm/yyyy');
assert(/inputmode="numeric"/.test(field[0]), 'numeric keyboard on a phone');
assert(!/type="date"/.test(field[0]), 'no locale-formatted date field in front');
assert(html.includes('id="age-pick"'), 'calendar button present');
const nativeTag = /<input id="age-dob-native"[^>]*>/.exec(html);
assert.equal(nativeTag, null, 'no native date input: the calendar is ours');

// our own calendar module
assert(html.includes('assets/age-calendar.js'), 'calendar script loaded');
const cal = fs.readFileSync('assets/age-calendar.js', 'utf8');
for (const bit of ['age-cal-month', 'age-cal-year', 'data-nav="-12"', 'data-nav="12"', 'is-today', 'btn.disabled = true']) {
  assert(cal.includes(bit), 'calendar has ' + bit);
}
assert(/\.age-pick \{[^}]*min-height: 48px/.test(fs.readFileSync('assets/site-2026.css', 'utf8')), 'calendar button is at least 48px tall');
assert(/input\.value = fmt\(date\)/.test(cal), 'picking a day fills the field');
assert(/dispatchEvent\(new Event\('change'/.test(cal), 'picking a day runs the calculator at once');
assert(/e\.key === 'Escape'/.test(cal), 'Escape closes the calendar');
assert(!/type="date"/.test(cal), 'no native date input anywhere in the calendar');

// the picker copies the chosen day into the text field as dd/mm/yyyy
const js = fs.readFileSync('assets/age-calc.js', 'utf8');
assert(/input\.value = fmt\(date\)/.test(fs.readFileSync('assets/age-calendar.js', 'utf8')), 'picker writes dd/mm/yyyy into the field');
assert(/function tidy\(/.test(js), 'typing is formatted as dd/mm/yyyy');
assert(!/type="date"/.test(html.split('id="age-form"')[1].split('</form>')[0].replace(/id="age-dob-native"[\s\S]{0,120}/, '')), 'no second date field in the form');

console.log('age calculator maths passed (leap day, month ends, future date, dd/mm/yyyy field)');
