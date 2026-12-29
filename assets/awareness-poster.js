/* Digital awareness poster ka date gate (owner order, Deepak 29 Dec 2026).
 *
 * Poster index.html me `hidden` rehta hai; yeh script use sirf tab dikhata hai
 * jab tak campaign chal raha hai - 31 March 2027 00:00 IST se pehle. Uske baad
 * kuch nahi karta, poster hidden hi rehta hai (page par kabhi latakta nahi).
 *
 * JS fail ho jaye to poster hidden rehta hai - ye jaan-boojh kar aisa hai:
 * deadline ke baad poster dikhna nahi chahiye, isliye "dikhana" JS ke haath me
 * hai, "hatana" nahi.
 */
(function () {
  'use strict';
  var END = Date.parse('2027-03-31T00:00:00+05:30'); /* 30 March 2027 tak (owner order) */
  function show() {
    var el = document.getElementById('awareness-poster');
    if (!el) return;
    if (Date.now() >= END) {
      el.remove();
      return;
    }
    el.hidden = false;
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', show, { once: true });
  } else {
    show();
  }
})();
