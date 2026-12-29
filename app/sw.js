/* Prayagi app service worker.
 *
 * Deploy ke baad safed screen se bachav (reel DhDyKZdT1TG ka pattern):
 *  - HTML: network-first, offline par cache se
 *  - shell assets (.js/.css): stale-while-revalidate
 *  - asset load fail (404/network): page ko EK reload, 10 second guard ke saath
 *  - cache ka naam roz khud badalta hai (assets/sw-core.js) — manual bump nahi
 */
importScripts('../assets/sw-core.js');

var PREFIX = 'prayagi-app';
var CACHE = SWCore.cacheVersion(PREFIX);
var SHELL = ['/app/', '/app/app.css', '/app/app.js', '/app/manifest.webmanifest', '/app/icons/icon-192.png', '/app/icons/icon-512.png', '/assets/site-2026.css'];
/* Sirf app shell cache hota hai; API/backend calls kabhi cache nahi. */
self.addEventListener('install', function (e) {
  e.waitUntil(
    caches.open(CACHE).then(function (c) {
      /* ek file 404 ho to poora install fail na ho */
      return Promise.all(SHELL.map(function (u) {
        return c.add(new Request(u, { cache: 'no-cache' })).catch(function () {});
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) {
        return k !== CACHE && k !== SWCore.RELOAD_CACHE;
      }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

/* Page ko ek reload bhejo — 10 second ke andar doosra reload nahi. */
function askClientsToReload(clientId) {
  var now = Date.now();
  return caches.open(SWCore.RELOAD_CACHE).then(function (c) {
    return c.match(SWCore.RELOAD_MARK).then(function (hit) {
      return hit ? hit.text() : '0';
    }).then(function (txt) {
      var last = Number(txt) || 0;
      if (!SWCore.shouldReload(now, last, SWCore.RELOAD_GAP_MS)) return;   /* guard: loop nahi */
      return c.put(SWCore.RELOAD_MARK, new Response(String(now))).then(function () {
        return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      }).then(function (list) {
        return Promise.all(list.map(function (cl) {
          if (clientId && cl.id !== clientId) return null;
          return cl.navigate(cl.url).catch(function () {});
        }));
      });
    });
  }).catch(function () {});
}

function shellAssetFetch(req, clientId) {
  return caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var fresh = fetch(new Request(req, { cache: 'no-cache' })).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        return res;
      }
      /* 404 / 5xx: purani copy ho to wahi do, warna page ko reload karwao */
      if (hit) return hit;
      askClientsToReload(clientId);
      return res;
    }).catch(function () {
      if (hit) return hit;
      askClientsToReload(clientId);           /* network fail — reload guard */
      return new Response('', { status: 504 });
    });
    return hit || fresh;
  });
}

function navigationFetch(req, clientId) {
  return fetch(new Request(req, { cache: 'no-cache' })).then(function (res) {
    if (res && res.ok) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
    }
    return res;
  }).catch(function () {
    return caches.match(req).then(function (hit) {
      return hit || caches.match('./index.html') || caches.match('./');
    }).then(function (hit) {
      if (hit) return hit;
      askClientsToReload(clientId);
      return new Response('', { status: 504 });
    });
  });
}

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;             /* backend/Google: chhua nahi */
  if (SHELL.indexOf(url.pathname) === -1) return;        /* shell ke bahar kuch nahi chhedte */

  if (SWCore.isNavigationRequest(req)) {
    e.respondWith(navigationFetch(req, e.clientId));
    return;
  }
  e.respondWith(shellAssetFetch(req, e.clientId));
});
