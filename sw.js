/*
  WHAT THIS FILE IS FOR
  This is a "service worker": a small helper script that the browser runs in the background so that the app
  can be installed on a phone and still open when you have no internet. It keeps copies of the app's files and
  of up to 40 game pictures in a "cache" (a local storage shelf inside the browser).

  WHEN IT RUNS
  In the background, whenever the browser opens the app over https:// or http:// (never when opening
  index.html directly as a local file). The browser installs it once, updates it when the file changes, and
  asks it before fetching files or pictures from the internet.

  WHAT GOES IN
  Requests that the app makes for its own files, web fonts, or Warframe item pictures on cdn.warframestat.us.

  WHAT COMES OUT
  Either a fresh file from the internet or a saved copy from the cache when you are offline.
*/

// Names of the two local storage shelves (caches). App files and pictures stay separate so pictures can have
// their own size limit without ever pushing out the app itself.
const CACHE = "archimedea-advisor-v1";
const IMG_CACHE = "archimedea-advisor-img-v1";

// Where game pictures live ("origin" means the website address) and how many we keep at most.
const IMG_ORIGIN = "https://cdn.warframestat.us";
const IMG_PREFIX = "/img/";
const IMG_LIMIT = 40;

// Every file the app needs to start offline. All paths start with "./" so the app works in any subfolder.
const ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./components.js",
  "./app.js",
  "./engine.js",
  "./weekly.js",
  "./scan.js",
  "./data/items.js",
  "./data/rules.js",
  "./data/runs.js",
  "./data/prompt.js",
  "./data/help.js",
  "./data/prints.js",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

// ---------------------------------------------------------------------------------------------------------
// SECTION 1: Keep the picture cache small.
// This function checks how many pictures are saved and deletes the oldest ones if there are more than the
// limit (40), so that the app does not fill up your phone's storage.
// ---------------------------------------------------------------------------------------------------------
async function trim(cache, limit) {
  const keys = await cache.keys();
  if (keys.length > limit) {
    await Promise.all(keys.slice(0, keys.length - limit).map(key => cache.delete(key)));
  }
}

// ---------------------------------------------------------------------------------------------------------
// SECTION 2: Install and clean up old versions.
// ---------------------------------------------------------------------------------------------------------

// Runs when the browser installs this service worker. It downloads and saves all app files listed in ASSETS,
// then takes over right away instead of waiting for all tabs to close.
self.addEventListener("install", event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Runs once the new service worker becomes active. It deletes any leftover caches from older versions (while
// keeping the current app cache and picture cache), so that old files do not linger.
self.addEventListener("activate", event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys.filter(key => key !== CACHE && key !== IMG_CACHE).map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

// ---------------------------------------------------------------------------------------------------------
// SECTION 3: Answer requests for pictures, app files and fonts.
// Every time the app asks for a file or picture (a "fetch"), this code decides whether to serve the saved copy
// first or try the internet first.
// ---------------------------------------------------------------------------------------------------------
self.addEventListener("fetch", event => {
  const request = event.request;
  // Only handle simple reads ("GET"), never form submissions or other requests.
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  // Game pictures (for example Ash.png on cdn.warframestat.us/img/):
  // Served from the cache first so pictures appear instantly and work offline. Pictures are only saved after
  // they are shown on screen, never downloaded ahead of time.
  // Because the picture comes from another website, the browser gives us an "opaque" response (a sealed box
  // whose status we cannot inspect). When online, we quietly refresh that picture in the background so a
  // broken download repairs itself on the next visit.
  if (url.origin === IMG_ORIGIN && url.pathname.startsWith(IMG_PREFIX)) {
    event.respondWith(
      caches.open(IMG_CACHE).then(cache =>
        cache.match(request).then(hit => {
          const refresh = () => fetch(request).then(response => {
            if (response.ok || response.type === "opaque") {
              return cache.put(request, response.clone())
                .then(() => trim(cache, IMG_LIMIT))
                .then(() => response);
            }
            return response;
          });
          if (hit) {
            if (hit.type === "opaque") event.waitUntil(refresh().catch(() => {}));
            return hit;
          }
          return refresh();
        })
      ).catch(() => Response.error())
    );
    return;
  }

  // Only handle the app's own files ("sameOrigin") and Google Fonts. Requests to other sites (like the weekly
  // API on api.warframestat.us) are left untouched so they always go straight to the internet.
  const sameOrigin = url.origin === self.location.origin;
  const isFont = url.origin === "https://fonts.googleapis.com"
    || url.origin === "https://fonts.gstatic.com";
  if (!sameOrigin && !isFont) return;

  // App files and fonts: always try the internet first ("network-first") so a newly published update shows up
  // right away, and save a fresh copy for later. If you are offline, fall back to the saved copy (or to
  // index.html when opening the page itself).
  event.respondWith(
    (sameOrigin ? fetch(request.url, { cache: "no-cache" }) : fetch(request))
      .then(response => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(cache => cache.put(request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(request).then(hit => {
        if (hit) return hit;
        return request.mode === "navigate" ? caches.match("./index.html") : Response.error();
      }))
  );
});
