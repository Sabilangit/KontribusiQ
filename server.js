const express = require("express");
const session = require("express-session");
const path = require("path");
const FirestoreSessionStore = require("./session-store");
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
const sessionSecret = process.env.SESSION_SECRET;

if (process.env.NODE_ENV === "production" && !sessionSecret) {
  throw new Error("SESSION_SECRET wajib diatur di lingkungan produksi.");
}
if (process.env.NODE_ENV === "production") app.set("trust proxy", 1);

app.use(express.json());
app.use(
  session({
    store: new FirestoreSessionStore(),
    secret: sessionSecret || "ganti-ini-nanti-untuk-produksi",
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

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
app.use(express.static(path.join(__dirname, "public")));

app.use((error, req, res, next) => {
  console.error(error);
  if (res.headersSent) return next(error);
  res.status(500).json({ error: "Terjadi kesalahan server." });
});

app.listen(PORT, () => {
  console.log(`KontribusiQ jalan di port ${PORT}`);
});