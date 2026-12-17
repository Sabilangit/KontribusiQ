const crypto = require("crypto");
const net = require("net");
const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./store");

function normalizeClientIp(rawIp) {
  let ip = typeof rawIp === "string" ? rawIp.trim() : "";
  if (!ip) return "unknown";
  const zoneIdx = ip.indexOf("%");
  if (zoneIdx !== -1) ip = ip.slice(0, zoneIdx);
  if (ip.toLowerCase().startsWith("::ffff:")) {
    const candidate = ip.slice(7);
    if (net.isIPv4(candidate)) return candidate;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    const parts = lower.split("::");
    const left = parts[0] ? parts[0].split(":").filter(Boolean) : [];
    const rightRaw = parts.length > 1 && parts[1] ? parts[1].split(":").filter(Boolean) : [];
    const expandEmbedded = (arr) => {
      const out = [];
      for (const item of arr) {
        if (item.includes(".") && net.isIPv4(item)) {
          const octets = item.split(".").map((n) => Number(n));
          out.push(((octets[0] << 8) | octets[1]).toString(16));
          out.push(((octets[2] << 8) | octets[3]).toString(16));
        } else {
          out.push(item);
        }
      }
      return out;
    };
    const l = expandEmbedded(left);
    const r = expandEmbedded(rightRaw);
    const missing = Math.max(0, 8 - l.length - r.length);
    const full = [...l, ...Array(missing).fill("0"), ...r].slice(0, 8).map((g) => g.padStart(4, "0"));
    if (full.length === 8) {
      // Deteksi alamat IPv4-mapped IPv6 dalam bentuk hex/ekspansi (mis. ::ffff:c0a8:0101 atau 0:0:0:0:0:ffff:192.168.1.1)
      if (
        full[0] === "0000" &&
        full[1] === "0000" &&
        full[2] === "0000" &&
        full[3] === "0000" &&
        full[4] === "0000" &&
        full[5] === "ffff"
      ) {
        const hi = parseInt(full[6], 16);
        const lo = parseInt(full[7], 16);
        if (Number.isInteger(hi) && Number.isInteger(lo)) {
          return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        }
      }
      return `${full.slice(0, 4).join(":")}::/64`;
    }
  }
  return ip;
}

function assertPositiveWindow(key, windowMs) {
  if (typeof key !== "string" || !key.trim()) {
    throw new Error("Key rate limiter tidak valid.");
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error("windowMs rate limiter harus angka positif.");
  }
}

function createMemoryRateLimitStore() {
  const buckets = new Map();
  return {
    async increment(key, windowMs) {
      assertPositiveWindow(key, windowMs);
      const nowMs = Date.now();
      const windowIndex = Math.floor(nowMs / windowMs);
      const bucketKey = `${key}:${windowIndex}`;
      const resetAt = (windowIndex + 1) * windowMs;
      if (buckets.size > 5000) {
        for (const [k, entry] of buckets) {
          if (entry.resetAt <= nowMs) buckets.delete(k);
        }
        while (buckets.size > 5000) {
          const oldest = buckets.keys().next().value;
          if (oldest === undefined) break;
          buckets.delete(oldest);
        }
      }
      const existing = buckets.get(bucketKey);
      const count = existing && existing.resetAt > nowMs ? existing.count + 1 : 1;
      buckets.set(bucketKey, { count, resetAt });
      return { count, resetAt };
    },
  };
}

function createFirestoreRateLimitStore(database = db) {
  const collection = database.collection("_rate_limits");
  return {
    async increment(key, windowMs) {
      assertPositiveWindow(key, windowMs);
      const nowMs = Date.now();
      const windowIndex = Math.floor(nowMs / windowMs);
      const resetAt = (windowIndex + 1) * windowMs;
      const keyHash = crypto.createHash("sha256").update(key).digest("hex").slice(0, 32);
      const docRef = collection.doc(keyHash);
      const count = await database.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? snap.data() : null;
        const expiresMs =
          data && data.expiresAt && typeof data.expiresAt.toMillis === "function" ? data.expiresAt.toMillis() : null;
        const expired = expiresMs !== null && Number.isFinite(expiresMs) && expiresMs <= nowMs;
        const sameWindow = Boolean(data && (data.windowIndex === undefined || data.windowIndex === windowIndex));
        const rawCount = data && !expired && sameWindow ? Number(data.count) : 0;
        const current = Number.isInteger(rawCount) && rawCount > 0 ? rawCount : 0;
        const next = current + 1;
        tx.set(docRef, {
          count: next,
          windowIndex,
          expiresAt: Timestamp.fromMillis(resetAt),
        });
        return next;
      });
      return { count, resetAt };
    },
  };
}

