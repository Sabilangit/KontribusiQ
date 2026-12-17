const express = require("express");
const { Timestamp } = require("firebase-admin/firestore");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { createAppLimiters } = require("../lib/rate-limit");
const { getAccessibleProjects, isProjectArchived } = require("../lib/access");
const {
  getNowParts,
  enrichIndividualTask,
  compareByNearestDeadline,
} = require("./individual-tasks");

const NOTIFICATION_EVENT_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 hari

function isExpiredDoc(doc, nowMs = Date.now()) {
  const exp = doc && doc.expiresAt;
  if (!exp) return false;
  if (typeof exp.toMillis === "function") return exp.toMillis() <= nowMs;
  if (exp instanceof Date) return exp.getTime() <= nowMs;
  return false;
}

const ALLOWED_EVENT_TYPES = new Set([
  "tugas_baru",
  "komentar",
  "anggota_baru",
  "proyek_arsip",
  "tinjauan_dosen",
]);
const MAX_STORED_READ_KEYS = 400;
const MAX_BATCH_KEYS = 200;
const MAX_KEY_LEN = 120;
const MAX_EVENT_MESSAGE_LEN = 300;
const MAX_EVENTS_PER_USER_LIST = 40;

function sanitizeReadKeys(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  const seen = new Set();
  for (const item of raw) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || trimmed.length > MAX_KEY_LEN || seen.has(trimmed)) continue;
    seen.add(trimmed);
    out.push(trimmed);
  }
  return out;
}

function extractMentionedUserIds(text, users = []) {
  const raw = String(text || "");
  if (!raw.includes("@") || !Array.isArray(users) || !users.length) return [];
  const tokens = new Set();
  for (const match of raw.matchAll(/@([a-z0-9._-]{2,40})/gi)) {
    tokens.add(match[1].toLowerCase());
  }
  if (!tokens.size) return [];

  const matched = [];
  for (const u of users) {
    if (!u || !u.id) continue;
    const nama = String(u.nama || "").trim().toLowerCase();
    const first = nama.split(/\s+/)[0] || "";
    const compact = nama.replace(/\s+/g, "");
    const emailLocal = String(u.email || "").split("@")[0].trim().toLowerCase();
    if (
      (first && tokens.has(first)) ||
      (compact && tokens.has(compact)) ||
      (emailLocal && tokens.has(emailLocal))
    ) {
      matched.push(u.id);
    }
  }
  return [...new Set(matched)];
}

async function recordNotificationEvent(
  deps = store,
  {
    userIds = [],
    project_id = null,
    task_id = null,
    jenis = "komentar",
    pesan = "",
    href = null,
    actor_id = null,
    created_at = null,
  } = {}
) {
  const createFn = deps && typeof deps.create === "function" ? deps.create : null;
  if (!createFn) return [];
  if (!ALLOWED_EVENT_TYPES.has(jenis)) return [];
  const cleanMsg = String(pesan || "").trim().slice(0, MAX_EVENT_MESSAGE_LEN);
  if (!cleanMsg) return [];

  const validIdFn = deps && typeof deps.validId === "function" ? deps.validId : store.validId;
  const nowFn = deps && typeof deps.now === "function" ? deps.now : store.now;
  const actorNum = validIdFn(actor_id);
  const projNum = validIdFn(project_id);
  const taskNum = validIdFn(task_id);
  const cleanHref =
    typeof href === "string" && href.startsWith("/") && !href.startsWith("//")
      ? href.slice(0, 200)
      : projNum
        ? `/proyek/${projNum}${taskNum ? `&task=${taskNum}` : ""}#tugas`
        : "/notifikasi";

  const targets = [...new Set((Array.isArray(userIds) ? userIds : []).map(validIdFn).filter(Boolean))].filter(
    (uid) => uid !== actorNum
  );
  if (!targets.length) return [];

  const createdAt = created_at || nowFn();
  const expiresAt = Timestamp.fromMillis(Date.now() + NOTIFICATION_EVENT_TTL_MS);
  const limitedTargets = targets.slice(0, 30);
  const createManyFn = deps && typeof deps.createMany === "function" ? deps.createMany : null;
  if (createManyFn && limitedTargets.length > 1) {
    try {
      const records = limitedTargets.map((uid) => ({
        name: "notification_events",
        data: {
          user_id: uid,
          project_id: projNum,
          task_id: taskNum,
          jenis,
          sumber: "aktivitas",
          pesan: cleanMsg,
          href: cleanHref,
          actor_id: actorNum,
          created_at: createdAt,
          expiresAt,
        },
      }));
      return await createManyFn(records);
    } catch (error) {
      console.warn("Gagal batch event notifikasi, fallback per-user:", error.message);
    }
  }
  const created = [];
  for (const uid of limitedTargets) {
    try {
      const doc = await createFn("notification_events", {
        user_id: uid,
        project_id: projNum,
        task_id: taskNum,
        jenis,
        sumber: "aktivitas",
        pesan: cleanMsg,
        href: cleanHref,
        actor_id: actorNum,
        created_at: createdAt,
        expiresAt,
      });
      if (doc) created.push(doc);
    } catch (error) {
      console.warn(`Gagal menyimpan event notifikasi untuk user ${uid}:`, error.message);
    }
  }
  return created;
}

