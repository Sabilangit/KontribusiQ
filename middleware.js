const db = require("./db");

async function requireLogin(req, res, next) {
  const userId = req.session && req.session.userId;
  if (!userId) return res.status(401).json({ error: "Belum login." });
  const user = await db.get("SELECT id, nama, email, role FROM users WHERE id = ?", userId);
  if (!user) return res.status(401).json({ error: "Belum login." });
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
