// Cache only the public app shell. Account requests and tokens never enter Cache Storage.
const CACHE = "first1000-v8";
const FILES = [
  "./",
  "index.html",
  "styles.css",
  "app.js",
  "core.js",
  "snowball.svg",
  "wordmark.svg",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
  "apple-touch-icon.png",
  "../fonts/Satoshi-Regular.woff2",
  "../fonts/Satoshi-Medium.woff2",
  "../fonts/Satoshi-Bold.woff2",
  "../fonts/Satoshi-Black.woff2",
];
const allowed = new Set(FILES.map((path) => new URL(path, self.location).href));
self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("first1000-") && key !== CACHE)
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET" || !allowed.has(event.request.url)) return;
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(
            caches.open(CACHE).then((cache) => cache.put(event.request, copy)),
          );
        }
        return response;
      })
      .catch(() => caches.match(event.request)),
  );
});