const MISSING_INDEX_COOLDOWN_MS = 5 * 60 * 1000;
const notifIndexSkipUntil = new WeakMap();

async function loadUserNotificationData(userId, deps = store) {
  const getFn = deps && typeof deps.get === "function" ? deps.get : null;
  const listFn = deps && typeof deps.list === "function" ? deps.list : null;
  const colFn = deps && typeof deps.collection === "function" ? deps.collection : null;

  async function loadEvents() {
    if (colFn && (notifIndexSkipUntil.get(colFn) || 0) <= Date.now()) {
      try {
        const snap = await colFn("notification_events")
          .where("user_id", "==", userId)
          .orderBy("id", "desc")
          .limit(MAX_EVENTS_PER_USER_LIST)
          .get();
        return snap.docs.map((d) => d.data());
      } catch (err) {
        if (err && (err.code === 9 || err.code === "failed-precondition" || /index/i.test(String(err.message || "")))) {
          notifIndexSkipUntil.set(colFn, Date.now() + MISSING_INDEX_COOLDOWN_MS);
        }
        // Fallback jika index belum tersedia di lingkungan pengembangan/mock.
      }
    }
    return listFn ? listFn("notification_events", [["user_id", "==", userId]]).catch(() => []) : [];
  }

  const [stateDoc, rawEvents] = await Promise.all([
    getFn ? getFn("notification_states", userId).catch(() => null) : Promise.resolve(null),
    loadEvents(),
  ]);

  const readKeys = sanitizeReadKeys(stateDoc && stateDoc.read_keys);
  const nowMs = Date.now();
  const events = (Array.isArray(rawEvents) ? rawEvents : [])
    .filter((e) => e && e.id && e.pesan && !isExpiredDoc(e, nowMs))
    .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0))
    .slice(0, MAX_EVENTS_PER_USER_LIST)
    .map((e) => ({
      event_id: e.id,
      jenis: ALLOWED_EVENT_TYPES.has(e.jenis) ? e.jenis : "komentar",
      sumber: "aktivitas",
      project_id: e.project_id || null,
      task_id: e.task_id || null,
      href:
        typeof e.href === "string" && e.href.startsWith("/") && !e.href.startsWith("//")
          ? e.href
          : e.project_id
            ? `/proyek/${e.project_id}${e.task_id ? `&task=${e.task_id}` : ""}#tugas`
            : "/notifikasi",
      pesan: e.pesan,
      created_at: e.created_at || null,
    }));

  return { readKeys, events };
}

const BATAS_SEGERA = 3;
const BATAS_DIAM = 3;

function hariSelisih(a, b) {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}

// Kunci status dibaca; cermin notifKey di frontend/src/lib/topbar.js.
function kunciNotifikasi(n) {
  if (!n || typeof n !== "object") return "";
  if (n.event_id) return `ev:${n.event_id}`;
  if (n.sumber === "tugas_individu") {
    return `ind:${n.individual_task_id || ""}:${n.jenis || ""}`;
  }
  return `proj:${n.project_id || ""}:task:${n.task_id || ""}:${n.jenis || ""}`;
}

