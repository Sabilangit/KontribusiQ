const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./db");

const router = express.Router();

function masuk(req, res, user, status) {
  req.session.regenerate((err) => {
    if (err) return res.status(500).json({ error: "Gagal membuat sesi." });
    req.session.userId = user.id;
    res.status(status).json({
      user: { id: user.id, nama: user.nama, email: user.email, role: user.role },
    });
  });
}

router.post("/register", (req, res) => {
  const nama = String(req.body.nama || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  if (!nama || !email || !password) {
    return res.status(400).json({ error: "Nama, email, dan password wajib diisi." });
  }
  if (!/^\S+@\S+\.\S+$/.test(email)) {
    return res.status(400).json({ error: "Format email tidak valid." });
  }
  if (password.length < 8) {
    return res.status(400).json({ error: "Password minimal 8 karakter." });
  }

  const ada = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
  if (ada) return res.status(409).json({ error: "Email sudah terdaftar." });

  const hash = bcrypt.hashSync(password, 10);
  const info = db
    .prepare("INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'mahasiswa')")
    .run(nama, email, hash);

  masuk(req, res, { id: Number(info.lastInsertRowid), nama, email, role: "mahasiswa" }, 201);
});

router.post("/login", (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
  if (!user || !bcrypt.compareSync(password, user.password_hash)) {
    return res.status(401).json({ error: "Email atau password salah." });
  }
  masuk(req, res, user, 200);
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.clearCookie("connect.sid");
    res.json({ ok: true });
  });
});

router.get("/me", (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: "Belum login." });
  const user = db
    .prepare("SELECT id, nama, email, role FROM users WHERE id = ?")
    .get(req.session.userId);
  if (!user) return res.status(401).json({ error: "Belum login." });
  res.json({ user });
});

module.exports = router;