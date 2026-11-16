const express = require("express");
const db = require("./db");
const { requireLogin } = require("./middleware");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

const MIN_PENILAI = 2;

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

// Rekan yang bisa saya nilai + skor yang sudah saya beri (hanya milik saya sendiri).
router.get("/mine", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (!akses.peranProyek) {
    return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
  }

  const rekan = db
    .prepare(
      `SELECT u.id, u.nama, r.skor
       FROM project_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN peer_ratings r
         ON r.project_id = m.project_id AND r.ratee_id = m.user_id AND r.rater_id = ?
       WHERE m.project_id = ? AND m.user_id <> ?
       ORDER BY u.nama`
    )
    .all(req.user.id, akses.project.id, req.user.id);
  res.json({ rekan });
});

// Rekap per anggota. Identitas penilai tidak pernah ikut dikirim.
router.get("/summary", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const boleh =
    akses.peranProyek === "ketua" || req.user.role === "dosen" || req.user.role === "admin";
  if (!boleh) {
    return res
      .status(403)
      .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat rekap penilaian." });
  }

  const baris = db
    .prepare(
      `SELECT u.id, u.nama, m.peran_proyek,
              COUNT(r.id) AS jumlah_penilai, AVG(r.skor) AS rata
       FROM project_members m
       JOIN users u ON u.id = m.user_id
       LEFT JOIN peer_ratings r ON r.project_id = m.project_id AND r.ratee_id = m.user_id
       WHERE m.project_id = ?
       GROUP BY u.id
       ORDER BY u.nama`
    )
    .all(akses.project.id);

  const anggota = baris.map((b) => ({
    id: b.id,
    nama: b.nama,
    peran_proyek: b.peran_proyek,
    jumlah_penilai: b.jumlah_penilai,
    rata_rata: b.jumlah_penilai >= MIN_PENILAI ? Math.round(b.rata * 100) / 100 : null,
  }));
  res.json({ min_penilai: MIN_PENILAI, anggota });
});

// Beri atau ubah skor untuk satu rekan.
router.put("/:rateeId", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (!akses.peranProyek) {
    return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
  }

  const rateeId = Number(req.params.rateeId);
  if (rateeId === req.user.id) {
    return res.status(400).json({ error: "Kamu tidak bisa menilai diri sendiri." });
  }
  const anggota = db
    .prepare("SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?")
    .get(akses.project.id, rateeId);
  if (!anggota) return res.status(404).json({ error: "Anggota tidak ditemukan di proyek ini." });

  const mentah = (req.body || {}).skor;
  const skor = Number(mentah);
  if (
    mentah === undefined ||
    mentah === null ||
    String(mentah).trim() === "" ||
    !Number.isInteger(skor) ||
    skor < 1 ||
    skor > 5
  ) {
    return res.status(400).json({ error: "Skor harus bilangan bulat 1 sampai 5." });
  }

  db.prepare(
    `INSERT INTO peer_ratings (project_id, rater_id, ratee_id, skor) VALUES (?, ?, ?, ?)
     ON CONFLICT (project_id, rater_id, ratee_id)
     DO UPDATE SET skor = excluded.skor, updated_at = datetime('now')`
  ).run(akses.project.id, req.user.id, rateeId, skor);

  res.json({ ratee_id: rateeId, skor });
});

module.exports = router;