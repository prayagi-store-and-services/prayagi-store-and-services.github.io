/* अपना मकान नंबर खोजें — वार्ड 47 अरैल (प्रयागराज नगर निगम गृहकर रिकॉर्ड)
   Data lives in data.js:
     MUNSHI_MOHALLAS  [name, ...]                       32 mohallas
     MUNSHI_NAMED     [[m, house, nameMask, father, pn, mob4], ...]
     MUNSHI_AGYAT     [[m, house, pn, mob4], ...]        owner not recorded by PMC
   nameMask keeps the first name in clear and stores later words as "T•••••"
   (first letter + dots), so the page can match a full typed name while the
   file itself never carries the surname in clear. mob4 is the last 4 digits. */
(function () {
  "use strict";

  var CFG = {
    houseSearch: true,     // separate house-number box
    exportCsv: false,      // no bulk export of personal data
    mobileMatchDigits: 4,  // we only ever receive the last 4 from the source
    mobileShowDigits: 2    // display last 2 digits only
  };

  var MOH = window.MUNSHI_MOHALLAS || [];
  var NAMED = window.MUNSHI_NAMED || [];
  var AGYAT = window.MUNSHI_AGYAT || [];

  var M = 0, H = 1, N = 2, F = 3, P = 4, B = 5;
  var AM = 0, AH = 1, AP = 2, AB = 3;

  var MAX_RENDER = 200;

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(n) { return Number(n).toLocaleString("en-IN"); }
  function alpha(s) { return (s || "").toUpperCase().replace(/[^A-Z]/g, ""); }
  function digits(s) { return (s || "").replace(/\D/g, ""); }
  function houseKey(s) { return (s || "").toUpperCase().replace(/\s+/g, ""); }

  // a typed word matches a masked word when first letter and letter count agree
  function wordHit(typed, masked) {
    var t = alpha(typed);
    if (!t) return false;
    if (masked.indexOf("\u2022") === -1) {
      // word is in clear: exact, or a typed prefix of 2+ letters
      var m = alpha(masked);
      if (!m) return false;
      return t === m || (t.length >= 2 && m.indexOf(t) === 0);
    }
    var m2 = masked.replace(/[^A-Za-z\u2022]/g, "");
    var first = alpha(m2).charAt(0);
    var len = m2.length;
    return t.charAt(0) === first && t.length === len;
  }
  function words(mask) { return (mask || "").split(/\s+/).filter(Boolean); }

  /* Typed words are compared with the name's words one by one, left to right.
     A shorter query is allowed ("CHAND" finds "CHAND M••••••• S•••••"); a
     longer one is not. There is no whole-name fallback, because it made
     different names of the same letter count collide (CHIRAUNJI ~ CHAND K•••). */
  function nameHit(tokens, mask) {
    var mw = words(mask);
    if (!mw.length || !tokens.length) return false;
    if (tokens.length > mw.length) return false;
    for (var i = 0; i < tokens.length; i++) if (!wordHit(tokens[i], mw[i])) return false;
    return true;
  }

  function mobileHit(typed, mob4) {
    if (!mob4) return false;
    var d = digits(typed);
    if (d.length < CFG.mobileMatchDigits) return false;
    return d.slice(-CFG.mobileMatchDigits) === mob4.slice(-CFG.mobileMatchDigits);
  }

  var WA_NUMBER = "91923593809";
  function waLink(text) {
    return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text)
      .replace(/%20/g, "+").replace(/\(/g, "%28").replace(/\)/g, "%29")
      .replace(/!/g, "%21").replace(/'/g, "%27").replace(/\*/g, "%2A");
  }

  function maskMobile(mob4) {
    if (!mob4) return "";
    var show = mob4.slice(-CFG.mobileShowDigits);
    var dots = "";
    for (var i = 0; i < 8; i++) dots += "\u2022";
    return dots + show;
  }

  // every typed word must be the start of some word in the father's name
  function fatherHit(tokens, father) {
    var f = (father || "").toUpperCase();
    if (!f || !tokens.length) return false;
    var words = f.split(/[^A-Z\u0900-\u097F]+/).filter(Boolean);
    for (var i = 0; i < tokens.length; i++) {
      var t = alpha(tokens[i]);
      if (!t) continue;
      var ok = false;
      for (var j = 0; j < words.length; j++) {
        if (words[j].indexOf(t) === 0) { ok = true; break; }
      }
      if (!ok) return false;
    }
    return true;
  }

  function classify(q, houseQ) {
    var raw = (q || "").trim();
    var d = digits(raw);
    var letters = /[A-Za-z\u0900-\u097F]/.test(raw);
    if (houseQ && houseKey(houseQ)) return "house";
    if (!raw) return "";
    if (raw.indexOf("/") !== -1 || /^[0-9A-Za-z]+\//.test(raw)) return "house";
    if (letters) return "name";
    if (d.length >= 6) return "mobile";
    if (d.length) return "house";
    return "name";
  }

  // ---- pure search over one list; returns matching rows -------------------
  function matchRows(list, opts) {
    var kind = opts.kind, q = opts.q || "", houseQ = opts.houseQ || "", moh = opts.mohalla;
    var tokens = q.trim().toUpperCase().split(/\s+/).filter(Boolean);
    var hk = houseKey(houseQ);
    var target = hk || (opts.mode === "house" ? houseKey(q) : "");
    var fTok = (opts.father || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
    var out = [], exact = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var mi = r[kind === "agyat" ? AM : M];
      if (moh >= 0 && mi !== moh) continue;
      var rh = houseKey(r[kind === "agyat" ? AH : H]);
      // a father's-name search never matches a record with no name on it
      if (fTok.length && (kind === "agyat" || !fatherHit(fTok, r[F]))) continue;
      if (target && rh === target) { exact.push(r); continue; }
      if (opts.exactOnly) continue;
      var hit = false;
      if (opts.mode === "all" || opts.mode === "father") {
        hit = true;
      } else if (hk) {
        hit = rh.indexOf(hk) !== -1;
      } else if (opts.mode === "name") {
        hit = kind === "named" ? nameHit(tokens, r[N]) : false;
      } else if (opts.mode === "mobile") {
        hit = mobileHit(q, r[kind === "agyat" ? AB : B]);
      } else if (opts.mode === "house") {
        hit = rh.indexOf(houseKey(q)) !== -1;
      }
      if (hit) out.push(r);
    }
    return exact.length ? exact : out;
  }

  // ---- page wiring (skipped when loaded outside a browser, for tests) -----
  function init() {
    var qEl = document.getElementById("q");
    var fatherEl = document.getElementById("father");
    var houseEl = document.getElementById("house");
    var houseRow = document.getElementById("houseRow");
    var mohEl = document.getElementById("mohalla");
    var countEl = document.getElementById("count");
    var resEl = document.getElementById("results");
    var clearEl = document.getElementById("clear");
    var HINT = resEl.innerHTML;

    if (!CFG.houseSearch && houseRow) houseRow.style.display = "none";

    // mohalla options with counts (named + agyat together)
    var per = {};
    NAMED.forEach(function (r) { per[r[M]] = (per[r[M]] || 0) + 1; });
    AGYAT.forEach(function (r) { per[r[AM]] = (per[r[AM]] || 0) + 1; });
    MOH.forEach(function (name, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = name + " (" + num(per[i] || 0) + ")";
      mohEl.appendChild(o);
    });

    function removeLink(house, pn, moh) {
      var msg = "नमस्ते, house-number पेज पर मेरा रिकॉर्ड है, कृपया इसे हटा दें। मकान नंबर: " + house +
        ", संपत्ति नंबर: " + pn + ", मोहल्ला: " + moh;
      return '<div class="rmeta"><a class="rm" href="' + esc(waLink(msg)) +
        '" target="_blank" rel="noopener">यह रिकॉर्ड मेरा है — हटवाने के लिए WhatsApp करें</a></div>';
    }

    function card(r, kind, total) {
      var hit = total <= 5 ? ' hit' : '';
      if (kind === "named") {
        return '<div class="rrow' + hit + '">' +
          '<div class="rname">' + esc(r[N]) + '<span class="rmob">' + esc(maskMobile(r[B]) || "मोबाइल दर्ज नहीं") + '</span></div>' +
          '<div class="rmeta"><b>मकान ' + esc(r[H]) + '</b> · ' + esc(MOH[r[M]]) + '</div>' +
          '<div class="rmeta">पिता का नाम: ' + esc(r[F] || "दर्ज नहीं") + '</div>' +
          '<div class="rmeta">संपत्ति नंबर: <span class="pn">' + esc(r[P]) + '</span></div>' +
          removeLink(r[H], r[P], MOH[r[M]]) +
          '</div>';
      }
      return '<div class="rrow' + hit + '">' +
        '<div class="rname rn">नाम दर्ज नहीं<span class="rmob">' + esc(maskMobile(r[AB]) || "मोबाइल दर्ज नहीं") + '</span></div>' +
        '<div class="rmeta"><b>मकान ' + esc(r[AH]) + '</b> · ' + esc(MOH[r[AM]]) + '</div>' +
        '<div class="rmeta">संपत्ति नंबर: <span class="pn">' + esc(r[AP]) + '</span></div>' +
        removeLink(r[AH], r[AP], MOH[r[AM]]) +
        '</div>';
    }

    function list(rows, kind, total) {
      var show = rows.slice(0, MAX_RENDER);
      var h = '<div class="rlist">';
      for (var i = 0; i < show.length; i++) h += card(show[i], kind, total);
      h += '</div>';
      if (total > show.length) {
        h += '<p class="count">पहले ' + num(show.length) + ' नतीजे दिख रहे हैं — खोज को और स्पष्ट करें (पूरा नाम, मोबाइल नंबर या मकान नंबर)।</p>';
      }
      return h;
    }

    function sectionNamed(rows) {
      var h = '<div class="card"><h2 style="margin-top:0">नाम दर्ज है — ' + num(rows.length) + ' रिकॉर्ड</h2>' +
        '<p class="count">नगर निगम के रिकॉर्ड में इन मकानों पर मालिक का नाम दर्ज है।</p>';
      return h + list(rows, "named", rows.length) + '</div>';
    }

    function sectionAgyat(rows) {
      var h = '<div class="card"><h2 style="margin-top:0">नाम दर्ज नहीं (AGYAT) — ' + num(rows.length) + ' रिकॉर्ड</h2>' +
        '<div class="note"><b>इन मकानों पर नगर निगम ने मालिक का नाम दर्ज ही नहीं किया है</b> (रिकॉर्ड में “अज्ञात” लिखा है), ' +
        'इसलिए यहाँ नाम या पिता का नाम नहीं दिखाया जा सकता। अगर इनमें से कोई मकान आपका है, तो नगर निगम जाकर अपना नाम दर्ज करवाएँ — ' +
        'तभी आगे के रिकॉर्ड और बिल आपके नाम पर आएँगे।</div>' +
        '<p><b>नगर निगम कार्यालय:</b> 1, सरोजिनी नायडू मार्ग, सिविल लाइंस, प्रयागराज — 211001 · फ़ोन ' +
        '<a href="tel:+915322427221">0532-2427221</a> · हेल्पलाइन 1920<br>' +
        'अपने ज़ोन कार्यालय (ज़ोन 5, नैनी) में भी जा सकते हैं।</p>';
      return h + list(rows, "agyat", rows.length) + '</div>';
    }

    function render(kind, q, houseQ, fatherQ) {
      var moh = parseInt(mohEl.value, 10);
      if (isNaN(moh)) moh = -1;
      var mode = classify(q, houseQ);
      if (!mode && (fatherQ || "").trim()) mode = "father";
      var named = [], agyat = [];
      if (mode === "house") {
        // a house number typed in full should show that house only, never a
        // hundred neighbours that merely start with the same digits
        var eN = matchRows(NAMED, { kind: "named", q: q, houseQ: houseQ, mohalla: moh, mode: mode, exactOnly: true, father: fatherQ });
        var eA = matchRows(AGYAT, { kind: "agyat", q: q, houseQ: houseQ, mohalla: moh, mode: mode, exactOnly: true, father: fatherQ });
        if (eN.length + eA.length) { named = eN; agyat = eA; }
        else {
          named = matchRows(NAMED, { kind: "named", q: q, houseQ: houseQ, mohalla: moh, mode: mode, father: fatherQ });
          agyat = matchRows(AGYAT, { kind: "agyat", q: q, houseQ: houseQ, mohalla: moh, mode: mode, father: fatherQ });
        }
      } else if (mode) {
        named = matchRows(NAMED, { kind: "named", q: q, houseQ: houseQ, mohalla: moh, mode: mode, father: fatherQ });
        agyat = matchRows(AGYAT, { kind: "agyat", q: q, houseQ: houseQ, mohalla: moh, mode: mode, father: fatherQ });
      } else if (moh >= 0) {
        // mohalla picked, no query: show that mohalla
        named = matchRows(NAMED, { kind: "named", q: "", houseQ: "", mohalla: moh, mode: "all", father: "" });
        agyat = matchRows(AGYAT, { kind: "agyat", q: "", houseQ: "", mohalla: moh, mode: "all", father: "" });
      } else {
        resEl.innerHTML = HINT;
        countEl.innerHTML = 'कुल <b>' + num(NAMED.length + AGYAT.length) + '</b> मकान — ' +
          num(NAMED.length) + ' नाम दर्ज, ' + num(AGYAT.length) + ' नाम दर्ज नहीं · ' + MOH.length + ' मोहल्ले';
        return;
      }
      var total = named.length + agyat.length;
      countEl.innerHTML = '<b>' + num(total) + '</b> रिकॉर्ड मिले — ' + num(named.length) + ' नाम दर्ज, ' + num(agyat.length) + ' नाम दर्ज नहीं';
      if (!total) {
        resEl.innerHTML = '<div class="card empty"><p><b>इस खोज से कोई रिकॉर्ड नहीं मिला।</b></p>' +
          '<p>मोबाइल नंबर पूरा 10 अंकों में लिखें, मकान नंबर जैसे 47/3873, या नाम का पहला शब्द। ' +
          'मोहल्ला “सभी मोहल्ले” पर रखकर भी देखें — हो सकता है मकान किसी दूसरे मोहल्ले में दर्ज हो।</p></div>';
        return;
      }
      var h = "";
      if (named.length) h += sectionNamed(named);
      if (agyat.length) h += sectionAgyat(agyat);
      resEl.innerHTML = h;
    }

    var t = null;
    function go() { clearTimeout(t); t = setTimeout(function () { render(null, qEl.value, houseEl ? houseEl.value : "", fatherEl ? fatherEl.value : ""); }, 160); }
    qEl.addEventListener("input", go);
    if (fatherEl) fatherEl.addEventListener("input", go);
    if (houseEl) houseEl.addEventListener("input", go);
    mohEl.addEventListener("change", go);
    clearEl.addEventListener("click", function () {
      qEl.value = ""; if (fatherEl) fatherEl.value = ""; if (houseEl) houseEl.value = ""; mohEl.value = "-1"; render(null, "", "", ""); qEl.focus();
    });

    // #q=... opens with a search already run (shareable link)
    if (location.hash.length > 1) {
      var hsh = location.hash.slice(1).replace(/^q=/, "");
      try { qEl.value = decodeURIComponent(hsh); } catch (e) { qEl.value = hsh; }
    }
    render(null, qEl.value, houseEl ? houseEl.value : "", fatherEl ? fatherEl.value : "");

    var remEl = document.getElementById("removeLink");
    if (remEl) {
      remEl.href = waLink("नमस्ते, house-number पेज (prayagi-store-and-services.github.io/house-number) पर मेरा रिकॉर्ड है। कृपया इसे हटा दें।");
    }

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () {});
      });
    }
  }

  var API = { matchRows: matchRows, nameHit: nameHit, fatherHit: fatherHit, mobileHit: mobileHit, classify: classify, maskMobile: maskMobile, CFG: CFG };
  if (typeof window !== "undefined") window.MUNSHI_API = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (typeof document !== "undefined") init();
})();
