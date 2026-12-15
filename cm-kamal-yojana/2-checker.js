/* CM कमल योजना पेज — पात्रता की शुरुआती जाँच (4 सवाल)
 * --------------------------------------------------
 * यह सिर्फ शुरुआती जाँच है। अंतिम फैसला सरकारी पोर्टल के सत्यापन का है।
 * कोई डेटा कहीं नहीं भेजा जाता; सब कुछ फ़ोन में ही चलता है।
 */
(function () {
  'use strict';

  var box = document.getElementById('cmk-check');
  if (!box) return;
  var out = document.getElementById('cmk-check-out');
  var reset = document.getElementById('cmk-check-reset');
  var names = ['q1', 'q2', 'q3', 'q4'];

  function pick(name) {
    var el = box.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }

  function paint() {
    var answers = names.map(pick);
    if (answers.indexOf('') !== -1) {
      out.hidden = true;
      out.textContent = '';
      out.className = 'check-out';
      return;
    }
    // q1, q2, q3 का "हाँ" चाहिए; q4 का "नहीं" चाहिए।
    var ok = answers[0] === 'yes' && answers[1] === 'yes' && answers[2] === 'yes' && answers[3] === 'no';
    out.hidden = false;
    out.className = 'check-out ' + (ok ? 'ok' : 'no');
    out.textContent = ok
      ? 'शुरुआती जाँच में आप पात्र दिखती हैं। अब आवेदन के लिए आधार, वोटर आईडी और आधार से जुड़ा बैंक खाता साथ रखें। पक्का सत्यापन पोर्टल पर होगा।'
      : 'इन चार में से कम से कम एक शर्त पूरी नहीं हो रही, इसलिए आवेदन रुक सकता है। केंद्र पर आकर अपनी स्थिति जँचवा लें।';
  }

  box.addEventListener('change', paint);

  if (reset) {
    reset.addEventListener('click', function () {
      var inputs = box.querySelectorAll('input[type="radio"]');
      for (var i = 0; i < inputs.length; i++) inputs[i].checked = false;
      paint();
      var first = box.querySelector('input[type="radio"]');
      if (first) first.focus();
    });
  }

  paint();
})();
