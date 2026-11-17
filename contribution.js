const express = require("express");
const db = require("./db");
const { requireLogin } = require("./middleware");
const { hitungKontribusi } = require("./skor");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

router.get("/", async (req, res) => {
  const akses = await db.ambilAkses(Number(req.params.projectId), req.user);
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