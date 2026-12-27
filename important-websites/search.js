(function () {
  var q = document.getElementById('q');
  var hint = document.getElementById('hint');
  var empty = document.getElementById('empty');
  if (!q) return;
  var groups = Array.prototype.slice.call(document.querySelectorAll('[data-group]'));
  var cards = Array.prototype.slice.call(document.querySelectorAll('.card'));
  var total = cards.length;

  function norm(s) { return (s || '').toLowerCase(); }

  function run() {
    var term = norm(q.value).trim();
    var shown = 0;
    cards.forEach(function (card) {
      var hit = !term || norm(card.textContent).indexOf(term) !== -1;
      card.style.display = hit ? '' : 'none';
      if (hit) shown++;
    });
    groups.forEach(function (g) {
      var any = Array.prototype.some.call(g.querySelectorAll('.card'), function (c) {
        return c.style.display !== 'none';
      });
      g.style.display = any ? '' : 'none';
    });
    empty.style.display = shown ? 'none' : 'block';
    hint.textContent = term
      ? shown + ' वेबसाइट मिलीं (कुल ' + total + ')'
      : 'सभी ' + total + ' वेबसाइटें दिख रही हैं';
  }

  var pre = new URLSearchParams(location.search).get('q');
  if (pre) q.value = pre;
  q.addEventListener('input', run);
  run();
  document.documentElement.setAttribute('data-js', 'ready');
})();
