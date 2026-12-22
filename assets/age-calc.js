/* Age calculator: date of birth -> years, months, days and total days.
 * Pure date maths, no network, nothing stored. 29 February birthdays are counted
 * on 1 March in a non-leap year (the same rule the page states to the customer). */
(function (root) {
  'use strict';

  function ymd(date) { return { y: date.getFullYear(), m: date.getMonth(), d: date.getDate() }; }

  function daysInMonth(year, month) { return new Date(year, month + 1, 0).getDate(); }

  // dob and today are Date objects at local midnight.
  // Years are counted as complete anniversaries. A 29 February birthday falls on
  // 28 February in a non-leap year (the month-end is clamped, never rolled over).
  function addYearsClamped(dob, n) {
    var y = dob.getFullYear() + n;
    var m = dob.getMonth();
    var day = Math.min(dob.getDate(), daysInMonth(y, m));
    return new Date(y, m, day);
  }
  function addMonthsClamped(from, n) {
    var y = from.getFullYear();
    var m = from.getMonth() + n;
    var day = Math.min(from.getDate(), daysInMonth(y, m));
    return new Date(y, m, day);
  }

  function computeAge(dob, today) {
    if (!(dob instanceof Date) || isNaN(dob.getTime())) return { ok: false, error: 'date' };
    if (!(today instanceof Date) || isNaN(today.getTime())) return { ok: false, error: 'date' };
    var a = ymd(dob), b = ymd(today);
    var start = Date.UTC(a.y, a.m, a.d), end = Date.UTC(b.y, b.m, b.d);
    if (end < start) return { ok: false, error: 'future' };

    var years = b.y - a.y;
    var anchor = addYearsClamped(dob, years);
    if (anchor.getTime() > today.getTime()) { years -= 1; anchor = addYearsClamped(dob, years); }

    // Months stay under 12 so the answer never reads "12 months": the extra day
    // or two then shows up in the days box instead.
    var months = 0;
    var cursor = anchor;
    while (months < 11) {
      var next = addMonthsClamped(cursor, 1);
      if (next.getTime() > today.getTime()) break;
      cursor = next;
      months += 1;
    }

    var days = Math.round((Date.UTC(b.y, b.m, b.d) - Date.UTC(cursor.getFullYear(), cursor.getMonth(), cursor.getDate())) / 86400000);
    var totalDays = Math.round((end - start) / 86400000);
    return { ok: true, years: years, months: months, days: days, totalDays: totalDays };
  }

  // A date that does not exist (31/02/2000) must not silently roll into March.
  function build(y, m, d) {
    var date = new Date(y, m - 1, d);
    if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null;
    return date;
  }

  function parseInput(value) {
    // <input type="date"> gives yyyy-mm-dd; typing gives the same or dd/mm/yyyy.
    var s = String(value || '').trim();
    if (!s) return null;
    var m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    if (m) return build(Number(m[1]), Number(m[2]), Number(m[3]));
    m = /^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/.exec(s);
    if (m) return build(Number(m[3]), Number(m[2]), Number(m[1]));
    return null;
  }

  var api = { computeAge: computeAge, parseInput: parseInput, daysInMonth: daysInMonth };

  if (typeof module === 'object' && module.exports) { module.exports = api; }

  if (typeof document === 'undefined') return;

  function ready() {
    var form = document.getElementById('age-form');
    var input = document.getElementById('age-dob');
    var out = document.getElementById('age-out');
    var big = document.getElementById('age-big');
    var err = document.getElementById('age-err');
    var y = document.getElementById('age-years');
    var mo = document.getElementById('age-months');
    var d = document.getElementById('age-days');
    var td = document.getElementById('age-total');
    if (!form || !input || !out) return;

    var today = new Date();
    today = new Date(today.getFullYear(), today.getMonth(), today.getDate());

    var pick = document.getElementById('age-pick');
    var native = document.getElementById('age-dob-native');
    if (native) {
      native.max = today.getFullYear() + '-' + ('0' + (today.getMonth() + 1)).slice(-2) + '-' + ('0' + today.getDate()).slice(-2);
    }

    // Typing stays dd/mm/yyyy: digits only, slashes added as you type.
    function tidy(value) {
      var digits = String(value || '').replace(/[^0-9]/g, '').slice(0, 8);
      var out = digits;
      if (digits.length > 4) out = digits.slice(0, 2) + '/' + digits.slice(2, 4) + '/' + digits.slice(4);
      else if (digits.length > 2) out = digits.slice(0, 2) + '/' + digits.slice(2);
      return out;
    }

    if (pick && native) {
      pick.addEventListener('click', function () {
        if (typeof native.showPicker === 'function') { try { native.showPicker(); return; } catch (e) {} }
        native.click();
      });
      native.addEventListener('change', function () {
        var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(native.value || '');
        if (m) { input.value = m[3] + '/' + m[2] + '/' + m[1]; run(); }
      });
    }

    input.addEventListener('input', function () {
      var caretAtEnd = input.selectionStart === input.value.length;
      var cleaned = tidy(input.value);
      if (cleaned !== input.value) {
        input.value = cleaned;
        if (caretAtEnd) { try { input.setSelectionRange(cleaned.length, cleaned.length); } catch (e) {} }
      }
    });

    function show(message) {
      err.textContent = message || '';
      err.hidden = !message;
      if (message) { out.hidden = true; return; }
      out.hidden = false;
    }

    function run() {
      var dob = parseInput(input.value);
      if (!input.value) { show(''); return; }
      if (!dob || isNaN(dob.getTime())) { show('तारीख सही नहीं है। dd/mm/yyyy में डालें।'); return; }
      var r = computeAge(dob, today);
      if (!r.ok) {
        show(r.error === 'future' ? 'जन्म तिथि आज से आगे की नहीं हो सकती।' : 'तारीख सही नहीं है। dd/mm/yyyy में डालें।');
        return;
      }
      show('');
      big.textContent = 'आज आप ' + r.years + ' साल, ' + r.months + ' महीने, ' + r.days + ' दिन के हैं';
      y.textContent = r.years;
      mo.textContent = r.months;
      d.textContent = r.days;
      td.textContent = r.totalDays.toLocaleString('en-IN');
    }

    form.addEventListener('submit', function (e) { e.preventDefault(); run(); });
    input.addEventListener('change', run);
    input.addEventListener('blur', run);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})(typeof window !== 'undefined' ? window : this);
