const express = require("express");
const multer = require("multer");
const crypto = require("crypto");
const path = require("path");
const cloudinaryStorage = require("../lib/cloudinary-storage");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getProjectAccess, isStudentRole, isProjectArchived, ARCHIVED_PROJECT_ERROR } = require("../lib/access");
const {
  isSafeHttpUrl,
  readString,
  readIntInRange,
  detectProofFileFormat,
  sanitizeFilename,
  analyzeProofUrl,
} = require("../lib/security");
const { deriveTaskProgress } = require("../lib/skor");
const { createAppLimiters } = require("../lib/rate-limit");

const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const MAX_PDF_BYTES = 5 * 1024 * 1024;

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PDF_BYTES,
    files: 1,
    fields: 10,
    fieldSize: 4096,
    parts: 12,
    headerPairs: 50,
  },
});
const MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp", pdf: "application/pdf" };
const DUPLICATE_WINDOW_MS = 15000;
const DELETE_WINDOW_MS = 15 * 60 * 1000;

function parseUtcMs(ts) {
  if (!ts) return NaN;
  return Date.parse(String(ts).replace(" ", "T") + "Z");
}

function createRouter({
  storage = cloudinaryStorage,
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  collection = store.collection,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  editWindowMs = DELETE_WINDOW_MS,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const deps = { get, list, validId, getMember };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  const VALID_TASK_STATUSES = new Set(["belum_dimulai", "sedang_dikerjakan", "selesai"]);

  function statusDariPersen(persen, requestedStatus = null) {
    if (persen >= 100) return "selesai";
    if (persen > 0) return "sedang_dikerjakan";
    if (requestedStatus === "sedang_dikerjakan") return "sedang_dikerjakan";
    return "belum_dimulai";
  }

  async function cekPic(req, res, next) {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const taskId = validId(req.params.taskId);
    const task = taskId ? await get("tasks", taskId) : null;
    if (!task || task.project_id !== akses.project.id) {
      return res.status(404).json({ error: "Tugas tidak ditemukan." });
    }
    if (!isStudentRole(req.user) || task.pic_id !== req.user.id) {
      return res.status(403).json({ error: "Hanya PIC tugas ini yang bisa mengirim progres." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }
    req.tugas = task;
    next();
  }

  function terimaFile(req, res, next) {
    upload.single("screenshot")(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB)." });
        }
        if (["LIMIT_FIELD_VALUE", "LIMIT_FIELD_COUNT", "LIMIT_PART_COUNT", "LIMIT_FIELD_KEY"].includes(err.code)) {
          return res.status(400).json({ error: "Ukuran data formulir melebihi batas." });
        }
        return res.status(400).json({ error: "Gagal membaca file yang diunggah." });
      }
      next();
    });
  }

  router.post("/", limiters.progressUser, cekPic, terimaFile, async (req, res) => {
    const task = req.tugas;
    const body = req.body || {};
    const percent = readIntInRange(body.persen, 0, 100);
    if (percent === null) {
      return res.status(400).json({ error: "Persentase harus bilangan bulat 0 sampai 100." });
    }

    const statusRes = readString(body.status);
    if (!statusRes.ok) return res.status(400).json({ error: "Format status tugas tidak valid." });
    const rawStatus = statusRes.value.trim();
    if (rawStatus && !VALID_TASK_STATUSES.has(rawStatus)) {
      return res.status(400).json({ error: "Status tugas tidak valid." });
    }
    const nextStatus = statusDariPersen(percent, rawStatus || null);

    const catatanRes = readString(body.catatan);
    if (!catatanRes.ok) return res.status(400).json({ error: "Format catatan progres tidak valid." });
    const catatan = catatanRes.value.trim();
    if (!catatan) return res.status(400).json({ error: "Catatan progres wajib diisi." });
    if (catatan.length > 1000) {
      return res.status(400).json({ error: "Catatan maksimal 1000 karakter." });
    }

    const proofRes = readString(body.bukti_url);
    if (!proofRes.ok) return res.status(400).json({ error: "Format tautan bukti tidak valid." });
    const rawProof = proofRes.value.trim();
    if (rawProof && !isSafeHttpUrl(rawProof, 500)) {
      return res.status(400).json({ error: "Tautan bukti harus diawali http:// atau https://." });
    }

    let cloudinaryId = null;
    let screenshotFormat = null;
    let resourceType = "image";
    let proofFileName = null;
    let preloadedLogs = null;
    if (req.file) {
      const extension = detectProofFileFormat(req.file.buffer);
      if (!extension) {
        return res.status(400).json({ error: "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF." });
      }
      if (extension !== "pdf" && req.file.buffer.length > MAX_IMAGE_BYTES) {
        return res.status(400).json({ error: "Ukuran screenshot gambar maksimal 2 MB." });
      }
      screenshotFormat = extension;
      resourceType = extension === "pdf" ? "raw" : "image";
      proofFileName = extension === "pdf" ? sanitizeFilename(req.file.originalname, "pdf") : null;
      cloudinaryId =
        extension === "pdf"
          ? `progress/doc-${crypto.randomBytes(16).toString("hex")}.pdf`
          : `progress/${crypto.randomBytes(16).toString("hex")}`;
    } else {
      const existingLogs = await list("progress_logs", [["task_id", "==", task.id]]);
      preloadedLogs = existingLogs;
      if (existingLogs.length >= 200) {
        return res.status(400).json({ error: "Riwayat progres tugas ini sudah mencapai batas maksimal (200 entri)." });
      }
      if (existingLogs.length) {
        existingLogs.sort((a, b) => b.id - a.id);
        const last = existingLogs[0];
        const ageMs = Date.now() - parseUtcMs(last.created_at);
        if (
          last.user_id === req.user.id &&
          last.persen === percent &&
          (last.status || statusDariPersen(last.persen)) === nextStatus &&
          last.catatan === catatan &&
          (last.bukti_url || "") === rawProof &&
          !last.bukti_file &&
          ageMs >= 0 &&
          ageMs <= DUPLICATE_WINDOW_MS
        ) {
          return res.status(409).json({ error: "Progres yang sama baru saja dikirim." });
        }
      }
    }

    let legacyCompletedAt = null;
    if (percent >= 100 && task.status === "selesai" && task.completed_at === undefined) {
      const logsForLegacy = preloadedLogs || (await list("progress_logs", [["task_id", "==", task.id]]));
      legacyCompletedAt = deriveTaskProgress(task, logsForLegacy).completed_at;
    }

    let uploadedId = null;
    let uploadedResourceType = resourceType;
    if (cloudinaryId) {
      const existingLogsForCap = preloadedLogs || (await list("progress_logs", [["task_id", "==", task.id]]));
      preloadedLogs = existingLogsForCap;
      if (existingLogsForCap.length >= 200) {
        return res.status(400).json({ error: "Riwayat progres tugas ini sudah mencapai batas maksimal (200 entri)." });
      }
      const uploadOpts = {
        publicId: cloudinaryId,
        format: screenshotFormat,
      };
      if (resourceType === "raw") uploadOpts.resourceType = "raw";
      let uploaded;
      try {
        uploaded = await storage.upload(req.file.buffer, uploadOpts);
      } catch (error) {
        console.error("Gagal mengunggah berkas bukti ke penyimpanan:", error.message);
        return res.status(502).json({ error: "Gagal mengunggah berkas bukti. Coba lagi nanti." });
      }
      uploadedId = uploaded.publicId;
      screenshotFormat = uploaded.format || screenshotFormat;
      uploadedResourceType = uploaded.resourceType || resourceType;
    }

    const created_at = now();
    const record = {
      task_id: task.id,
      user_id: req.user.id,
      persen: percent,
      status: nextStatus,
      catatan,
      bukti_url: rawProof || null,
      bukti_file: uploadedId,
      bukti_format: screenshotFormat,
      bukti_resource_type: uploadedId ? uploadedResourceType : null,
      bukti_nama: proofFileName,
      created_at,
    };
    let id;
    try {
      id = await transaction(async (tx) => {
        const projectRef = ref("projects", task.project_id);
        const counterRef = ref("_meta", "counter_progress_logs");
        const taskRef = ref("tasks", task.id);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(task.project_id, req.user.id));
        const [projectSnap, counter, currentTask, actorSnap, memberSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(counterRef),
          tx.get(taskRef),
          tx.get(actorRef),
          tx.get(memberRef),
        ]);
        if (!projectSnap.exists) {
          const err = new Error("Proyek tidak ditemukan.");
          err.status = 404;
          throw err;
        }
        if (isProjectArchived(projectSnap.data())) {
          const err = new Error(ARCHIVED_PROJECT_ERROR);
          err.status = 409;
          throw err;
        }
        if (!currentTask.exists) {
          const err = new Error("Tugas tidak ditemukan saat menyimpan progres.");
          err.status = 404;
          throw err;
        }
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !memberSnap.exists) {
          const err = new Error("Kamu tidak punya akses untuk mengirim progres.");
          err.status = 403;
          throw err;
        }
        const taskData = currentTask.data();
        if (taskData.pic_id !== req.user.id) {
          const err = new Error("PIC tugas telah berubah. Progres dibatalkan.");
          err.status = 403;
          throw err;
        }
        let nextCompletedAt = null;
        if (percent >= 100) {
          if (typeof taskData.persen === "number" && taskData.persen >= 100 && taskData.completed_at) {
            nextCompletedAt = taskData.completed_at;
          } else if (taskData.status === "selesai" && taskData.completed_at === undefined && legacyCompletedAt) {
            nextCompletedAt = legacyCompletedAt;
          } else {
            nextCompletedAt = created_at;
          }
        }
        const next = (counter.exists ? counter.data().value : 0) + 1;
        const progressRef = ref("progress_logs", next);
        tx.set(counterRef, { value: next });
        tx.create(progressRef, { ...record, id: next });
        const everCompleted = Boolean(taskData.ever_completed || taskData.status === "selesai" || percent >= 100);
        tx.update(taskRef, {
          status: nextStatus,
          persen: percent,
          aktivitas_terakhir: created_at,
          completed_at: nextCompletedAt,
          ever_completed: everCompleted,
        });
        return next;
      });
    } catch (error) {
      if (uploadedId) {
        try {
          if (uploadedResourceType === "raw") {
            await storage.destroy(uploadedId, { resourceType: "raw" });
          } else {
            await storage.destroy(uploadedId);
          }
        } catch (cleanupError) {
          console.error("Gagal membersihkan berkas bukti setelah progres gagal disimpan.", cleanupError);
        }
      }
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    res.status(201).json({
      progres: {
        id,
        persen: percent,
        catatan,
        bukti_url: rawProof || null,
        bukti_meta: analyzeProofUrl(rawProof),
        ada_screenshot: Boolean(uploadedId),
        bukti_jenis: uploadedId ? (screenshotFormat === "pdf" ? "pdf" : "image") : null,
        bukti_format: screenshotFormat,
        bukti_nama: proofFileName,
        created_at,
      },
      tugas: { id: task.id, status: nextStatus, persen: percent },
    });
  });

  router.get("/", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

    const taskId = validId(req.params.taskId);
    const task = taskId ? await get("tasks", taskId) : null;
    if (!task || task.project_id !== akses.project.id) {
      return res.status(404).json({ error: "Tugas tidak ditemukan." });
    }

    const logs = await list("progress_logs", [["task_id", "==", task.id]]);
    const userMap = await getMany("users", logs.map((l) => l.user_id));
    const sorted = logs.sort((a, b) => b.id - a.id);
    const nowMs = parseUtcMs(now());
    const canPicDelete = !isProjectArchived(akses.project) && isStudentRole(req.user) && task.pic_id === req.user.id;
    const progres = sorted.map((log, idx) => {
        const format = log.bukti_format || (log.bukti_file ? path.extname(log.bukti_file).slice(1).toLowerCase() : null);
        const logMs = parseUtcMs(log.created_at);
        const withinWindow = Number.isFinite(nowMs) && Number.isFinite(logMs) && nowMs - logMs <= editWindowMs && nowMs - logMs >= -60000;
        return {
          id: log.id,
          persen: log.persen,
          catatan: log.catatan,
          bukti_url: log.bukti_url,
          bukti_meta: analyzeProofUrl(log.bukti_url),
          ada_screenshot: Boolean(log.bukti_file),
          bukti_jenis: log.bukti_file ? (format === "pdf" ? "pdf" : "image") : null,
          bukti_format: format || null,
          bukti_nama: log.bukti_nama || null,
          created_at: log.created_at,
          pengirim: userMap.get(log.user_id)?.nama || "?",
          boleh_hapus: Boolean(idx === 0 && canPicDelete && log.user_id === req.user.id && withinWindow),
        };
      });
    res.json({ progres });
  });

  router.delete("/:logId", limiters.progressUser, cekPic, async (req, res) => {
    const task = req.tugas;
    const logId = validId(req.params.logId);
    if (!logId) return res.status(404).json({ error: "Log progres tidak ditemukan." });

    let deletedResult;
    try {
      deletedResult = await transaction(async (tx) => {
        const projectRef = ref("projects", task.project_id);
        const taskRef = ref("tasks", task.id);
        const logRef = ref("progress_logs", logId);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(task.project_id, req.user.id));
        const [projectSnap, taskSnap, logSnap, actorSnap, memberSnap, allLogsSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(taskRef),
          tx.get(logRef),
          tx.get(actorRef),
          tx.get(memberRef),
          tx.get(collection("progress_logs").where("task_id", "==", task.id)),
        ]);

        if (!projectSnap.exists) {
          const err = new Error("Proyek tidak ditemukan.");
          err.status = 404;
          throw err;
        }
        if (isProjectArchived(projectSnap.data())) {
          const err = new Error(ARCHIVED_PROJECT_ERROR);
          err.status = 409;
          throw err;
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== task.project_id) {
          const err = new Error("Tugas tidak ditemukan.");
          err.status = 404;
          throw err;
        }
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !memberSnap.exists) {
          const err = new Error("Kamu tidak punya akses untuk menghapus log progres.");
          err.status = 403;
          throw err;
        }
        const taskData = taskSnap.data();
        if (taskData.pic_id !== req.user.id) {
          const err = new Error("Hanya PIC tugas ini yang bisa menghapus log progres.");
          err.status = 403;
          throw err;
        }
        if (!logSnap.exists || logSnap.data().task_id !== task.id) {
          const err = new Error("Log progres tidak ditemukan.");
          err.status = 404;
          throw err;
        }
        const targetLog = logSnap.data();
        if (targetLog.user_id !== req.user.id) {
          const err = new Error("Kamu hanya dapat menghapus log progres yang kamu kirim sendiri.");
          err.status = 403;
          throw err;
        }

        const allLogs = allLogsSnap.docs.map((d) => d.data());
        const latestId = allLogs.reduce((max, item) => (item.id > max ? item.id : max), 0);
        if (targetLog.id !== latestId) {
          const err = new Error("Hanya log progres terbaru yang dapat dihapus untuk menjaga keutuhan riwayat.");
          err.status = 409;
          throw err;
        }

        const nowMs = parseUtcMs(now());
        const logMs = parseUtcMs(targetLog.created_at);
        if (!Number.isFinite(nowMs) || !Number.isFinite(logMs) || nowMs - logMs > editWindowMs) {
          const err = new Error("Log progres yang sudah lebih dari 15 menit tidak dapat dihapus.");
          err.status = 409;
          throw err;
        }

        const remaining = allLogs
          .filter((item) => item.id !== targetLog.id)
          .sort((a, b) => a.id - b.id);
        const latestRemaining = remaining.length ? remaining[remaining.length - 1] : null;
        const derived = deriveTaskProgress(taskData, remaining);
        const nextStatus = statusDariPersen(derived.persen, latestRemaining ? latestRemaining.status : null);
        const nextAktivitas = derived.aktivitas_terakhir || taskData.created_at || null;
        const everCompleted = remaining.some((item) => item.persen >= 100);

        tx.delete(logRef);
        tx.update(taskRef, {
          status: nextStatus,
          persen: derived.persen,
          aktivitas_terakhir: nextAktivitas,
          completed_at: derived.completed_at,
          ever_completed: everCompleted,
        });

        return {
          deletedLog: targetLog,
          tugas: { id: task.id, status: nextStatus, persen: derived.persen },
        };
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    const buktiFile = deletedResult.deletedLog && deletedResult.deletedLog.bukti_file;
    if (buktiFile && storage && typeof storage.destroy === "function") {
      try {
        const format = (deletedResult.deletedLog.bukti_format || path.extname(buktiFile).slice(1) || "").toLowerCase();
        const resType = deletedResult.deletedLog.bukti_resource_type || (format === "pdf" ? "raw" : "image");
        if (resType === "raw") await storage.destroy(buktiFile, { resourceType: "raw" });
        else await storage.destroy(buktiFile);
      } catch (cleanupError) {
        console.error("Gagal membersihkan berkas Cloudinary setelah log dihapus:", cleanupError.message);
      }
    }

    res.json({ ok: true, tugas: deletedResult.tugas });
  });

  router.get("/:logId/file", limiters.screenshotUser, async (req, res, next) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

    const taskId = validId(req.params.taskId);
    const logId = validId(req.params.logId);
    const [task, log] = await Promise.all([
      taskId ? get("tasks", taskId) : Promise.resolve(null),
      logId ? get("progress_logs", logId) : Promise.resolve(null),
    ]);
    if (!task || task.project_id !== akses.project.id || !log || log.task_id !== task.id || !log.bukti_file) {
      return res.status(404).json({ error: "Berkas bukti tidak ditemukan." });
    }

    const format = (log.bukti_format || path.extname(log.bukti_file).slice(1) || "").toLowerCase();
    const resType = log.bukti_resource_type || (format === "pdf" ? "raw" : "image");
    let file;
    try {
      file =
        resType === "raw"
          ? await storage.download(log.bukti_file, format, { resourceType: "raw" })
          : await storage.download(log.bukti_file, format);
    } catch (error) {
      console.error("Gagal memuat berkas bukti:", error.message);
      return res.status(502).json({ error: "Gagal memuat berkas bukti." });
    }
    if (!file) return res.status(404).json({ error: "Berkas bukti tidak ditemukan." });

    res.setHeader("Content-Type", MIME[format] || "application/octet-stream");
    if (format === "pdf") {
      const safeName = sanitizeFilename(log.bukti_nama || `bukti-${log.id}.pdf`, "pdf");
      res.setHeader("Content-Disposition", `inline; filename="${safeName}"`);
    }
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, no-store");
    res.on("close", () => {
      if (!res.writableEnded && file.stream && typeof file.stream.destroy === "function") {
        file.stream.destroy();
      }
    });
    file.stream
      .on("error", next)
      .pipe(res);
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
