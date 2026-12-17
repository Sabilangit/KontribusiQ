const express = require("express");
const session = require("express-session");
const path = require("path");
const FirestoreSessionStore = require("./lib/session-store");
const {
  getSessionCookieOptions,
  resolveSessionSecret,
  securityHeadersMiddleware,
  csrfGuard,
  isBlockedStaticPath,
  normalizeStaticPath,
} = require("./lib/security");
const { createAdminPageGuard, createAuthPageGuard, isAdminHtmlPath, isAuthHtmlPath } = require("./lib/auth-middleware");
const authRoutes = require("./routes/auth");
const projectRoutes = require("./routes/projects");
const taskRoutes = require("./routes/tasks");
const progressRoutes = require("./routes/progress");
const ratingRoutes = require("./routes/ratings");
const contributionRoutes = require("./routes/contribution");
const reportRoutes = require("./routes/laporan");
const dashboardRoutes = require("./routes/dashboard");
const adminRoutes = require("./routes/admin-routes");
const searchRoutes = require("./routes/search-routes");
const individualTaskRoutes = require("./routes/individual-tasks");
const feedbackRoutes = require("./routes/feedback");
const cronRoutes = require("./routes/cron-routes");
const utSandboxRoutes = require("./routes/ut-sandbox");
const notificationRoutes = require("./routes/notifications");
const courseReportRoutes = require("./routes/course-reports");
const { compressionMiddleware } = require("./lib/compression-middleware");
const { requestIdMiddleware, createRequestLogger, logStructuredError } = require("./lib/request-logger");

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
  : path.join(__dirname, "frontend", "dist");
const CODE_ASSET_EXTS = new Set([".css", ".js"]);
const CACHEABLE_MEDIA_EXTS = new Set([".svg", ".png", ".jpg", ".jpeg", ".webp", ".woff2", ".ico"]);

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
    } else if (CODE_ASSET_EXTS.has(ext)) {
      // Chunk Vite di /assets/ dan CSS di /css/ ber-hash isi pada namanya
      // (berubah tiap build/isi berubah), jadi aman di-cache selamanya;
      // JS/CSS statis tanpa hash tetap revalidate. Itu juga berlaku untuk
      // alias transisi satu release (CSS nama polos + theme-init.js) yang
      // hanya diminta tab lama dari sebelum deploy CSS ber-hash.
      // Hash CSS adalah 8 digit heksadesimal (sha256, css-ber-hash.mjs),
      // jadi cabang /css/ dibatasi heksadesimal: charset chunk Vite yang
      // longgar akan menganggap segmen nama polos 8 karakter (mis.
      // tugas-individu.css, "-individu") sebagai hash dan alias polos itu
      // ikut immutable setahun. Chunk /assets/ tetap charset Vite.
      const rel = path.relative(PUBLIC_DIR, filePath).split(path.sep).join("/");
      const hashedAsset =
        (rel.startsWith("assets/") && /-[A-Za-z0-9_-]{8}\.[^.]+$/.test(rel)) ||
        (rel.startsWith("css/") && /-[a-f0-9]{8}\.css$/.test(rel));
      res.setHeader(
        "Cache-Control",
        hashedAsset ? "public, max-age=31536000, immutable" : "public, max-age=0, must-revalidate"
      );
    } else if (CACHEABLE_MEDIA_EXTS.has(ext)) {
      res.setHeader("Cache-Control", "public, max-age=3600, stale-while-revalidate=86400");
    }
  },
});

app.use(requestIdMiddleware);
app.use(createRequestLogger());
app.use(securityHeadersMiddleware);
app.use(compressionMiddleware);

// Endpoint health check ringan (tanpa session/Firestore) untuk Cloud Run & uptime monitor.
app.get("/api/health", (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.json({
    ok: true,
    status: "ok",
    uptime_s: Math.round(process.uptime()),
    timestamp: new Date().toISOString(),
  });
});

// Alamat bersih halaman SPA: /dashboard dilayani dari dashboard.html. Daftar ini sengaja eksplisit (bukan
// express.static extensions) agar halaman admin yang dijaga sesi tidak bisa dibuka tanpa penjaga:
// alamat bersih admin ditulis ulang ke berkasnya SETELAH guard (lihat di bawah), bukan di sini.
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

