/* Age calculator calendar: a small month grid of our own, so the picker looks and
 * behaves the same on every phone. No library, no native date input.
 * Picking a day writes dd/mm/yyyy into the field and shows the result at once. */
(function () {
  'use strict';
  if (typeof document === 'undefined') return;

  var MONTHS = ['जनवरी', 'फ़रवरी', 'मार्च', 'अप्रैल', 'मई', 'जून', 'जुलाई', 'अगस्त', 'सितंबर', 'अक्टूबर', 'नवंबर', 'दिसंबर'];
  var WEEK = ['रवि', 'सोम', 'मंगल', 'बुध', 'गुरु', 'शुक्र', 'शनि'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function fmt(d) { return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear(); }

  function build(onPick) {
    var root = document.createElement('div');
    root.className = 'age-cal';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'जन्म तिथि चुनें / Pick date of birth');

    root.innerHTML =
      '<div class="age-cal-head">' +
        '<button type="button" class="age-cal-nav" data-nav="-12" aria-label="पिछला साल">&laquo;</button>' +
        '<button type="button" class="age-cal-nav" data-nav="-1" aria-label="पिछला महीना">&lsaquo;</button>' +
        '<select class="age-cal-month" aria-label="महीना / Month"></select>' +
        '<select class="age-cal-year" aria-label="साल / Year"></select>' +
        '<button type="button" class="age-cal-nav" data-nav="1" aria-label="अगला महीना">&rsaquo;</button>' +
        '<button type="button" class="age-cal-nav" data-nav="12" aria-label="अगला साल">&raquo;</button>' +
      '</div>' +
      '<div class="age-cal-week" aria-hidden="true">' + WEEK.map(function (w) { return '<span>' + w + '</span>'; }).join('') + '</div>' +
      '<div class="age-cal-grid" role="grid"></div>';

    var monthSel = root.querySelector('.age-cal-month');
    var yearSel = root.querySelector('.age-cal-year');
    var grid = root.querySelector('.age-cal-grid');

    var today = new Date();
    today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    var view = new Date(today.getFullYear(), today.getMonth(), 1);

    MONTHS.forEach(function (m, i) {
      var o = document.createElement('option');
      o.value = String(i);
      o.textContent = m;
      monthSel.appendChild(o);
    });
    var firstYear = today.getFullYear() - 110;
    for (var y = today.getFullYear(); y >= firstYear; y--) {
      var opt = document.createElement('option');
      opt.value = String(y);
      opt.textContent = String(y);
      yearSel.appendChild(opt);
    }

    function draw() {
      monthSel.value = String(view.getMonth());
      yearSel.value = String(view.getFullYear());
      grid.textContent = '';
      var firstDow = new Date(view.getFullYear(), view.getMonth(), 1).getDay();
      var daysInMonth = new Date(view.getFullYear(), view.getMonth() + 1, 0).getDate();
      for (var b = 0; b < firstDow; b++) {
        var blank = document.createElement('span');
        blank.className = 'age-cal-blank';
        grid.appendChild(blank);
      }
      for (var d = 1; d <= daysInMonth; d++) {
        var date = new Date(view.getFullYear(), view.getMonth(), d);
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'age-cal-day';
        btn.textContent = String(d);
        btn.setAttribute('data-d', String(d));
        if (date.getTime() === today.getTime()) btn.classList.add('is-today');
        if (date.getTime() > today.getTime()) {
          btn.disabled = true;
          btn.setAttribute('aria-disabled', 'true');
        }
        grid.appendChild(btn);
      }
    }

    function shift(months) {
      view = new Date(view.getFullYear(), view.getMonth() + months, 1);
      var maxView = new Date(today.getFullYear(), today.getMonth(), 1);
      if (view.getTime() > maxView.getTime()) view = maxView;
      if (view.getFullYear() < firstYear) view = new Date(firstYear, 0, 1);
      draw();
    }

    root.addEventListener('click', function (e) {
      var nav = e.target.closest('[data-nav]');
      if (nav) { shift(Number(nav.getAttribute('data-nav'))); return; }
      var day = e.target.closest('.age-cal-day');
      if (day && !day.disabled) {
        var picked = new Date(view.getFullYear(), view.getMonth(), Number(day.getAttribute('data-d')));
        onPick(picked);
        close();
      }
    });
    monthSel.addEventListener('change', function () { view = new Date(view.getFullYear(), Number(monthSel.value), 1); draw(); });
    yearSel.addEventListener('change', function () { view = new Date(Number(yearSel.value), view.getMonth(), 1); draw(); });

    function open() {
      var picked = window.__agePickedDate;
      view = picked && !isNaN(picked.getTime())
        ? new Date(picked.getFullYear(), picked.getMonth(), 1)
        : new Date(today.getFullYear(), today.getMonth(), 1);
      root.hidden = false;
      root.classList.add('is-open');
      draw();
      var sel = grid.querySelector('.age-cal-day:not(:disabled)');
      if (sel) sel.focus();
      document.addEventListener('keydown', onKey);
      document.addEventListener('pointerdown', onOutside, true);
    }

    function close() {
      root.hidden = true;
      root.classList.remove('is-open');
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onOutside, true);
    }

    function onKey(e) {
      if (e.key === 'Escape') { close(); return; }
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
      var days = [].slice.call(grid.querySelectorAll('.age-cal-day:not(:disabled)'));
      var at = days.indexOf(document.activeElement);
      if (at < 0) return;
      e.preventDefault();
      var step = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : e.key === 'ArrowUp' ? -7 : 7;
      var next = days[Math.max(0, Math.min(days.length - 1, at + step))];
      if (next) next.focus();
    }

    function onOutside(e) {
      if (!root.contains(e.target) && !e.target.closest('#age-pick')) close();
    }

    return { root: root, open: open, close: close, isOpen: function () { return !root.hidden; } };
  }

  function ready() {
    var pick = document.getElementById('age-pick');
    var input = document.getElementById('age-dob');
    var row = document.querySelector('.age-input-row');
    var form = document.getElementById('age-form');
    if (!pick || !input || !row || !form) return;

    var cal = build(function (date) {
      window.__agePickedDate = date;
      input.value = fmt(date);
      input.dispatchEvent(new Event('change', { bubbles: true }));
      input.focus();
    });
    row.appendChild(cal.root);

    pick.addEventListener('click', function (e) {
      e.preventDefault();
      if (cal.isOpen()) cal.close(); else cal.open();
    });

    input.addEventListener('change', function () {
      var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input.value.trim());
      if (m) window.__agePickedDate = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready);
  else ready();
})();
