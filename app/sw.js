/* Prayagi app service worker.
 *
 * Deploy ke baad safed screen se bachav (reel DhDyKZdT1TG ka pattern):
 *  - HTML: network-first, offline par cache se
 *  - shell assets (.js/.css): stale-while-revalidate
 *  - asset load fail (404/network): page ko EK reload, 10 second guard ke saath
 *  - cache ka naam din ke hisaab se banta hai (assets/sw-core.js) — manual bump nahi;
 *    naya naam tabhi lagta hai jab sw.js khud update hota hai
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

/* Page ko reload bhejo — par din me kul 2 se zyada nahi, aur do reload ke beech
 * kam se kam 10 second. Isse gayab (404) file par page har 10 second me refresh
 * hone wala loop khatam ho jata hai. */
function askClientsToReload(clientId) {
  var now = Date.now();
  var today = SWCore.dateKey(now);
  return caches.open(SWCore.RELOAD_CACHE).then(function (c) {
    return c.match(SWCore.RELOAD_STATE_MARK).then(function (hit) {
      return hit ? hit.text() : '';
    }).then(function (raw) {
      var state = SWCore.readReloadState(raw, today);
      if (!SWCore.reloadAllowed(now, state, SWCore.RELOAD_GAP_MS, SWCore.RELOAD_MAX_PER_DAY)) return false;
      var next = SWCore.nextReloadState(now, state);
      next.day = today;
      return c.put(SWCore.RELOAD_STATE_MARK, new Response(JSON.stringify(next))).then(function () {
        return self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      }).then(function (list) {
        return Promise.all(list.map(function (cl) {
          if (clientId && cl.id !== clientId) return null;
          return cl.navigate(cl.url).catch(function () {});
        }));
      }).then(function () { return true; });
    });
  }).catch(function () { return false; });
}

/* File na mile to: cache ki copy do, warna quota ke hisaab se chhota fallback
 * (reload ho raha ho to khaali 504, warna "phir se load karein" / khaali 200). */
function serveFallback(req, clientId) {
  return Promise.resolve(askClientsToReload(clientId)).then(function (reloaded) {
    if (reloaded) return new Response('', { status: 504 });
    var fb = SWCore.fallbackBody(SWCore.fallbackKind(req.url));
    return new Response(fb.body, { status: fb.status, headers: { 'Content-Type': fb.contentType } });
  });
}

function shellAssetFetch(req, clientId) {
  return caches.match(req, { ignoreSearch: true }).then(function (hit) {
    var fresh = fetch(new Request(req, { cache: 'no-cache' })).then(function (res) {
      if (res && res.ok) {
        var copy = res.clone();
        caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        return res;
      }
      /* 404 / 5xx: purani copy ho to wahi do, warna reload (quota ke andar) ya fallback */
      if (hit) return hit;
      return serveFallback(req, clientId);
    }).catch(function () {
      if (hit) return hit;
      return serveFallback(req, clientId);    /* network fail — quota ke andar reload, warna fallback */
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
      return serveFallback(req, clientId);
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
