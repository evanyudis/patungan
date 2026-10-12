const CACHE = "patungan-v9";
// Pinned with the app: tesseract.js 7.0.0, tesseract.js-core 7.0.0, tessdata 4.0.0_best_int.
const SHELL = ["/", "/craft", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/icon-maskable-512.png", "/apple-touch-icon.png", "/craft/receipt-printer", "/craft/rolling-number", "/craft/assigning-chips", "/craft/add-person-flow"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(SHELL);
    const assets = new Set();
    for (const path of SHELL) {
      if (/\.(png|webmanifest|svg|jpe?g|gz|wasm)$/.test(path)) continue;
      const response = await cache.match(path);
      if (!response) continue;
      const html = await response.text();
      for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"\s]+)"/g)) assets.add(match[1]);
    }
    if (assets.size) await cache.addAll([...assets]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("patungan-") && key !== CACHE).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/tesseract/")) {
    event.respondWith(cacheFirst(url.pathname, request));
    return;
  }
  const key = request.mode === "navigate" ? url.pathname : request;
  const asset = url.pathname.startsWith("/_next/") || /\.(?:png|svg|webmanifest|woff2?)$/.test(url.pathname);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    if (asset) {
      try {
        const response = await fetch(request);
        if (response.ok) await cache.put(key, response.clone());
        return response;
      } catch {
        const cached = await cache.match(key);
        if (cached) return cached;
        return Response.error();
      }
    }
    try {
      const response = await fetch(request);
      if (response.ok) await cache.put(key, response.clone());
      return response;
    } catch {
      const cached = await cache.match(key);
      if (cached) return cached;
      if (request.mode === "navigate") {
        const shell = await cache.match("/");
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});

async function cacheFirst(path, request) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(path);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) await cache.put(path, response.clone());
  return response;
}
