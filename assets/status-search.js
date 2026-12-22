/* Service search inside the status section: filters the official status-check
 * links. The list is complete without JavaScript; this only narrows it. */
(function () {
  'use strict';
  var input = document.getElementById('status-q');
  var grid = document.getElementById('status-grid');
  var count = document.getElementById('status-count');
  if (!input || !grid || !count) return;

  var items = [].slice.call(grid.querySelectorAll('.status-list li'));
  var cards = [].slice.call(grid.querySelectorAll('.status-card'));

  function text(li) {
    return ((li.getAttribute('data-k') || '') + ' ' + li.textContent).toLowerCase();
  }

  function apply() {
    var q = input.value.trim().toLowerCase();
    var shown = 0;
    items.forEach(function (li) {
      var hit = !q || text(li).indexOf(q) >= 0;
      li.hidden = !hit;
      if (hit) shown++;
    });
    cards.forEach(function (card) {
      var any = [].slice.call(card.querySelectorAll('.status-list li')).some(function (li) { return !li.hidden; });
      card.hidden = !any;
    });
    if (!q) count.textContent = items.length + ' सेवाओं के सरकारी स्टेटस लिंक।';
    else if (!shown) count.textContent = 'इस नाम से कोई सरकारी स्टेटस लिंक नहीं मिला — दुकान पर पूछें।';
    else count.textContent = shown + ' लिंक मिले।';
  }

  input.addEventListener('input', apply);
  input.addEventListener('search', apply);
  apply();
})();