// Penyusun notifikasi tunggal untuk dashboard dan endpoint ringkasan topbar,
// agar hasil keduanya identik untuk semua peran (termasuk admin).
// tasks sudah diperkaya pic_nama/persen/aktivitas_terakhir; tugasIndividu
// sudah diperkaya enrichIndividualTask dan terurut tenggat terdekat.
function susunNotifikasi({ user, projects, tasks, tugasIndividu = [], notifData, hariIni, dateInTimezone }) {
  const namaProyek = new Map(projects.map((project) => [project.id, project.nama]));
  const archivedProjectIds = new Set(projects.filter(isProjectArchived).map((project) => project.id));
  const accessibleProjectIdSet = new Set(projects.map((project) => project.id));
  const ketuaDi = new Set(projects.filter((project) => project.peran_proyek === "ketua").map((project) => project.id));
  const notifikasi = [];

  for (const task of tasks) {
    if (task.persen >= 100 || archivedProjectIds.has(task.project_id)) continue;
    const milik = task.pic_id === user.id;
    if (user.role !== "dosen" && user.role !== "admin" && !milik && !ketuaDi.has(task.project_id)) continue;

    const projectName = namaProyek.get(task.project_id);
    const sebut = user.role === "dosen" || user.role === "admin"
      ? `Tugas "${task.judul}" milik ${task.pic_nama} di proyek "${projectName}"`
      : milik
      ? `Tugas "${task.judul}" di proyek "${projectName}"`
      : `Tugas "${task.judul}" milik ${task.pic_nama} di proyek "${projectName}"`;
    const sisa = task.deadline ? hariSelisih(task.deadline, hariIni) : null;
    const lastActivityDate =
      (dateInTimezone || store.dateInTimezone)(task.aktivitas_terakhir) ||
      String(task.aktivitas_terakhir).slice(0, 10);
    const diam = hariSelisih(hariIni, lastActivityDate);

    let jenis = null;
    let pesan = "";
    if (sisa !== null && sisa < 0) {
      jenis = "terlambat";
      pesan = `${sebut} sudah lewat deadline ${-sisa} hari.`;
    } else if (sisa !== null && sisa <= BATAS_SEGERA) {
      jenis = "segera";
      const frase = sisa === 0 ? "deadline hari ini" : sisa === 1 ? "deadline besok" : `deadline ${sisa} hari lagi`;
      pesan = `${sebut}: ${frase}.`;
    } else if (diam >= BATAS_DIAM) {
      jenis = "tanpa_pembaruan";
      pesan = `${sebut} belum ada pembaruan selama ${diam} hari.`;
    }
    if (jenis) {
      notifikasi.push({
        jenis,
        project_id: task.project_id,
        task_id: task.id,
        href: `/proyek/${task.project_id}?task=${task.id}#tugas`,
        pesan,
      });
    }
  }

  if (user.role === "mahasiswa") {
    for (const item of tugasIndividu) {
      if (item.status === "selesai") continue;
      const labelMk = item.mata_kuliah ? ` (${item.mata_kuliah})` : "";
      if (item.is_terlambat) {
        const lewat = item.sisa_hari < 0 ? `${-item.sisa_hari} hari` : "tenggat hari ini";
        notifikasi.push({
          jenis: "terlambat",
          sumber: "tugas_individu",
          individual_task_id: item.id,
          href: "/tugas-individu",
          pesan: `Tugas individu "${item.judul}"${labelMk} sudah lewat ${lewat}.`,
        });
      } else if (item.is_segera) {
        const frase =
          item.sisa_hari === 0
            ? item.deadline_waktu
              ? `deadline hari ini pukul ${item.deadline_waktu}`
              : "deadline hari ini"
            : item.sisa_hari === 1
              ? "deadline besok"
              : `deadline ${item.sisa_hari} hari lagi`;
        notifikasi.push({
          jenis: "segera",
          sumber: "tugas_individu",
          individual_task_id: item.id,
          href: "/tugas-individu",
          pesan: `Tugas individu "${item.judul}"${labelMk}: ${frase}.`,
        });
      }
    }
  }

  const urutan = {
    terlambat: 0,
    segera: 1,
    tanpa_pembaruan: 2,
    tinjauan_dosen: 3,
    tugas_baru: 4,
    komentar: 5,
    anggota_baru: 6,
    proyek_arsip: 7,
  };
  if (notifData && Array.isArray(notifData.events) && notifData.events.length) {
    for (const ev of notifData.events) {
      if (ev.project_id && !accessibleProjectIdSet.has(ev.project_id)) {
        continue;
      }
      if (ev.project_id && archivedProjectIds.has(ev.project_id) && ev.jenis !== "tinjauan_dosen") {
        continue;
      }
      notifikasi.push(ev);
    }
  }
  notifikasi.sort((a, b) => {
    const ua = urutan[a.jenis] !== undefined ? urutan[a.jenis] : 9;
    const ub = urutan[b.jenis] !== undefined ? urutan[b.jenis] : 9;
    if (ua !== ub) return ua - ub;
    return (Number(b.event_id) || 0) - (Number(a.event_id) || 0);
  });
  return notifikasi;
}

