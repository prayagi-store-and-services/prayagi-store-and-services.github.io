/* Offline cache for the house-number page.
   The page, its script and the data file are cached on the first visit, so
   search keeps working with no network. Cached copies are served first and
   refreshed in the background (stale-while-revalidate), so the 15-day data
   refresh reaches a returning visitor on their next visit without them having
   to clear anything. */
var CACHE = "house-number-v2";
var ASSETS = ["./", "./index.html", "./app.js", "./data.js"];

self.addEventListener("install", function (e) {
  e.waitUntil(
    caches.open(CACHE)
      .then(function (c) { return c.addAll(ASSETS); })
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
      var fresh = fetch(req).then(function (res) {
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
