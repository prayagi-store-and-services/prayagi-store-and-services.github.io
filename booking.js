(function () {
  'use strict';

  var EP = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';

  var form = document.getElementById('booking-form');
  if (!form) return;

  var nameInput = form.querySelector('input[name="entry.1730561124"]');
  var emailInput = form.querySelector('input[name="entry.1726033934"]');
  var mobileInput = form.querySelector('input[name="entry.1074528770"]');
  var svcSel = document.getElementById('booking-service');
  var purposeSel = form.querySelector('select[name="entry.778207140"]');
  var timesSel = form.querySelector('select[name="entry.1681235766"]');
  var dateInput = document.getElementById('pref-date');
  var pinInput = document.getElementById('book-pin');
  var statusEl = document.getElementById('book-status');
  var doneBox = document.getElementById('booking-done');
  var submitBtn = form.querySelector('button[type="submit"]');

  function say(text, bad) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.setAttribute('role', bad ? 'alert' : 'status');
    statusEl.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:8px;line-height:1.6;font-weight:600;' +
      (bad ? 'background:#fff1e8;border:1px solid #8b3227;color:#562015' : 'background:#eef5ec;border:1px solid #3c6b3a;color:#24401f');
  }

  function restoreForm() {
    form.hidden = false;
    if (doneBox) doneBox.hidden = true;
  }

  function geo() {
    return new Promise(function (resolve) {
      if (!navigator.geolocation) return resolve(null);
      var done = false;
      var timer = setTimeout(function () { if (!done) { done = true; resolve(null); } }, 8000);
      navigator.geolocation.getCurrentPosition(
        function (p) { if (!done) { done = true; clearTimeout(timer); resolve({ lat: p.coords.latitude, lon: p.coords.longitude }); } },
        function () { if (!done) { done = true; clearTimeout(timer); resolve(null); } },
        { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
      );
    });
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (submitBtn) submitBtn.disabled = true;
    say('Location check kar rahe hain…', false);

    var pin = pinInput ? String(pinInput.value).replace(/[^0-9]/g, '') : '';
    if (pin.length !== 6) {
      if (submitBtn) submitBtn.disabled = false;
      say('6 ank ka pincode likhiye.', true);
      restoreForm();
      return;
    }

    geo().then(function (loc) {
      var body = {
        action: 'bookRequest',
        name: nameInput ? nameInput.value.trim() : '',
        email: emailInput ? emailInput.value.trim() : '',
        mobile: mobileInput ? mobileInput.value.trim() : '',
        service: svcSel ? svcSel.value : '',
        purpose: purposeSel ? purposeSel.value : '',
        times: timesSel ? timesSel.value : '',
        date: dateInput ? dateInput.value : '',
        pincode: pin,
        message: ''
      };
      if (loc) { body.lat = loc.lat; body.lon = loc.lon; }
      return fetch(EP, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
        .then(function (r) { return r.json(); });
    }).then(function (res) {
      if (submitBtn) submitBtn.disabled = false;
      if (res && res.ok) {
        HTMLFormElement.prototype.submit.call(form);
        form.hidden = true;
        if (doneBox) doneBox.hidden = false;
        say('Request bhej di gayi. Email par jawab aayega.', false);
        return;
      }
      say((res && res.error) ? res.error : 'Request nahi bhej paye. Dukaan par phone karein: 92359 39809.', true);
      restoreForm();
    }).catch(function () {
      if (submitBtn) submitBtn.disabled = false;
      say('Request nahi bhej paye. Dukaan par phone karein: 92359 39809.', true);
      restoreForm();
    });
  });
})();
