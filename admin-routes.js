const express = require("express");
const bcrypt = require("bcryptjs");
const { get, list, find, createUnique, update, remove, put } = require("./store");
const { requireLogin, requireRole } = require("./auth-middleware");

const router = express.Router();
router.use(requireLogin, requireRole("admin"));

router.get("/users", async (req, res) => {
  const records = await list("users");
  const users = records
    .map(({ id, nama, email, role, status, created_at }) => ({
      id, nama, email, role, status: status || "aktif", created_at,
    }))
    .sort((a, b) => a.id - b.id);
  res.json({ users });
});

router.patch("/users/:id/status", async (req, res) => {
  const id = Number(req.params.id);
  const status = String(req.body.status || "");
  if (!["aktif", "nonaktif"].includes(status)) {
    return res.status(400).json({ error: "Status harus aktif atau nonaktif." });
  }
  if (id === req.user.id) {
    return res.status(400).json({ error: "Admin tidak bisa menonaktifkan akun sendiri." });
  }
  const user = await get("users", id);
  if (!user) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  const updated = await update("users", id, { status });
  res.json({ user: { id: updated.id, nama: updated.nama, email: updated.email, role: updated.role, status } });
});

router.patch("/users/:id/role", async (req, res) => {
  const id = Number(req.params.id);
  const role = String(req.body.role || "");
  if (!["mahasiswa", "dosen", "admin"].includes(role)) {
    return res.status(400).json({ error: "Role tidak didukung." });
  }
  if (id === req.user.id) {
    return res.status(400).json({ error: "Admin tidak bisa mengubah role akun sendiri." });
  }
  const user = await get("users", id);
  if (!user) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
  const updated = await update("users", id, { role });
  res.json({ user: { id: updated.id, nama: updated.nama, email: updated.email, role } });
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
      status: "aktif",
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  }, "email");
  if (!user) return res.status(409).json({ error: "Email sudah terdaftar." });

  res.status(201).json({
    user: { id: user.id, nama, email, role: "dosen" },
  });
});

router.get("/courses", async (req, res) => {
  const courses = await Promise.all(
    (await list("courses")).map(async (course) => ({
      ...course,
      dosen_nama: course.dosen_id ? (await get("users", course.dosen_id))?.nama || null : null,
    }))
  );
  courses.sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
  res.json({ courses });
});

router.post("/courses", async (req, res) => {
  const kode = String(req.body.kode || "").trim().toUpperCase();
  const nama = String(req.body.nama || "").trim();
  const dosen_id = req.body.dosen_id ? Number(req.body.dosen_id) : null;
  const semester = req.body.semester ? String(req.body.semester).trim() : null;
  const tahun = req.body.tahun ? String(req.body.tahun).trim() : null;
  const aktif = req.body.aktif !== false;
  if (!kode || !nama) return res.status(400).json({ error: "Kode dan nama mata kuliah wajib diisi." });
  if (dosen_id) {
    const dosen = await get("users", dosen_id);
    if (!dosen || dosen.role !== "dosen") return res.status(400).json({ error: "Dosen pengampu tidak valid." });
  }
  const course = await createUnique("courses", {
    kode,
    nama,
    dosen_id,
    semester,
    tahun,
    aktif,
    created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
  }, "kode");
  if (!course) return res.status(409).json({ error: "Kode mata kuliah sudah digunakan." });
  res.status(201).json({ course });
});

router.patch("/courses/:id", async (req, res) => {
  const id = Number(req.params.id);
  const course = await get("courses", id);
  if (!course) return res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
  const values = {};
  if (req.body.kode !== undefined) values.kode = String(req.body.kode).trim().toUpperCase();
  if (req.body.nama !== undefined) values.nama = String(req.body.nama).trim();
  if (req.body.dosen_id !== undefined) {
    values.dosen_id = req.body.dosen_id ? Number(req.body.dosen_id) : null;
    if (values.dosen_id) {
      const dosen = await get("users", values.dosen_id);
      if (!dosen || dosen.role !== "dosen") return res.status(400).json({ error: "Dosen pengampu tidak valid." });
    }
  }
  if (req.body.semester !== undefined) values.semester = req.body.semester ? String(req.body.semester).trim() : null;
  if (req.body.tahun !== undefined) values.tahun = req.body.tahun ? String(req.body.tahun).trim() : null;
  if (req.body.aktif !== undefined) values.aktif = Boolean(req.body.aktif);
  if (!values.kode && !values.nama) {
    if (Object.keys(values).length === 0) return res.status(400).json({ error: "Tidak ada perubahan." });
  }
  if (values.kode === "" || values.nama === "") return res.status(400).json({ error: "Kode dan nama tidak boleh kosong." });
  if (values.kode) {
    const duplicate = await find("courses", [["kode", "==", values.kode]]);
    if (duplicate && duplicate.id !== id) return res.status(409).json({ error: "Kode mata kuliah sudah digunakan." });
  }
  const updated = await update("courses", id, values);
  if (values.kode && values.kode !== course.kode) {
    await remove("_unique_courses", Buffer.from(String(course.kode)).toString("base64url"));
    await put("_unique_courses", Buffer.from(String(values.kode)).toString("base64url"), { id });
  }
  res.json({ course: updated });
});

router.delete("/courses/:id", async (req, res) => {
  const id = Number(req.params.id);
  const course = await get("courses", id);
  if (!course) return res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
  await remove("courses", id);
  await remove("_unique_courses", Buffer.from(String(course.kode)).toString("base64url"));
  res.json({ ok: true });
});

module.exports = router;