// Alamat bersih halaman admin: dilayani dari berkas .html-nya hanya setelah lolos guard sesi+peran.
const ADMIN_CLEAN_PAGES = new Set(["/admin", "/mata-kuliah", "/hak-akses"]);
app.ADMIN_CLEAN_PAGES = ADMIN_CLEAN_PAGES;

// Semua halaman dikenal: bentuk lama .html dialihkan permanen ke bentuk bersihnya.
const CLEAN_PAGE_PATHS = new Set([...SPA_CLEAN_PAGES, ...PUBLIC_CLEAN_PAGES, ...ADMIN_CLEAN_PAGES]);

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
  if (req.path === "/index.html") {
    return res.redirect(301, `/${search}`);
  }
  if (req.path.endsWith(".html") && CLEAN_PAGE_PATHS.has(req.path.slice(0, -".html".length))) {
    return res.redirect(301, `${req.path.slice(0, -".html".length)}${search}`);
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
  const lowerPath = req.path.toLowerCase();
  if (lowerPath === "/api" || lowerPath.startsWith("/api/")) return next();
  if (isAdminHtmlPath(req.path) || isAuthHtmlPath(req.path)) return next();
  return staticFiles(req, res, next);
});

app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  if (req.body === undefined || req.body === null) req.body = {};
  next();
});
app.use("/api/cron", cronRoutes);
app.use("/api/ut-sandbox", utSandboxRoutes);
app.use(
  session({
    // Cache sesi 5 detik per-instance: logout di instance ini menghapus cache
    // (destroy), dan requireLogin tetap memeriksa user (peran/status/
    // session_version) sehingga revokasi lewat perubahan user tidak tertahan
    // cache sesi. Logout murni di instance lain berlaku paling lambat 5 detik.
    // Atur SESSION_CACHE_TTL_MS=0 untuk menonaktifkan; nilai di atas
    // 15000 di-clamp ke 15000 oleh FirestoreSessionStore.
    store: new FirestoreSessionStore(undefined, {
      cacheTtlMs: Number(process.env.SESSION_CACHE_TTL_MS ?? 5000) || 0,
    }),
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
app.use("/api/notifications", notificationRoutes);
app.use("/api/courses", courseReportRoutes);

// Lindungi halaman HTML admin (butuh session) lalu sajikan file HTML-nya dari frontend/dist bila lolos.
app.use(createAdminPageGuard());
app.use((req, res, next) => {
  if ((req.method === "GET" || req.method === "HEAD") && ADMIN_CLEAN_PAGES.has(req.path)) {
    req.url = req.url.replace(req.path, `${req.path}.html`);
  }
  next();
});
app.use(staticFiles);

app.use((req, res) => {
  const lowerPath = req.path.toLowerCase();
  if (lowerPath === "/api" || lowerPath.startsWith("/api/")) {
    return res.status(404).json({ error: "Endpoint tidak ditemukan." });
  }
  if (req.method === "GET" && req.accepts("html")) {
    return res.status(404).sendFile(path.join(PUBLIC_DIR, "404.html"));
  }
  return res.status(404).end();
});

app.use((error, req, res, next) => {
  if (error && error.type === "entity.parse.failed") {
    logStructuredError(new Error("Invalid JSON body"), req);
    if (res.headersSent) return next(error);
    return res.status(400).json({ error: "Format JSON tidak valid." });
  }
  logStructuredError(error, req);
  if (res.headersSent) return next(error);
  if (error.type === "entity.too.large") {
    return res.status(413).json({ error: "Ukuran permintaan melebihi batas." });
  }
  res.status(500).json({ error: "Terjadi kesalahan server.", request_id: req.requestId || null });
});

if (require.main === module) {
  const server = app.listen(PORT, () => {
    console.log(`KontribusiQ jalan di port ${PORT}`);
  });
  const stopDailyReminders =
    process.env.DAILY_REMINDER_SCHEDULER === "off" ? null : cronRoutes.startDailyReminderScheduler();

  let shuttingDown = false;
  const shutdown = (signal) => {
    if (shuttingDown) return;
    shuttingDown = true;
    if (stopDailyReminders) stopDailyReminders();
    console.log(`Menerima ${signal}; menutup server KontribusiQ secara anggun...`);
    server.close(() => {
      process.exit(0);
    });
    const forceTimer = setTimeout(() => {
      console.error("Penutupan server melewati batas waktu; memaksa keluar.");
      process.exit(1);
    }, 10_000);
    if (typeof forceTimer.unref === "function") forceTimer.unref();
  };
  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));
}

module.exports = app;
