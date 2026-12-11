const express = require("express");
const store = require("../lib/store");
const { createRequireLogin, requireRole } = require("../lib/auth-middleware");
const { isStudentRole } = require("../lib/access");
const { readString, isSafeHttpUrl, isValidCalendarDate } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");
const defaultAiPlanner = require("../lib/ai-planner");

const MAX_INDIVIDUAL_TASKS = 200;
const MAX_SUBTASKS = 20;
const BATAS_SEGERA = 3;
const VALID_PRIORITIES = new Set(["rendah", "sedang", "tinggi"]);
const VALID_STATUSES = new Set(["belum_dikerjakan", "sedang_dikerjakan", "selesai"]);
const VALID_RECURRENCES = new Set(["tidak", "harian", "mingguan", "bulanan"]);

function advanceCalendarDate(isoDate, pengulangan) {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!Number.isInteger(y) || y < 1970 || y >= 9999) return isoDate;
  if (pengulangan === "harian") {
    const dt = new Date(Date.UTC(y, m - 1, d + 1));
    if (dt.getUTCFullYear() > 9999) return isoDate;
    return dt.toISOString().slice(0, 10);
  }
  if (pengulangan === "mingguan") {
    const dt = new Date(Date.UTC(y, m - 1, d + 7));
    if (dt.getUTCFullYear() > 9999) return isoDate;
    return dt.toISOString().slice(0, 10);
  }
  if (pengulangan === "bulanan") {
    const targetMonthIndex = m; // 0-based next month (since m is 1-based)
    const targetYear = y + Math.floor(targetMonthIndex / 12);
    if (targetYear > 9999) return isoDate;
    const normalizedMonth = targetMonthIndex % 12;
    const maxDay = new Date(Date.UTC(targetYear, normalizedMonth + 1, 0)).getUTCDate();
    const clampedDay = Math.min(d, maxDay);
    return new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)).toISOString().slice(0, 10);
  }
  return isoDate;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isValidTime(raw) {
  return typeof raw === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(raw);
}

let warnedInvalidTz = false;
function getNowParts(tz = process.env.APP_TIMEZONE || "UTC", dateObj = new Date()) {
  const formatWithTz = (targetTz) => {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: targetTz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).formatToParts(dateObj);
    const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
    return {
      tanggal: `${map.year}-${map.month}-${map.day}`,
      waktu: `${map.hour}:${map.minute}`,
      waktuDetik: `${map.hour}:${map.minute}:${map.second}`,
      timezone: targetTz,
    };
  };

  try {
    return formatWithTz(tz);
  } catch {
    if (!warnedInvalidTz) {
      warnedInvalidTz = true;
      console.warn(`APP_TIMEZONE tidak valid ("${tz}"); menggunakan UTC.`);
    }
    return formatWithTz("UTC");
  }
}

function hariSelisih(a, b) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

function enrichIndividualTask(task, nowParts) {
  const selesai = task.status === "selesai";
  const sisaHari = hariSelisih(task.deadline_tanggal, nowParts.tanggal);
  const deadlineWaktuMath = task.deadline_waktu || "23:59";
  const sisaMenit = Math.round(
    (Date.parse(`${task.deadline_tanggal}T${deadlineWaktuMath}:00Z`) -
      Date.parse(`${nowParts.tanggal}T${nowParts.waktu}:00Z`)) /
      60000
  );

  let isTerlambat = false;
  if (!selesai) {
    if (task.deadline_tanggal < nowParts.tanggal) {
      isTerlambat = true;
    } else if (task.deadline_tanggal === nowParts.tanggal && task.deadline_waktu) {
      isTerlambat = nowParts.waktuDetik > `${task.deadline_waktu}:00`;
    }
  }

  const statusEfektif = selesai ? "selesai" : isTerlambat ? "terlambat" : task.status;
  const isHariIni = task.deadline_tanggal === nowParts.tanggal;
  const isSegera = !selesai && !isTerlambat && sisaHari >= 0 && sisaHari <= BATAS_SEGERA;

  const subtugas = Array.isArray(task.subtugas) ? task.subtugas : [];
  const subtugasSelesai = subtugas.filter((s) => Boolean(s && s.selesai)).length;
  const pengulangan = VALID_RECURRENCES.has(task.pengulangan) ? task.pengulangan : "tidak";

  return {
    ...task,
    tautan_url: task.tautan_url || null,
    pengulangan,
    subtugas,
    subtugas_total: subtugas.length,
    subtugas_selesai: subtugasSelesai,
    is_terlambat: isTerlambat,
    is_hari_ini: isHariIni,
    is_segera: isSegera,
    status_efektif: statusEfektif,
    sisa_hari: sisaHari,
    sisa_menit: sisaMenit,
  };
}

