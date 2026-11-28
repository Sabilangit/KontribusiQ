const { get } = require("./store");
const { getSessionCookieOptions, normalizeStaticPath } = require("./security");

const ADMIN_HTML_PATHS = new Set(["/admin.html", "/mata-kuliah.html", "/hak-akses.html"]);

async function clearSession(req, res) {
  if (req.session && typeof req.session.destroy === "function") {
    await new Promise((resolve) => req.session.destroy(() => resolve()));
  }
  res.clearCookie("connect.sid", getSessionCookieOptions());
}

function createRequireLogin(deps = {}) {
  const getUser = deps.get || get;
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
    req.user = { id: record.id, nama: record.nama, email: record.email, role: record.role };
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

function createAdminPageGuard(deps = {}) {
  const getUser = deps.get || get;
  const clear = deps.clearSession || clearSession;
  return async function adminPageGuard(req, res, next) {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const canonical = normalizeStaticPath(req.path);
    if (!canonical || !ADMIN_HTML_PATHS.has(canonical)) return next();

    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");

    if (!req.session || !req.session.userId) {
      return res.redirect(302, "/masuk.html?lanjut=1");
    }
    const record = await getUser("users", req.session.userId);
    const expectedVer = record ? record.session_version || 1 : 1;
    const tokenVer = req.session.sessionVersion || 1;
    if (!record || tokenVer !== expectedVer) {
      await clear(req, res);
      return res.redirect(302, "/masuk.html?lanjut=1");
    }
    if (record.status === "nonaktif") {
      await clear(req, res);
      return res.redirect(302, "/masuk.html?nonaktif=1");
    }
    if (record.role !== "admin") {
      return res.redirect(302, "/dashboard.html");
    }
    return next();
  };
}

module.exports = { requireLogin, requireRole, createRequireLogin, clearSession, createAdminPageGuard };