const express = require("express");
const bcrypt = require("bcryptjs");
const store = require("./store");
const { createRequireLogin, clearSession, getCachedUser, invalidateUserCache } = require("./auth-middleware");
const { getSessionCookieOptions, readString } = require("./security");
const { createAppLimiters } = require("./rate-limit");

// Hash dummy bcrypt valid (cost 10) untuk menyamakan waktu komputasi saat email tidak ditemukan.
const DUMMY_PASSWORD_HASH = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

function createRouter({
  find = store.find,
  get = store.get,
  list = store.list,
  createUnique = store.createUnique,
  update = store.update,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const useUserCache = get === store.get;
  const router = express.Router();

  function masuk(req, res, user, status) {
    invalidateUserCache(user.id);
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Gagal membuat sesi." });
      req.session.userId = user.id;
      req.session.sessionVersion = user.session_version || 1;
      res.status(status).json({
        user: { id: user.id, nama: user.nama, email: user.email, role: user.role },
      });
    });
  }

  router.post("/register", limiters.registerIp, async (req, res) => {
    const body = req.body || {};
    const namaRes = readString(body.nama);
    const emailRes = readString(body.email);
    const passRes = readString(body.password);
    if (!namaRes.ok || !emailRes.ok || !passRes.ok) {
      return res.status(400).json({ error: "Format nama, email, dan password tidak valid." });
    }
    const nama = namaRes.value.trim();
    const email = emailRes.value.trim().toLowerCase();
    const password = passRes.value;

    if (!nama || !email || !password) {
      return res.status(400).json({ error: "Nama, email, dan password wajib diisi." });
    }
    if (nama.length > 100) {
      return res.status(400).json({ error: "Nama maksimal 100 karakter." });
    }
    if (email.length > 254 || !/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password minimal 8 karakter." });
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "Password maksimal 72 byte." });
    }

    const hash = await bcrypt.hash(password, 10);
    const user = await createUnique(
      "users",
      {
        nama,
        email,
        password_hash: hash,
        role: "mahasiswa",
        status: "aktif",
        session_version: 1,
        created_at: now(),
      },
      "email"
    );
    if (!user) return res.status(409).json({ error: "Email sudah terdaftar." });

    masuk(req, res, user, 201);
  });

  router.post("/login", limiters.loginIp, limiters.loginAccount, limiters.loginEmailGlobal, async (req, res) => {
    const body = req.body || {};
    const emailRes = readString(body.email);
    const passRes = readString(body.password);
    if (!emailRes.ok || !passRes.ok) {
      return res.status(401).json({ error: "Email atau password salah." });
    }
    const email = emailRes.value.trim().toLowerCase();
    const password = passRes.value;

    if (!email || !password || email.length > 254 || Buffer.byteLength(password, "utf8") > 72) {
      return res.status(401).json({ error: "Email atau password salah." });
    }

    const user = await find("users", [["email", "==", email]]);
    const passwordMatch = await bcrypt.compare(password, user ? user.password_hash : DUMMY_PASSWORD_HASH);
    if (!user || !passwordMatch) {
      return res.status(401).json({ error: "Email atau password salah." });
    }
    if (user.status === "nonaktif") {
      return res.status(403).json({ error: "Akun ini tidak aktif." });
    }
    masuk(req, res, user, 200);
  });

  router.post("/logout", (req, res) => {
    const cookieOpts = getSessionCookieOptions();
    if (!req.session) {
      res.clearCookie("connect.sid", cookieOpts);
      return res.json({ ok: true });
    }
    req.session.destroy((err) => {
      if (err) {
        console.error("Gagal menghapus sesi:", err);
        return res.status(500).json({ error: "Gagal mengakhiri sesi." });
      }
      res.clearCookie("connect.sid", cookieOpts);
      res.json({ ok: true });
    });
  });

  router.get("/me", async (req, res) => {
    if (!req.session || !req.session.userId) return res.status(401).json({ error: "Belum login." });
    const user = useUserCache ? await getCachedUser(req.session.userId) : await get("users", req.session.userId);
    if (!user) {
      await clearSession(req, res);
      return res.status(401).json({ error: "Belum login." });
    }
    const expectedVer = user.session_version || 1;
    const tokenVer = req.session.sessionVersion || 1;
    if (tokenVer !== expectedVer) {
      await clearSession(req, res);
      return res.status(401).json({ error: "Sesi telah berakhir. Silakan masuk kembali." });
    }
    if (user.status === "nonaktif") {
      await clearSession(req, res);
      return res.status(403).json({ error: "Akun ini tidak aktif." });
    }
    let peranNavigasi = user.role;
    if (user.role === "mahasiswa" && typeof list === "function") {
      try {
        const memberships = await list("project_members", [["user_id", "==", user.id]]);
        if (Array.isArray(memberships) && memberships.some((m) => m && m.peran === "ketua")) {
          peranNavigasi = "ketua";
        }
      } catch {
        // Biarkan fallback ke role bawaan bila pengecekan ringan gagal.
      }
    }
    res.json({
      user: {
        id: user.id,
        nama: user.nama,
        email: user.email,
        role: user.role,
        peran_navigasi: peranNavigasi,
      },
    });
  });

  router.patch("/profile", requireLogin, async (req, res) => {
    const body = req.body || {};
    const namaRes = readString(body.nama);
    if (!namaRes.ok) return res.status(400).json({ error: "Format nama tidak valid." });
    const nama = namaRes.value.trim();
    if (!nama) return res.status(400).json({ error: "Nama wajib diisi." });
    if (nama.length > 100) return res.status(400).json({ error: "Nama maksimal 100 karakter." });

    await update("users", req.user.id, { nama });
    invalidateUserCache(req.user.id);
    res.json({ user: { id: req.user.id, nama, email: req.user.email, role: req.user.role } });
  });

  router.patch("/password", requireLogin, limiters.passwordUser, async (req, res) => {
    const body = req.body || {};
    const lamaRes = readString(body.password_lama);
    const baruRes = readString(body.password_baru);
    if (!lamaRes.ok || !baruRes.ok) {
      return res.status(400).json({ error: "Format password tidak valid." });
    }
    const lama = lamaRes.value;
    const baru = baruRes.value;
    if (!lama || !baru) {
      return res.status(400).json({ error: "Password lama dan password baru wajib diisi." });
    }
    if (baru.length < 8) return res.status(400).json({ error: "Password baru minimal 8 karakter." });
    if (Buffer.byteLength(baru, "utf8") > 72) {
      return res.status(400).json({ error: "Password baru maksimal 72 byte." });
    }

    const user = await get("users", req.user.id);
    if (!user || !(await bcrypt.compare(lama, user.password_hash))) {
      return res.status(400).json({ error: "Password lama tidak benar." });
    }
    const password_hash = await bcrypt.hash(baru, 10);
    let nextVersion;
    try {
      nextVersion = await transaction(async (tx) => {
        const userRef = ref("users", req.user.id);
        const snap = await tx.get(userRef);
        const cur = snap.exists ? snap.data() : null;
        if (!cur) {
          const err = new Error("Belum login.");
          err.status = 401;
          throw err;
        }
        if (cur.status === "nonaktif") {
          const err = new Error("Akun ini tidak aktif.");
          err.status = 403;
          throw err;
        }
        const nextVer = (cur.session_version || 1) + 1;
        tx.update(userRef, { password_hash, session_version: nextVer });
        return nextVer;
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(req.user.id);
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Password diperbarui, tetapi gagal menyegarkan sesi." });
      req.session.userId = req.user.id;
      req.session.sessionVersion = nextVersion;
      res.json({ ok: true });
    });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;