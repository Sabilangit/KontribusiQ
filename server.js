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
const { createAdminPageGuard } = require("./auth-middleware");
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

app.use(securityHeadersMiddleware);
app.use(express.json({ limit: "100kb" }));
app.use((req, res, next) => {
  if (req.body === undefined || req.body === null) req.body = {};
  next();
});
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

// Blokir eksposur file sisa non-aplikasi di public/ dan lindungi halaman HTML admin.
app.isBlockedStaticPath = isBlockedStaticPath;
app.adminPageGuard = createAdminPageGuard;
app.use((req, res, next) => {
  if (isBlockedStaticPath(req.path)) {
    return res.status(404).end();
  }
  next();
});
app.use(createAdminPageGuard());
app.use(express.static(path.join(__dirname, "public")));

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