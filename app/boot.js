(function () {
  'use strict';
  var view = document.getElementById('view');
  var tabs = document.getElementById('tabs');
  if (!view) return;
  var shown = false;

  function appReady() {
    return !!tabs && !tabs.hidden && !view.querySelector('p.loading');
  }

  function showFailure() {
    if (shown || appReady()) return;
    shown = true;
    view.textContent = '';

    var card = document.createElement('div');
    card.className = 'card';

    var h = document.createElement('p');
    h.className = 'card-title';
    h.textContent = 'ऐप अभी नहीं खुल पाया';

    var p = document.createElement('p');
    p.className = 'note bad';
    p.textContent = 'इंटरनेट धीमा हो सकता है, या ऐप की कोई फ़ाइल लोड नहीं हुई। नीचे से दोबारा कोशिश करें।';

    var row = document.createElement('p');
    row.className = 'row';

    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'btn';
    retry.textContent = 'दोबारा कोशिश करें';
    retry.addEventListener('click', function () { location.reload(); });

    var link = document.createElement('a');
    link.className = 'btn ghost';
    link.href = '../';
    link.textContent = 'मुख्य वेबसाइट';

    row.appendChild(retry);
    row.appendChild(link);
    card.appendChild(h);
    card.appendChild(p);
    card.appendChild(row);
    view.appendChild(card);
  }

  // A script that never loaded or threw should not leave the visitor on the loading line.
  window.addEventListener('error', function () { showFailure(); }, true);
  window.addEventListener('unhandledrejection', function () { showFailure(); });

  var waited = 0;
  var iv = setInterval(function () {
    waited += 500;
    if (appReady()) { clearInterval(iv); return; }
    if (waited >= 8000) { clearInterval(iv); showFailure(); }
  }, 500);
})();
