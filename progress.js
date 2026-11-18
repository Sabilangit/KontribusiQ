const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const cloudinaryStorage = require("./cloudinary-storage");
const store = require("./store");
const { requireLogin: defaultRequireLogin } = require("./auth-middleware");

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 2 * 1024 * 1024, files: 1 },
});
const MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

function createRouter({
  storage = cloudinaryStorage,
  requireLogin = defaultRequireLogin,
  get = store.get,
  list = store.list,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  getMember = store.getMember,
} = {}) {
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

function statusDariPersen(persen) {
  if (persen >= 100) return "selesai";
  if (persen > 0) return "sedang_dikerjakan";
  return "belum_dimulai";
}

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

async function cekPic(req, res, next) {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const task = await get("tasks", Number(req.params.taskId));
  if (!task || task.project_id !== akses.project.id) {
    return res.status(404).json({ error: "Tugas tidak ditemukan." });
  }
  if (task.pic_id !== req.user.id) {
    return res.status(403).json({ error: "Hanya PIC tugas ini yang bisa mengirim progres." });
  }
  req.tugas = task;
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

router.post("/", cekPic, terimaFile, async (req, res) => {
  const task = req.tugas;
  const body = req.body || {};
  const rawPercent = body.persen;
  const percent = Number(rawPercent);
  if (
    rawPercent === undefined ||
    rawPercent === null ||
    String(rawPercent).trim() === "" ||
    !Number.isInteger(percent) ||
    percent < 0 ||
    percent > 100
  ) {
    return res.status(400).json({ error: "Persentase harus bilangan bulat 0 sampai 100." });
  }

  const catatan = String(body.catatan || "").trim();
  if (!catatan) return res.status(400).json({ error: "Catatan progres wajib diisi." });
  if (catatan.length > 1000) {
    return res.status(400).json({ error: "Catatan maksimal 1000 karakter." });
  }

  const rawProof = String(body.bukti_url || "").trim();
  if (rawProof) {
    let valid = rawProof.length <= 500;
    try {
      const url = new URL(rawProof);
      if (url.protocol !== "http:" && url.protocol !== "https:") valid = false;
    } catch {
      valid = false;
    }
    if (!valid) return res.status(400).json({ error: "Tautan bukti harus diawali http:// atau https://." });
  }

  let cloudinaryId = null;
  let screenshotFormat = null;
  if (req.file) {
    const extension = jenisGambar(req.file.buffer);
    if (!extension) {
      return res.status(400).json({ error: "Screenshot harus berupa gambar PNG, JPG, atau WEBP." });
    }
    screenshotFormat = extension;
    cloudinaryId = `progress/${crypto.randomBytes(16).toString("hex")}`;
  }

  let uploadedId = null;
  if (cloudinaryId) {
    const uploaded = await storage.upload(req.file.buffer, {
      publicId: cloudinaryId,
      format: screenshotFormat,
    });
    uploadedId = uploaded.publicId;
    screenshotFormat = uploaded.format || screenshotFormat;
  }

  const created_at = now();
  const record = {
    task_id: task.id,
    user_id: req.user.id,
    persen: percent,
    catatan,
    bukti_url: rawProof || null,
    bukti_file: uploadedId,
    bukti_format: screenshotFormat,
    created_at,
  };
  let id;
  try {
    id = await transaction(async (tx) => {
      const counterRef = ref("_meta", "counter_progress_logs");
      const taskRef = ref("tasks", task.id);
      const [counter, currentTask] = await Promise.all([tx.get(counterRef), tx.get(taskRef)]);
      if (!currentTask.exists) throw new Error("Tugas tidak ditemukan saat menyimpan progres.");
      const next = (counter.exists ? counter.data().value : 0) + 1;
      const progressRef = ref("progress_logs", next);
      tx.set(counterRef, { value: next });
      tx.create(progressRef, { ...record, id: next });
      tx.update(taskRef, { status: statusDariPersen(percent) });
      return next;
    });
  } catch (error) {
    if (uploadedId) {
      try {
        await storage.destroy(uploadedId);
      } catch (cleanupError) {
        console.error("Gagal membersihkan screenshot setelah progres gagal disimpan.", cleanupError);
      }
    }
    throw error;
  }

  res.status(201).json({
    progres: {
      id,
      persen: percent,
      catatan,
      bukti_url: rawProof || null,
      ada_screenshot: Boolean(uploadedId),
      created_at,
    },
    tugas: { id: task.id, status: statusDariPersen(percent), persen: percent },
  });
});

router.get("/", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const task = await get("tasks", Number(req.params.taskId));
  if (!task || task.project_id !== akses.project.id) {
    return res.status(404).json({ error: "Tugas tidak ditemukan." });
  }

  const logs = await list("progress_logs", [["task_id", "==", task.id]]);
  const progres = await Promise.all(
    logs
      .sort((a, b) => b.id - a.id)
      .map(async (log) => {
        const user = await get("users", log.user_id);
        return {
          id: log.id,
          persen: log.persen,
          catatan: log.catatan,
          bukti_url: log.bukti_url,
          ada_screenshot: Boolean(log.bukti_file),
          created_at: log.created_at,
          pengirim: user ? user.nama : "?",
        };
      })
  );
  res.json({ progres });
});

router.get("/:logId/file", async (req, res, next) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const task = await get("tasks", Number(req.params.taskId));
  const log = await get("progress_logs", Number(req.params.logId));
  if (!task || task.project_id !== akses.project.id || !log || log.task_id !== task.id || !log.bukti_file) {
    return res.status(404).json({ error: "Screenshot tidak ditemukan." });
  }

  const format = log.bukti_format || path.extname(log.bukti_file).slice(1);
  const file = await storage.download(log.bukti_file, format);
  if (!file) return res.status(404).json({ error: "Screenshot tidak ditemukan." });

  res.setHeader("Content-Type", MIME[format] || "application/octet-stream");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "private, no-store");
  file.stream
    .on("error", next)
    .pipe(res);
});

return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
