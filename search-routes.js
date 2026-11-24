const express = require("express");
const { get, list } = require("./store");
const { requireLogin } = require("./auth-middleware");

const router = express.Router();
router.use(requireLogin);

router.get("/", async (req, res) => {
  const q = String(req.query.q || "").trim().toLowerCase();
  if (!q) return res.json({ results: [] });

  const results = [];
  if (req.user.role === "admin") {
    const users = await list("users");
    for (const user of users) {
      if (`${user.nama} ${user.email}`.toLowerCase().includes(q)) {
        results.push({ type: "Pengguna", label: user.nama, detail: user.email, href: "/admin.html" });
      }
    }
  }

  const memberships = req.user.role === "mahasiswa"
    ? await list("project_members", [["user_id", "==", req.user.id]])
    : null;
  const projects = req.user.role === "mahasiswa"
    ? (await Promise.all(memberships.map((member) => get("projects", member.project_id)))).filter(Boolean)
    : await list("projects");
  for (const project of projects) {
    if (project.nama.toLowerCase().includes(q) || String(project.deskripsi || "").toLowerCase().includes(q)) {
      results.push({ type: "Proyek", label: project.nama, detail: project.deskripsi || "Tanpa deskripsi", href: `/proyek.html?id=${project.id}` });
    }
  }

  res.json({ results: results.slice(0, 12) });
});

module.exports = router;
