// Network-first service worker for the app, cache-first for shown game images. All app paths are relative.
const CACHE = "archimedea-advisor-v1";
const IMG_CACHE = "archimedea-advisor-img-v1";
const IMG_ORIGIN = "https://cdn.warframestat.us";
const IMG_PREFIX = "/img/";
const IMG_LIMIT = 40;
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./components.js",
  "./app.js",
  "./engine.js",
  "./weekly.js",
  "./data/items.js",
  "./data/rules.js",
  "./data/runs.js",
  "./data/prompt.js",
  "./data/help.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

async function trim(cache, limit) {
  const keys = await cache.keys();
  if (keys.length > limit) {
    await Promise.all(keys.slice(0, keys.length - limit).map(k => cache.delete(k)));
  }
}

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE && k !== IMG_CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Shown game images: cache first in their own bounded cache, never preloaded.
  // Opaque responses refresh in the background when online so a stored error repairs itself next visit.
  if (url.origin === IMG_ORIGIN && url.pathname.startsWith(IMG_PREFIX)) {
    e.respondWith(
      caches.open(IMG_CACHE).then(cache =>
        cache.match(req).then(hit => {
          const refresh = () => fetch(req).then(res => {
            if (res.ok || res.type === "opaque") {
              return cache.put(req, res.clone()).then(() => trim(cache, IMG_LIMIT)).then(() => res);
            }
            return res;
          });
          if (hit) {
            if (hit.type === "opaque") e.waitUntil(refresh().catch(() => {}));
            return hit;
          }
          return refresh();
        })
      ).catch(() => Response.error())
    );
    return;
  }

  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.origin === "https://fonts.googleapis.com" || url.origin === "https://fonts.gstatic.com";
  if (!sameOrigin && !isFont) return;

  // Always try the network first so a new version shows up right away; fall back to cache offline.
  e.respondWith(
    (sameOrigin ? fetch(req.url, { cache: "no-cache" }) : fetch(req))
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(req).then(hit => hit || (req.mode === "navigate" ? caches.match("./index.html") : Response.error())))
  );
});
