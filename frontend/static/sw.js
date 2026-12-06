/* Service Worker KontribusiQ — cache aset statis ringan & fallback offline aman.
   Aturan keamanan: JANGAN pernah menyimpan respons /api/* atau halaman HTML admin ke cache. */
const CACHE_NAME = "kontribusiq-static-v4";
const PRECACHE_ASSETS = [
  "/offline.html",
  "/css/design.css",
  "/css/shell.css",
  "/css/layout.css",
  "/css/dash.css",
  "/css/daftar.css",
  "/icons.svg",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
];
// Diisi saat build (scripts/prerender.mjs) dengan aset hash yang dipakai offline.html.
const BUILD_ASSETS = [];
const STATIC_EXT_RE = /\.(css|js|svg|png|jpg|jpeg|webp|ico|woff2|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll([...PRECACHE_ASSETS, ...BUILD_ASSETS]))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Jangan pernah intersep atau cache endpoint API (data privat & autentikasi).
  if (url.pathname === "/api" || url.pathname.startsWith("/api/")) return;

  // Navigasi halaman HTML: selalu network-first, fallback ke offline.html saat putus koneksi.
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).catch(() => caches.match("/offline.html"))
    );
    return;
  }

  // Aset statis publik: Stale-While-Revalidate.
  if (STATIC_EXT_RE.test(url.pathname) && url.pathname !== "/sw.js") {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((cached) => {
          const networkFetch = fetch(req)
            .then((res) => {
              if (res && res.ok && res.type === "basic") {
                cache.put(req, res.clone());
              }
              return res;
            })
            .catch(() => cached);
          return cached || networkFetch;
        })
      )
    );
  }
});
