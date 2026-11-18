const express = require("express");
const bcrypt = require("bcryptjs");
const { list, createUnique } = require("./store");
const { requireLogin, requireRole } = require("./auth-middleware");

const router = express.Router();
router.use(requireLogin, requireRole("admin"));

router.get("/users", async (req, res) => {
  const records = await list("users");
  const users = records
    .map(({ id, nama, email, role, created_at }) => ({ id, nama, email, role, created_at }))
    .sort((a, b) => a.id - b.id);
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
  const user = await createUnique("users", {
    nama,
    email,
    password_hash: bcrypt.hashSync(password, 10),
    role: "dosen",
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  }, "email");
  if (!user) return res.status(409).json({ error: "Email sudah terdaftar." });

  res.status(201).json({
    user: { id: user.id, nama, email, role: "dosen" },
  });
});

module.exports = router;