let sharedMemoryStore = null;
let sharedFirestoreStore = null;
let warnedDevMemory = false;

function resolveDefaultStore() {
  const isProd = process.env.NODE_ENV === "production";
  if (process.env.RATE_LIMIT_STORE === "memory") {
    if (isProd) {
      throw new Error("RATE_LIMIT_STORE=memory tidak diizinkan pada lingkungan produksi.");
    }
    if (!warnedDevMemory) {
      warnedDevMemory = true;
      console.warn("Rate limiter berjalan dengan penyimpanan memori lokal (khusus development).");
    }
    if (!sharedMemoryStore) sharedMemoryStore = createMemoryRateLimitStore();
    return sharedMemoryStore;
  }
  if (!sharedFirestoreStore) sharedFirestoreStore = createFirestoreRateLimitStore();
  return sharedFirestoreStore;
}

function createRateLimiter({
  name,
  windowMs,
  max,
  keyGenerator = (req) => normalizeClientIp(req.ip),
  store,
  failClosed = true,
}) {
  if (typeof name !== "string" || !name.trim()) {
    throw new Error("Nama rate limiter wajib diisi.");
  }
  if (!Number.isFinite(windowMs) || windowMs <= 0) {
    throw new Error(`windowMs rate limiter "${name}" harus angka positif.`);
  }
  if (!Number.isInteger(max) || max <= 0) {
    throw new Error(`max rate limiter "${name}" harus bilangan bulat positif.`);
  }

  return async function rateLimitMiddleware(req, res, next) {
    try {
      const activeStore = store || resolveDefaultStore();
      const rawKey = String(keyGenerator(req) || "unknown").trim() || "unknown";
      const fullKey = `${name}:${rawKey}`;
      const result = await activeStore.increment(fullKey, windowMs);
      if (!result || !Number.isInteger(result.count) || result.count < 1 || !Number.isFinite(result.resetAt)) {
        throw new Error("Respons penyimpanan rate limiter tidak valid.");
      }
      if (result.count > max) {
        const retryAfter = Math.max(1, Math.ceil((result.resetAt - Date.now()) / 1000));
        res.setHeader("Retry-After", String(retryAfter));
        return res.status(429).json({ error: "Terlalu banyak permintaan. Coba lagi nanti." });
      }
      return next();
    } catch (error) {
      console.error(`Rate limiter "${name}" gagal memproses penyimpanan:`, error.message);
      if (failClosed || process.env.NODE_ENV === "production") {
        return res.status(503).json({
          error: "Layanan pembatasan akses sedang tidak tersedia. Coba lagi sebentar.",
        });
      }
      return next();
    }
  };
}

function safeBodyEmail(req) {
  const raw = req.body && req.body.email;
  return typeof raw === "string" ? raw.trim().toLowerCase() : "";
}

function userOrIpKey(req) {
  return req.user ? `u:${req.user.id}` : normalizeClientIp(req.ip);
}

// Limiter baca (GET terautentikasi) memakai penyimpanan memori per-instance:
// transaksi Firestore baca+tulis pada setiap GET adalah round-trip termahal
// sebelum handler, padahal batas baca tidak melindungi kredensial/biaya tulis.
// Limiter login, tulis, ekspor laporan, dan AI tetap di store bersama
// (Firestore di produksi) agar tidak melemah. Konsekuensi multi-instance:
// batas baca efektif = batas x jumlah instance dan reset saat restart;
// itu diterima khusus untuk GET. Bila store disuntik eksplisit (tes), semua
// limiter memakai store itu; readStore dapat menyuntik store baca terpisah.
let sharedReadMemoryStore = null;
function resolveReadStore(store, readStore) {
  if (readStore) return readStore;
  if (store) return store;
  if (!sharedReadMemoryStore) sharedReadMemoryStore = createMemoryRateLimitStore();
  return sharedReadMemoryStore;
}

