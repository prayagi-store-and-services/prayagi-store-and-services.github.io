/* Offline cache for the house-number page.
   The page, its script and the data file are cached on the first visit, so
   search keeps working with no network. Cached copies are served first and
   refreshed in the background (stale-while-revalidate), so the 15-day data
   refresh reaches a returning visitor on their next visit without them having
   to clear anything. */
var CACHE = "house-number-v5";
var ASSETS = ["./", "./index.html", "./app.js", "./house-records.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) {
        // revalidate on install so a new deploy is picked up even while the
        // browser still holds the old copies in its HTTP cache
        return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: "no-cache" }); }));
      })
      .then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (e) {
  e.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== CACHE; })
        .map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (e) {
  var req = e.request;
  if (req.method !== "GET") return;
  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then(function (hit) {
      var fresh = fetch(new Request(req, { cache: "no-cache" })).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return hit || caches.match("./index.html");
      });
      return hit || fresh;
    })
  );
});
