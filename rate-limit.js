const crypto = require("crypto");
const { Timestamp } = require("firebase-admin/firestore");
const { db } = require("./store");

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
      const docRef = collection.doc(`${keyHash}_${windowIndex}`);
      const count = await database.runTransaction(async (tx) => {
        const snap = await tx.get(docRef);
        const data = snap.exists ? snap.data() : null;
        const expiresMs =
          data && data.expiresAt && typeof data.expiresAt.toMillis === "function" ? data.expiresAt.toMillis() : null;
        const expired = expiresMs !== null && Number.isFinite(expiresMs) && expiresMs <= nowMs;
        const rawCount = data && !expired ? Number(data.count) : 0;
        const current = Number.isInteger(rawCount) && rawCount > 0 ? rawCount : 0;
        const next = current + 1;
        tx.set(docRef, {
          count: next,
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
  keyGenerator = (req) => req.ip || "unknown",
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

function createAppLimiters({ store, failClosed = true } = {}) {
  const opts = { store, failClosed };
  return {
    loginIp: createRateLimiter({
      name: "login_ip",
      windowMs: 15 * 60 * 1000,
      max: 25,
      keyGenerator: (req) => req.ip || "unknown",
      ...opts,
    }),
    loginAccount: createRateLimiter({
      name: "login_acct",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => {
        const email = String((req.body && req.body.email) || "").trim().toLowerCase();
        return `${req.ip || "unknown"}:${email || "_"}`;
      },
      ...opts,
    }),
    registerIp: createRateLimiter({
      name: "register_ip",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => req.ip || "unknown",
      ...opts,
    }),
    passwordUser: createRateLimiter({
      name: "password_user",
      windowMs: 15 * 60 * 1000,
      max: 10,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
    progressUser: createRateLimiter({
      name: "progress_user",
      windowMs: 10 * 60 * 1000,
      max: 30,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
    ratingUser: createRateLimiter({
      name: "rating_user",
      windowMs: 10 * 60 * 1000,
      max: 30,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
    searchUser: createRateLimiter({
      name: "search_user",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
    dashboardUser: createRateLimiter({
      name: "dashboard_user",
      windowMs: 60 * 1000,
      max: 60,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
    reportExportUser: createRateLimiter({
      name: "report_export",
      windowMs: 5 * 60 * 1000,
      max: 15,
      keyGenerator: (req) => (req.user ? `u:${req.user.id}` : req.ip || "unknown"),
      ...opts,
    }),
  };
}

module.exports = {
  createMemoryRateLimitStore,
  createFirestoreRateLimitStore,
  createRateLimiter,
  createAppLimiters,
};
