const express = require("express");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getProjectAccess, isStudentRole, isProjectArchived, ARCHIVED_PROJECT_ERROR } = require("../lib/access");
const { readString, readIntInRange, isValidCalendarDate } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");
const defaultAiPlanner = require("../lib/ai-planner");
const { recordNotificationEvent, extractMentionedUserIds } = require("./notifications");

const MAX_PROJECT_TASKS = 200;
const MAX_TASK_COMMENTS = 200;
const MAX_BATCH_TASKS = 15;
const MAX_TASK_SUBTASKS = 20;
const MAX_SUBTASK_TEXT = 160;
const LABEL = {
  judul: "judul",
  deskripsi: "deskripsi",
  pic_id: "PIC",
  bobot: "bobot",
  deadline: "deadline",
  tahap: "tahap",
  urutan_tahap: "urutan tahap",
  tanggal_mulai: "tanggal mulai",
  prasyarat_tahap: "prasyarat tahap",
  subtasks: "subtask",
};

function parseSubtasksInput(raw) {
  if (raw === null || raw === undefined) return { ok: true, value: [] };
  if (!Array.isArray(raw)) {
    return { ok: false, error: "Format daftar subtask tidak valid." };
  }
  if (raw.length > MAX_TASK_SUBTASKS) {
    return { ok: false, error: `Maksimal ${MAX_TASK_SUBTASKS} subtask per tugas.` };
  }
  const out = [];
  const usedIds = new Set();
  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    let teksRaw;
    let selesai = false;
    let idRaw = "";
    if (typeof item === "string") {
      teksRaw = item;
    } else if (item && typeof item === "object" && !Array.isArray(item)) {
      const tRes = readString(item.teks);
      if (!tRes.ok) return { ok: false, error: "Teks subtask tidak valid." };
      teksRaw = tRes.value;
      if (item.selesai !== undefined && typeof item.selesai !== "boolean") {
        return { ok: false, error: "Status selesai subtask harus berupa boolean." };
      }
      selesai = Boolean(item.selesai);
      if (item.id !== undefined && item.id !== null) {
        idRaw = String(item.id).trim().replace(/[^\w-]/g, "").slice(0, 32);
      }
    } else {
      return { ok: false, error: "Format item subtask tidak valid." };
    }
    const teks = String(teksRaw || "").replace(/\s+/g, " ").trim();
    if (!teks) continue;
    if (teks.length > MAX_SUBTASK_TEXT) {
      return { ok: false, error: `Setiap subtask maksimal ${MAX_SUBTASK_TEXT} karakter.` };
    }
    let id = idRaw || `st-${i + 1}`;
    while (usedIds.has(id)) {
      id = `st-${i + 1}-${usedIds.size + 1}`;
    }
    usedIds.add(id);
    out.push({ id, teks, selesai });
  }
  return { ok: true, value: out };
}

function parsePrasyaratInput(raw) {
  if (raw === null || raw === "") return { ok: true, value: [] };
  let items;
  if (Array.isArray(raw)) {
    items = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return { ok: true, value: [] };
    items = trimmed.split(",").map((s) => s.trim()).filter(Boolean);
  } else {
    return { ok: false, error: "Format prasyarat tahap tidak valid." };
  }
  const unique = new Set();
  for (const item of items) {
    const n = readIntInRange(item, 1, 15);
    if (n === null) {
      return { ok: false, error: "Prasyarat tahap harus berupa nomor tahap 1 sampai 15." };
    }
    unique.add(n);
    if (unique.size > 5) {
      return { ok: false, error: "Maksimal 5 prasyarat tahap per tugas." };
    }
  }
  return { ok: true, value: [...unique].sort((a, b) => a - b) };
}

function sameFieldValue(key, a, b) {
  if (key === "prasyarat_tahap") {
    const left = Array.isArray(a) ? a : [];
    const right = Array.isArray(b) ? b : [];
    return left.length === right.length && left.every((val, idx) => val === right[idx]);
  }
  if (key === "subtasks") {
    const left = Array.isArray(a) ? a : [];
    const right = Array.isArray(b) ? b : [];
    return (
      left.length === right.length &&
      left.every((item, idx) => item.id === right[idx].id && item.teks === right[idx].teks && Boolean(item.selesai) === Boolean(right[idx].selesai))
    );
  }
  return (a ?? null) === (b ?? null);
}

