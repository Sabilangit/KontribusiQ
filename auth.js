const express = require("express");
const bcrypt = require("bcryptjs");
const db = require("./db");

const router = express.Router();

function masuk(req, res, user, status) {
  req.session = { userId: user.id };
  res.status(status).json({
    user: { id: user.id, nama: user.nama, email: user.email, role: user.role },
  });
}

router.post("/register", async (req, res) => {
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

  const ada = await db.get("SELECT id FROM users WHERE email = ?", email);
  if (ada) return res.status(409).json({ error: "Email sudah terdaftar." });

  const hash = await bcrypt.hash(password, 10);
  const baru = await db.get(
    "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'mahasiswa') ON CONFLICT (email) DO NOTHING RETURNING id",
    nama,
    email,
    hash
  );
  if (!baru) return res.status(409).json({ error: "Email sudah terdaftar." });

  masuk(req, res, { id: baru.id, nama, email, role: "mahasiswa" }, 201);
});

router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = await db.get("SELECT * FROM users WHERE email = ?", email);
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: "Email atau password salah." });
  }
  masuk(req, res, user, 200);
});

router.post("/logout", (req, res) => {
  req.session = null;
  res.json({ ok: true });
});

router.get("/me", async (req, res) => {
  const userId = req.session && req.session.userId;
  if (!userId) return res.status(401).json({ error: "Belum login." });
  const user = await db.get("SELECT id, nama, email, role FROM users WHERE id = ?", userId);
  if (!user) return res.status(401).json({ error: "Belum login." });
  res.json({ user });
});

module.exports = router;