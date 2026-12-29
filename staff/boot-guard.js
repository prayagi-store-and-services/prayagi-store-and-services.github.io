/* Staff dashboard boot guard — classic script, koi import nahi.
 *
 * Kyun: 29 Dec ko /staff/ sirf "अनुमति जाँची जा रही है…" par atka reh gaya tha,
 * kyunki staff.js ka init() ek JS error par ruk gaya aur loading line kabhi
 * chhupi hi nahi. Ab 8 second tak agar page ready signal na de (module load
 * fail, JS error, ya atki hui permission check) to spinner band ho kar saaf
 * Hindi error card dikhta hai - hamesha ke liye ghoomta spinner nahi.
 */
(function () {
  var TIMEOUT_MS = 8000;
  var finished = false;
  var timer = null;

  function buildCard() {
    var existing = document.getElementById('boot-error');
    if (existing) return existing;
    var host = document.querySelector('main.p-wrap');
    if (!host) return null;
    var box = document.createElement('section');
    box.id = 'boot-error';
    box.className = 'p-card p-auth-card';
    box.setAttribute('role', 'alert');

    var title = document.createElement('h1');
    title.textContent = 'डैशबोर्ड नहीं खुल पाया / Dashboard did not open';
    box.appendChild(title);

    var line = document.createElement('p');
    line.className = 'p-hint';
    line.textContent = 'अनुमति की जाँच पूरी नहीं हो पाई। Firestore rules publish होना बाकी है, या नेटवर्क धीमा है।';
    box.appendChild(line);

    var why = document.createElement('p');
    why.className = 'p-hint';
    why.id = 'boot-error-why';
    box.appendChild(why);

    var row = document.createElement('div');
    row.className = 'p-row';
    var retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'p-btn p-btn-primary p-btn-sm';
    retry.textContent = 'दोबारा कोशिश करें';
    retry.addEventListener('click', function () { window.location.reload(); });
    row.appendChild(retry);
    var customer = document.createElement('a');
    customer.className = 'p-btn p-btn-ghost p-btn-sm';
    customer.href = '/customer/';
    customer.textContent = 'ग्राहक खाता खोलें';
    row.appendChild(customer);
    box.appendChild(row);

    var en = document.createElement('p');
    en.className = 'p-hint';
    en.textContent = 'The permission check did not finish. Publish the Firestore rules, then retry.';
    box.appendChild(en);

    host.appendChild(box);
    return box;
  }

  function fail(reason) {
    if (finished) return;
    finished = true;
    if (timer) { clearTimeout(timer); timer = null; }
    var loading = document.getElementById('loading-line');
    if (loading) loading.hidden = true;
    var box = buildCard();
    if (!box) return;
    box.hidden = false;
    var why = document.getElementById('boot-error-why');
    if (why) why.textContent = reason ? String(reason).slice(0, 240) : '';
  }

  window.staffBootGuard = {
    ready: function () {
      finished = true;
      if (timer) { clearTimeout(timer); timer = null; }
      var box = document.getElementById('boot-error');
      if (box) box.hidden = true;
    },
    fail: fail,
  };

  timer = setTimeout(function () {
    fail('8 सेकंड में जाँच पूरी नहीं हुई (permission check timed out).');
  }, TIMEOUT_MS);
})();
