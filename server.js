const express = require("express");
const session = require("express-session");
const path = require("path");
const db = require("./db");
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
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(
  session({
    secret: process.env.SESSION_SECRET || "ganti-ini-nanti-untuk-produksi",
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: "lax", maxAge: 1000 * 60 * 60 * 8 },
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
app.use(express.static(path.join(__dirname, "public")));

app.listen(PORT, () => {
  console.log("Database siap.");
  console.log(`KontribusiQ jalan di http://localhost:${PORT}`);
});