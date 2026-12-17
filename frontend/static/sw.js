/* Service Worker KontribusiQ — cache aset statis aman & fallback offline.
   Aturan keamanan: JANGAN pernah menyimpan respons /api/* atau halaman HTML admin ke cache.
   Strategi:
   - Navigasi HTML: Network-First -> fallback /offline.html.
   - Aset ber-hash di /assets/ dan /css/: Cache-First; nama berubah tiap
     build/isi berubah dan server memberi HTTP cache immutable setahun,
     jadi tidak perlu revalidasi. HTML network-first selalu menunjuk nama
     ber-hash dari build yang sama, sehingga pasangan HTML/CSS/JS sinkron.
   - Aset kode statis tanpa hash (.js/.css, termasuk alias transisi nama
     polos untuk tab lama): Network-First, bukan cache-first.
   - Aset media/ikon/font: Stale-While-Revalidate untuk kecepatan render. */
const CACHE_NAME = "kontribusiq-static-v15";
const PRECACHE_ASSETS = [
  "/offline.html",
  "/css/design.css",
  "/css/shell.css",
  "/css/layout.css",
  "/css/dash.css",
  "/css/daftar.css",
  "/icons.svg",
  "/logo.svg",
  "/favicon.svg",
  "/icon-192.png",
  "/icon-512.png",
  "/icon-maskable-512.png",
  "/apple-touch-icon.png",
];
// Diisi saat build (scripts/prerender.mjs) dengan aset hash yang dipakai offline.html.
const BUILD_ASSETS = [];
const CODE_ASSET_RE = /\.(css|js)$/i;
// Cermin deteksi hash di server.js: /assets/<nama>-<hash8>.js|css (charset
// chunk Vite) dan /css/<nama>-<hash8>.css dengan hash heksadesimal saja
// (hash isi dari scripts/css-ber-hash.mjs). Charset longgar di /css/ akan
// menganggap alias nama polos berakhiran -<8 karakter> (mis.
// tugas-individu.css) ber-hash dan menyajikannya cache-first selamanya;
// alias polos harus tetap network-first di cabang kode statis bawah.
const HASHED_ASSET_RE = /^(\/assets\/.+-[A-Za-z0-9_-]{8}\.(css|js)|\/css\/.+-[a-f0-9]{8}\.css)$/;
const MEDIA_ASSET_RE = /\.(svg|png|jpg|jpeg|webp|ico|woff2|webmanifest)$/i;

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        Promise.all(
          [...PRECACHE_ASSETS, ...BUILD_ASSETS].map((asset) =>
            fetch(new Request(asset, { cache: "no-cache" }))
              .then((res) => (res && res.ok ? cache.put(asset, res) : null))
              .catch(() => null)
          )
        )
      )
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

  // Chunk ber-hash: Cache-First. Nama berkas berubah tiap build dan server
  // memberi immutable setahun, jadi revalidasi jaringan seperti jalur aset
  // statis di bawah hanya menetralkan optimasi itu.
  // Cache Storage juga menjaga precache BUILD_ASSETS untuk offline.html.
  if (HASHED_ASSET_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(req).then((hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res && res.ok && res.type === "basic") {
              cache.put(req, res.clone());
            }
            return res;
          })
        )
      )
    );
    return;
  }

  // Aset kode statis (.js / .css): Network-First dengan bypass HTTP cache stale agar versi JS & CSS selalu selaras pasca deploy.
  if (CODE_ASSET_RE.test(url.pathname) && url.pathname !== "/sw.js") {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        fetch(new Request(req, { cache: "no-cache" }))
          .then((res) => {
            if (res && res.ok && res.type === "basic") {
              cache.put(req, res.clone());
            }
            return res;
          })
          .catch(() => cache.match(req).then((hit) => hit || Response.error()))
      )
    );
    return;
  }

  // Aset media/ikon/font: Stale-While-Revalidate.
  if (MEDIA_ASSET_RE.test(url.pathname)) {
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
            .catch(() => cached || Response.error());
          return cached || networkFetch;
        })
      )
    );
  }
});
