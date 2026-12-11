const express = require("express");
const { Timestamp } = require("firebase-admin/firestore");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { createAppLimiters } = require("../lib/rate-limit");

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
        ? `/proyek.html?id=${projNum}${taskNum ? `&task=${taskNum}` : ""}#tugas`
        : "/notifikasi.html";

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
            ? `/proyek.html?id=${e.project_id}${e.task_id ? `&task=${e.task_id}` : ""}#tugas`
            : "/notifikasi.html",
      pesan: e.pesan,
      created_at: e.created_at || null,
    }));

  return { readKeys, events };
}

function createRouter({
  get = store.get,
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
module.exports = router;
