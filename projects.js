const express = require("express");
const db = require("./db");
const { requireLogin, requireRole } = require("./middleware");

const router = express.Router();
router.use(requireLogin);

// Ambil proyek + peran user di proyek itu. Dosen/admin boleh melihat semua proyek.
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

router.post("/", requireRole("mahasiswa"), (req, res) => {
  const nama = String(req.body.nama || "").trim();
  const deskripsi = String(req.body.deskripsi || "").trim();
  const deadline = req.body.deadline ? String(req.body.deadline).trim() : null;

  if (!nama) return res.status(400).json({ error: "Nama proyek wajib diisi." });
  if (nama.length > 100) return res.status(400).json({ error: "Nama proyek maksimal 100 karakter." });
  if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || isNaN(Date.parse(deadline)))) {
    return res.status(400).json({ error: "Deadline harus berformat YYYY-MM-DD." });
  }

  const buat = db.transaction(() => {
    const info = db
      .prepare("INSERT INTO projects (nama, deskripsi, deadline, created_by) VALUES (?, ?, ?, ?)")
      .run(nama, deskripsi, deadline, req.user.id);
    const id = Number(info.lastInsertRowid);
    db.prepare(
      "INSERT INTO project_members (project_id, user_id, peran_proyek) VALUES (?, ?, 'ketua')"
    ).run(id, req.user.id);
    return id;
  });

  const id = buat();
  const project = db.prepare("SELECT * FROM projects WHERE id = ?").get(id);
  res.status(201).json({ project: { ...project, peran_proyek: "ketua" } });
});

router.get("/", (req, res) => {
  const semua = req.user.role === "dosen" || req.user.role === "admin";
  const sql = semua
    ? `SELECT p.*, NULL AS peran_proyek,
         (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) AS jumlah_anggota
       FROM projects p ORDER BY p.created_at DESC, p.id DESC`
    : `SELECT p.*, m.peran_proyek,
         (SELECT COUNT(*) FROM project_members WHERE project_id = p.id) AS jumlah_anggota
       FROM projects p JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
       ORDER BY p.created_at DESC, p.id DESC`;
  const projects = semua ? db.prepare(sql).all() : db.prepare(sql).all(req.user.id);
  res.json({ projects });
});

router.get("/:id", (req, res) => {
  const akses = ambilAkses(Number(req.params.id), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const anggota = db
    .prepare(
      `SELECT u.id, u.nama, u.email, m.peran_proyek
       FROM project_members m JOIN users u ON u.id = m.user_id
       WHERE m.project_id = ? ORDER BY m.peran_proyek = 'ketua' DESC, u.nama`
    )
    .all(akses.project.id);

  res.json({ project: { ...akses.project, peran_proyek: akses.peranProyek }, anggota });
});

router.post("/:id/members", (req, res) => {
  const akses = ambilAkses(Number(req.params.id), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menambah anggota." });
  }

  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ error: "Email anggota wajib diisi." });

  const calon = db
    .prepare("SELECT id, nama, email FROM users WHERE email = ? AND role = 'mahasiswa'")
    .get(email);
  if (!calon) {
    return res.status(404).json({ error: "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu." });
  }

  const sudah = db
    .prepare("SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?")
    .get(akses.project.id, calon.id);
  if (sudah) return res.status(409).json({ error: "Dia sudah jadi anggota proyek ini." });

  db.prepare(
    "INSERT INTO project_members (project_id, user_id, peran_proyek) VALUES (?, ?, 'anggota')"
  ).run(akses.project.id, calon.id);

  res.status(201).json({ anggota: { ...calon, peran_proyek: "anggota" } });
});

module.exports = router;