function compareByNearestDeadline(a, b) {
  const doneDiff = Number(a.status === "selesai") - Number(b.status === "selesai");
  if (doneDiff !== 0) return doneDiff;
  const dateDiff = String(a.deadline_tanggal || "").localeCompare(String(b.deadline_tanggal || ""));
  if (dateDiff !== 0) return dateDiff;
  const timeDiff = String(a.deadline_waktu || "23:59").localeCompare(String(b.deadline_waktu || "23:59"));
  if (timeDiff !== 0) return timeDiff;
  return a.id - b.id;
}

function buildSummary(tasks) {
  return {
    total: tasks.length,
    belum_dikerjakan: tasks.filter((t) => t.status === "belum_dikerjakan").length,
    sedang_dikerjakan: tasks.filter((t) => t.status === "sedang_dikerjakan").length,
    selesai: tasks.filter((t) => t.status === "selesai").length,
    terlambat: tasks.filter((t) => t.is_terlambat).length,
    segera: tasks.filter((t) => t.is_segera).length,
  };
}

function createRouter({
  get = store.get,
  list = store.list,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  validId = store.validId,
  collection = store.collection,
  nowParts = () => getNowParts(),
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
  aiPlanner = defaultAiPlanner,
} = {}) {
  const router = express.Router();
  router.use(requireLogin);
  router.use(requireRole("mahasiswa"));

  function validasi(body, parsial) {
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { error: "Format data tugas individu tidak valid." };
    }
    const src = body;
    const hasil = {};

    if (!parsial || src.judul !== undefined) {
      const judulRes = readString(src.judul);
      if (!judulRes.ok) return { error: "Format judul tugas tidak valid." };
      const judul = judulRes.value.trim();
      if (!judul) return { error: "Judul tugas wajib diisi." };
      if (judul.length > 150) return { error: "Judul tugas maksimal 150 karakter." };
      hasil.judul = judul;
    }

    if (!parsial || src.deskripsi !== undefined) {
      const deskRes = readString(src.deskripsi);
      if (!deskRes.ok) return { error: "Format deskripsi tugas tidak valid." };
      const deskripsi = deskRes.value.trim();
      if (deskripsi.length > 2000) return { error: "Deskripsi tugas maksimal 2000 karakter." };
      hasil.deskripsi = deskripsi;
    }

    if (!parsial || src.mata_kuliah !== undefined) {
      const mkRes = readString(src.mata_kuliah);
      if (!mkRes.ok) return { error: "Format nama mata kuliah tidak valid." };
      const mataKuliah = mkRes.value.trim();
      if (mataKuliah.length > 100) return { error: "Nama mata kuliah maksimal 100 karakter." };
      hasil.mata_kuliah = mataKuliah;
    }

    if (!parsial || src.deadline_tanggal !== undefined) {
      const tglRes = readString(src.deadline_tanggal);
      if (!tglRes.ok) return { error: "Format tanggal deadline tidak valid." };
      const tgl = tglRes.value.trim();
      if (!tgl) return { error: "Tanggal deadline wajib diisi." };
      if (!isValidCalendarDate(tgl)) return { error: "Tanggal deadline harus berformat YYYY-MM-DD yang valid." };
      hasil.deadline_tanggal = tgl;
    }

    if (!parsial || src.deadline_waktu !== undefined) {
      const waktuRes = readString(src.deadline_waktu);
      if (!waktuRes.ok) return { error: "Format waktu deadline tidak valid." };
      const waktu = waktuRes.value.trim();
      if (waktu && !isValidTime(waktu)) {
        return { error: "Waktu deadline harus berformat HH:mm (00:00 sampai 23:59)." };
      }
      hasil.deadline_waktu = waktu || null;
    }

    if (!parsial || src.prioritas !== undefined) {
      if (src.prioritas === undefined || src.prioritas === null || src.prioritas === "") {
        if (!parsial) hasil.prioritas = "sedang";
        else return { error: "Prioritas harus rendah, sedang, atau tinggi." };
      } else {
        const prioRes = readString(src.prioritas);
        if (!prioRes.ok) return { error: "Format prioritas tidak valid." };
        const prio = prioRes.value.trim().toLowerCase();
        if (!VALID_PRIORITIES.has(prio)) {
          return { error: "Prioritas harus rendah, sedang, atau tinggi." };
        }
        hasil.prioritas = prio;
      }
    }

    if (!parsial || src.status !== undefined) {
      if (src.status === undefined || src.status === null || src.status === "") {
        if (!parsial) hasil.status = "belum_dikerjakan";
        else return { error: "Status harus belum_dikerjakan, sedang_dikerjakan, atau selesai." };
      } else {
        const statusRes = readString(src.status);
        if (!statusRes.ok) return { error: "Format status tidak valid." };
        const status = statusRes.value.trim().toLowerCase();
        if (!VALID_STATUSES.has(status)) {
          return { error: "Status harus belum_dikerjakan, sedang_dikerjakan, atau selesai." };
        }
        hasil.status = status;
      }
    }

    if (!parsial || src.pengulangan !== undefined) {
      if (src.pengulangan === undefined || src.pengulangan === null || src.pengulangan === "") {
        if (!parsial) hasil.pengulangan = "tidak";
        else return { error: "Pengulangan harus tidak, harian, mingguan, atau bulanan." };
      } else {
        const repRes = readString(src.pengulangan);
        if (!repRes.ok) return { error: "Format pengulangan tidak valid." };
        const rep = repRes.value.trim().toLowerCase();
        if (!VALID_RECURRENCES.has(rep)) {
          return { error: "Pengulangan harus tidak, harian, mingguan, atau bulanan." };
        }
        hasil.pengulangan = rep;
      }
    }

    if (!parsial || src.tautan_url !== undefined) {
      const urlRes = readString(src.tautan_url);
      if (!urlRes.ok) return { error: "Format tautan referensi tidak valid." };
      const rawUrl = urlRes.value.trim();
      if (rawUrl && !isSafeHttpUrl(rawUrl, 500)) {
        return { error: "Tautan referensi harus diawali http:// atau https:// (maksimal 500 karakter)." };
      }
      hasil.tautan_url = rawUrl || null;
    }

    if (!parsial || src.subtugas !== undefined) {
      if (src.subtugas === undefined || src.subtugas === null) {
        if (!parsial) hasil.subtugas = [];
        else return { error: "Format daftar sub-tugas tidak valid." };
      } else {
        if (!Array.isArray(src.subtugas)) {
          return { error: "Format daftar sub-tugas tidak valid." };
        }
        if (src.subtugas.length > MAX_SUBTASKS) {
          return { error: `Jumlah sub-tugas maksimal ${MAX_SUBTASKS} langkah.` };
        }
        const bersih = [];
        const seenIds = new Set();
        for (let i = 0; i < src.subtugas.length; i++) {
          const item = src.subtugas[i];
          if (!item || typeof item !== "object" || Array.isArray(item)) {
            return { error: "Format item sub-tugas tidak valid." };
          }
          const teksRes = readString(item.teks);
          if (!teksRes.ok) return { error: "Format teks sub-tugas tidak valid." };
          const teks = teksRes.value.trim();
          if (!teks) return { error: "Teks sub-tugas tidak boleh kosong." };
          if (teks.length > 150) return { error: "Teks sub-tugas maksimal 150 karakter." };
          if (item.selesai !== undefined && typeof item.selesai !== "boolean") {
            return { error: "Status selesai sub-tugas harus boolean." };
          }
          const idRes = readString(item.id);
          let itemId = idRes.ok && idRes.value.trim() ? idRes.value.trim().slice(0, 40) : `s${i + 1}`;
          while (seenIds.has(itemId)) itemId = `${itemId}_${i + 1}`;
          seenIds.add(itemId);
          bersih.push({ id: itemId, teks, selesai: Boolean(item.selesai) });
        }
        hasil.subtugas = bersih;
      }
    }

    return { hasil };
  }

  router.get("/", async (req, res) => {
    const current = nowParts();
    const rawTasks = await list("individual_tasks", [["user_id", "==", req.user.id]]);
    const tugas = rawTasks
      .map((item) => enrichIndividualTask(item, current))
      .sort(compareByNearestDeadline);

    res.json({
      hari_ini: current.tanggal,
      waktu_sekarang: current.waktu,
      timezone: current.timezone,
      ringkasan: buildSummary(tugas),
      tugas,
    });
  });

  const aiSubtaskLimiter = limiters.aiPlanUser || limiters.taskMutateUser;
  const aiSubtaskIpLimiter = limiters.aiPlanIp || ((_req, _res, next) => next());
  const aiSubtaskInFlight = new Set();

  function aiSubtaskConcurrencyGuard(req, res, next) {
    const uid = req.user && req.user.id;
    if (uid && aiSubtaskInFlight.has(uid)) {
      return res.status(429).json({
        error: "Permintaan AI sebelumnya masih diproses. Tunggu sebentar sebelum mencoba lagi.",
        code: "AI_CONCURRENT",
      });
    }
    if (uid) {
      aiSubtaskInFlight.add(uid);
      const release = () => aiSubtaskInFlight.delete(uid);
      res.on("finish", release);
      res.on("close", release);
    }
    next();
  }

  router.post("/ai-subtasks", aiSubtaskLimiter, aiSubtaskIpLimiter, aiSubtaskConcurrencyGuard, async (req, res) => {
    const body = req.body && typeof req.body === "object" && !Array.isArray(req.body) ? req.body : {};
    const judulRes = readString(body.judul);
    if (!judulRes.ok) return res.status(400).json({ error: "Format judul tugas tidak valid." });
    const judul = judulRes.value.trim();
    if (judul.length < 3) {
      return res.status(400).json({ error: "Judul tugas minimal 3 karakter agar AI bisa membuat checklist." });
    }
    if (judul.length > 150) {
      return res.status(400).json({ error: "Judul tugas maksimal 150 karakter." });
    }

    const mkRes = readString(body.mata_kuliah);
    if (!mkRes.ok) return res.status(400).json({ error: "Format nama mata kuliah tidak valid." });
    const mataKuliah = mkRes.value.trim().slice(0, 100);

    const deskRes = readString(body.deskripsi);
    if (!deskRes.ok) return res.status(400).json({ error: "Format deskripsi tugas tidak valid." });
    const deskripsi = deskRes.value.trim().slice(0, 600);

    let existingSubtasks = [];
    if (body.existing_subtugas !== undefined && body.existing_subtugas !== null) {
      if (!Array.isArray(body.existing_subtugas)) {
        return res.status(400).json({ error: "Format daftar sub-tugas yang sudah ada tidak valid." });
      }
      existingSubtasks = body.existing_subtugas
        .slice(0, MAX_SUBTASKS)
        .map((item) => {
          if (typeof item === "string") return item.trim().slice(0, 150);
          if (item && typeof item === "object" && typeof item.teks === "string") return item.teks.trim().slice(0, 150);
          return "";
        })
        .filter(Boolean);
    }

    const sisaSlot = MAX_SUBTASKS - existingSubtasks.length;
    if (sisaSlot <= 0) {
      return res.status(400).json({ error: `Checklist sub-tugas sudah mencapai batas maksimal (${MAX_SUBTASKS} langkah).` });
    }

    try {
      const result = await aiPlanner.generateIndividualSubtasks({
        judul,
        mataKuliah,
        deskripsi,
        existingSubtasks,
        maxItems: Math.min(6, sisaSlot),
      });
      if (!result.valid) {
        return res.status(422).json({
          error: result.reason || "Tugas tersebut kurang sesuai untuk dipecah menjadi checklist akademik.",
          code: "AI_REJECTED",
        });
      }
      return res.json({
        ok: true,
        subtugas: result.subtugas,
      });
    } catch (error) {
      const hasKnownStatus = error && Number.isInteger(error.status);
      const status = hasKnownStatus ? error.status : 502;
      if (!hasKnownStatus) {
        console.error("Gagal memproses AI subtasks:", error && error.message ? error.message : error);
      }
      return res.status(status).json({
        error:
          (hasKnownStatus && error.message) ||
          "Asisten AI sedang tidak tersedia. Kamu tetap bisa menambah sub-tugas manual.",
        code: (hasKnownStatus && error.code) || "AI_ERROR",
      });
    }
  });

  router.post("/", limiters.taskMutateUser, async (req, res) => {
    const v = validasi(req.body, false);
    if (v.error) return res.status(400).json({ error: v.error });
    const values = v.hasil;

    try {
      const created = await transaction(async (tx) => {
        const [actorSnap, ownTasksSnap, counterSnap] = await Promise.all([
          tx.get(ref("users", req.user.id)),
          tx.get(collection("individual_tasks").where("user_id", "==", req.user.id)),
          tx.get(ref("_meta", "counter_individual_tasks")),
        ]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Hanya akun mahasiswa aktif yang dapat membuat tugas individu.");
        }
        if (ownTasksSnap.docs.length >= MAX_INDIVIDUAL_TASKS) {
          throw httpError(
            400,
            `Jumlah tugas individu sudah mencapai batas maksimal (${MAX_INDIVIDUAL_TASKS} tugas).`
          );
        }

        const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
        const timestamp = now();
        const record = {
          id,
          user_id: req.user.id,
          judul: values.judul,
          deskripsi: values.deskripsi,
          mata_kuliah: values.mata_kuliah,
          deadline_tanggal: values.deadline_tanggal,
          deadline_waktu: values.deadline_waktu,
          prioritas: values.prioritas,
          status: values.status,
          pengulangan: values.pengulangan,
          recurrence_spawned: false,
          tautan_url: values.tautan_url,
          subtugas: values.subtugas,
          completed_at: values.status === "selesai" ? timestamp : null,
          created_at: timestamp,
          updated_at: timestamp,
        };

        tx.set(ref("_meta", "counter_individual_tasks"), { value: id });
        tx.create(ref("individual_tasks", id), record);
        return record;
      });

      const current = nowParts();
      res.status(201).json({ tugas: enrichIndividualTask(created, current) });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/:taskId", limiters.taskMutateUser, async (req, res) => {
    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas individu tidak ditemukan." });

    const v = validasi(req.body, true);
    if (v.error) return res.status(400).json({ error: v.error });
    if (Object.keys(v.hasil).length === 0) {
      return res.status(400).json({ error: "Tidak ada perubahan." });
    }

    try {
      const { updated, nextTask } = await transaction(async (tx) => {
        const taskRef = ref("individual_tasks", taskId);
        const maybeCompleting = v.hasil.status === "selesai";
        const [actorSnap, taskSnap, ownTasksSnap, counterSnap] = await Promise.all([
          tx.get(ref("users", req.user.id)),
          tx.get(taskRef),
          maybeCompleting
            ? tx.get(collection("individual_tasks").where("user_id", "==", req.user.id))
            : Promise.resolve(null),
          maybeCompleting
            ? tx.get(ref("_meta", "counter_individual_tasks"))
            : Promise.resolve(null),
        ]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Hanya akun mahasiswa aktif yang dapat mengubah tugas individu.");
        }
        if (!taskSnap.exists || taskSnap.data().user_id !== req.user.id) {
          throw httpError(404, "Tugas individu tidak ditemukan.");
        }

        const lama = taskSnap.data();
        const perubahan = Object.entries(v.hasil).filter(([key, value]) => {
          if (key === "subtugas") {
            return JSON.stringify(Array.isArray(lama.subtugas) ? lama.subtugas : []) !== JSON.stringify(value);
          }
          return (lama[key] ?? null) !== (value ?? null);
        });
        if (!perubahan.length) {
          throw httpError(400, "Tidak ada perubahan.");
        }

        const timestamp = now();
        const changes = Object.fromEntries(perubahan);
        changes.updated_at = timestamp;
        if (changes.status !== undefined) {
          changes.completed_at = changes.status === "selesai" ? timestamp : null;
        }

        const merged = { ...lama, ...changes };
        const effectiveRep = VALID_RECURRENCES.has(merged.pengulangan) ? merged.pengulangan : "tidak";
        let spawned = null;

        if (
          changes.status === "selesai" &&
          lama.status !== "selesai" &&
          effectiveRep !== "tidak" &&
          !lama.recurrence_spawned &&
          ownTasksSnap &&
          ownTasksSnap.docs.length < MAX_INDIVIDUAL_TASKS
        ) {
          const nextId = (counterSnap && counterSnap.exists ? counterSnap.data().value : 0) + 1;
          const nextDeadline = advanceCalendarDate(merged.deadline_tanggal, effectiveRep);
          const resetSubtugas = Array.isArray(merged.subtugas)
            ? merged.subtugas.map((s) => ({ ...s, selesai: false }))
            : [];
          spawned = {
            id: nextId,
            user_id: req.user.id,
            judul: merged.judul,
            deskripsi: merged.deskripsi || "",
            mata_kuliah: merged.mata_kuliah || "",
            deadline_tanggal: nextDeadline,
            deadline_waktu: merged.deadline_waktu || null,
            prioritas: merged.prioritas || "sedang",
            status: "belum_dikerjakan",
            pengulangan: effectiveRep,
            recurrence_spawned: false,
            tautan_url: merged.tautan_url || null,
            subtugas: resetSubtugas,
            completed_at: null,
            created_at: timestamp,
            updated_at: timestamp,
          };
          changes.recurrence_spawned = true;
          tx.set(ref("_meta", "counter_individual_tasks"), { value: nextId });
          tx.create(ref("individual_tasks", nextId), spawned);
        }

        tx.update(taskRef, changes);
        return { updated: { ...lama, ...changes }, nextTask: spawned };
      });

      const current = nowParts();
      res.json({
        tugas: enrichIndividualTask(updated, current),
        ...(nextTask ? { tugas_berikutnya: enrichIndividualTask(nextTask, current) } : {}),
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.delete("/:taskId", limiters.taskMutateUser, async (req, res) => {
    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas individu tidak ditemukan." });

    try {
      await transaction(async (tx) => {
        const taskRef = ref("individual_tasks", taskId);
        const [actorSnap, taskSnap] = await Promise.all([
          tx.get(ref("users", req.user.id)),
          tx.get(taskRef),
        ]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Hanya akun mahasiswa aktif yang dapat menghapus tugas individu.");
        }
        if (!taskSnap.exists || taskSnap.data().user_id !== req.user.id) {
          throw httpError(404, "Tugas individu tidak ditemukan.");
        }

        tx.delete(taskRef);
      });

      res.json({ ok: true, id: taskId });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.isValidCalendarDate = isValidCalendarDate;
router.isValidTime = isValidTime;
router.getNowParts = getNowParts;
router.enrichIndividualTask = enrichIndividualTask;
router.compareByNearestDeadline = compareByNearestDeadline;
router.buildSummary = buildSummary;
module.exports = router;
