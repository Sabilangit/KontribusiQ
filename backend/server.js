const express = require("express");
const session = require("express-session");
const path = require("path");
const FirestoreSessionStore = require("./session-store");
const {
  getSessionCookieOptions,
  resolveSessionSecret,
  securityHeadersMiddleware,
  csrfGuard,
  isBlockedStaticPath,
} = require("./security");
const { createAdminPageGuard, createAuthPageGuard, isAdminHtmlPath, isAuthHtmlPath } = require("./auth-middleware");
const authRoutes = require("./auth");
const projectRoutes = require("./projects");
const taskRoutes = require("./tasks");
const progressRoutes = require("./progress");
const ratingRoutes = require("./ratings");
const contributionRoutes = require("./contribution");
const reportRoutes = require("./laporan");
const dashboardRoutes = require("./dashboard");
const adminRoutes = require("./admin-routes");
const searchRoutes = require("./search-routes");
const individualTaskRoutes = require("./individual-tasks");
const feedbackRoutes = require("./feedback");
const cronRoutes = require("./cron-routes");

const app = express();
const PORT = process.env.PORT || 3000;
const sessionSecret = resolveSessionSecret();

app.disable("x-powered-by");

if (process.env.TRUST_PROXY !== undefined) {
  const raw = process.env.TRUST_PROXY.trim();
  if (/^\d+$/.test(raw)) app.set("trust proxy", Number(raw));
  else if (raw === "false") app.set("trust proxy", false);
  else if (raw === "loopback" || raw === "linklocal" || raw === "uniquelocal") app.set("trust proxy", raw);
  else throw new Error("TRUST_PROXY tidak valid. Gunakan angka hop, 'false', atau subnet tepercaya.");
} else if (process.env.NODE_ENV === "production") {
  app.set("trust proxy", 1);
}

// Hasil build frontend (Vite + Svelte). Dapat diganti lewat FRONTEND_DIST_DIR.
const PUBLIC_DIR = process.env.FRONTEND_DIST_DIR
  ? path.resolve(process.env.FRONTEND_DIST_DIR)
  : path.join(__dirname, "..", "frontend", "dist");
const CACHEABLE_ASSET_EXTS = new Set([".css", ".js", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".woff2", ".ico"]);

const staticFiles = express.static(PUBLIC_DIR, {
  etag: true,
  lastModified: true,
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (ext === ".html") {
      if (!res.getHeader("Cache-Control")) {
        res.setHeader("Cache-Control", "no-cache");
      }
      res.setHeader("Speculation-Rules", '"/speculation.json"');
    } else if (path.basename(filePath).toLowerCase() === "speculation.json") {
      res.setHeader("Content-Type", "application/speculationrules+json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=300");
    } else if (path.basename(filePath).toLowerCase() === "manifest.webmanifest") {
      res.setHeader("Content-Type", "application/manifest+json; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
    } else if (path.basename(filePath).toLowerCase() === "sitemap.xml") {
      res.setHeader("Content-Type", "application/xml; charset=utf-8");
      res.setHeader("Cache-Control", "public, max-age=3600");
    } else if (path.basename(filePath).toLowerCase() === "sw.js") {
      res.setHeader("Cache-Control", "no-cache");
    } else if (CACHEABLE_ASSET_EXTS.has(ext)) {
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    }
  },
});

app.use(securityHeadersMiddleware);

// Alamat bersih halaman SPA: /dashboard dilayani dari dashboard.html. Daftar ini sengaja eksplisit (bukan
// express.static extensions) agar halaman admin yang dijaga sesi (/admin.html dst.) tidak bisa dibuka tanpa penjaga.
// Harus sama dengan kunci di frontend/src/app/routes.js (dicek oleh tes).
const SPA_CLEAN_PAGES = new Set([
  "/dashboard",
  "/proyek",
  "/tugas-individu",
  "/tugas-saya",
  "/notifikasi",
  "/laporan",
  "/profil",
  "/panduan",
  "/daftar-proyek",
]);
app.SPA_CLEAN_PAGES = SPA_CLEAN_PAGES;

