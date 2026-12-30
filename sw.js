// Network-first service worker for offline use. All paths are relative to the app root.
const CACHE = "archimedea-advisor-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./components.js",
  "./app.js",
  "./engine.js",
  "./data/items.js",
  "./data/rules.js",
  "./data/runs.js",
  "./data/prompt.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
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
