(function () {
  'use strict';

  var EP = 'https://script.google.com/macros/s/AKfycbyEcEWhTMLudmrjb3xrxahVSJs0s4v6oVLP2T38z4sQnvH8WYz2VTFB2uq73oVxj298/exec';

  var $ = function (id) { return document.getElementById(id); };
  var panel = $('panel'), result = $('result');
  var pageData = null;

  function msg(el, text, kind) {
    el.textContent = text || '';
    el.className = 'msg' + (text ? (kind === 'bad' ? ' bad' : ' ok') : '');
  }

  function post(body) {
    return fetch(EP, { method: 'POST', body: JSON.stringify(body), redirect: 'follow' })
      .then(function (r) { return r.json(); });
  }

  function loadPage() {
    return post({ action: 'webPage', src: 'website' }).then(function (d) {
      pageData = d || {};
      var daySel = $('day');
      daySel.textContent = '';
      var days = d.days || [];
      if (!days.length) {
        msg($('msg'), d.error || d.note || 'अभी कोई खुला दिन नहीं है। दुकान पर संपर्क करें।', 'bad');
        $('go').disabled = true;
        return;
      }
      days.forEach(function (x) {
        var o = document.createElement('option');
        o.value = x.ds;
        o.textContent = x.label;
        daySel.appendChild(o);
      });
      var svc = $('service');
      svc.textContent = '';
      var o0 = document.createElement('option');
      o0.value = ''; o0.textContent = '— सेवा चुनें / Choose a service —';
      svc.appendChild(o0);
      (d.services || []).forEach(function (s) {
        var o = document.createElement('option');
        o.value = s.id;
        o.textContent = s.name + ' — ' + s.amount;
        svc.appendChild(o);
      });
      $('day-note').textContent = d.today_open ? '' : (d.note || '');
      fee();
    }).catch(function () {
      msg($('msg'), 'पेज लोड नहीं हुआ। दोबारा कोशिश करें।', 'bad');
    });
  }

  function fee() {
    var id = $('service').value;
    var s = ((pageData && pageData.services) || []).filter(function (x) { return x.id === id; })[0];
    $('fee').textContent = s ? ('शुल्क: ' + s.amount + ' · दुकान पर दें') : '';
  }

  $('service').addEventListener('change', fee);

  $('go').addEventListener('click', function () {
    var name = $('name').value.trim();
    var mobile = $('mobile').value.replace(/[^0-9]/g, '');
    var sid = $('service').value;
    if (!name) { msg($('msg'), 'नाम लिखें।', 'bad'); return; }
    if (mobile.length !== 10) { msg($('msg'), '10 अंकों का मोबाइल नंबर लिखें।', 'bad'); return; }
    if (!sid) { msg($('msg'), 'सेवा चुनें।', 'bad'); return; }
    $('go').disabled = true;
    msg($('msg'), 'टोकन बन रहा है…', 'ok');
    post({
      action: 'webIssue',
      src: 'website',
      name: name,
      mobile: mobile,
      serviceId: sid,
      day: $('day').value,
      consent: $('consent').checked ? '1' : '0'
    }).then(function (r) {
      $('go').disabled = false;
      if (r && r.ok) {
        msg($('msg'), '', '');
        panel.classList.add('hidden');
        result.classList.remove('hidden');
        $('res-token').textContent = '#' + r.token;
        $('res-line').textContent = (r.day_label || '') + (r.service ? (' · ' + r.service) : '');
        return;
      }
      msg($('msg'), (r && r.error) || 'टोकन नहीं बना। दोबारा कोशिश करें।', 'bad');
    }).catch(function () {
      $('go').disabled = false;
      msg($('msg'), 'टोकन नहीं बना। दोबारा कोशिश करें।', 'bad');
    });
  });

  $('again').addEventListener('click', function () {
    result.classList.add('hidden');
    panel.classList.remove('hidden');
    $('mobile').value = '';
    $('consent').checked = false;
    loadPage();
  });

  loadPage();
})();
