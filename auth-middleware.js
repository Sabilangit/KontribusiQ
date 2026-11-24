const { get } = require("./store");

async function requireLogin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Belum login." });
  const record = await get("users", req.session.userId);
  const user = record && { id: record.id, nama: record.nama, email: record.email, role: record.role };
  if (!user) return res.status(401).json({ error: "Belum login." });
  if (record.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: "Kamu tidak punya akses untuk ini." });
    }
    next();
  };
}

module.exports = { requireLogin, requireRole };