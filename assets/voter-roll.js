/* Voter list card - keeps the reminder line in step with what the customer
 * typed, so they know exactly what to pick on the Election Commission's own
 * portal. Nothing is sent anywhere and nothing is stored: the search itself
 * happens on electoralsearch.eci.gov.in, in a new tab. */
(function () {
  'use strict';

  var name = document.getElementById('vr-name');
  var dist = document.getElementById('vr-dist');
  var ac = document.getElementById('vr-ac');
  var hint = document.getElementById('vr-hint');
  if (!name || !dist || !ac || !hint) return;

  function val(el) { return (el.value || '').replace(/\s+/g, ' ').trim(); }

  function refresh() {
    var parts = [];
    if (val(name)) parts.push('Name: <b>' + esc(val(name)) + '</b>');
    if (val(dist)) parts.push('District: <b>' + esc(val(dist)) + '</b>');
    if (val(ac)) parts.push('Assembly Constituency: <b>' + esc(val(ac)) + '</b>');
    if (!parts.length) {
      hint.innerHTML = 'पोर्टल पर <b>Search by Details</b> चुनिए, फिर State: उत्तर प्रदेश → District → Assembly Constituency चुनकर अपना नाम भरिए।';
      return;
    }
    hint.innerHTML = 'पोर्टल पर <b>Search by Details</b> → State: <b>उत्तर प्रदेश</b> → ' +
      parts.join(' → ') + ' भरिए।';
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  [name, dist, ac].forEach(function (el) {
    el.addEventListener('input', refresh);
    el.addEventListener('change', refresh);
  });
  refresh();
})();
