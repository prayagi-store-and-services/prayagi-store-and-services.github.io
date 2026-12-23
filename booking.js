(function () {
  'use strict';

  var EP = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';
  var CLIENT_ID = '101636656822-2a845qpmofd1jcu01n2sjgt3rdeni5g0.apps.googleusercontent.com';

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
  var gbox = document.getElementById('gbtn');
  var doneBox = document.getElementById('booking-done');
  var submitBtn = form.querySelector('button[type="submit"]');
  var credential = '';

  function say(text, bad) {
    if (!statusEl) return;
    statusEl.textContent = text;
    statusEl.setAttribute('role', bad ? 'alert' : 'status');
    statusEl.style.cssText = 'margin:10px 0;padding:10px 12px;border-radius:8px;line-height:1.6;font-weight:600;' +
      (bad ? 'background:#fff1e8;border:1px solid #8b3227;color:#562015' : 'background:#eef5ec;border:1px solid #3c6b3a;color:#24401f');
  }

  /* Google sign-in: fills the name (and email if empty). Google never gives a
     phone number, so the mobile stays typed by the customer. */
  function decodeJwt(t) {
    try {
      var p = t.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      return JSON.parse(decodeURIComponent(escape(atob(p))));
    } catch (e) { return null; }
  }

  function onCredential(res) {
    credential = (res && res.credential) || '';
    var d = decodeJwt(credential);
    if (!d) return;
    if (nameInput && !nameInput.value.trim()) nameInput.value = d.name || '';
    if (emailInput && !emailInput.value.trim()) emailInput.value = d.email || '';
    if (nameInput && d.name) nameInput.dispatchEvent(new Event('change', { bubbles: true }));
    say('Google se naam bhar diya. Mobile number aapko khud likhna hoga.', false);
  }

  function startGoogle() {
    if (!(window.google && google.accounts && google.accounts.id) || !gbox) return;
    google.accounts.id.initialize({ client_id: CLIENT_ID, callback: onCredential, auto_select: false });
    google.accounts.id.renderButton(gbox, { theme: 'outline', size: 'large', text: 'continue_with', width: 280 });
  }
  if (window.google && google.accounts && google.accounts.id) startGoogle();
  else window.addEventListener('load', function () { setTimeout(startGoogle, 300); });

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
      return;
    }

    geo().then(function (loc) {
      var body = {
        action: 'bookRequest',
        credential: credential,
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
        form.hidden = true;
        if (doneBox) doneBox.hidden = false;
        say('Request bhej di gayi. Email par jawab aayega.', false);
        return;
      }
      say((res && res.error) ? res.error : 'Request nahi bhej paye. Dukaan par phone karein: 92359 39809.', true);
    }).catch(function () {
      if (submitBtn) submitBtn.disabled = false;
      say('Request nahi bhej paye. Dukaan par phone karein: 92359 39809.', true);
    });
  });
})();
