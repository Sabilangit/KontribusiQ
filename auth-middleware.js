const { get } = require("./store");
const { getSessionCookieOptions } = require("./security");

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

module.exports = { requireLogin, requireRole, createRequireLogin, clearSession };