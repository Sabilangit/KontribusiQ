const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const multer = require("multer");
const cloudinaryStorage = require("./cloudinary-storage");
const store = require("./store");
const { createRequireLogin, clearSession, getCachedUser, invalidateUserCache } = require("./auth-middleware");
const { getAccessibleProjects } = require("./access");
const { getSessionCookieOptions, readString } = require("./security");
const { createAppLimiters } = require("./rate-limit");

// Hash dummy bcrypt valid (cost 10) untuk menyamakan waktu komputasi saat email tidak ditemukan.
const DUMMY_PASSWORD_HASH = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const AVATAR_MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
    fields: 4,
    fieldSize: 1024,
    parts: 6,
    headerPairs: 50,
  },
});

function detectImageFormat(buf) {
  if (!buf || !Buffer.isBuffer(buf)) return null;
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function buildAvatarUrl(user) {
  if (!user || !user.avatar_cloudinary_id) return null;
  return `/api/profile/avatar?v=${user.avatar_version || 1}`;
}

function createRouter({
  find = store.find,
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  validId = store.validId,
  getMember = store.getMember,
  createUnique = store.createUnique,
  update = store.update,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  storage = cloudinaryStorage,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const useUserCache = get === store.get;
  const accessDeps = { get, getMany, list, listIn, validId, getMember };
  const router = express.Router();

  function masuk(req, res, user, status) {
    invalidateUserCache(user.id);
    req.session.regenerate((err) => {
      if (err) return res.status(500).json({ error: "Gagal membuat sesi." });
      req.session.userId = user.id;
      req.session.sessionVersion = user.session_version || 1;
      res.status(status).json({
        user: {
          id: user.id,
          nama: user.nama,
          email: user.email,
          role: user.role,
          avatar_url: buildAvatarUrl(user),
        },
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
        avatar_url: buildAvatarUrl(user),
        nim: user.nim || "",
        prodi: user.prodi || "",
        bio: user.bio || "",
        created_at: user.created_at || null,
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

    const patch = { nama };
    if (body.nim !== undefined) {
      const nimRes = readString(body.nim);
      if (!nimRes.ok) return res.status(400).json({ error: "Format NIM/NIDN tidak valid." });
      const nim = nimRes.value.trim();
      if (nim.length > 30) return res.status(400).json({ error: "NIM/NIDN maksimal 30 karakter." });
      patch.nim = nim;
    }
    if (body.prodi !== undefined) {
      const prodiRes = readString(body.prodi);
      if (!prodiRes.ok) return res.status(400).json({ error: "Format program studi tidak valid." });
      const prodi = prodiRes.value.trim();
      if (prodi.length > 100) return res.status(400).json({ error: "Program studi maksimal 100 karakter." });
      patch.prodi = prodi;
    }
    if (body.bio !== undefined) {
      const bioRes = readString(body.bio);
      if (!bioRes.ok) return res.status(400).json({ error: "Format bio tidak valid." });
      const bio = bioRes.value.trim();
      if (bio.length > 240) return res.status(400).json({ error: "Bio maksimal 240 karakter." });
      patch.bio = bio;
    }

    const updated = await update("users", req.user.id, patch);
    invalidateUserCache(req.user.id);
    res.json({
      user: {
        id: req.user.id,
        nama,
        email: req.user.email,
        role: req.user.role,
        avatar_url: buildAvatarUrl(updated),
        nim: (updated && updated.nim) || "",
        prodi: (updated && updated.prodi) || "",
        bio: (updated && updated.bio) || "",
        created_at: (updated && updated.created_at) || null,
      },
    });
  });

  function terimaAvatar(req, res, next) {
    avatarUpload.single("avatar")(req, res, (err) => {
      if (err) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "Ukuran foto profil maksimal 2 MB." });
        }
        return res.status(400).json({ error: "Gagal membaca file foto yang diunggah." });
      }
      next();
    });
  }

  async function streamUserAvatar(target, res) {
    if (!target || !target.avatar_cloudinary_id) {
      return res.status(404).json({ error: "Foto profil tidak ditemukan." });
    }
    const format = AVATAR_MIME[target.avatar_format] ? target.avatar_format : "png";
    let asset;
    try {
      asset = await storage.download(target.avatar_cloudinary_id, format);
    } catch (error) {
      console.error("Gagal mengambil foto profil:", error.message);
      return res.status(502).json({ error: "Gagal memuat foto profil." });
    }
    if (!asset || !asset.stream) {
      return res.status(404).json({ error: "Foto profil tidak ditemukan." });
    }

    res.setHeader("Content-Type", AVATAR_MIME[format]);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");
    asset.stream.on("error", () => {
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    asset.stream.pipe(res);
  }

  router.get("/profile/avatar", requireLogin, limiters.screenshotUser, async (req, res) => {
    const user = useUserCache ? await getCachedUser(req.user.id) : await get("users", req.user.id);
    return streamUserAvatar(user, res);
  });

  router.get("/users/:userId/avatar", requireLogin, limiters.screenshotUser, async (req, res) => {
    const targetId = validId(req.params.userId);
    if (!targetId) return res.status(404).json({ error: "Foto profil tidak ditemukan." });

    let boleh = req.user.id === targetId || req.user.role === "admin";
    if (!boleh && req.user.role === "dosen") {
      const [projects, targetMemberships] = await Promise.all([
        getAccessibleProjects(req.user, accessDeps),
        list("project_members", [["user_id", "==", targetId]]),
      ]);
      const accessibleIds = new Set(projects.map((p) => p.id));
      boleh = targetMemberships.some((m) => accessibleIds.has(m.project_id));
    } else if (!boleh && req.user.role === "mahasiswa") {
      const [myMemberships, targetMemberships] = await Promise.all([
        list("project_members", [["user_id", "==", req.user.id]]),
        list("project_members", [["user_id", "==", targetId]]),
      ]);
      const myProjectIds = new Set(myMemberships.map((m) => m.project_id));
      boleh = targetMemberships.some((m) => myProjectIds.has(m.project_id));
    }

    if (!boleh) return res.status(404).json({ error: "Foto profil tidak ditemukan." });
    const target = useUserCache ? await getCachedUser(targetId) : await get("users", targetId);
    return streamUserAvatar(target, res);
  });

  router.post("/profile/avatar", requireLogin, limiters.progressUser, terimaAvatar, async (req, res) => {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ error: "Pilih file foto terlebih dahulu." });
    }
    const format = detectImageFormat(req.file.buffer);
    if (!format) {
      return res.status(400).json({ error: "Format foto harus PNG, JPG, atau WEBP." });
    }

    const publicId = `kontribusiq/avatars/u_${req.user.id}_${crypto.randomBytes(8).toString("hex")}`;
    let uploaded;
    try {
      uploaded = await storage.upload(req.file.buffer, { publicId, format, overwrite: false });
    } catch (error) {
      console.error("Gagal mengunggah foto profil ke Cloudinary:", error.message);
      return res.status(503).json({ error: "Gagal mengunggah foto profil. Pastikan layanan penyimpanan aktif." });
    }

    let oldPublicId = null;
    let updatedUser = null;
    try {
      updatedUser = await transaction(async (tx) => {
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
        oldPublicId = cur.avatar_cloudinary_id || null;
        const nextVersion = (cur.avatar_version || 0) + 1;
        const patch = {
          avatar_cloudinary_id: uploaded.publicId,
          avatar_format: uploaded.format || format,
          avatar_version: nextVersion,
        };
        tx.update(userRef, patch);
        return { ...cur, ...patch };
      });
    } catch (error) {
      await storage.destroy(uploaded.publicId).catch(() => {});
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(req.user.id);
    if (oldPublicId && oldPublicId !== uploaded.publicId) {
      await storage.destroy(oldPublicId).catch(() => {});
    }

    res.json({
      user: {
        id: updatedUser.id,
        nama: updatedUser.nama,
        email: updatedUser.email,
        role: updatedUser.role,
        avatar_url: buildAvatarUrl(updatedUser),
      },
    });
  });

  router.delete("/profile/avatar", requireLogin, limiters.progressUser, async (req, res) => {
    let oldPublicId = null;
    let updatedUser = null;
    try {
      updatedUser = await transaction(async (tx) => {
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
        oldPublicId = cur.avatar_cloudinary_id || null;
        const nextVersion = (cur.avatar_version || 0) + 1;
        const patch = {
          avatar_cloudinary_id: null,
          avatar_format: null,
          avatar_version: nextVersion,
        };
        tx.update(userRef, patch);
        return { ...cur, ...patch };
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(req.user.id);
    if (oldPublicId) {
      await storage.destroy(oldPublicId).catch(() => {});
    }

    res.json({
      user: {
        id: updatedUser.id,
        nama: updatedUser.nama,
        email: updatedUser.email,
        role: updatedUser.role,
        avatar_url: null,
      },
    });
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