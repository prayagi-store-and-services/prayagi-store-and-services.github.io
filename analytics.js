/* Netra analytics consent gate (GA4 + Microsoft Clarity).
   Loads NOTHING until the visitor taps Accept. The choice is remembered on this
   device (localStorage "netra_analytics_consent" = "yes" | "no"); choosing
   "No thanks" loads nothing, ever. Clarity runs only after Accept, only when a
   shop project id is set below, and every form field (including fields added later)
   carries data-clarity-mask. An empty id keeps Clarity fully off (fail closed). */
(function () {
  "use strict";

  /* ---- configuration (same values on every Netra site) ---- */
  var GA4_MEASUREMENT_ID = "G-G0LT31839L";
  // Shop-only Clarity project id. Leave "" until the shop project exists; empty = off.
  // (The old shared Netra project id is intentionally not used on this site.)
  var CLARITY_PROJECT_ID = "zlppr8f4nv";
  var CLARITY_ENABLED = /^[a-z0-9]{8,12}$/.test(CLARITY_PROJECT_ID);
  var PRIVACY_URL = "https://prayagi-store-and-services.github.io/netra-eco/legal/data-safety.html";

  var KEY = "netra_analytics_consent";

  function choice() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  function loadAnalytics() {
    /* Google Analytics 4 */
    var g = document.createElement("script");
    g.async = true;
    g.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(GA4_MEASUREMENT_ID);
    document.head.appendChild(g);
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag("js", new Date());
    window.gtag("config", GA4_MEASUREMENT_ID, { anonymize_ip: true });

    // No Clarity request, queue or recording without a shop project id.
    if (!CLARITY_ENABLED) return;
    /* Microsoft Clarity: masking is applied in the page and also set in the project dashboard */
    watchForms();
    window.clarity = window.clarity || function () {
      (window.clarity.q = window.clarity.q || []).push(arguments);
    };
    var c = document.createElement("script");
    c.async = true;
    c.src = "https://www.clarity.ms/tag/" + encodeURIComponent(CLARITY_PROJECT_ID);
    document.head.appendChild(c);
  }

  function maskForms() {
    var fields = document.querySelectorAll("input, textarea, select");
    for (var i = 0; i < fields.length; i++) {
      fields[i].setAttribute("data-clarity-mask", "true");
    }
  }

  // Mask forms inserted after load too (booking, inquiry, etc.).
  function watchForms() {
    if (typeof MutationObserver === "undefined" || !document.body) return;
    new MutationObserver(maskForms).observe(document.body, { childList: true, subtree: true });
  }

  function banner() {
    if (document.getElementById("netra-consent")) return;
    var bar = document.createElement("div");
    bar.id = "netra-consent";
    bar.setAttribute("role", "dialog");
    bar.setAttribute("aria-label", "Analytics consent");
    bar.style.cssText =
      "position:fixed;left:0;right:0;bottom:0;z-index:99999;" +
      "background:#101b15;color:#e8f0ea;border-top:1px solid #274436;" +
      "padding:14px 16px;display:flex;flex-wrap:wrap;gap:10px;" +
      "align-items:center;justify-content:center;" +
      "font:14px/1.5 system-ui,sans-serif;text-align:center";
    var text = document.createElement("span");
    text.style.cssText = "max-width:62ch;display:inline-block";
    text.textContent =
      "आपकी अनुमति से यह साइट Google Analytics और Microsoft Clarity (क्लिक और स्क्रॉल का रिकॉर्ड) चलाती है। " +
      "फ़ॉर्म में भरी जानकारी छिपी रहती है। अनुमति देने पर ही ये चलते हैं। ";
    var link = document.createElement("a");
    link.href = PRIVACY_URL;
    link.textContent = "डेटा कैसे उपयोग होता है";
    link.style.cssText = "color:#7fd6a8";
    text.appendChild(link);
    function btn(label, primary) {
      var b = document.createElement("button");
      b.type = "button";
      b.textContent = label;
      b.style.cssText =
        "padding:10px 18px;border-radius:10px;border:1px solid #2e5a44;" +
        "font:600 14px system-ui,sans-serif;cursor:pointer;min-height:44px;" +
        (primary
          ? "background:#1e6f50;color:#ffffff"
          : "background:transparent;color:#cfe3d6");
      return b;
    }
    var yes = btn("Accept", true);
    yes.setAttribute("aria-label", "अनुमति दें (Accept)");
    var no = btn("No thanks", false);
    yes.addEventListener("click", function () {
      try { localStorage.setItem(KEY, "yes"); } catch (e) {}
      bar.remove();
      maskForms();
      loadAnalytics();
    });
    no.addEventListener("click", function () {
      try { localStorage.setItem(KEY, "no"); } catch (e) {}
      bar.remove();
    });
    var btnRow = document.createElement("div");
    btnRow.style.cssText = "display:flex;gap:10px;flex-wrap:nowrap;justify-content:center";
    btnRow.appendChild(yes);
    btnRow.appendChild(no);
    bar.appendChild(text);
    bar.appendChild(btnRow);
    document.body.appendChild(bar);
  }

  var saved = choice();
  if (saved === "yes") { maskForms(); loadAnalytics(); return; }
  if (saved === "no") { return; }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", banner);
  } else {
    banner();
  }
})();
