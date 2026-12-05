const prefix = `designbox:${self.registration.scope}:`;
const cacheName = prefix + "__CACHE_VERSION__";
const files = "__PRECACHE_FILES__";
const appShell = new URL("index.html", self.registration.scope).href;
const assets = new Set(files.map((file) => new URL(file, self.registration.scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll([...assets])));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((keys) => Promise.all(keys
    .filter((key) => key.startsWith(prefix) && key !== cacheName)
    .map((key) => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && request.url.startsWith(self.registration.scope)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(appShell, { ignoreVary: true })) ?? fetch(request)));
  } else if (assets.has(request.url)) {
    event.respondWith(caches.open(cacheName).then(async (cache) =>
      (await cache.match(request.url, { ignoreVary: true })) ?? fetch(request)));
  }
});
