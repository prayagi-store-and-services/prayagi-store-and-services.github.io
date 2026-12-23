/* अपना मकान नंबर खोजें — वार्ड 47 अरैल (प्रयागराज नगर निगम गृहकर रिकॉर्ड)
   Data lives in house-records.js:
     MUNSHI_MOHALLAS  [name, ...]                 32 mohallas
     MUNSHI_NAMED     [[m, house, owner, father, pn, mob4], ...]
     MUNSHI_AGYAT     [[m, house, pn, mob4], ...]  owner not recorded by PMC
   Names are shown in full, as the municipal record has them. The mobile is
   stored only as its last 4 digits (the source never sends more) and is used
   for searching only - it is never displayed anywhere. */
(function () {
  "use strict";

  var CFG = {
    houseSearch: true,   // separate house-number box in name mode
    exportCsv: false     // no bulk export
  };

  var MOH = window.MUNSHI_MOHALLAS || [];
  var NAMED = window.MUNSHI_NAMED || [];
  var AGYAT = window.MUNSHI_AGYAT || [];

  var M = 0, H = 1, N = 2, F = 3, P = 4, B = 5;
  var AM = 0, AH = 1, AP = 2, AB = 3;

  var MAX_RENDER = 200;
  var MODE = "name";   // "name" | "mobile"

  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function num(n) { return Number(n).toLocaleString("en-IN"); }
  function alpha(s) { return (s || "").toUpperCase().replace(/[^A-Z]/g, ""); }
  function digits(s) { return (s || "").replace(/\D/g, ""); }
  function houseKey(s) { return (s || "").toUpperCase().replace(/\s+/g, ""); }
  // "47/4086", "47 4086" and "474086" all become "474086"
  function normNum(s) { return (s || "").toUpperCase().replace(/[^A-Z0-9]/g, ""); }
  function words(s) { return (s || "").split(/\s+/).filter(Boolean); }

  var HON = { SMT: 1, SH: 1, SHRI: 1, SRI: 1, LATE: 1, MO: 1, MOHD: 1, MOHAMMAD: 1,
              DR: 1, MS: 1, MR: 1, KU: 1, KUMARI: 1 };
  function stripHon(list) {
    return list.filter(function (w) { return !HON[alpha(w)]; });
  }

  function wordHit(typed, word) {
    var t = alpha(typed), w = alpha(word);
    if (!t || !w) return false;
    return w.indexOf(t) === 0;
  }

  // "KEERTI" and "KEERTI TIWARI" both find her; a bare surname does not
  function nameHit(tokens, name) {
    var nw = stripHon(words(name));
    var tw = stripHon(tokens);
    if (!nw.length || !tw.length) return false;
    if (tw.length > nw.length) return false;
    for (var i = 0; i < tw.length; i++) if (!wordHit(tw[i], nw[i])) return false;
    return true;
  }

  function fatherHit(tokens, father) {
    var w = (father || "").toUpperCase().split(/[^A-Z\u0900-\u097F]+/).filter(Boolean);
    if (!w.length || !tokens.length) return false;
    for (var i = 0; i < tokens.length; i++) {
      var t = alpha(tokens[i]);
      if (!t) continue;
      var ok = false;
      for (var j = 0; j < w.length; j++) if (w[j].indexOf(t) === 0) { ok = true; break; }
      if (!ok) return false;
    }
    return true;
  }

  // we hold only the last 4 digits, so that is what a typed number is matched on
  function mobileHit(typed, mob4) {
    var d = digits(typed);
    if (!mob4 || d.length !== 10) return false;   // a mobile is 10 digits, nothing less
    return d.slice(-4) === mob4.slice(-4);
  }

  function classify(q, houseQ) {
    var raw = (q || "").trim();
    if (houseQ && houseKey(houseQ)) return "house";
    if (!raw) return "";
    if (raw.indexOf("/") !== -1) return "house";
    if (/[A-Za-z\u0900-\u097F]/.test(raw)) return "name";
    if (digits(raw).length) return "house";
    return "name";
  }

  function matchRows(list, opts) {
    var kind = opts.kind, q = opts.q || "", houseQ = opts.houseQ || "", moh = opts.mohalla;
    var mode = opts.mode;
    var tokens = q.trim().toUpperCase().split(/\s+/).filter(Boolean);
    var fTok = (opts.father || "").trim().toUpperCase().split(/\s+/).filter(Boolean);
    var target = "";
    if (mode === "house") target = normNum(houseQ || q);
    else if (mode === "property") target = normNum(q);
    var out = [], exact = [];
    for (var i = 0; i < list.length; i++) {
      var r = list[i];
      var mi = r[kind === "agyat" ? AM : M];
      if (moh >= 0 && mi !== moh) continue;
      if (fTok.length && (kind === "agyat" || !fatherHit(fTok, r[F]))) continue;
      var rowHouse = normNum(r[kind === "agyat" ? AH : H]);
      var rowProp = normNum(r[kind === "agyat" ? AP : P]);
      if (target) {
        var exactVal = (mode === "property") ? rowProp : rowHouse;
        if (exactVal === target) { exact.push(r); continue; }
      }
      if (opts.exactOnly) continue;
      var hit = false;
      if (mode === "all" || mode === "father") {
        hit = true;
      } else if (mode === "name") {
        hit = kind === "named" ? nameHit(tokens, r[N]) : false;
      } else if (mode === "mobile") {
        hit = mobileHit(q, r[kind === "agyat" ? AB : B]);
      } else if (mode === "house") {
        hit = rowHouse.indexOf(target) !== -1;
      } else if (mode === "property") {
        hit = rowProp.indexOf(target) !== -1;
      }
      if (hit) out.push(r);
    }
    return exact.length ? exact : out;
  }

  // ---- page wiring (skipped when loaded outside a browser, for tests) -----
  function init() {
    var modeEl = document.getElementById("mode");
    var qEl = document.getElementById("q");
    var fatherEl = document.getElementById("father");
    var nameExtras = document.getElementById("nameExtras");
    var mobHint = document.getElementById("mobHint");
    var mohEl = document.getElementById("mohalla");
    var countEl = document.getElementById("count");
    var resEl = document.getElementById("results");
    var clearEl = document.getElementById("clear");
    var HINT = resEl.innerHTML;

    var LABEL = {
      name:     { ph: "नाम लिखें…",                 aria: "नाम से खोजें",              im: "search",  max: "" },
      house:    { ph: "मकान नंबर (जैसे 47/4086)",    aria: "मकान नंबर से खोजें",         im: "text",    max: "" },
      property: { ph: "संपत्ति नंबर (जैसे 0547004086)", aria: "संपत्ति नंबर से खोजें",  im: "numeric", max: "12" },
      mobile:   { ph: "10 अंकों का मोबाइल नंबर",     aria: "मोबाइल नंबर से खोजें",      im: "numeric", max: "10" }
    };

    var per = {};
    NAMED.forEach(function (r) { per[r[M]] = (per[r[M]] || 0) + 1; });
    AGYAT.forEach(function (r) { per[r[AM]] = (per[r[AM]] || 0) + 1; });
    MOH.forEach(function (name, i) {
      var o = document.createElement("option");
      o.value = String(i);
      o.textContent = name + " (" + num(per[i] || 0) + ")";
      mohEl.appendChild(o);
    });

    var WA_NUMBER = "91923593809";
    function waLink(text) {
      return "https://wa.me/" + WA_NUMBER + "?text=" + encodeURIComponent(text)
        .replace(/%20/g, "+").replace(/\(/g, "%28").replace(/\)/g, "%29")
        .replace(/!/g, "%21").replace(/'/g, "%27").replace(/\*/g, "%2A");
    }

    // mobile mode never claims the record is the visitor's: a 4-digit suffix
    // match cannot establish that, so the link there is worded neutrally
    function removeLink(house, pn, moh, neutral) {
      var msg = "नमस्ते, house-number पेज पर यह रिकॉर्ड है, कृपया इसे हटा दें। मकान नंबर: " + house +
        ", संपत्ति नंबर: " + pn + ", मोहल्ला: " + moh;
      var label = neutral
        ? "यह रिकॉर्ड हटवाना हो तो WhatsApp पर बताएँ"
        : "यह रिकॉर्ड मेरा है — हटवाने के लिए WhatsApp करें";
      return '<div class="rmeta"><a class="rm" href="' + esc(waLink(msg)) +
        '" target="_blank" rel="noopener">' + label + '</a></div>';
    }

    function card(r, kind, total, showRel, neutral) {
      var hit = total <= 5 ? ' hit' : '';
      if (kind === "named") {
        return '<div class="rrow' + hit + '">' +
          '<div class="rname">' + esc(r[N]) + '</div>' +
          '<div class="rmeta"><b>मकान ' + esc(r[H]) + '</b> · ' + esc(MOH[r[M]]) + '</div>' +
          (showRel ? '<div class="rmeta">रिश्तेदार का नाम: ' + esc(r[F] || "दर्ज नहीं") + '</div>' : '') +
          '<div class="rmeta">संपत्ति नंबर: <span class="pn">' + esc(r[P]) + '</span></div>' +
          actions(r[H], r[P], r[N], r[F], MOH[r[M]], false) +
          removeLink(r[H], r[P], MOH[r[M]], neutral) +
          '</div>';
      }
      return '<div class="rrow' + hit + '">' +
        '<div class="rname rn">नाम दर्ज नहीं</div>' +
        '<div class="rmeta"><b>मकान ' + esc(r[AH]) + '</b> · ' + esc(MOH[r[AM]]) + '</div>' +
        '<div class="rmeta">संपत्ति नंबर: <span class="pn">' + esc(r[AP]) + '</span></div>' +
        actions(r[AH], r[AP], '', '', MOH[r[AM]], true) +
        removeLink(r[AH], r[AP], MOH[r[AM]], neutral) +
        '</div>';
    }


    // Two municipal pages, both checked by hand on 23 Dec 2026:
    //  - Property Bill / OTS Bill-Form DOES take the number from the URL
    //    (param propBillPaymentDto.assNo), so the box is already filled when it
    //    opens; only the Search button is left to press. No captcha there.
    //  - "Know Your Property ID" ignores URL parameters (POST + CSRF), so there
    //    the number can only be copied for pasting.
    var BILL_BASE = "https://prayagrajmc.up.gov.in/PropertyBillPayment.html?propertyBillPrint&propBillPaymentDto.assNo=";
    var ID_PAGE = "https://prayagrajmc.up.gov.in/PropertyBillPayment.html?propertyDetailSearchHome";
    var BILL_HELP = "portal खुल गया है और <b>Property No. का बॉक्स पहले से भरा हुआ है</b> — " +
      "बस <b>Search</b> दबाएँ। वहाँ कोई captcha नहीं है। संपत्ति नंबर clipboard में भी कॉपी हो गया है।";
    var ID_HELP = "मकान नंबर कॉपी हो गया — यहाँ ज़ोन <b>5-NAINI</b> और वार्ड <b>47-ARAIL</b> चुनें, " +
      "फिर House No. के बॉक्स में paste करके Search दबाएँ।";

    function actions(house, pn, owner, father, moh, agyat) {
      var d = ' data-house="' + esc(house) + '" data-pn="' + esc(pn) + '" data-owner="' + esc(owner || "") +
        '" data-father="' + esc(father || "") + '" data-moh="' + esc(moh) + '" data-agyat="' + (agyat ? "1" : "0") + '"';
      return '<div class="acts">' +
        '<button type="button" class="open"' + d + '>नगर निगम पर बिल खोलें ↗</button>' +
        '<button type="button" class="sec2 idp"' + d + '>Know Your Property ID खोलें</button>' +
        '<button type="button" class="sec2 prn"' + d + '>यह रिकॉर्ड प्रिंट करें</button>' +
        '</div><p class="copymsg" hidden></p>';
    }

    // Copy runs synchronously first (execCommand inside the click), because the
    // async clipboard call can sit waiting for a permission prompt and leave the
    // visitor without any message. The async API is only the fallback.
    function copyText(text) {
      if (legacyCopy(text)) return Promise.resolve(true);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return false; });
      }
      return Promise.resolve(false);
    }
    function legacyCopy(text) {
      try {
        var ta = document.createElement("textarea");
        ta.value = text; ta.setAttribute("readonly", "");
        ta.style.position = "fixed"; ta.style.top = "-1000px";
        document.body.appendChild(ta); ta.select();
        var ok = document.execCommand("copy");
        document.body.removeChild(ta);
        return ok;
      } catch (e) { return false; }
    }

    function say(box, msg, ok) {
      if (!box) return;
      box.hidden = false;
      box.className = "copymsg " + (ok ? "ok" : "bad");
      box.innerHTML = msg;
    }

    // print view: our own page prints cleanly, the municipal page does not
    function printRecord(el) {
      var house = el.getAttribute("data-house"), pn = el.getAttribute("data-pn");
      var owner = el.getAttribute("data-owner"), father = el.getAttribute("data-father");
      var moh = el.getAttribute("data-moh"), agyat = el.getAttribute("data-agyat") === "1";
      var pv = document.getElementById("printview");
      if (!pv) return;
      var row = function (k, v) { return "<tr><th>" + k + "</th><td>" + esc(v) + "</td></tr>"; };
      pv.innerHTML = "<h1>प्रयागराज नगर निगम — गृहकर रिकॉर्ड</h1>" +
        "<p>वार्ड 47 अरैल, ज़ोन 5 नैनी · प्रयागराज</p>" +
        "<table>" +
        row("मकान नंबर / House No.", house) +
        row("संपत्ति नंबर / Property No.", pn) +
        row("मालिक का नाम / Owner", agyat ? "नगर निगम रिकॉर्ड में दर्ज नहीं (AGYAT)" : (owner || "दर्ज नहीं")) +
        (agyat ? "" : row("रिश्तेदार का नाम / Relation", father || "दर्ज नहीं")) +
        row("मोहल्ला / Mohalla", moh) +
        row("वार्ड / Ward", "47-ARAIL") +
        row("ज़ोन / Zone", "5-NAINI") +
        "</table>" +
        '<p class="src">स्रोत: प्रयागराज नगर निगम गृहकर रिकॉर्ड · हमारी सूची का आख़िरी सिंक: ' +
        esc(window.MUNSHI_SYNC || "") + " · जाँच: prayagrajmc.up.gov.in (Know Your Property ID)<br>" +
        "यह गृहकर रिकॉर्ड है — मालिकाना या निवास का सरकारी सबूत नहीं। प्रयागी स्टोर एंड सर्विसेज, अरैल, प्रयागराज।</p>";
      document.body.classList.add("printing");
      window.print();
    }
    window.addEventListener("afterprint", function () { document.body.classList.remove("printing"); });

    function list(rows, kind, total, showRel, neutral) {
      var show = rows.slice(0, MAX_RENDER);
      var h = '<div class="rlist">';
      for (var i = 0; i < show.length; i++) h += card(show[i], kind, total, showRel, neutral);
      h += '</div>';
      if (total > show.length) {
        h += '<p class="count">पहले ' + num(show.length) + ' नतीजे दिख रहे हैं — खोज को और स्पष्ट करें।</p>';
      }
      return h;
    }

    function sectionNamed(rows, showRel, neutral) {
      return '<div class="card"><h2 style="margin-top:0">नाम दर्ज है — ' + num(rows.length) + ' रिकॉर्ड</h2>' +
        '<p class="count">नगर निगम के रिकॉर्ड में इन मकानों पर मालिक का नाम दर्ज है।</p>' +
        list(rows, "named", rows.length, showRel, neutral) + '</div>';
    }

    function sectionAgyat(rows, showRel, neutral) {
      return '<div class="card"><h2 style="margin-top:0">नाम दर्ज नहीं (AGYAT) — ' + num(rows.length) + ' रिकॉर्ड</h2>' +
        '<div class="note"><b>इन मकानों पर नगर निगम ने मालिक का नाम दर्ज ही नहीं किया है</b> (रिकॉर्ड में “अज्ञात” लिखा है), ' +
        'इसलिए यहाँ मालिक का नाम नहीं दिखाया जा सकता। अगर इनमें से कोई मकान आपका है, तो नगर निगम जाकर अपना नाम दर्ज करवाएँ — ' +
        'तभी आगे के रिकॉर्ड और बिल आपके नाम पर आएँगे।</div>' +
        '<p><b>नगर निगम कार्यालय:</b> 1, सरोजिनी नायडू मार्ग, सिविल लाइंस, प्रयागराज — 211001 · फ़ोन ' +
        '<a href="tel:+915322427221">0532-2427221</a> · हेल्पलाइन 1920<br>' +
        'अपने ज़ोन कार्यालय (ज़ोन 5, नैनी) में भी जा सकते हैं।</p>' +
        list(rows, "agyat", rows.length, showRel, neutral) + '</div>';
    }

    // The register only ever gives the last 4 digits, so a mobile search is a
    // suffix match. Say so above the results: it narrows a list, it does not
    // confirm that a number belongs to the person looking.
    function mobileNotice(total) {
      return '<div class="warn">यह मिलान सिर्फ़ अंतिम 4 अंकों से है। पूरा मोबाइल नंबर सत्यापित नहीं होता, ' +
        'इसलिए यह रिकॉर्ड पहचान का प्रमाण नहीं है।' +
        (total > 1 ? ' इन 4 अंकों पर <b>' + num(total) + '</b> रिकॉर्ड मिले — सब नीचे दिख रहे हैं।' : '') +
        '</div>';
    }

    function idle(message) {
      resEl.innerHTML = HINT;
      countEl.innerHTML = message || ('कुल <b>' + num(NAMED.length + AGYAT.length) + '</b> मकान — ' +
        num(NAMED.length) + ' नाम दर्ज, ' + num(AGYAT.length) + ' नाम दर्ज नहीं · ' + MOH.length + ' मोहल्ले');
    }

    function showSections(named, agyat) {
      var total = named.length + agyat.length;
      countEl.innerHTML = '<b>' + num(total) + '</b> रिकॉर्ड मिले — ' + num(named.length) + ' नाम दर्ज, ' + num(agyat.length) + ' नाम दर्ज नहीं';
      if (!total) {
        resEl.innerHTML = '<div class="card empty"><p><b>इस खोज से कोई रिकॉर्ड नहीं मिला।</b></p>' +
          '<p>नंबर या नाम एक बार फिर जाँचें। मकान नंबर slash के साथ या बिना slash दोनों चलते हैं (47/4086 या 474086)।</p></div>';
        return;
      }
      // रिश्तेदार का नाम is a name-mode field only: in house, property and
      // mobile mode it is neither searched nor shown on the cards.
      var showRel = (currentMode() === "name");
      var isMobile = (currentMode() === "mobile");
      var h = isMobile ? mobileNotice(total) : "";
      if (named.length) h += sectionNamed(named, showRel, isMobile);
      if (agyat.length) h += sectionAgyat(agyat, showRel, isMobile);
      resEl.innerHTML = h;
    }

    function renderName() {
      var moh = parseInt(mohEl.value, 10);
      if (isNaN(moh)) moh = -1;
      var fatherQ = fatherEl ? fatherEl.value : "";
      var mode = (qEl.value || "").trim() ? "name" : (fatherQ.trim() ? "father" : "");
      var named = [], agyat = [];
      if (mode) {
        named = matchRows(NAMED, { kind: "named", q: qEl.value, houseQ: "", mohalla: moh, mode: mode, father: fatherQ });
        agyat = matchRows(AGYAT, { kind: "agyat", q: qEl.value, houseQ: "", mohalla: moh, mode: mode, father: fatherQ });
      } else if (moh >= 0) {
        named = matchRows(NAMED, { kind: "named", q: "", houseQ: "", mohalla: moh, mode: "all", father: "" });
        agyat = matchRows(AGYAT, { kind: "agyat", q: "", houseQ: "", mohalla: moh, mode: "all", father: "" });
      } else { idle(); return; }
      showSections(named, agyat);
    }

    function renderNumber(mode) {
      var raw = (qEl.value || "").trim();
      if (!raw) { idle(); return; }
      var named = matchRows(NAMED, { kind: "named", q: raw, houseQ: "", mohalla: -1, mode: mode, father: "" });
      var agyat = matchRows(AGYAT, { kind: "agyat", q: raw, houseQ: "", mohalla: -1, mode: mode, father: "" });
      showSections(named, agyat);
    }

    function renderMobile() {
      var d = digits(qEl.value);
      if (!d) { idle(); if (mobHint) { mobHint.textContent = "पूरा 10 अंकों का मोबाइल नंबर डालें।"; mobHint.className = "hint"; } return; }
      if (d.length !== 10) {
        countEl.innerHTML = '';
        resEl.innerHTML = '<div class="card empty"><p><b>मोबाइल नंबर 10 अंकों का होता है।</b></p>' +
          '<p>अभी ' + num(d.length) + ' अंक लिखे हैं — पूरा नंबर लिखें (जैसे 9876543210)।</p></div>';
        if (mobHint) { mobHint.textContent = "अभी " + num(d.length) + " अंक — 10 अंक चाहिए।"; mobHint.className = "hint warn-hint"; }
        return;
      }
      if (mobHint) {
        mobHint.textContent = "मिलान रिकॉर्ड में दर्ज नंबर के आख़िरी 4 अंकों से होता है (नगर निगम पूरा नंबर नहीं देता)।";
        mobHint.className = "hint";
      }
      var named = matchRows(NAMED, { kind: "named", q: qEl.value, houseQ: "", mohalla: -1, mode: "mobile", father: "" });
      var agyat = matchRows(AGYAT, { kind: "agyat", q: qEl.value, houseQ: "", mohalla: -1, mode: "mobile", father: "" });
      showSections(named, agyat);
    }

    function currentMode() { return modeEl ? modeEl.value : "name"; }

    function render() {
      var m = currentMode();
      if (m === "mobile") renderMobile();
      else if (m === "house" || m === "property") renderNumber(m);
      else renderName();
    }

    function applyMode() {
      var m = currentMode();
      var cfg = LABEL[m] || LABEL.name;
      qEl.setAttribute("placeholder", cfg.ph);
      qEl.setAttribute("aria-label", cfg.aria);
      qEl.setAttribute("inputmode", cfg.im);
      if (cfg.max) qEl.setAttribute("maxlength", cfg.max); else qEl.removeAttribute("maxlength");
      qEl.type = (m === "mobile" || m === "property") ? "text" : "search";
      var nameMode = (m === "name");
      if (nameExtras) nameExtras.hidden = !nameMode;
      if (mobHint) mobHint.hidden = (m !== "mobile");
      qEl.value = "";
      if (fatherEl) fatherEl.value = "";
      if (mohEl) mohEl.value = "-1";
      if (mobHint) { mobHint.textContent = "पूरा 10 अंकों का मोबाइल नंबर डालें।"; mobHint.className = "hint"; }
      render();
    }

    var t = null;
    function go() { clearTimeout(t); t = setTimeout(render, 160); }
    qEl.addEventListener("input", go);
    if (fatherEl) fatherEl.addEventListener("input", go);
    mohEl.addEventListener("change", go);
    if (modeEl) modeEl.addEventListener("change", applyMode);
    clearEl.addEventListener("click", function () {
      qEl.value = ""; if (fatherEl) fatherEl.value = ""; mohEl.value = "-1"; render(); qEl.focus();
    });


    // buttons inside the result cards
    resEl.addEventListener("click", function (ev) {
      var b = ev.target.closest ? ev.target.closest("button.open, button.idp, button.prn") : null;
      if (!b) return;
      if (b.classList.contains("prn")) { printRecord(b); return; }
      var box = b.parentNode ? b.parentNode.nextElementSibling : null;
      var house = b.getAttribute("data-house") || "";
      var pn = b.getAttribute("data-pn") || "";
      var toIdPage = b.classList.contains("idp");
      var copyVal = toIdPage ? house : (pn || house);
      var url = toIdPage ? ID_PAGE : BILL_BASE + encodeURIComponent(pn || house);
      var help = toIdPage ? ID_HELP : BILL_HELP;
      var w = null;
      try { w = window.open(url, "_blank", "noopener"); } catch (e) { w = null; }
      // the tab is already open, so say so at once instead of waiting on the clipboard
      say(box, help, true);
      if (!w) say(box, help + "<br>नया tab नहीं खुला (browser ने रोका) — यह लिंक खुद खोलें: " +
        '<a href="' + url + '" target="_blank" rel="noopener">नगर निगम portal</a>', true);
      copyText(copyVal).then(function (ok) {
        if (!ok) say(box, "कॉपी नहीं हो सका — नंबर खुद लिखें: <b>" + esc(copyVal) + "</b>", false);
      });
    });

    var remEl = document.getElementById("removeLink");
    if (remEl) {
      remEl.href = waLink("नमस्ते, house-number पेज (prayagi-store-and-services.github.io/house-number) पर मेरा रिकॉर्ड है। कृपया इसे हटा दें।");
    }

    applyMode();
    // a link can point straight at a search: #q=474086 or #m=house&q=474086
    // (mode names: name, house, property, mobile). It runs after applyMode so
    // the value is not cleared with the rest of the form.
    if (location.hash.length > 1) {
      var hsh = location.hash.slice(1), hm = /(?:^|&)m=([a-z]+)/.exec(hsh), qv = hsh;
      if (hm) qv = qv.replace(/(?:^|&)m=[a-z]+/, "").replace(/^&/, "");
      qv = qv.replace(/^q=/, "");
      if (hm && LABEL[hm[1]] && modeEl) { modeEl.value = hm[1]; applyMode(); }
      try { qEl.value = decodeURIComponent(qv); } catch (e) { qEl.value = qv; }
      render();
    }

    if ("serviceWorker" in navigator) {
      window.addEventListener("load", function () {
        navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(function () {});
      });
    }
  }

  var API = { matchRows: matchRows, nameHit: nameHit, fatherHit: fatherHit, mobileHit: mobileHit, classify: classify, CFG: CFG };
  if (typeof window !== "undefined") window.MUNSHI_API = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
  if (typeof document !== "undefined") init();
})();
