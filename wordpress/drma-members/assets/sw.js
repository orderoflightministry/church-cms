/* DRMA Members App service worker: keeps the app page for offline use. Push notifications are handled by OneSignal's own worker. */
var CACHE = 'drma-app-__VERSION__';
var APP = '__APP_URL__';
self.addEventListener('install', function (e) { e.waitUntil(caches.open(CACHE).then(function (c) { return c.add(APP); }).catch(function () {})); self.skipWaiting(); });
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) { return Promise.all(keys.filter(function (k) { return k.indexOf('drma-app-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); })); }));
  self.clients.claim();
});
// The app page: newest copy from the network, the saved copy when offline.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET' || e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).then(function (r) {
    if (r.ok && e.request.url.split('#')[0].split('?')[0] === APP.split('?')[0]) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(APP, copy); }); }
    return r;
  }).catch(function () { return caches.match(APP); }));
});
