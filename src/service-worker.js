const prefix = `designbox:${self.registration.scope}:`;
const cacheName = prefix + "__CACHE_VERSION__";
const files = "__PRECACHE_FILES__";
// Pages serves the document at the scope URL and redirects /index.html.
const appShell = self.registration.scope;
const assetDirectory = new URL("assets/", appShell).href;
const assets = new Set(files.filter((file) => file !== "index.html").map((file) => new URL(file, appShell).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    const shell = new Request(appShell, { cache: "reload", redirect: "error" });
    await cache.addAll([shell, ...assets]);
    await self.skipWaiting();
  })());
});

async function previousCaches() {
  return (await caches.keys()).filter((key) => key.startsWith(prefix) && key !== cacheName);
}

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    // Keep the previous build's hashed chunks for editor tabs that are still open.
    const stale = (await previousCaches()).slice(0, -1);
    await Promise.all(stale.map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function navigate(request) {
  let response;
  try {
    response = await fetch(request);
    if (response.status < 500) return response;
  } catch {
    // Cold starts and reloads can use the installed app shell while offline.
  }
  const cache = await caches.open(cacheName);
  return (await cache.match(appShell, { ignoreVary: true })) ?? response ?? Response.error();
}

async function loadAsset(request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request.url, { ignoreVary: true });
  if (cached) return cached;
  if (request.url.startsWith(assetDirectory)) {
    for (const key of (await previousCaches()).reverse()) {
      const previous = await caches.open(key);
      const asset = await previous.match(request.url, { ignoreVary: true });
      if (asset) return asset;
    }
  }
  return fetch(request);
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (request.mode === "navigate" && request.url.startsWith(appShell)) {
    event.respondWith(navigate(request));
  } else if (assets.has(request.url) || request.url.startsWith(assetDirectory)) {
    event.respondWith(loadAsset(request));
  }
});
