/* ==========================================================================
   Staff panel — "दुकान का स्टेटस" card.
   Dikhata hai dukaan abhi khuli hai ya band, aur ek button deta hai jo wahi
   OTP panel kholta hai (token/shop-status-panel.js) jisse status badalta hai.
   Source of truth: Firestore shop_status/current (public read, OTP-only write).
   Auto-close 21:00 IST aur agle din schedule wapas — firebase/shop-status.js.
   ========================================================================== */
import { watchShopStatus } from '../firebase/shop-status.js';

const T = {
  open: 'अभी खुली है',
  closed: 'अभी बंद है',
  stale: 'स्टेटस पुराना है',
  missing: 'स्टेटस सेट नहीं है',
  openLine: 'स्टाफ ने दुकान खोली है। 21:00 बजे अपने आप बंद हो जाएगी।',
  closedLine: 'दुकान बंद है। खोलने पर आज के लिए खुलेगी, 21:00 बजे अपने आप बंद।',
  autoLine: 'समय (21:00) हो गया, इसलिए खुद बंद दिख रही है। खोलें तो नया सेशन शुरू होगा।',
  staleLine: 'स्टाफ ने 12 घंटे से स्टेटस नहीं बदला, इसलिए घड़ी के हिसाब से दिख रहा है।',
  missingLine: 'अभी कोई स्टाफ स्टेटस सेट नहीं है; घड़ी के हिसाब से दिख रहा है।',
  btn: 'दुकान खोलें / बंद करें',
  noPanel: 'OTP पैनल नहीं मिला — पेज रीलोड करके फिर कोशिश करें।',
};

function setText(id, text) {
  const node = document.getElementById(id);
  if (node) node.textContent = text;
}

function render(status) {
  const badge = document.getElementById('ssc-badge');
  const state = status && status.state ? status.state : 'missing';
  if (badge) {
    badge.textContent = T[state] || T.missing;
    badge.className = 'p-badge ' + (state === 'open' ? 'is-ok' : state === 'closed' ? 'is-bad' : 'is-warn');
  }
  let line = T.missingLine;
  if (state === 'open') line = T.openLine;
  else if (state === 'closed') line = status.autoClosed ? T.autoLine : T.closedLine;
  else if (state === 'stale') line = T.staleLine;
  setText('ssc-line', line);
  setText('ssc-by', status && status.updatedBy ? 'आखिरी बदलाव: ' + status.updatedBy : '');
}

function openPanel() {
  const trigger = document.querySelector('.ssp-trigger');
  if (trigger) {
    trigger.click();
    return;
  }
  setText('ssc-line', T.noPanel);
}

function mount() {
  const card = document.getElementById('shop-status-card');
  if (!card) return;
  const btn = document.getElementById('ssc-btn');
  if (btn) btn.addEventListener('click', openPanel);
  try {
    watchShopStatus(render);
  } catch (err) {
    setText('ssc-line', T.missingLine);
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mount);
} else {
  mount();
}