function createAppLimiters({ store, readStore, failClosed = true } = {}) {
  const opts = { store, failClosed };
  const readOpts = { store: resolveReadStore(store, readStore), failClosed };
  return {
    loginIp: createRateLimiter({
      name: "login_ip",
      windowMs: 15 * 60 * 1000,
      max: 25,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    loginAccount: createRateLimiter({
      name: "login_acct",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => `${normalizeClientIp(req.ip)}:${safeBodyEmail(req) || "_"}`,
      ...opts,
    }),
    loginEmailGlobal: createRateLimiter({
      name: "login_email",
      windowMs: 15 * 60 * 1000,
      max: 50,
      keyGenerator: (req) => safeBodyEmail(req) || "_",
      ...opts,
    }),
    registerIp: createRateLimiter({
      name: "register_ip",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    googleAuthIp: createRateLimiter({
      name: "google_auth_ip",
      windowMs: 15 * 60 * 1000,
      max: 20,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    googleCallbackIp: createRateLimiter({
      name: "google_callback_ip",
      windowMs: 15 * 60 * 1000,
      max: 20,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    passwordUser: createRateLimiter({
      name: "password_user",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    passwordResetIp: createRateLimiter({
      name: "password_reset_ip",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    forgotPasswordEmail: createRateLimiter({
      name: "forgot_password_email",
      windowMs: 15 * 60 * 1000,
      max: 5,
      keyGenerator: (req) => {
        const email =
          req.body && typeof req.body.email === "string"
            ? req.body.email.trim().toLowerCase().slice(0, 254)
            : "";
        return email || normalizeClientIp(req.ip);
      },
      ...opts,
    }),
    emailReminderUser: createRateLimiter({
      name: "email_reminder_user",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    aiPlanIp: createRateLimiter({
      name: "ai_plan_ip",
      windowMs: 60 * 60 * 1000,
      max: 24,
      keyGenerator: (req) => normalizeClientIp(req.ip),
      ...opts,
    }),
    projectCreateUser: createRateLimiter({
      name: "project_create",
      windowMs: 15 * 60 * 1000,
      max: 15,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    memberAddUser: createRateLimiter({
      name: "member_add",
      windowMs: 15 * 60 * 1000,
      max: 20,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    taskMutateUser: createRateLimiter({
      name: "task_mutate",
      windowMs: 10 * 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    progressUser: createRateLimiter({
      name: "progress_user",
      windowMs: 10 * 60 * 1000,
      max: 30,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    screenshotUser: createRateLimiter({
      name: "screenshot_get",
      windowMs: 5 * 60 * 1000,
      max: 120,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    avatarUser: createRateLimiter({
      name: "avatar_get",
      windowMs: 5 * 60 * 1000,
      max: 300,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    ratingUser: createRateLimiter({
      name: "rating_user",
      windowMs: 10 * 60 * 1000,
      max: 30,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    searchUser: createRateLimiter({
      name: "search_user",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    dashboardUser: createRateLimiter({
      name: "dashboard_user",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    notifikasiUser: createRateLimiter({
      name: "notifikasi_user",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    projectListUser: createRateLimiter({
      name: "project_list",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    reportViewUser: createRateLimiter({
      name: "report_view",
      windowMs: 5 * 60 * 1000,
      max: 60,
      keyGenerator: userOrIpKey,
      ...readOpts,
    }),
    reportExportUser: createRateLimiter({
      name: "report_export",
      windowMs: 5 * 60 * 1000,
      max: 15,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    aiPlanUser: createRateLimiter({
      name: "ai_plan_user",
      windowMs: 60 * 60 * 1000,
      max: 12,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
    feedbackUser: createRateLimiter({
      name: "feedback_user",
      windowMs: 60 * 60 * 1000,
      max: 5,
      keyGenerator: userOrIpKey,
      ...opts,
    }),
  };
}

module.exports = {
  normalizeClientIp,
  createMemoryRateLimitStore,
  createFirestoreRateLimitStore,
  createRateLimiter,
  createAppLimiters,
};
