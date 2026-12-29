/* Kanooni dastavez (Affidavit) — ABHI SIRF UI PREVIEW (Phase 1).
   Yahan sirf type card ka chunav hota hai. Asli draft banana (field se Hindi
   praroop), satyapan/notary block aur print/PDF Phase 2 me jode jayenge. */
(function () {
  var types = document.getElementById('af-types');
  if (!types) return;
  types.addEventListener('click', function (e) {
    var btn = e.target && e.target.closest ? e.target.closest('.af-type') : null;
    if (!btn || !types.contains(btn)) return;
    var all = types.querySelectorAll('.af-type');
    for (var i = 0; i < all.length; i++) {
      all[i].setAttribute('aria-pressed', all[i] === btn ? 'true' : 'false');
    }
  });
})();
