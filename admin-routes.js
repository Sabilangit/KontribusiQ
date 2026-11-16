const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./db");
const { requireLogin, requireRole } = require("./middleware");

const router = express.Router();
router.use(requireLogin, requireRole("admin"));

router.get("/users", (req, res) => {
  const users = db
    .prepare("SELECT id, nama, email, role, created_at FROM users ORDER BY id")
    .all();
  res.json({ users });
});

router.post("/users", (req, res) => {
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
  if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
    return res.status(409).json({ error: "Email sudah terdaftar." });
  }

  const info = db
    .prepare("INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'dosen')")
    .run(nama, email, bcrypt.hashSync(password, 10));

  res.status(201).json({
    user: { id: Number(info.lastInsertRowid), nama, email, role: "dosen" },
  });
});

module.exports = router;