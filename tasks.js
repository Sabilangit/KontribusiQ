const express = require("express");
const db = require("./db");
const { requireLogin } = require("./middleware");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

const SQL_TUGAS = `SELECT t.*, u.nama AS pic_nama,
  COALESCE((SELECT persen FROM progress_logs WHERE task_id = t.id ORDER BY id DESC LIMIT 1), 0) AS persen
  FROM tasks t JOIN users u ON u.id = t.pic_id`;
const LABEL = { judul: "judul", deskripsi: "deskripsi", pic_id: "PIC", bobot: "bobot", deadline: "deadline" };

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

function namaUser(id) {
  const u = db.prepare("SELECT nama FROM users WHERE id = ?").get(id);
  return u ? u.nama : "?";
}

function tampil(field, nilai) {
  if (nilai === null || nilai === undefined) return "";
  return field === "pic_id" ? namaUser(nilai) : String(nilai);
}

// parsial = true dipakai saat edit: hanya field yang dikirim yang diperiksa.
function validasi(body, projectId, parsial) {
  const hasil = {};
  if (!parsial || body.judul !== undefined) {
    const judul = String(body.judul || "").trim();
    if (!judul) return { error: "Judul tugas wajib diisi." };
    if (judul.length > 150) return { error: "Judul maksimal 150 karakter." };
    hasil.judul = judul;
  }
  if (!parsial || body.deskripsi !== undefined) {
    hasil.deskripsi = String(body.deskripsi || "").trim();
  }
  if (!parsial || body.pic_id !== undefined) {
    const picId = Number(body.pic_id);
    const anggota =
      Number.isInteger(picId) &&
      db.prepare("SELECT 1 FROM project_members WHERE project_id = ? AND user_id = ?").get(projectId, picId);
    if (!anggota) return { error: "PIC harus anggota proyek ini." };
    hasil.pic_id = picId;
  }
  if (!parsial || body.bobot !== undefined) {
    const bobot = Number(body.bobot);
    if (!Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
      return { error: "Bobot harus bilangan bulat 1 sampai 10." };
    }
    hasil.bobot = bobot;
  }
  if (!parsial || body.deadline !== undefined) {
    const d = body.deadline ? String(body.deadline).trim() : null;
    if (d && (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d)))) {
      return { error: "Deadline harus berformat YYYY-MM-DD." };
    }
    hasil.deadline = d;
  }
  return { hasil };
}

router.post("/", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa membuat tugas." });
  }

  const v = validasi(req.body, akses.project.id, false);
  if (v.error) return res.status(400).json({ error: v.error });
  const t = v.hasil;

  const buat = db.transaction(() => {
    const info = db
      .prepare(
        "INSERT INTO tasks (project_id, judul, deskripsi, pic_id, bobot, deadline, created_by) VALUES (?, ?, ?, ?, ?, ?, ?)"
      )
      .run(akses.project.id, t.judul, t.deskripsi, t.pic_id, t.bobot, t.deadline, req.user.id);
    const id = Number(info.lastInsertRowid);
    db.prepare(
      "INSERT INTO task_history (task_id, diubah_oleh, field, nilai_lama, nilai_baru) VALUES (?, ?, 'dibuat', NULL, ?)"
    ).run(id, req.user.id, `${t.judul} (PIC: ${namaUser(t.pic_id)}, bobot ${t.bobot})`);
    return id;
  });

  const tugas = db.prepare(SQL_TUGAS + " WHERE t.id = ?").get(buat());
  res.status(201).json({ tugas });
});

router.get("/", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const tugas = db
    .prepare(SQL_TUGAS + " WHERE t.project_id = ? ORDER BY t.deadline IS NULL, t.deadline, t.id")
    .all(akses.project.id);
  res.json({ tugas });
});

router.patch("/:taskId", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah tugas." });
  }

  const lama = db
    .prepare("SELECT * FROM tasks WHERE id = ? AND project_id = ?")
    .get(Number(req.params.taskId), akses.project.id);
  if (!lama) return res.status(404).json({ error: "Tugas tidak ditemukan." });

  const v = validasi(req.body, akses.project.id, true);
  if (v.error) return res.status(400).json({ error: v.error });

  const perubahan = Object.entries(v.hasil).filter(([k, nilai]) => lama[k] !== nilai);
  if (!perubahan.length) return res.status(400).json({ error: "Tidak ada perubahan." });

  const simpan = db.transaction(() => {
    const sets = perubahan.map(([k]) => `${k} = ?`).join(", ");
    db.prepare(`UPDATE tasks SET ${sets} WHERE id = ?`).run(...perubahan.map(([, n]) => n), lama.id);
    for (const [k, nilai] of perubahan) {
      db.prepare(
        "INSERT INTO task_history (task_id, diubah_oleh, field, nilai_lama, nilai_baru) VALUES (?, ?, ?, ?, ?)"
      ).run(lama.id, req.user.id, LABEL[k], tampil(k, lama[k]), tampil(k, nilai));
    }
  });
  simpan();

  const tugas = db.prepare(SQL_TUGAS + " WHERE t.id = ?").get(lama.id);
  res.json({ tugas });
});

router.get("/:taskId/history", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const tugas = db
    .prepare("SELECT id FROM tasks WHERE id = ? AND project_id = ?")
    .get(Number(req.params.taskId), akses.project.id);
  if (!tugas) return res.status(404).json({ error: "Tugas tidak ditemukan." });

  const riwayat = db
    .prepare(
      `SELECT h.field, h.nilai_lama, h.nilai_baru, h.waktu, u.nama AS diubah_oleh
       FROM task_history h JOIN users u ON u.id = h.diubah_oleh
       WHERE h.task_id = ? ORDER BY h.id`
    )
    .all(tugas.id);
  res.json({ riwayat });
});

module.exports = router;