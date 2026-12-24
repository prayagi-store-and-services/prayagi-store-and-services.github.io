/* Unicode <-> Kruti Dev 010 converter for /tools/
   Engine: @kovapdf/krutidev-unicode v1.0.1 (MIT, KovaPDF) vendored in ./lib/krutidev/
   Runs fully in the browser; nothing is uploaded. */
import { krutiToUnicode, unicodeToKruti } from './lib/krutidev/index.js';

(function () {
  var uni = document.getElementById('kd-uni');
  var kru = document.getElementById('kd-kruti');
  if (!uni || !kru) return;
  var st = document.getElementById('kd-status');

  function say(msg, kind) {
    if (!st) return;
    st.textContent = msg || '';
    st.className = 'status' + (kind ? ' ' + kind : '');
  }

  function toKruti() {
    var t = uni.value;
    if (!t.trim()) { say('पहले यूनिकोड में हिंदी टेक्स्ट लिखें या पेस्ट करें', 'err'); return; }
    try {
      kru.value = unicodeToKruti(t);
      say('कृतिदेव में बदल गया — नीचे से कॉपी या डाउनलोड करें', 'ok');
    } catch (e) { say('बदल नहीं सका: ' + e.message, 'err'); }
  }

  function toUnicode() {
    var t = kru.value;
    if (!t.trim()) { say('पहले कृतिदेव वाला टेक्स्ट लिखें या पेस्ट करें', 'err'); return; }
    try {
      uni.value = krutiToUnicode(t);
      say('यूनिकोड में बदल गया — अंग्रेजी शब्द (IFSC, नाम-पता) हाथ से जाँच लें', 'ok');
    } catch (e) { say('बदल नहीं सका: ' + e.message, 'err'); }
  }

  function copyFrom(el, label) {
    if (!el.value.trim()) { say(label + ' खाली है', 'err'); return; }
    var done = function () { say(label + ' कॉपी हो गया', 'ok'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(el.value).then(done, function () { el.select(); document.execCommand('copy'); done(); });
    } else { el.select(); document.execCommand('copy'); done(); }
  }

  function download(el, name) {
    if (!el.value.trim()) { say('डाउनलोड के लिए टेक्स्ट खाली है', 'err'); return; }
    var blob = new Blob(['\ufeff' + el.value], { type: 'text/plain;charset=utf-8' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    say(name + ' डाउनलोड हो रही है', 'ok');
  }

  var b;
  b = document.getElementById('kd-to-kruti'); if (b) b.addEventListener('click', toKruti);
  b = document.getElementById('kd-to-uni'); if (b) b.addEventListener('click', toUnicode);
  b = document.getElementById('kd-copy-uni'); if (b) b.addEventListener('click', function () { copyFrom(uni, 'यूनिकोड'); });
  b = document.getElementById('kd-copy-kruti'); if (b) b.addEventListener('click', function () { copyFrom(kru, 'कृतिदेव'); });
  b = document.getElementById('kd-dl-uni'); if (b) b.addEventListener('click', function () { download(uni, 'unicode-hindi.txt'); });
  b = document.getElementById('kd-dl-kruti'); if (b) b.addEventListener('click', function () { download(kru, 'krutidev-010.txt'); });
})();
