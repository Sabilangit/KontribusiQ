const express = require("express");
const { get, getMember } = require("./store");
const { requireLogin } = require("./auth-middleware");
const { hitungKontribusi } = require("./skor");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

async function ambilAkses(projectId, user) {
  const project = await get("projects", projectId);
  if (!project) return null;
  const anggota = await getMember(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

router.get("/", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const boleh =
    akses.peranProyek === "ketua" || req.user.role === "dosen" || req.user.role === "admin";
  if (!boleh) {
    return res
      .status(403)
      .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan kontribusi." });
  }

  res.json(await hitungKontribusi(akses.project.id));
});

module.exports = router;