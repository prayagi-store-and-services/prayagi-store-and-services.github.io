/* Renders owner-managed content. Public, read-only. Source: backend GET ?action=content (published items only),
   falling back to the bundled content.json if the backend is slow or down. Everything is inserted with textContent;
   links must be https:// or #anchors. Nothing here can write anything. */
(function () {
  'use strict';
  var BACKEND = 'https://script.google.com/macros/s/AKfycbyAJG3ci-kniagsih7BXHpAPTk5h0-zKujN3Bu2VDyz5yh5fYNRor8GuVGedH1HdPmw/exec';
  var root = document.getElementById('cms-root');
  if (!root) return;
  function el(tag, text, cls) { var e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; }
  function safeUrl(u) { return /^https:\/\/[^\s]+$/i.test(u || '') ? u : (/^#[A-Za-z0-9_-]+$/.test(u || '') ? u : ''); }
  function safeImg(u) { return /^assets\/[A-Za-z0-9._\/-]+$/.test(u || '') && u.indexOf('..') < 0 ? u : (/^https:\/\/[^\s]+$/i.test(u || '') ? u : ''); }
  function section(id, title) { var s = el('section', '', 'cms-sec'); s.id = id; s.setAttribute('aria-labelledby', id + '-h'); var h = el('h2', title); h.id = id + '-h'; s.appendChild(h); return s; }
  function load(url, ms) {
    var c = typeof AbortController === 'function' ? new AbortController() : null, t = c && setTimeout(function () { c.abort(); }, ms);
    return fetch(url, { cache: 'no-store', credentials: 'omit', signal: c ? c.signal : undefined }).then(function (r) { if (t) clearTimeout(t); return r.json(); });
  }
  function render(d, live) {
    root.textContent = '';
    if (d.hero && d.hero.headline) {
      var hh = document.querySelector('.hero-copy h2'), hp = document.querySelector('.hero-copy > p');
      if (hh) hh.textContent = d.hero.headline;
      if (hp && d.hero.text) hp.textContent = d.hero.text;
      var b = document.querySelector('.hero-copy .file-button');
      if (b && d.hero.ctaText && safeUrl(d.hero.ctaLink)) { b.textContent = d.hero.ctaText; b.setAttribute('href', d.hero.ctaLink); }
      var im = document.querySelector('.hero-art img');
      if (im && safeImg(d.hero.image)) { im.setAttribute('src', d.hero.image); im.setAttribute('alt', d.hero.imageAlt || ''); var cap = document.querySelector('.hero-art .file-caption'); if (cap) cap.hidden = true; }
    }
    if (d.hours && d.hours.length) {
      var hs = section('cms-hours', 'दुकान का समय'), dl = el('dl', '', 'cms-hours');
      d.hours.forEach(function (h) { var r = el('div'); r.appendChild(el('dt', h.label)); r.appendChild(el('dd', h.text)); dl.appendChild(r); });
      hs.appendChild(dl); root.appendChild(hs);
    }
    if (d.services && d.services.length) {
      var sv = section('cms-services', 'हमारी मुख्य सेवाएँ'), g = el('div', '', 'cms-grid');
      d.services.forEach(function (s) { var c = el('article', '', 'cms-card'); c.appendChild(el('h3', s.title)); c.appendChild(el('p', s.text)); g.appendChild(c); });
      sv.appendChild(g); root.appendChild(sv);
    }
    var nbox = document.getElementById('cms-notices');
    if (nbox) {
      nbox.textContent = '';
      (d.notices || []).forEach(function (n) {
        var c = el('article', '', 'cms-notice'); c.appendChild(el('h3', n.title));
        if (n.date) c.appendChild(el('time', n.date, 'cms-date'));
        if (n.text) c.appendChild(el('p', n.text)); nbox.appendChild(c);
      });
      var empty = document.querySelector('#updates .file-callout');
      if (empty) empty.hidden = !!(d.notices && d.notices.length);
    }
    if (d.gallery && d.gallery.length) {
      var gs = section('cms-gallery', 'गैलरी'), gg = el('div', '', 'cms-gallery');
      d.gallery.forEach(function (x) {
        if (!safeImg(x.image)) return;
        var f = el('figure'), i = el('img'); i.setAttribute('src', x.image); i.setAttribute('alt', x.alt || ''); i.setAttribute('loading', 'lazy'); i.setAttribute('width', '480'); i.setAttribute('height', '320');
        f.appendChild(i); if (x.caption) f.appendChild(el('figcaption', x.caption)); gg.appendChild(f);
      });
      gs.appendChild(gg); root.appendChild(gs);
    }
    if (d.social && d.social.length) {
      var so = section('cms-social', 'हमसे जुड़ें'), row = el('div', '', 'cms-social');
      d.social.forEach(function (s) {
        var u = safeUrl(s.url); if (!u) return;
        var a = el('a', s.label || s.platform, 'cms-social-link'); a.setAttribute('href', u); a.setAttribute('rel', 'noopener noreferrer'); a.setAttribute('target', '_blank'); row.appendChild(a);
      });
      so.appendChild(row); root.appendChild(so);
    }
    root.setAttribute('data-source', live ? 'live' : 'fallback');
  }
  function fallback() { return load('content.json', 8000).then(function (d) { render(d, false); }).catch(function () {}); }
  load(BACKEND + '?action=content', 6000).then(function (d) { if (d && d.ok && d.services) render(d, true); else return fallback(); }).catch(fallback);
})();
