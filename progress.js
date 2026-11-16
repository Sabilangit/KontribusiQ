const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const db = require("./db");
const { requireLogin } = require("./middleware");

const UPLOAD_DIR = path.join(__dirname, "data", "uploads");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});
const MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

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

function statusDariPersen(persen) {
  if (persen >= 100) return "selesai";
  if (persen > 0) return "sedang_dikerjakan";
  return "belum_dimulai";
}

// Jenis gambar ditentukan dari byte awal file, bukan dari nama atau tipe kiriman browser.
function jenisGambar(buf) {
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

// Cek akses dan PIC dulu, sebelum file apa pun dibaca.
function cekPic(req, res, next) {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const tugas = db
    .prepare("SELECT * FROM tasks WHERE id = ? AND project_id = ?")
    .get(Number(req.params.taskId), akses.project.id);
  if (!tugas) return res.status(404).json({ error: "Tugas tidak ditemukan." });
  if (tugas.pic_id !== req.user.id) {
    return res.status(403).json({ error: "Hanya PIC tugas ini yang bisa mengirim progres." });
  }
  req.tugas = tugas;
  next();
}

function terimaFile(req, res, next) {
  upload.single("screenshot")(req, res, (err) => {
    if (err) {
      if (err.code === "LIMIT_FILE_SIZE") {
        return res.status(400).json({ error: "Ukuran screenshot maksimal 2 MB." });
      }
      return res.status(400).json({ error: "Gagal membaca file yang diunggah." });
    }
    next();
  });
}

router.post("/", cekPic, terimaFile, (req, res) => {
  const tugas = req.tugas;
  const body = req.body || {};

  const mentahPersen = body.persen;
  const persen = Number(mentahPersen);
  if (
    mentahPersen === undefined ||
    mentahPersen === null ||
    String(mentahPersen).trim() === "" ||
    !Number.isInteger(persen) ||
    persen < 0 ||
    persen > 100
  ) {
    return res.status(400).json({ error: "Persentase harus bilangan bulat 0 sampai 100." });
  }

  const catatan = String(body.catatan || "").trim();
  if (!catatan) return res.status(400).json({ error: "Catatan progres wajib diisi." });
  if (catatan.length > 1000) {
    return res.status(400).json({ error: "Catatan maksimal 1000 karakter." });
  }

  const mentahBukti = String(body.bukti_url || "").trim();
  if (mentahBukti) {
    let valid = mentahBukti.length <= 500;
    try {
      const u = new URL(mentahBukti);
      if (u.protocol !== "http:" && u.protocol !== "https:") valid = false;
    } catch {
      valid = false;
    }
    if (!valid) {
      return res.status(400).json({ error: "Tautan bukti harus diawali http:// atau https://." });
    }
  }
  const bukti = mentahBukti || null;

  let namaFile = null;
  if (req.file) {
    const jenis = jenisGambar(req.file.buffer);
    if (!jenis) {
      return res.status(400).json({ error: "Screenshot harus berupa gambar PNG, JPG, atau WEBP." });
    }
    namaFile = crypto.randomBytes(16).toString("hex") + "." + jenis;
  }

  let lokasiFile = null;
  try {
    if (namaFile) {
      lokasiFile = path.join(UPLOAD_DIR, namaFile);
      fs.writeFileSync(lokasiFile, req.file.buffer, { flag: "wx" });
    }

    const simpan = db.transaction(() => {
      const info = db
        .prepare(
          "INSERT INTO progress_logs (task_id, user_id, persen, catatan, bukti_url, bukti_file) VALUES (?, ?, ?, ?, ?, ?)"
        )
        .run(tugas.id, req.user.id, persen, catatan, bukti, namaFile);
      db.prepare("UPDATE tasks SET status = ? WHERE id = ?").run(statusDariPersen(persen), tugas.id);
      return Number(info.lastInsertRowid);
    });

    const id = simpan();
    const progres = db
      .prepare(
        "SELECT id, persen, catatan, bukti_url, (bukti_file IS NOT NULL) AS ada_screenshot, created_at FROM progress_logs WHERE id = ?"
      )
      .get(id);
    res.status(201).json({
      progres,
      tugas: { id: tugas.id, status: statusDariPersen(persen), persen },
    });
  } catch (e) {
    if (lokasiFile) fs.rmSync(lokasiFile, { force: true });
    console.error(e);
    res.status(500).json({ error: "Gagal menyimpan progres." });
  }
});

router.get("/", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const tugas = db
    .prepare("SELECT id FROM tasks WHERE id = ? AND project_id = ?")
    .get(Number(req.params.taskId), akses.project.id);
  if (!tugas) return res.status(404).json({ error: "Tugas tidak ditemukan." });

  const progres = db
    .prepare(
      `SELECT l.id, l.persen, l.catatan, l.bukti_url, (l.bukti_file IS NOT NULL) AS ada_screenshot,
              l.created_at, u.nama AS pengirim
       FROM progress_logs l JOIN users u ON u.id = l.user_id
       WHERE l.task_id = ? ORDER BY l.id DESC`
    )
    .all(tugas.id);
  res.json({ progres });
});

router.get("/:logId/file", (req, res) => {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const log = db
    .prepare(
      `SELECT l.bukti_file FROM progress_logs l JOIN tasks t ON t.id = l.task_id
       WHERE l.id = ? AND l.task_id = ? AND t.project_id = ?`
    )
    .get(Number(req.params.logId), Number(req.params.taskId), akses.project.id);
  if (!log || !log.bukti_file) return res.status(404).json({ error: "Screenshot tidak ditemukan." });

  const nama = path.basename(log.bukti_file);
  const lokasi = path.join(UPLOAD_DIR, nama);
  if (!fs.existsSync(lokasi)) return res.status(404).json({ error: "Screenshot tidak ditemukan." });

  res.setHeader("Content-Type", MIME[path.extname(nama).slice(1)] || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, max-age=3600");
  res.sendFile(lokasi);
});

module.exports = router;