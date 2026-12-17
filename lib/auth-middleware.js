const { get } = require("./store");
const { getSessionCookieOptions, normalizeStaticPath } = require("./security");

// Bentuk bersih dan bentuk lama .html sama-sama dijaga (pertahanan berlapis; .html
// dialihkan 301 di server.js, dan alamat bersih auth ditulis ulang ke .html sebelum guard).
const ADMIN_HTML_PATHS = new Set(["/admin", "/mata-kuliah", "/hak-akses", "/admin.html", "/mata-kuliah.html", "/hak-akses.html"]);
const AUTH_HTML_PATHS = new Set(["/masuk", "/daftar", "/masuk.html", "/daftar.html"]);

function isAdminHtmlPath(reqPath) {
  const canonical = normalizeStaticPath(reqPath);
  return Boolean(canonical && ADMIN_HTML_PATHS.has(canonical));
}

function isAuthHtmlPath(reqPath) {
  const canonical = normalizeStaticPath(reqPath);
  return Boolean(canonical && AUTH_HTML_PATHS.has(canonical));
}

// Cache user sangat pendek (5 detik) per-instance: memangkas satu pembacaan
// Firestore pada setiap request terautentikasi. Invalidasi eksplisit dipanggil
// pada logout/logout-all/perubahan profil/peran/status di instance ini, jadi
// perubahan dari instance ini berlaku seketika; perubahan dari instance lain
// (peran, status nonaktif, session_version, penghapusan akun) berlaku paling
// lambat setelah TTL. Itu jeda revokasi maksimum yang diterima demi performa.
const USER_CACHE_TTL_MS = 5000;
const USER_CACHE_MAX = 500;

function createUserCache(getFn, { ttlMs = USER_CACHE_TTL_MS, now = Date.now } = {}) {
  const entries = new Map();
  // Generasi per user + epoch global menutup race invalidasi vs pembacaan
  // berjalan: pembacaan yang dimulai sebelum invalidasi tidak boleh menulis
  // record basi ke cache sesudahnya (hasilnya tetap dikembalikan ke pemanggil
  // itu, tetapi pembacaan berikutnya wajib membaca ulang).
  const generations = new Map();
  let epoch = 0;
  return {
    async get(userId) {
      const key = String(userId);
      const hit = entries.get(key);
      if (hit && now() < hit.until) return { ...hit.record };
      const epochAwal = epoch;
      const generasiAwal = generations.get(key) || 0;
      const record = await getFn("users", userId);
      const masihBerlaku = epoch === epochAwal && (generations.get(key) || 0) === generasiAwal;
      if (!record) {
        if (masihBerlaku) entries.delete(key);
        return null;
      }
      if (masihBerlaku) {
        if (entries.size >= USER_CACHE_MAX && !entries.has(key)) {
          entries.delete(entries.keys().next().value);
        }
        entries.set(key, { record: { ...record }, until: now() + ttlMs });
      }
      return { ...record };
    },
    invalidate(userId) {
      if (userId === undefined || userId === null) {
        epoch += 1;
        entries.clear();
      } else {
        const key = String(userId);
        if (generations.size > 10000) {
          // Jaga peta generasi tidak tumbuh tanpa batas; epoch membatalkan
          // penulisan pembacaan berjalan yang generasinya ikut terhapus.
          epoch += 1;
          generations.clear();
        }
        generations.set(key, (generations.get(key) || 0) + 1);
        entries.delete(key);
      }
    },
  };
}

const userCache = createUserCache(get);

function invalidateUserCache(userId) {
  userCache.invalidate(userId);
}

async function getCachedUser(userId) {
  return userCache.get(userId);
}

async function clearSession(req, res) {
  if (req.session && typeof req.session.destroy === "function") {
    await new Promise((resolve) => req.session.destroy(() => resolve()));
  }
  res.clearCookie("connect.sid", getSessionCookieOptions());
}

function createRequireLogin(deps = {}) {
  const useCache = !deps.get || deps.get === get;
  const getUser = useCache ? (_, id) => getCachedUser(id) : deps.get;
  return async function requireLogin(req, res, next) {
    if (!req.session || !req.session.userId) return res.status(401).json({ error: "Belum login." });
    const record = await getUser("users", req.session.userId);
    if (!record) {
      await clearSession(req, res);
      return res.status(401).json({ error: "Belum login." });
    }
    const expectedVer = record.session_version || 1;
    const tokenVer = req.session.sessionVersion || 1;
    if (tokenVer !== expectedVer) {
      await clearSession(req, res);
      return res.status(401).json({ error: "Sesi telah berakhir. Silakan masuk kembali." });
    }
    if (record.status === "nonaktif") {
      await clearSession(req, res);
      return res.status(403).json({ error: "Akun ini tidak aktif." });
    }
    req.user = {
      id: record.id,
      nama: record.nama,
      email: record.email,
      role: record.role,
      email_verified: Boolean(record.email_verified),
    };
    next();
  };
}

const requireLogin = createRequireLogin();

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Kamu tidak punya akses untuk ini." });
    }
    next();
  };
}

function createAuthPageGuard(deps = {}) {
  const useCache = !deps.get || deps.get === get;
  const getUser = useCache ? (_, id) => getCachedUser(id) : deps.get;
  const clear = deps.clearSession || clearSession;
  return async function authPageGuard(req, res, next) {
    if ((req.method !== "GET" && req.method !== "HEAD") || !isAuthHtmlPath(req.path)) return next();
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");
    if (!req.session || !req.session.userId) return next();
    try {
      // Validasi sesi ke DB sama seperti admin guard: sesi yang dicabut atau
      // akun nonaktif tidak boleh memantul /masuk -> /dashboard -> /masuk.
      const record = await getUser("users", req.session.userId);
      const expectedVer = record ? record.session_version || 1 : 1;
      const tokenVer = req.session.sessionVersion || 1;
      if (!record || tokenVer !== expectedVer || record.status === "nonaktif") {
        await clear(req, res);
        return next();
      }
    } catch (error) {
      return next(error);
    }
    return res.redirect(302, "/dashboard");
  };
}

function createAdminPageGuard(deps = {}) {
  const useCache = !deps.get || deps.get === get;
  const getUser = useCache ? (_, id) => getCachedUser(id) : deps.get;
  const clear = deps.clearSession || clearSession;
  return async function adminPageGuard(req, res, next) {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    if (!isAdminHtmlPath(req.path)) return next();

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");

    if (!req.session || !req.session.userId) {
      return res.redirect(302, "/masuk?lanjut=1");
    }
    const record = await getUser("users", req.session.userId);
    const expectedVer = record ? record.session_version || 1 : 1;
    const tokenVer = req.session.sessionVersion || 1;
    if (!record || tokenVer !== expectedVer) {
      await clear(req, res);
      return res.redirect(302, "/masuk?lanjut=1");
    }
    if (record.status === "nonaktif") {
      await clear(req, res);
      return res.redirect(302, "/masuk?nonaktif=1");
    }
    if (record.role !== "admin") {
      return res.redirect(302, "/dashboard");
    }
    return next();
  };
}

module.exports = {
  requireLogin,
  requireRole,
  createRequireLogin,
  clearSession,
  createAuthPageGuard,
  createAdminPageGuard,
  isAdminHtmlPath,
  isAuthHtmlPath,
  invalidateUserCache,
  getCachedUser,
  createUserCache,
  USER_CACHE_TTL_MS,
};