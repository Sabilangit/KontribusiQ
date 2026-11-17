const express = require("express");
const path = require("path");
const sesi = require("./sesi");
const authRoutes = require("./auth");
const projectRoutes = require("./projects");
const taskRoutes = require("./tasks");
const progressRoutes = require("./progress");
const ratingRoutes = require("./ratings");
const contributionRoutes = require("./contribution");
const reportRoutes = require("./laporan");
const dashboardRoutes = require("./dashboard");
const adminRoutes = require("./admin-routes");

const app = express();

app.use(express.json());
app.use("/api", sesi);

app.use("/api", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/projects/:projectId/tasks/:taskId/progress", progressRoutes);
app.use("/api/projects/:projectId/tasks", taskRoutes);
app.use("/api/projects/:projectId/ratings", ratingRoutes);
app.use("/api/projects/:projectId/contribution", contributionRoutes);
app.use("/api/projects/:projectId/report", reportRoutes);
app.use("/api/projects", projectRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api", (req, res) => res.status(404).json({ error: "Alamat API tidak ditemukan." }));

// Di Netlify, file statis dilayani langsung dari folder public; ini untuk menjalankan lokal.
app.use(express.static(path.join(__dirname, "public")));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  if (res.headersSent) return res.end();
  res.status(500).json({ error: "Terjadi kesalahan di server." });
});

module.exports = app;
