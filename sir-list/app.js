(function () {
  "use strict";
  var ROWS = window.SIR_ROWS || [];          // [part, serial, epic, nameMask, relMask, relIdx, reasonIdx]
  var RELS = window.SIR_RELS || [];
  var REASONS = window.SIR_REASONS || [];
  var REL_HI = window.SIR_REL_HI || {};
  var REASON_HI = window.SIR_REASON_HI || {};

  var P = 0, S = 1, E = 2, N = 3, R = 4, K = 5, W = 6;

  var qEl = document.getElementById("q");
  var partEl = document.getElementById("part");
  var countEl = document.getElementById("count");
  var resEl = document.getElementById("results");
  var clearEl = document.getElementById("clear");
  var dlEl = document.getElementById("dl");

  var MAX_RENDER = 200;
  var HINT = resEl.innerHTML;

  var SHORT = {
    "Untraceable/Absent": "अनुपलब्ध",
    "Permanently Shifted": "स्थानांतरित",
    "Death": "मृत्यु",
    "Already enrolled": "पंजीकृत",
    "EF Refused": "फॉर्म मना",
    "": "—"
  };

  // fill part select with counts
  var perPart = {};
  for (var i = 0; i < ROWS.length; i++) perPart[ROWS[i][P]] = (perPart[ROWS[i][P]] || 0) + 1;
  Object.keys(perPart).sort(function (a, b) { return a - b; }).forEach(function (p) {
    var o = document.createElement("option");
    o.value = p;
    o.textContent = "भाग " + p + " (" + perPart[p].toLocaleString("en-IN") + ")";
    partEl.appendChild(o);
  });

  function letters(s) { return (s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function alpha(s) { return (s || "").toUpperCase().replace(/[^A-Z]/g, ""); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function maskLen(maskWord) { return (maskWord || "").replace(/[^A-Za-z\u2022]/g, "").length; }
  function firstLetter(maskWord) { var m = (maskWord || "").replace(/[^A-Za-z]/g, ""); return m.charAt(0).toUpperCase(); }

  // a typed word matches a masked word when first letter and letter count agree
  function wordHit(typed, masked) {
    var t = alpha(typed);
    var ml = maskLen(masked);
    if (!t || !ml) return false;
    return t.charAt(0) === firstLetter(masked) && t.length === ml;
  }
  function words(mask) { return (mask || "").split(/\s+/).filter(Boolean); }

  function nameHit(typedTokens, mask) {
    var mw = words(mask);
    if (!mw.length) return false;
    if (typedTokens.length === mw.length) {
      for (var i = 0; i < mw.length; i++) if (!wordHit(typedTokens[i], mw[i])) return false;
      return true;
    }
    var t = alpha(typedTokens.join(""));
    var total = 0;
    for (var j = 0; j < mw.length; j++) total += maskLen(mw[j]);
    if (!t || !total) return false;
    return t.charAt(0) === firstLetter(mw[0]) && t.length === total;
  }

  function search() {
    var raw = qEl.value.trim();
    var part = parseInt(partEl.value, 10) || 0;
    var out = [];
    var mode = "";

    if (!raw) {
      if (!part) { render(null, 0, ""); return; }
      for (var a = 0; a < ROWS.length; a++) if (ROWS[a][P] === part) out.push(ROWS[a]);
      render(out, out.length, "part");
      return;
    }

    var up = raw.toUpperCase();
    var tok = up.split(/\s+/).filter(Boolean);
    var looksEpic = /[0-9]/.test(up) && /^[A-Z0-9\/\s]+$/.test(up);
    var ql = letters(up);

    for (var j = 0; j < ROWS.length; j++) {
      var r = ROWS[j];
      if (part && r[P] !== part) continue;
      var hit = false;
      if (looksEpic) {
        var e = letters(r[E]);
        if (e === ql || (ql.length >= 3 && e.indexOf(ql) !== -1)) hit = true;
      }
      if (!hit && !looksEpic && /[A-Z]/.test(up)) {
        if (nameHit(tok, r[N]) || nameHit(tok, r[R])) hit = true;
      }
      if (hit) out.push(r);
    }
    render(out, out.length, looksEpic ? "epic" : "name");
  }

  function render(rows, total, mode) {
    if (rows === null) {
      resEl.innerHTML = HINT;
      countEl.innerHTML = 'कुल <b>' + ROWS.length.toLocaleString("en-IN") + '</b> प्रविष्टियाँ — भाग 1 से 10';
      return;
    }
    countEl.innerHTML = '<b>' + total.toLocaleString("en-IN") + '</b> प्रविष्टि' + (total === 1 ? "" : "याँ") + ' मिलीं';
    if (!total) {
      resEl.innerHTML = '<div class="card empty"><p><b>इस खोज से कोई प्रविष्टि नहीं मिली — इसका मतलब यह नहीं कि आप सुरक्षित हैं।</b></p>' +
        '<p>यह सूची केवल विधानसभा 260 करछना के <b>भाग 1 से 10</b> की है और अधूरी हो सकती है। किसी दूसरे भाग का व्यक्ति यहाँ कभी नहीं दिखेगा। पक्की पुष्टि के लिए ECI पोर्टल (voters.eci.gov.in) पर या दुकान पर जाँच कराएँ।</p>' +
        '<p>EPIC संख्या पूरी लिखें (जैसे AFF6843502)। नाम की जाँच में स्पेलिंग नहीं, सिर्फ़ पहला अक्षर और अक्षरों की संख्या मिलाई जाती है।</p></div>';
      return;
    }
    var show = rows.slice(0, MAX_RENDER);
    var h = '<div class="tblwrap"><table><thead><tr>' +
      '<th>भाग</th><th class="hide-sm">क्र.</th><th>नाम</th><th class="hide-sm">पिता / पति का नाम</th>' +
      '<th class="hide-sm">संबंध</th><th>EPIC संख्या</th><th>कारण</th></tr></thead><tbody>';
    for (var i = 0; i < show.length; i++) {
      var r = show[i];
      var relWord = RELS[r[K]] || "";
      var reasonWord = REASONS[r[W]] || "";
      h += '<tr' + (total <= 5 ? ' class="hit"' : '') + '>' +
        '<td>' + r[P] + '</td>' +
        '<td class="hide-sm">' + r[S] + '</td>' +
        '<td class="mask">' + esc(r[N]) +
          '<span class="rel-sm">' + esc(REL_HI[relWord] || "") + ' ' + esc(r[R] || "—") + '</span></td>' +
        '<td class="mask hide-sm">' + esc(r[R] || "—") + '</td>' +
        '<td class="hide-sm">' + esc(REL_HI[relWord] || "—") + '</td>' +
        '<td class="epic">' + esc(r[E]) + '</td>' +
        '<td>' + esc(SHORT[reasonWord] || reasonWord || "—") + '</td>' +
        '</tr>';
    }
    h += '</tbody></table></div>';
    if (total > show.length) {
      h += '<p class="count">पहले ' + show.length + ' नतीजे दिख रहे हैं — खोज को और स्पष्ट करें (जैसे पूरा नाम या EPIC संख्या)।</p>';
    }
    if (mode === "name") {
      h += '<p class="count">नाम से खोज में स्पेलिंग नहीं, पहले अक्षर और अक्षरों की संख्या मिलती है — इसलिए एक जैसे दिखने वाले कई नाम आ सकते हैं। अपनी पंक्ति EPIC संख्या से पक्की करें।</p>';
    }
    resEl.innerHTML = h;
  }

  function downloadCsv() {
    var head = ["Part / भाग", "Serial / क्रमांक", "Name (masked) / नाम", "Father-Husband Name (masked) / पिता-पति का नाम", "Relation / संबंध", "EPIC Number / मतदाता संख्या", "Reason / कारण"];
    var lines = [head.join(",")];
    for (var i = 0; i < ROWS.length; i++) {
      var r = ROWS[i];
      var relWord = RELS[r[K]] || "";
      var reasonWord = REASONS[r[W]] || "";
      var cells = [r[P], r[S], r[N], r[R] || "", REL_HI[relWord] || "", r[E], REASON_HI[reasonWord] || reasonWord || ""];
      lines.push(cells.map(function (c) {
        var s = String(c).replace(/"/g, '""');
        return /[",\n]/.test(s) ? '"' + s + '"' : s;
      }).join(","));
    }
    var blob = new Blob(["\ufeff" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = "AC260-karchhana-naam-kate-voters-bhag-1-10.csv";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
  }

  var t = null;
  qEl.addEventListener("input", function () { clearTimeout(t); t = setTimeout(search, 180); });
  partEl.addEventListener("change", search);
  clearEl.addEventListener("click", function () { qEl.value = ""; partEl.value = "0"; search(); qEl.focus(); });
  dlEl.addEventListener("click", downloadCsv);

  // a shared link like /sir-list/#AFF6843502 opens with that search already run
  if (location.hash.length > 1) {
    try { qEl.value = decodeURIComponent(location.hash.slice(1)); } catch (e) { qEl.value = location.hash.slice(1); }
    search();
  } else {
    render(null, 0, "");
  }

  // offline support: cache the page, script and data after the first visit
  if ("serviceWorker" in navigator) {
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () {});
    });
  }
})();
