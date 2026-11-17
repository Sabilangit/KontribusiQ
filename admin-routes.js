const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./db");
const { requireLogin, requireRole } = require("./middleware");

const router = express.Router();
router.use(requireLogin, requireRole("admin"));

router.get("/users", async (req, res) => {
  const users = await db.all("SELECT id, nama, email, role, created_at FROM users ORDER BY id");
  res.json({ users });
});

router.post("/users", async (req, res) => {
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
  if (await db.get("SELECT id FROM users WHERE email = ?", email)) {
    return res.status(409).json({ error: "Email sudah terdaftar." });
  }

  const baru = await db.get(
    "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'dosen') ON CONFLICT (email) DO NOTHING RETURNING id",
    nama,
    email,
    await bcrypt.hash(password, 10)
  );
  if (!baru) return res.status(409).json({ error: "Email sudah terdaftar." });

  res.status(201).json({
    user: { id: baru.id, nama, email, role: "dosen" },
  });
});

module.exports = router;