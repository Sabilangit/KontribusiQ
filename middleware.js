const db = require("./db");

function requireLogin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Belum login." });
  const user = db
    .prepare("SELECT id, nama, email, role FROM users WHERE id = ?")
    .get(req.session.userId);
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