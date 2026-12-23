/* Prayagi app service worker.
 * Caches the app shell only (HTML/CSS/JS/icons). API calls are never cached:
 * the app must show the live answer from the backend, never a remembered one.
 * Bump VERSION when any shell file changes.
 */
var VERSION = 'prayagi-app-v1';
var SHELL = [
  '/app/',
  '/app/app.css',
  '/app/app.js',
  '/app/manifest.webmanifest',
  '/app/icons/icon-192.png',
  '/app/icons/icon-512.png',
  '/assets/site-2026.css'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== location.origin) return;          // backend, Google: never touched
  if (SHELL.indexOf(url.pathname) === -1) return;      // only shell files are served from cache
  e.respondWith(caches.match(req).then(function (hit) { return hit || fetch(req); }));
});