// Jalur ringan untuk lonceng topbar: hanya data yang dibutuhkan notifikasi.
// Berbeda dari dashboard: tanpa daftar anggota proyek, ringkasan proyek,
// dan daftar tugas saya; muatan respons hanya notifikasi + status dibaca.
async function muatNotifikasiRingkas(user, deps = {}) {
  const {
    get = store.get,
    getMany = store.getMany,
    list = store.list,
    listIn = store.listIn,
    collection,
    validId = store.validId,
    getMember = store.getMember,
    todayDate = store.todayDate,
    nowParts = () => getNowParts(),
    dateInTimezone,
  } = deps;
  const effectiveCollection =
    collection !== undefined ? collection : list === store.list ? store.collection : undefined;
  const aksesDeps = { get, getMany, list, listIn, collection: effectiveCollection, validId, getMember };
  const hariIni = todayDate();

  const rawIndividualPromise =
    user.role === "mahasiswa"
      ? list("individual_tasks", [["user_id", "==", user.id]])
      : Promise.resolve([]);
  const notifDataPromise = loadUserNotificationData(user.id, aksesDeps);

  const projects = await getAccessibleProjects(user, aksesDeps);
  const projectIds = projects.map((project) => project.id);
  const [projectTasks, rawIndividualTasks, notifData] = await Promise.all([
    projectIds.length ? listIn("tasks", "project_id", projectIds) : Promise.resolve([]),
    rawIndividualPromise,
    notifDataPromise,
  ]);

  const legacyTaskIds = projectTasks
    .filter((t) => typeof t.persen !== "number" || t.aktivitas_terakhir === undefined)
    .map((t) => t.id);
  const otherPicIds = projectTasks.map((t) => t.pic_id).filter((picId) => picId !== user.id);
  const [allLogs, userMap] = await Promise.all([
    legacyTaskIds.length ? listIn("progress_logs", "task_id", legacyTaskIds) : Promise.resolve([]),
    otherPicIds.length ? getMany("users", otherPicIds) : Promise.resolve(new Map()),
  ]);
  userMap.set(user.id, user);

  const latestLogByTask = new Map();
  for (const log of allLogs) {
    const prev = latestLogByTask.get(log.task_id);
    if (!prev || log.id > prev.id) latestLogByTask.set(log.task_id, log);
  }

  const tasks = projectTasks.map((task) => {
    const hasSummary = typeof task.persen === "number" && task.aktivitas_terakhir !== undefined;
    const latest = hasSummary ? null : latestLogByTask.get(task.id);
    const pic = userMap.get(task.pic_id);
    return {
      ...task,
      pic_nama: pic ? pic.nama : "?",
      persen: hasSummary ? task.persen : (latest ? latest.persen : 0),
      aktivitas_terakhir:
        (hasSummary ? task.aktivitas_terakhir : (latest ? latest.created_at : task.created_at)) || hariIni,
    };
  });

  const currentNow = nowParts();
  const tugasIndividu =
    user.role === "mahasiswa"
      ? rawIndividualTasks.map((item) => enrichIndividualTask(item, currentNow)).sort(compareByNearestDeadline)
      : [];

  const notifikasi = susunNotifikasi({
    user,
    projects,
    tasks,
    tugasIndividu,
    notifData,
    hariIni,
    dateInTimezone,
  });
  const notifikasiDibaca = notifData && Array.isArray(notifData.readKeys) ? notifData.readKeys : [];
  const dibaca = new Set(notifikasiDibaca);
  return {
    notifikasi,
    notifikasi_dibaca: notifikasiDibaca,
    jumlah_belum_dibaca: notifikasi.filter((n) => !dibaca.has(kunciNotifikasi(n))).length,
  };
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  collection,
  getMember = store.getMember,
  todayDate = store.todayDate,
  nowParts = () => getNowParts(),
  put = store.put,
  ref = store.ref,
  transaction = store.transaction,
  remove = store.remove,
  now = store.now,
  validId = store.validId,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const router = express.Router();
  router.use(requireLogin);

  const mutateLimiter = limiters.taskMutateUser || limiters.dashboardUser;
  const ringkasanLimiter = limiters.notifikasiUser || limiters.dashboardUser || ((req, res, next) => next());

  router.get("/ringkasan", ringkasanLimiter, async (req, res) => {
    const hasil = await muatNotifikasiRingkas(req.user, {
      get, getMany, list, listIn, collection, validId, getMember, todayDate, nowParts,
    });
    res.json(hasil);
  });

  router.get("/state", async (req, res) => {
    const stateDoc = await get("notification_states", req.user.id);
    res.json({ read_keys: sanitizeReadKeys(stateDoc && stateDoc.read_keys) });
  });

  router.put("/read", mutateLimiter, async (req, res) => {
    const body = req.body || {};
    if (!Array.isArray(body.keys)) {
      return res.status(400).json({ error: "Daftar kunci notifikasi wajib berupa array." });
    }
    if (body.keys.length > MAX_BATCH_KEYS) {
      return res.status(400).json({ error: `Maksimal ${MAX_BATCH_KEYS} notifikasi per permintaan.` });
    }
    if (body.read !== undefined && typeof body.read !== "boolean") {
      return res.status(400).json({ error: "Status baca harus berupa boolean." });
    }
    const read = body.read !== false;
    const incoming = sanitizeReadKeys(body.keys);

    const computeNextKeys = (existingDoc) => {
      const current = sanitizeReadKeys(existingDoc && existingDoc.read_keys);
      const set = new Set(current);
      if (read) {
        for (const key of incoming) set.add(key);
      } else {
        for (const key of incoming) set.delete(key);
      }
      let nextKeys = [...set];
      if (nextKeys.length > MAX_STORED_READ_KEYS) {
        nextKeys = nextKeys.slice(nextKeys.length - MAX_STORED_READ_KEYS);
      }
      return nextKeys;
    };

    let nextKeys;
    if (typeof transaction === "function" && typeof ref === "function") {
      nextKeys = await transaction(async (tx) => {
        const stateRef = ref("notification_states", String(req.user.id));
        const snap = await tx.get(stateRef);
        const computed = computeNextKeys(snap.exists ? snap.data() : null);
        tx.set(stateRef, {
          user_id: req.user.id,
          read_keys: computed,
          updated_at: now(),
        });
        return computed;
      });
    } else {
      const existingDoc = await get("notification_states", req.user.id);
      nextKeys = computeNextKeys(existingDoc);
      await put("notification_states", String(req.user.id), {
        user_id: req.user.id,
        read_keys: nextKeys,
        updated_at: now(),
      });
    }
    res.json({ ok: true, read_keys: nextKeys });
  });

  router.delete("/events/:eventId", mutateLimiter, async (req, res) => {
    const eventId = validId(req.params.eventId);
    if (!eventId) return res.status(404).json({ error: "Notifikasi tidak ditemukan." });
    const item = await get("notification_events", eventId);
    if (!item || item.user_id !== req.user.id) {
      return res.status(404).json({ error: "Notifikasi tidak ditemukan." });
    }
    await remove("notification_events", eventId);
    res.json({ ok: true });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.recordNotificationEvent = recordNotificationEvent;
router.extractMentionedUserIds = extractMentionedUserIds;
router.loadUserNotificationData = loadUserNotificationData;
router.sanitizeReadKeys = sanitizeReadKeys;
router.susunNotifikasi = susunNotifikasi;
router.muatNotifikasiRingkas = muatNotifikasiRingkas;
router.kunciNotifikasi = kunciNotifikasi;
router.hariSelisih = hariSelisih;
module.exports = router;
