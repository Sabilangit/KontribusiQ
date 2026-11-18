const express = require("express");
const bcrypt = require("bcryptjs");
const { find, get, createUnique } = require("./store");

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

  const hash = bcrypt.hashSync(password, 10);
  const user = await createUnique("users", {
    nama,
    email,
    password_hash: hash,
    role: "mahasiswa",
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  }, "email");
  if (!user) return res.status(409).json({ error: "Email sudah terdaftar." });

  masuk(req, res, user, 201);
});

router.post("/login", async (req, res) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");

  const user = await find("users", [["email", "==", email]]);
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

router.get("/me", async (req, res) => {
  if (!req.session.userId) return res.status(401).json({ error: "Belum login." });
  const user = await get("users", req.session.userId);
  if (!user) return res.status(401).json({ error: "Belum login." });
  res.json({ user: { id: user.id, nama: user.nama, email: user.email, role: user.role } });
});

module.exports = router;