/* Language switcher. Default English. Source text is Hindi/English mix.
   Uses the free Google Website Translator widget, loaded only when the
   chosen language is not Hindi. Choice is remembered in localStorage
   ("site_lang"). Hindi = original page, nothing third-party loaded. */
(function () {
  "use strict";
  var KEY = "site_lang";
  var LANGS = [
    ["en", "English"], ["hi", "हिन्दी"], ["bn", "বাংলা"], ["ta", "தமிழ்"], ["te", "తెలుగు"],
    ["mr", "मराठी"], ["gu", "ગુજરાતી"], ["kn", "ಕನ್ನಡ"], ["ml", "മലയാളം"], ["pa", "ਪੰਜਾਬੀ"],
    ["ur", "اردو"], ["or", "ଓଡ଼ିଆ"], ["as", "অসমীয়া"], ["ne", "नेपाली"], ["sa", "संस्कृतम्"],
    ["es", "Español"], ["fr", "Français"], ["de", "Deutsch"], ["pt", "Português"], ["ru", "Русский"],
    ["ar", "العربية"], ["zh-CN", "中文"], ["ja", "日本語"], ["id", "Bahasa Indonesia"]
  ];
  function get() { try { return localStorage.getItem(KEY); } catch (e) { return null; } }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) {} }
  var lang = get() || "en";
  if (!LANGS.some(function (l) { return l[0] === lang; })) lang = "en";

  function setCookie(v) {
    var c = v ? "/hi/" + v : "";
    var base = "googtrans=" + c + ";path=/;";
    document.cookie = v ? base + "max-age=31536000;SameSite=Lax" : "googtrans=;path=/;max-age=0";
    var host = location.hostname;
    document.cookie = v ? base + "domain=" + host + ";max-age=31536000;SameSite=Lax" : "googtrans=;path=/;domain=" + host + ";max-age=0";
  }

  /* Keep form values in Hindi: an <option> with no value attribute would
     otherwise submit its translated text. */
  function pinOptionValues() {
    document.querySelectorAll("option:not([value])").forEach(function (o) {
      o.setAttribute("value", o.textContent);
    });
  }

  function bar(id) {
    var d = document.createElement("div");
    d.className = "lang-bar notranslate";
    d.setAttribute("translate", "no");
    var l = document.createElement("label");
    l.textContent = "\uD83C\uDF10 Language ";
    var s = document.createElement("select");
    s.className = "lang-select";
    s.setAttribute("aria-label", "Language / भाषा");
    s.id = id;
    LANGS.forEach(function (x) {
      var o = document.createElement("option");
      o.value = x[0]; o.textContent = x[1];
      if (x[0] === lang) o.selected = true;
      s.appendChild(o);
    });
    s.addEventListener("change", function () {
      set(s.value);
      setCookie(s.value === "hi" ? "" : s.value);
      location.reload();
    });
    l.appendChild(s); d.appendChild(l);
    return d;
  }

  function loadTranslator() {
    window.googleTranslateElementInit = function () {
      new google.translate.TranslateElement({ pageLanguage: "hi", autoDisplay: false }, "gt-holder");
    };
    var h = document.createElement("div");
    h.id = "gt-holder"; h.className = "notranslate"; h.style.display = "none";
    document.body.appendChild(h);
    var s = document.createElement("script");
    s.async = true;
    s.src = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
    document.head.appendChild(s);
  }

  function init() {
    pinOptionValues();
    var main = document.querySelector("main");
    if (main) main.insertBefore(bar("lang-top"), main.firstChild.nextSibling || null);
    var f = document.querySelector("footer");
    if (f) f.insertBefore(bar("lang-bottom"), f.firstChild);
    document.documentElement.setAttribute("data-site-lang", lang);
    if (lang === "hi") { setCookie(""); return; }
    setCookie(lang);
    loadTranslator();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();
})();
