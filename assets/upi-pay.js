/* Booking form: UPI QR with the amount already filled in.
 *
 * Amount comes ONLY from the price the booking dropdown already prints on the
 * page. Nothing is invented here: if the dropdown does not show a single fixed
 * rupee figure, the QR carries no amount and the customer types it in the app.
 *
 * The QR is drawn locally on a canvas by assets/vendor/qrcode-generator-1.4.4.js
 * (MIT, Kazuhiko Arase). No QR service is called and no data leaves the page.
 * Payment is still verified by hand (screenshot on email), as before.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.UpiPay = api;
  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', function () { api.init(); });
    } else {
      api.init();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  var PAYEE = { vpa: 'paytm.s578bp1@pty', name: 'Pushpa Devi' };

  /* Short ASCII code per service, used only in the QR note (tn). */
  var CODES = {
    'Voter ID सेवा': 'VOTER',
    'PAN कार्ड सेवा': 'PAN',
    'रेल टिकट बुकिंग': 'RAIL',
    'बीमा सेवा': 'INSURANCE',
    'आयुष्मान सहायता': 'AYUSHMAN',
    'पासपोर्ट आवेदन सहायता': 'PASSPORT',
    'वाहन प्रदूषण / PUC': 'PUC',
    'ड्राइविंग लाइसेंस व RTO': 'RTO',
    'अन्य': 'OTHER',
    'Print out': 'PRINT',
    'Consulting': 'CONSULTING',
    'Police Verification Application (UP)': 'POLICE-VERIFY',
    'Caste Certificate': 'CASTE',
    'Income Certificate': 'INCOME',
    'Domicile Certificate': 'DOMICILE',
    'PM उज्ज्वला 3.0 (फॉर्म भरना)': 'UJJWALA'
  };

  /* Reads the dropdown label and says what can be charged up front.
   * fixed    -> one rupee figure written on the page (e.g. "PAN कार्ड सेवा — ₹150")
   * variable -> price depends on the work (MRP, per page, range) -> no amount
   * none     -> the page says there is no extra charge
   */
  function parseAmount(label) {
    var text = String(label == null ? '' : label);
    if (!text.trim()) return { kind: 'variable' };
    if (/extra charge\s*नहीं/.test(text) && !/₹\s*\d/.test(text)) return { kind: 'none' };
    var advance = text.match(/advance\s*₹\s*(\d+)/i);
    if (advance) return { kind: 'fixed', amount: Number(advance[1]) };
    if (/MRP|printed price|\/\s*(page|sheet)\b|प्रति\s*(page|sheet)/i.test(text)) return { kind: 'variable' };
    if (/₹\s*\d+\s*[-\u2013]\s*₹?\s*\d+/.test(text)) return { kind: 'variable' };
    var single = text.match(/₹\s*(\d+)/);
    if (single) return { kind: 'fixed', amount: Number(single[1]) };
    return { kind: 'variable' };
  }

  function buildUpiUri(opts) {
    var o = opts || {};
    var parts = ['pa=' + PAYEE.vpa, 'pn=' + encodeURIComponent(PAYEE.name)];
    var note = String(o.note || 'Prayagi');
    parts.push('tn=' + encodeURIComponent(note));
    if (o.amount) parts.push('am=' + Number(o.amount).toFixed(2));
    parts.push('cu=INR');
    return 'upi://pay?' + parts.join('&');
  }

  function drawQr(canvas, text) {
    if (!canvas || typeof canvas.getContext !== 'function') return false;
    if (typeof globalThis.qrcode !== 'function') return false;
    var qr = globalThis.qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    var count = qr.getModuleCount();
    var quiet = 4;
    var size = count + quiet * 2;
    var dpr = Math.min((typeof window !== 'undefined' && window.devicePixelRatio) || 1, 3);
    var px = Math.round(220 * dpr);
    canvas.width = px;
    canvas.height = px;
    var ctx = canvas.getContext('2d');
    if (!ctx) return false;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, px, px);
    ctx.fillStyle = '#000000';
    var cell = px / size;
    for (var r = 0; r < count; r++) {
      for (var c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(Math.round((c + quiet) * cell), Math.round((r + quiet) * cell), Math.ceil(cell), Math.ceil(cell));
        }
      }
    }
    return true;
  }

  function init() {
    var sel = document.getElementById('booking-service');
    var box = document.getElementById('pay-box');
    if (!sel || !box) return;
    var line = document.getElementById('pay-line');
    var canvas = document.getElementById('pay-qr');
    var btn = document.getElementById('pay-btn');
    var note = document.getElementById('pay-note');
    var staticQrs = document.querySelectorAll('[id="consulting-box"] img.upi-qr');
    var lastUri = '';

    function showStaticQrs(show) {
      for (var i = 0; i < staticQrs.length; i++) staticQrs[i].hidden = !show;
    }

    function render() {
      var opt = sel.options[sel.selectedIndex];
      var label = opt ? opt.textContent : '';
      var picked = sel.value !== '';
      var info = parseAmount(label);
      if (!picked || info.kind === 'none') {
        box.hidden = true;
        showStaticQrs(true);
        return;
      }
      var code = CODES[sel.value] || 'SERVICE';
      var uri = buildUpiUri({ amount: info.kind === 'fixed' ? info.amount : 0, note: 'Prayagi ' + code });
      if (uri !== lastUri) {
        drawQr(canvas, uri);
        lastUri = uri;
        if (info.kind === 'fixed') {
          line.textContent = 'अभी देना है: ₹' + info.amount;
          btn.hidden = false;
          btn.setAttribute('href', uri);
          btn.textContent = 'Pay ₹' + info.amount;
          note.textContent = 'QR me ₹' + info.amount + ' pehle se bhara hai. Pay karne ke baad screenshot prayagijanseva@gmail.com par bhejein — payment verify hone ke baad hi slot confirm hoga.';
        } else {
          line.textContent = 'शुल्क दुकान पर तय होगा';
          btn.hidden = true;
          btn.setAttribute('href', uri);
          btn.textContent = 'UPI app me kholen';
          note.textContent = 'Is seva ka ek tay amount page par nahi likha, isliye QR me amount nahi bhara. UPI app me amount khud daalein — payment verify hone ke baad hi slot confirm hoga.';
        }
        canvas.setAttribute('aria-label', 'UPI QR — ' + (info.kind === 'fixed' ? '₹' + info.amount : 'amount ke bina') + ', UPI ID ' + PAYEE.vpa);
      }
      box.hidden = false;
      showStaticQrs(false);
    }

    sel.addEventListener('change', render);
    render();
  }

  return { PAYEE: PAYEE, parseAmount: parseAmount, buildUpiUri: buildUpiUri, drawQr: drawQr, init: init };
});