// Alamat bersih halaman publik non-SPA: /masuk dilayani dari masuk.html. Sama seperti SPA_CLEAN_PAGES, daftarnya
// eksplisit agar halaman admin yang dijaga sesi tidak ikut terbuka tanpa penjaga.
const PUBLIC_CLEAN_PAGES = new Set(["/masuk", "/daftar", "/lupa-password", "/reset-password", "/demo"]);
app.PUBLIC_CLEAN_PAGES = PUBLIC_CLEAN_PAGES;

// Alamat proyek: daftar di /proyek, detail di /proyek/{id}. Detail dilayani dari proyek-detail.html.
// Alamat lama (/proyek-saya, /proyek.html?id=5) dialihkan permanen ke bentuk barunya.
const PROJECT_DETAIL_PATH = /^\/proyek\/[1-9]\d*\/?$/;
app.use((req, res, next) => {
  if (req.method !== "GET" && req.method !== "HEAD") return next();
  const queryAt = req.url.indexOf("?");
  const search = queryAt >= 0 ? req.url.slice(queryAt) : "";
  if (req.path === "/proyek-saya" || req.path === "/proyek-saya.html") {
    return res.redirect(301, `/proyek${search}`);
  }
  if (req.path === "/proyek" || req.path === "/proyek.html") {
    const query = new URLSearchParams(search);
    const id = query.get("id");
    if (id && /^[1-9]\d*$/.test(id)) {
      query.delete("id");
      const rest = query.toString();
      return res.redirect(301, `/proyek/${id}${rest ? `?${rest}` : ""}`);
    }
  }
  if (PROJECT_DETAIL_PATH.test(req.path)) {
    req.url = `/proyek-detail.html${search}`;
  }
  next();
});

app.use((req, res, next) => {
  if (
    (req.method === "GET" || req.method === "HEAD") &&
    (SPA_CLEAN_PAGES.has(req.path) || PUBLIC_CLEAN_PAGES.has(req.path))
  ) {
    req.url = req.url.replace(req.path, `${req.path}.html`);
  }
  next();
});

// Blokir eksposur file sisa non-aplikasi di folder statis sebelum menyajikan file statis.
app.isBlockedStaticPath = isBlockedStaticPath;
app.adminPageGuard = createAdminPageGuard;
app.use((req, res, next) => {
  if (isBlockedStaticPath(req.path)) {
    return res.status(404).end();
  }
  next();
});

// Layani file statis non-admin SEBELUM middleware session agar CSS/JS/SVG/HTML publik
// tidak memicu pembacaan FirestoreSessionStore pada setiap request aset.
app.use((req, res, next) => {
  if (req.path === "/api" || req.path.startsWith("/api/")) return next();
  if (isAdminHtmlPath(req.path) || isAuthHtmlPath(req.path)) return next();
  return staticFiles(req, res, next);
});

app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  if (req.body === undefined || req.body === null) req.body = {};
  next();
});
app.use("/api/cron", cronRoutes);
app.use(
  session({
    store: new FirestoreSessionStore(),
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    cookie: {
      ...getSessionCookieOptions(),
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

// Redirect login/register pages after the session is loaded.
app.use(createAuthPageGuard());

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Pragma", "no-cache");
  next();
});
app.use("/api", csrfGuard);
app.use("/api", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/projects/:projectId/tasks/:taskId/progress", progressRoutes);
app.use("/api/projects/:projectId/tasks", taskRoutes);
app.use("/api/projects/:projectId/ratings", ratingRoutes);
app.use("/api/projects/:projectId/contribution", contributionRoutes);
app.use("/api/projects/:projectId/report", reportRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/individual-tasks", individualTaskRoutes);
app.use("/api/feedback", feedbackRoutes);

// Lindungi halaman HTML admin (butuh session) lalu sajikan file HTML-nya bila lolos.
app.use(createAdminPageGuard());
app.use(staticFiles);

app.use((req, res) => {
  if (req.path === "/api" || req.path.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint tidak ditemukan." });
  }
  if (req.method === "GET" && req.accepts("html")) {
    return res.status(404).sendFile(path.join(PUBLIC_DIR, "404.html"));
  }
  return res.status(404).end();
});

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  if (error.type === "entity.parse.failed") {
    return res.status(400).json({ error: "Format JSON tidak valid." });
  }
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "Ukuran permintaan melebihi batas." });
  }
  res.status(500).json({ error: "Terjadi kesalahan server." });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`KontribusiQ jalan di port ${PORT}`);
  });
}

module.exports = app;