function buildUserAvatarUrl(user) {
  if (!user || !user.avatar_cloudinary_id) return null;
  return `/api/users/${user.id}/avatar?v=${user.avatar_version || 1}`;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  create,
  nextId = store.nextId,
  createMany = store.createMany,
  remove = store.remove,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  todayDate = store.todayDate,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  collection = store.collection,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
  aiPlanner = defaultAiPlanner,
} = {}) {
  const deps = { get, list, validId, getMember };
  const notifDeps = {
    create: create !== undefined ? create : get === store.get ? store.create : null,
    validId,
    now,
  };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  function validasi(body, parsial) {
    const src = body || {};
    const hasil = {};
    if (!parsial || src.judul !== undefined) {
      const judulRes = readString(src.judul);
      if (!judulRes.ok) return { error: "Format judul tugas tidak valid." };
      const judul = judulRes.value.trim();
      if (!judul) return { error: "Judul tugas wajib diisi." };
      if (judul.length > 150) return { error: "Judul maksimal 150 karakter." };
      hasil.judul = judul;
    }
    if (!parsial || src.deskripsi !== undefined) {
      const deskRes = readString(src.deskripsi);
      if (!deskRes.ok) return { error: "Format deskripsi tugas tidak valid." };
      const deskripsi = deskRes.value.trim();
      if (deskripsi.length > 2000) return { error: "Deskripsi tugas maksimal 2000 karakter." };
      hasil.deskripsi = deskripsi;
    }
    if (!parsial || src.pic_id !== undefined) {
      const picId = validId(src.pic_id);
      if (!picId) return { error: "PIC harus anggota proyek ini." };
      hasil.pic_id = picId;
    }
    if (!parsial || src.bobot !== undefined) {
      const bobot = readIntInRange(src.bobot, 1, 10);
      if (bobot === null) {
        return { error: "Bobot harus bilangan bulat 1 sampai 10." };
      }
      hasil.bobot = bobot;
    }
    if (!parsial || src.deadline !== undefined) {
      const dlRes = readString(src.deadline);
      if (!dlRes.ok) return { error: "Format deadline tidak valid." };
      const deadline = dlRes.value.trim() ? dlRes.value.trim() : null;
      if (deadline && !isValidCalendarDate(deadline)) {
        return { error: "Deadline harus berformat YYYY-MM-DD." };
      }
      hasil.deadline = deadline;
    }
    if (src.tahap !== undefined) {
      const tahapRes = readString(src.tahap);
      if (!tahapRes.ok) return { error: "Format nama tahap tidak valid." };
      const tahap = tahapRes.value.trim();
      if (tahap.length > 60) return { error: "Nama tahap maksimal 60 karakter." };
      hasil.tahap = tahap || null;
    }
    if (src.urutan_tahap !== undefined) {
      if (src.urutan_tahap === null || (typeof src.urutan_tahap === "string" && src.urutan_tahap.trim() === "")) {
        hasil.urutan_tahap = null;
      } else {
        const urutan = readIntInRange(src.urutan_tahap, 1, 15);
        if (urutan === null) {
          return { error: "Urutan tahap harus bilangan bulat 1 sampai 15." };
        }
        hasil.urutan_tahap = urutan;
      }
    }
    if (src.tanggal_mulai !== undefined) {
      const startRes = readString(src.tanggal_mulai);
      if (!startRes.ok) return { error: "Format tanggal mulai tidak valid." };
      const tanggalMulai = startRes.value.trim() ? startRes.value.trim() : null;
      if (tanggalMulai && !isValidCalendarDate(tanggalMulai)) {
        return { error: "Tanggal mulai harus berformat YYYY-MM-DD." };
      }
      hasil.tanggal_mulai = tanggalMulai;
    }
    if (src.prasyarat_tahap !== undefined) {
      const parsedDeps = parsePrasyaratInput(src.prasyarat_tahap);
      if (!parsedDeps.ok) return { error: parsedDeps.error };
      hasil.prasyarat_tahap = parsedDeps.value;
    }
    if (src.subtasks !== undefined) {
      const parsedSub = parseSubtasksInput(src.subtasks);
      if (!parsedSub.ok) return { error: parsedSub.error };
      hasil.subtasks = parsedSub.value;
    }
    if (hasil.tanggal_mulai && hasil.deadline && hasil.tanggal_mulai > hasil.deadline) {
      return { error: "Tanggal mulai tidak boleh melewati deadline." };
    }
    if (hasil.urutan_tahap && Array.isArray(hasil.prasyarat_tahap) && hasil.prasyarat_tahap.some((p) => p >= hasil.urutan_tahap)) {
      return { error: "Prasyarat tahap harus merujuk tahap sebelumnya." };
    }
    return { hasil };
  }

  async function tampilkanTugas(task) {
    const needsLogs = typeof task.persen !== "number";
    const [pic, logs] = await Promise.all([
      get("users", task.pic_id),
      needsLogs ? list("progress_logs", [["task_id", "==", task.id]]) : Promise.resolve([]),
    ]);
    let persen = task.persen;
    if (needsLogs) {
      logs.sort((a, b) => b.id - a.id);
      persen = logs.length ? logs[0].persen : 0;
    }
    return {
      ...task,
      subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
      pic_nama: pic ? pic.nama : "?",
      persen,
    };
  }

  router.post("/", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa membuat tugas." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const v = validasi(req.body, false);
    if (v.error) return res.status(400).json({ error: v.error });
    const values = v.hasil;

    try {
      const task = await transaction(async (tx) => {
        const projectId = akses.project.id;
        const [
          projectSnap,
          actorSnap,
          actorMemberSnap,
          picMemberSnap,
          picUserSnap,
          projTasksSnap,
          taskCounterSnap,
          histCounterSnap,
        ] = await Promise.all([
          tx.get(ref("projects", projectId)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("project_members", memberKey(projectId, req.user.id))),
          tx.get(ref("project_members", memberKey(projectId, values.pic_id))),
          tx.get(ref("users", values.pic_id)),
          tx.get(collection("tasks").where("project_id", "==", projectId)),
          tx.get(ref("_meta", "counter_tasks")),
          tx.get(ref("_meta", "counter_task_history")),
        ]);

        if (!projectSnap.exists) {
          throw httpError(404, "Proyek tidak ditemukan.");
        }
        if (isProjectArchived(projectSnap.data())) {
          throw httpError(409, ARCHIVED_PROJECT_ERROR);
        }

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa membuat tugas.");
        }
        if (projTasksSnap.docs.length >= MAX_PROJECT_TASKS) {
          throw httpError(400, `Jumlah tugas proyek sudah mencapai batas maksimal (${MAX_PROJECT_TASKS} tugas).`);
        }
        if (!picMemberSnap.exists) {
          throw httpError(400, "PIC harus anggota proyek ini.");
        }
        const picUser = picUserSnap.exists ? picUserSnap.data() : null;
        if (!picUser || picUser.role !== "mahasiswa" || picUser.status === "nonaktif") {
          throw httpError(400, "PIC harus akun mahasiswa aktif.");
        }

        const id = (taskCounterSnap.exists ? taskCounterSnap.data().value : 0) + 1;
        const histId = (histCounterSnap.exists ? histCounterSnap.data().value : 0) + 1;
        const created_at = now();
        const taskData = {
          id,
          project_id: projectId,
          tahap: null,
          urutan_tahap: null,
          tanggal_mulai: null,
          prasyarat_tahap: [],
          subtasks: [],
          ...values,
          status: "belum_dimulai",
          persen: 0,
          aktivitas_terakhir: created_at,
          completed_at: null,
          created_by: req.user.id,
          created_at,
        };
        const detailDibuat = `${values.judul} (PIC: ${picUser.nama || "?"}, bobot ${values.bobot})`;

        tx.set(ref("_meta", "counter_tasks"), { value: id });
        tx.set(ref("_meta", "counter_task_history"), { value: histId });
        tx.create(ref("tasks", id), taskData);
        tx.create(ref("task_history", histId), {
          id: histId,
          task_id: id,
          diubah_oleh: req.user.id,
          field: "dibuat",
          nilai_lama: null,
          nilai_baru: detailDibuat,
          waktu: created_at,
        });
        return { ...taskData, pic_nama: picUser.nama || "?", persen: 0 };
      });
      await recordNotificationEvent(notifDeps, {
        userIds: [task.pic_id],
        actor_id: req.user.id,
        project_id: akses.project.id,
        task_id: task.id,
        jenis: "tugas_baru",
        href: `/proyek/${akses.project.id}?task=${task.id}#tugas`,
        pesan: `${req.user.nama || "Ketua"} menugaskan "${task.judul}" kepadamu di proyek "${akses.project.nama}".`,
        created_at: task.created_at,
      });
      res.status(201).json({ tugas: task });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/ai-templates", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang dapat menggunakan fitur bantu bagi tugas." });
    }
    const rawStart = typeof req.query.tanggal_mulai === "string" ? req.query.tanggal_mulai.trim() : "";
    const startDate = rawStart && isValidCalendarDate(rawStart) ? rawStart : todayDate();
    const existing = await list("tasks", [["project_id", "==", akses.project.id]]);
    const existingTitles = existing.map((t) => t.judul);
    const templates = aiPlanner.getLocalTemplates(startDate, akses.project.deadline, existingTitles);
    res.json({
      ai_configured: typeof aiPlanner.isAiConfigured === "function" ? aiPlanner.isAiConfigured() : false,
      templates,
    });
  });

  const aiPlanLimiter = limiters.aiPlanUser || limiters.taskMutateUser;
  const aiPlanIpLimiter = limiters.aiPlanIp || ((_req, _res, next) => next());
  const aiInFlightUsers = new Set();

  function aiConcurrencyGuard(req, res, next) {
    const uid = req.user && req.user.id;
    if (uid && aiInFlightUsers.has(uid)) {
      return res.status(429).json({
        error: "Permintaan AI sebelumnya masih diproses. Tunggu sebentar sebelum mencoba lagi.",
        code: "AI_CONCURRENT",
      });
    }
    if (uid) {
      aiInFlightUsers.add(uid);
      const release = () => aiInFlightUsers.delete(uid);
      res.on("finish", release);
      res.on("close", release);
    }
    next();
  }

  router.post("/ai-plan", aiPlanLimiter, aiPlanIpLimiter, aiConcurrencyGuard, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang dapat menggunakan fitur bantu bagi tugas." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const deskRes = readString((req.body || {}).deskripsi);
    if (!deskRes.ok) {
      return res.status(400).json({ error: "Format deskripsi proyek tidak valid." });
    }
    const kedalamanRes = readString((req.body || {}).kedalaman);
    const gayaRes = readString((req.body || {}).gaya);
    const startRes = readString((req.body || {}).tanggal_mulai);
    if (!kedalamanRes.ok || !gayaRes.ok || !startRes.ok) {
      return res.status(400).json({ error: "Format opsi pembagian tugas tidak valid." });
    }
    const kedalaman = kedalamanRes.value.trim().toLowerCase() || "standar";
    const gaya = gayaRes.value.trim().toLowerCase() || "tahap";
    const startDateInput = startRes.value.trim();
    if (startDateInput && !isValidCalendarDate(startDateInput)) {
      return res.status(400).json({ error: "Tanggal mulai harus berformat YYYY-MM-DD." });
    }

    const promptText = deskRes.value.trim();
    if (promptText.length > defaultAiPlanner.MAX_PROMPT_CHARS) {
      return res.status(400).json({ error: `Deskripsi maksimal ${defaultAiPlanner.MAX_PROMPT_CHARS} karakter.` });
    }
    if (!promptText && !String(akses.project.deskripsi || "").trim() && !String(akses.project.nama || "").trim()) {
      return res.status(400).json({ error: "Tuliskan rencana atau deskripsi proyek terlebih dahulu." });
    }

    const [existingTasks, memberships] = await Promise.all([
      list("tasks", [["project_id", "==", akses.project.id]]),
      list("project_members", [["project_id", "==", akses.project.id]]),
    ]);

    try {
      const plan = await aiPlanner.planProjectTasks({
        projectName: akses.project.nama,
        projectDescription: akses.project.deskripsi || "",
        promptText,
        projectDeadline: akses.project.deadline || null,
        today: todayDate(),
        startDate: startDateInput || todayDate(),
        existingTitles: existingTasks.map((t) => t.judul),
        memberCount: memberships.length || 1,
        kedalaman,
        gaya,
      });

      if (!plan.valid) {
        return res.status(422).json({ error: plan.reason, code: "AI_REJECTED" });
      }
      res.json({ ok: true, ringkasan_alur: plan.ringkasan_alur || "", tasks: plan.tasks });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ error: error.message, code: error.code || "AI_ERROR" });
      }
      throw error;
    }
  });

  router.post("/ai-split", aiPlanLimiter, aiPlanIpLimiter, aiConcurrencyGuard, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang dapat memecah tugas dengan AI." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const body = req.body || {};
    const judulRes = readString(body.judul);
    const deskRes = readString(body.deskripsi);
    const tahapRes = readString(body.tahap);
    const startRes = readString(body.tanggal_mulai);
    const dlRes = readString(body.deadline);
    if (!judulRes.ok || !deskRes.ok || !tahapRes.ok || !startRes.ok || !dlRes.ok) {
      return res.status(400).json({ error: "Format data tugas yang akan dipecah tidak valid." });
    }
    const taskTitle = judulRes.value.trim();
    if (!taskTitle) return res.status(400).json({ error: "Judul tugas wajib diisi." });

    const existingTasks = await list("tasks", [["project_id", "==", akses.project.id]]);
    const extraTitles = Array.isArray(body.existing_titles)
      ? body.existing_titles.filter((t) => typeof t === "string").slice(0, 15)
      : [];
    const urutanTahap = readIntInRange(body.urutan_tahap, 1, 15);
    const parsedDeps = body.prasyarat_tahap !== undefined ? parsePrasyaratInput(body.prasyarat_tahap) : { ok: true, value: [] };

    try {
      const splitRes = await aiPlanner.splitSingleTask({
        projectName: akses.project.nama,
        taskTitle,
        taskDescription: deskRes.value.trim(),
        taskTahap: tahapRes.value.trim(),
        taskUrutanTahap: urutanTahap,
        taskPrasyaratTahap: parsedDeps.ok ? parsedDeps.value : [],
        taskBobot: Number(body.bobot) || 6,
        taskStartDate: startRes.value.trim() || null,
        taskDeadline: dlRes.value.trim() || null,
        projectDeadline: akses.project.deadline || null,
        today: todayDate(),
        existingTitles: [...existingTasks.map((t) => t.judul), ...extraTitles],
      });

      if (!splitRes.valid) {
        return res.status(422).json({ error: splitRes.reason, code: "AI_REJECTED" });
      }
      res.json({ ok: true, tasks: splitRes.tasks });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ error: error.message, code: error.code || "AI_ERROR" });
      }
      throw error;
    }
  });

  router.post("/batch", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa membuat tugas." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const rawItems = (req.body || {}).tasks;
    if (!Array.isArray(rawItems) || rawItems.length === 0) {
      return res.status(400).json({ error: "Pilih minimal 1 tugas untuk disimpan." });
    }
    if (rawItems.length > MAX_BATCH_TASKS) {
      return res.status(400).json({ error: `Maksimal ${MAX_BATCH_TASKS} tugas sekaligus.` });
    }
    const ringkasanRes = readString((req.body || {}).roadmap_ringkasan);
    if (!ringkasanRes.ok) {
      return res.status(400).json({ error: "Format ringkasan alur roadmap tidak valid." });
    }
    const roadmapRingkasan = ringkasanRes.value.trim().slice(0, 300) || null;

    const validated = [];
    for (let i = 0; i < rawItems.length; i++) {
      const v = validasi(rawItems[i], false);
      if (v.error) {
        return res.status(400).json({ error: `Tugas #${i + 1}: ${v.error}` });
      }
      validated.push(v.hasil);
    }

    try {
      const created = await transaction(async (tx) => {
        const projectId = akses.project.id;
        const uniquePicIds = [...new Set(validated.map((v) => v.pic_id))];
        const [projectSnap, actorSnap, actorMemberSnap, projTasksSnap, taskCounterSnap, histCounterSnap, ...picSnaps] = await Promise.all([
          tx.get(ref("projects", projectId)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("project_members", memberKey(projectId, req.user.id))),
          tx.get(collection("tasks").where("project_id", "==", projectId)),
          tx.get(ref("_meta", "counter_tasks")),
          tx.get(ref("_meta", "counter_task_history")),
          ...uniquePicIds.flatMap((pid) => [
            tx.get(ref("project_members", memberKey(projectId, pid))),
            tx.get(ref("users", pid)),
          ]),
        ]);

        if (!projectSnap.exists) {
          throw httpError(404, "Proyek tidak ditemukan.");
        }
        if (isProjectArchived(projectSnap.data())) {
          throw httpError(409, ARCHIVED_PROJECT_ERROR);
        }

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa membuat tugas.");
        }
        if (projTasksSnap.docs.length + validated.length > MAX_PROJECT_TASKS) {
          throw httpError(400, `Jumlah tugas proyek akan melebihi batas maksimal (${MAX_PROJECT_TASKS} tugas).`);
        }

        const picMap = new Map();
        for (let i = 0; i < uniquePicIds.length; i++) {
          const pid = uniquePicIds[i];
          const mSnap = picSnaps[i * 2];
          const uSnap = picSnaps[i * 2 + 1];
          if (!mSnap.exists) throw httpError(400, "PIC harus anggota proyek ini.");
          const u = uSnap.exists ? uSnap.data() : null;
          if (!u || u.role !== "mahasiswa" || u.status === "nonaktif") {
            throw httpError(400, "PIC harus akun mahasiswa aktif.");
          }
          picMap.set(pid, u);
        }

        let nextTaskId = (taskCounterSnap.exists ? taskCounterSnap.data().value : 0) + 1;
        let nextHistId = (histCounterSnap.exists ? histCounterSnap.data().value : 0) + 1;
        const created_at = now();
        const out = [];

        for (const values of validated) {
          const id = nextTaskId++;
          const histId = nextHistId++;
          const picUser = picMap.get(values.pic_id);
          const taskData = {
            id,
            project_id: projectId,
            tahap: null,
            urutan_tahap: null,
            tanggal_mulai: null,
            prasyarat_tahap: [],
            subtasks: [],
            ...values,
            status: "belum_dimulai",
            persen: 0,
            aktivitas_terakhir: created_at,
            completed_at: null,
            created_by: req.user.id,
            created_at,
          };
          tx.create(ref("tasks", id), taskData);
          tx.create(ref("task_history", histId), {
            id: histId,
            task_id: id,
            diubah_oleh: req.user.id,
            field: "dibuat",
            nilai_lama: null,
            nilai_baru: `${values.judul} (PIC: ${picUser.nama || "?"}, bobot ${values.bobot})`,
            waktu: created_at,
          });
          out.push({ ...taskData, pic_nama: picUser.nama || "?", persen: 0 });
        }

        if (roadmapRingkasan) {
          tx.update(ref("projects", projectId), { roadmap_ringkasan: roadmapRingkasan });
        }
        tx.set(ref("_meta", "counter_tasks"), { value: nextTaskId - 1 });
        tx.set(ref("_meta", "counter_task_history"), { value: nextHistId - 1 });
        return out;
      });

      res.status(201).json({ ok: true, count: created.length, tugas: created });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const tasks = await list("tasks", [["project_id", "==", akses.project.id]]);
    const allTaskIds = tasks.map((t) => t.id);
    const legacyTaskIds = tasks.filter((t) => typeof t.persen !== "number").map((t) => t.id);
    const [userMap, legacyLogs, allComments] = await Promise.all([
      getMany("users", tasks.map((t) => t.pic_id)),
      legacyTaskIds.length ? listIn("progress_logs", "task_id", legacyTaskIds) : Promise.resolve([]),
      allTaskIds.length ? listIn("task_comments", "task_id", allTaskIds) : Promise.resolve([]),
    ]);
    const latestPersen = new Map();
    for (const log of legacyLogs) {
      const prev = latestPersen.get(log.task_id);
      if (!prev || log.id > prev.id) latestPersen.set(log.task_id, log);
    }
    const commentCounts = new Map();
    for (const comment of allComments) {
      if (!comment || !comment.task_id) continue;
      commentCounts.set(comment.task_id, (commentCounts.get(comment.task_id) || 0) + 1);
    }
    const tugas = tasks
      .map((task) => ({
        ...task,
        subtasks: Array.isArray(task.subtasks) ? task.subtasks : [],
        pic_nama: userMap.get(task.pic_id)?.nama || "?",
        persen: typeof task.persen === "number" ? task.persen : (latestPersen.get(task.id)?.persen || 0),
        komentar_count: commentCounts.get(task.id) || 0,
      }))
      .sort(
        (a, b) =>
          Number(a.deadline === null) - Number(b.deadline === null) ||
          String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
          a.id - b.id
      );
    res.json({ tugas });
  });

  router.patch("/:taskId", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah tugas." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    const v = validasi(req.body, true);
    if (v.error) return res.status(400).json({ error: v.error });
    if (Object.keys(v.hasil).length === 0) {
      return res.status(400).json({ error: "Tidak ada perubahan." });
    }

    try {
      const txOutcome = await transaction(async (tx) => {
        const projectRef = ref("projects", akses.project.id);
        const taskRef = ref("tasks", taskId);
        const counterRef = ref("_meta", "counter_task_history");
        const actorRef = ref("users", req.user.id);
        const actorMemberRef = ref("project_members", memberKey(akses.project.id, req.user.id));
        const [projectSnap, taskSnap, counterSnap, actorSnap, actorMemberSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(taskRef),
          tx.get(counterRef),
          tx.get(actorRef),
          tx.get(actorMemberRef),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa mengubah tugas.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        const lama = taskSnap.data();
        const perubahan = Object.entries(v.hasil).filter(([key, value]) => !sameFieldValue(key, lama[key], value));
        if (!perubahan.length) throw httpError(400, "Tidak ada perubahan.");
        if ((lama.status === "selesai" || lama.ever_completed) && perubahan.some(([key]) => key === "bobot" || key === "deadline")) {
          throw httpError(409, "Bobot dan deadline tidak dapat diubah karena tugas sudah selesai.");
        }

        const mergedStart = v.hasil.tanggal_mulai !== undefined ? v.hasil.tanggal_mulai : (lama.tanggal_mulai || null);
        const mergedDeadline = v.hasil.deadline !== undefined ? v.hasil.deadline : (lama.deadline || null);
        if (mergedStart && mergedDeadline && mergedStart > mergedDeadline) {
          throw httpError(400, "Tanggal mulai tidak boleh melewati deadline.");
        }
        const mergedUrutan = v.hasil.urutan_tahap !== undefined ? v.hasil.urutan_tahap : (lama.urutan_tahap || null);
        const mergedDeps = v.hasil.prasyarat_tahap !== undefined
          ? v.hasil.prasyarat_tahap
          : (Array.isArray(lama.prasyarat_tahap) ? lama.prasyarat_tahap : []);
        if (mergedUrutan && mergedDeps.some((p) => p >= mergedUrutan)) {
          throw httpError(400, "Prasyarat tahap harus merujuk tahap sebelumnya.");
        }

        const picChanged = perubahan.some(([key]) => key === "pic_id");
        const userNames = new Map();
        if (picChanged) {
          if (lama.status === "selesai") {
            throw httpError(409, "PIC tidak dapat diubah karena tugas sudah selesai.");
          }
          const [oldUserSnap, oldMemberSnap, newUserSnap, newMemberSnap, logsSnap] = await Promise.all([
            lama.pic_id ? tx.get(ref("users", lama.pic_id)) : Promise.resolve({ exists: false, data: () => undefined }),
            lama.pic_id
              ? tx.get(ref("project_members", memberKey(akses.project.id, lama.pic_id)))
              : Promise.resolve({ exists: false, data: () => undefined }),
            tx.get(ref("users", v.hasil.pic_id)),
            tx.get(ref("project_members", memberKey(akses.project.id, v.hasil.pic_id))),
            tx.get(collection("progress_logs").where("task_id", "==", taskId).limit(1)),
          ]);
          if (!newMemberSnap.exists) {
            throw httpError(400, "PIC harus anggota proyek ini.");
          }
          const newPicUser = newUserSnap.exists ? newUserSnap.data() : null;
          if (!newPicUser || newPicUser.role !== "mahasiswa" || newPicUser.status === "nonaktif") {
            throw httpError(400, "PIC harus akun mahasiswa aktif.");
          }
          const oldPicUser = oldUserSnap.exists ? oldUserSnap.data() : null;
          const oldPicActiveStudent = Boolean(
            oldPicUser &&
              oldPicUser.role === "mahasiswa" &&
              oldPicUser.status !== "nonaktif" &&
              oldMemberSnap.exists
          );
          const hasProgress = !logsSnap.empty || lama.status !== "belum_dimulai";
          if (hasProgress && oldPicActiveStudent) {
            throw httpError(409, "PIC tidak dapat diubah karena tugas sudah memiliki catatan progres.");
          }
          userNames.set(lama.pic_id, oldPicUser ? oldPicUser.nama : "?");
          userNames.set(v.hasil.pic_id, newPicUser.nama || "?");
        }

        const formatNilai = (field, val) => {
          if (val === null || val === undefined) return "";
          if (field === "prasyarat_tahap") {
            return Array.isArray(val) && val.length ? val.map((n) => `Tahap ${n}`).join(", ") : "";
          }
          if (field === "subtasks") {
            const arr = Array.isArray(val) ? val : [];
            if (!arr.length) return "0 langkah";
            const done = arr.filter((s) => s && s.selesai).length;
            return `${done}/${arr.length} selesai`;
          }
          return field === "pic_id" ? userNames.get(val) || "?" : String(val);
        };

        const changes = Object.fromEntries(perubahan);
        const timestamp = now();
        let nextCounter = counterSnap.exists ? counterSnap.data().value : 0;

        tx.update(taskRef, changes);
        for (const [key, value] of perubahan) {
          nextCounter += 1;
          tx.create(ref("task_history", nextCounter), {
            id: nextCounter,
            task_id: lama.id,
            diubah_oleh: req.user.id,
            field: LABEL[key],
            nilai_lama: formatNilai(key, lama[key]),
            nilai_baru: formatNilai(key, value),
            waktu: timestamp,
          });
        }
        tx.set(counterRef, { value: nextCounter });
        return { picChanged: Object.prototype.hasOwnProperty.call(changes, "pic_id"), newPicId: changes.pic_id, judul: changes.judul || lama.judul, timestamp };
      });
      const freshTask = await get("tasks", taskId);
      if (!freshTask) return res.status(404).json({ error: "Tugas tidak ditemukan." });
      const updatedTask = await tampilkanTugas(freshTask);
      if (txOutcome && txOutcome.picChanged && txOutcome.newPicId) {
        await recordNotificationEvent(notifDeps, {
          userIds: [txOutcome.newPicId],
          actor_id: req.user.id,
          project_id: akses.project.id,
          task_id: taskId,
          jenis: "tugas_baru",
          href: `/proyek/${akses.project.id}?task=${taskId}#tugas`,
          pesan: `${req.user.nama || "Ketua"} mengalihkan tugas "${txOutcome.judul}" kepadamu di proyek "${akses.project.nama}".`,
          created_at: txOutcome.timestamp,
        });
      }
      res.json({ tugas: updatedTask });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.delete("/:taskId", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menghapus tugas." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    try {
      const deleted = await transaction(async (tx) => {
        const projectRef = ref("projects", akses.project.id);
        const taskRef = ref("tasks", taskId);
        const actorRef = ref("users", req.user.id);
        const actorMemberRef = ref("project_members", memberKey(akses.project.id, req.user.id));
        const [projectSnap, taskSnap, actorSnap, actorMemberSnap, logsSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(taskRef),
          tx.get(actorRef),
          tx.get(actorMemberRef),
          tx.get(collection("progress_logs").where("task_id", "==", taskId).limit(1)),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa menghapus tugas.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        const current = taskSnap.data();
        const hasProgress =
          !logsSnap.empty ||
          current.status !== "belum_dimulai" ||
          (typeof current.persen === "number" && current.persen > 0);
        if (hasProgress) {
          throw httpError(
            409,
            "Tugas yang sudah memiliki progres tidak dapat dihapus agar riwayat kontribusi tetap terjaga."
          );
        }

        tx.delete(taskRef);
        return { id: current.id, judul: current.judul || "" };
      });

      const [histories, comments, taskNotifs] = await Promise.all([
        list("task_history", [["task_id", "==", taskId]]),
        list("task_comments", [["task_id", "==", taskId]]),
        list("notification_events", [["task_id", "==", taskId]]),
      ]);
      await Promise.all([
        ...histories.map((h) => h && h.id && remove("task_history", h.id)),
        ...comments.map((c) => c && c.id && remove("task_comments", c.id)),
        ...taskNotifs.map((n) => n && n.id && remove("notification_events", n.id)),
      ]);

      res.json({ ok: true, id: deleted.id, judul: deleted.judul });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/:taskId/subtasks", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || !akses.peranProyek) {
      return res.status(403).json({ error: "Hanya PIC tugas atau ketua kelompok yang dapat mengubah checklist subtask." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    const body = req.body || {};
    const hasReplace = body.subtasks !== undefined;
    const hasToggle = body.subtask_id !== undefined;
    if (!hasReplace && !hasToggle) {
      return res.status(400).json({ error: "Kirim subtask_id beserta status selesai, atau daftar subtasks baru." });
    }
    if (hasReplace && akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang dapat menambah atau mengubah daftar subtask." });
    }
    let parsedReplace = null;
    if (hasReplace) {
      const parsed = parseSubtasksInput(body.subtasks);
      if (!parsed.ok) return res.status(400).json({ error: parsed.error });
      parsedReplace = parsed.value;
    }
    if (hasToggle && typeof body.selesai !== "boolean") {
      return res.status(400).json({ error: "Status selesai subtask harus berupa boolean." });
    }
    const targetSubtaskId = hasToggle ? String(body.subtask_id || "").trim() : "";

    try {
      const txOutcome = await transaction(async (tx) => {
        const projectRef = ref("projects", akses.project.id);
        const taskRef = ref("tasks", taskId);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(akses.project.id, req.user.id));
        const [projectSnap, taskSnap, actorSnap, memberSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(taskRef),
          tx.get(actorRef),
          tx.get(memberRef),
        ]);
        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const member = memberSnap.exists ? memberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !member) {
          throw httpError(403, "Hanya PIC tugas atau ketua kelompok yang dapat mengubah checklist subtask.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        const task = taskSnap.data();
        const isKetua = member.peran_proyek === "ketua";
        const isPic = task.pic_id === req.user.id;
        if (!isKetua && !isPic) {
          throw httpError(403, "Hanya PIC tugas atau ketua kelompok yang dapat mengubah checklist subtask.");
        }
        if (hasReplace && !isKetua) {
          throw httpError(403, "Hanya ketua kelompok yang dapat menambah atau mengubah daftar subtask.");
        }

        let nextSubtasks;
        if (hasReplace) {
          nextSubtasks = parsedReplace;
        } else {
          const current = Array.isArray(task.subtasks) ? task.subtasks : [];
          let found = false;
          nextSubtasks = current.map((item) => {
            if (item && String(item.id) === targetSubtaskId) {
              found = true;
              return { ...item, selesai: body.selesai };
            }
            return item;
          });
          if (!found) {
            throw httpError(404, "Subtask tidak ditemukan.");
          }
        }
        tx.update(taskRef, { subtasks: nextSubtasks });
      });

      const freshSubtaskTarget = await get("tasks", taskId);
      if (!freshSubtaskTarget) return res.status(404).json({ error: "Tugas tidak ditemukan." });
      res.json({ tugas: await tampilkanTugas(freshSubtaskTarget) });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/:taskId/history", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const taskId = validId(req.params.taskId);
    const task = taskId ? await get("tasks", taskId) : null;
    if (!task || task.project_id !== akses.project.id) {
      return res.status(404).json({ error: "Tugas tidak ditemukan." });
    }

    const history = await list("task_history", [["task_id", "==", task.id]]);
    const userMap = await getMany("users", history.map((item) => item.diubah_oleh));
    const riwayat = history
      .sort((a, b) => a.id - b.id)
      .map((item) => ({
        field: item.field,
        nilai_lama: item.nilai_lama,
        nilai_baru: item.nilai_baru,
        waktu: item.waktu,
        diubah_oleh: userMap.get(item.diubah_oleh)?.nama || "?",
      }));
    res.json({ riwayat });
  });

  router.get("/:taskId/comments", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const taskId = validId(req.params.taskId);
    const task = taskId ? await get("tasks", taskId) : null;
    if (!task || task.project_id !== akses.project.id) {
      return res.status(404).json({ error: "Tugas tidak ditemukan." });
    }

    const comments = await list("task_comments", [["task_id", "==", task.id]]);
    const userMap = await getMany("users", comments.map((c) => c.author_id));
    const komentar = comments
      .sort((a, b) => a.id - b.id)
      .map((c) => {
        const author = userMap.get(c.author_id);
        return {
          id: c.id,
          task_id: c.task_id,
          author_id: c.author_id,
          author_nama: author ? author.nama : "?",
          author_role: author ? author.role : "mahasiswa",
          author_avatar_url: buildUserAvatarUrl(author),
          isi: c.isi,
          created_at: c.created_at,
        };
      });
    res.json({ komentar });
  });

  router.post("/:taskId/comments", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const bolehKomentar = (isStudentRole(req.user) && Boolean(akses.peranProyek)) || req.user.role === "dosen";
    if (!bolehKomentar) {
      return res.status(403).json({ error: "Hanya anggota proyek atau dosen pengampu yang dapat berkomentar." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    const isiRes = readString((req.body || {}).isi);
    if (!isiRes.ok) return res.status(400).json({ error: "Format komentar tidak valid." });
    const isi = isiRes.value.trim();
    if (!isi) return res.status(400).json({ error: "Komentar wajib diisi." });
    if (isi.length > 1000) return res.status(400).json({ error: "Komentar maksimal 1000 karakter." });

    try {
      const created = await transaction(async (tx) => {
        const [projectSnap, actorSnap, taskSnap, commentsSnap, counterSnap] = await Promise.all([
          tx.get(ref("projects", akses.project.id)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("tasks", taskId)),
          tx.get(collection("task_comments").where("task_id", "==", taskId)),
          tx.get(ref("_meta", "counter_task_comments")),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const projectData = projectSnap.data();
        if (isProjectArchived(projectData)) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || actor.status === "nonaktif") {
          throw httpError(403, "Akun tidak aktif.");
        }
        if (isStudentRole(actor)) {
          const memberSnap = await tx.get(ref("project_members", memberKey(akses.project.id, req.user.id)));
          if (!memberSnap.exists) {
            throw httpError(403, "Kamu bukan lagi anggota proyek ini.");
          }
        } else if (actor.role === "dosen") {
          if (projectData.course_id === null || projectData.course_id === undefined) {
            throw httpError(403, "Kamu tidak memiliki akses ke proyek ini.");
          }
          const courseSnap = await tx.get(ref("courses", projectData.course_id));
          if (!courseSnap.exists || courseSnap.data().dosen_id !== req.user.id) {
            throw httpError(403, "Kamu tidak memiliki akses ke proyek ini.");
          }
        } else if (actor.role !== "admin") {
          throw httpError(403, "Kamu tidak punya akses untuk berkomentar.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        if (commentsSnap.docs.length >= MAX_TASK_COMMENTS) {
          throw httpError(400, `Jumlah komentar pada tugas ini sudah mencapai batas maksimal (${MAX_TASK_COMMENTS}).`);
        }

        const taskData = taskSnap.data();
        const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
        const created_at = now();
        const record = {
          id,
          project_id: akses.project.id,
          task_id: taskId,
          author_id: req.user.id,
          isi,
          created_at,
        };
        tx.set(ref("_meta", "counter_task_comments"), { value: id });
        tx.create(ref("task_comments", id), record);
        return {
          komentar: {
            ...record,
            author_nama: actor.nama || "?",
            author_role: actor.role || "mahasiswa",
            author_avatar_url: buildUserAvatarUrl(actor),
          },
          taskPicId: taskData.pic_id || null,
          taskJudul: taskData.judul || "Tugas",
        };
      });

      // Notify PIC, project leader(s), and @mentioned members (best-effort)
      if (notifDeps.create) {
        try {
          const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
          const activeMemberIds = new Set(memberships.map((m) => m.user_id));
          const ketuaIds = memberships.filter((m) => m.peran_proyek === "ketua").map((m) => m.user_id);
          let mentionedIds = [];
          if (isi.includes("@") && typeof getMany === "function") {
            const memberUsersMap = await getMany("users", memberships.map((m) => m.user_id));
            mentionedIds = extractMentionedUserIds(isi, [...memberUsersMap.values()]);
          }
          const activePicId = created.taskPicId && activeMemberIds.has(created.taskPicId) ? created.taskPicId : null;
          const recipients = [...new Set([activePicId, ...ketuaIds, ...mentionedIds].filter(Boolean))];
          const prefixRole = created.komentar.author_role === "dosen" ? "Dosen " : "";
          const ringkas = isi.length > 90 ? `${isi.slice(0, 87)}...` : isi;
          await recordNotificationEvent(notifDeps, {
            userIds: recipients,
            actor_id: req.user.id,
            project_id: akses.project.id,
            task_id: taskId,
            jenis: "komentar",
            href: `/proyek/${akses.project.id}?task=${taskId}#tugas`,
            pesan: `${prefixRole}${created.komentar.author_nama} mengomentari "${created.taskJudul}" (${akses.project.nama}): "${ringkas}"`,
            created_at: created.komentar.created_at,
          });
        } catch (err) {
          console.warn("Gagal mengirim notifikasi komentar:", err.message);
        }
      }

      res.status(201).json({ komentar: created.komentar });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.delete("/:taskId/comments/:commentId", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }
    const taskId = validId(req.params.taskId);
    const commentId = validId(req.params.commentId);
    if (!taskId || !commentId) return res.status(404).json({ error: "Komentar tidak ditemukan." });

    try {
      await transaction(async (tx) => {
        const [projectSnap, actorSnap, taskSnap, commentSnap] = await Promise.all([
          tx.get(ref("projects", akses.project.id)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("tasks", taskId)),
          tx.get(ref("task_comments", commentId)),
        ]);
        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const projectData = projectSnap.data();
        if (isProjectArchived(projectData)) throw httpError(409, ARCHIVED_PROJECT_ERROR);
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || actor.status === "nonaktif") {
          throw httpError(403, "Akun tidak aktif.");
        }
        if (isStudentRole(actor)) {
          const memberSnap = await tx.get(ref("project_members", memberKey(akses.project.id, req.user.id)));
          if (!memberSnap.exists) {
            throw httpError(403, "Kamu bukan lagi anggota proyek ini.");
          }
        } else if (actor.role === "dosen") {
          if (projectData.course_id === null || projectData.course_id === undefined) {
            throw httpError(403, "Kamu tidak memiliki akses ke proyek ini.");
          }
          const courseSnap = await tx.get(ref("courses", projectData.course_id));
          if (!courseSnap.exists || courseSnap.data().dosen_id !== req.user.id) {
            throw httpError(403, "Kamu tidak memiliki akses ke proyek ini.");
          }
        } else if (actor.role !== "admin") {
          throw httpError(403, "Kamu tidak punya akses untuk menghapus komentar.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        if (!commentSnap.exists || commentSnap.data().task_id !== taskId) {
          throw httpError(404, "Komentar tidak ditemukan.");
        }
        const cur = commentSnap.data();
        if (cur.author_id !== req.user.id && actor.role !== "admin") {
          throw httpError(403, "Kamu hanya bisa menghapus komentarmu sendiri.");
        }
        tx.delete(ref("task_comments", commentId));
      });
      res.json({ ok: true, id: commentId });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
