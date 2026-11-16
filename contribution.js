const express = require("express");
const db = require("./db");
const { requireLogin } = require("./middleware");
const { hitungKontribusi } = require("./skor");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

function ambilAkses(projectId, user) {
  const project = db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
  if (!project) return null;
  const anggota = db
    .prepare("SELECT peran_proyek FROM project_members WHERE project_id = ? AND user_id = ?")
    .get(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

router.get("/", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const boleh =
    akses.peranProyek === "ketua" || req.user.role === "dosen" || req.user.role === "admin";
  if (!boleh) {
    return res
      .status(403)
      .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan kontribusi." });
  }

  res.json(hitungKontribusi(akses.project.id));
});

module.exports = router;