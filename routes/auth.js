const express = require("express");
const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const multer = require("multer");
const { Timestamp } = require("firebase-admin/firestore");
const cloudinaryStorage = require("../lib/cloudinary-storage");
const defaultMailer = require("../lib/mailer");
const store = require("../lib/store");
const { createRequireLogin, clearSession, getCachedUser, invalidateUserCache } = require("../lib/auth-middleware");
const { getUtLogoutScope, resetUtSandboxScope: defaultResetUtSandboxScope } = require("../lib/ut-sandbox");
const { getAccessibleProjects } = require("../lib/access");
const {
  getSessionCookieOptions,
  readString,
  isValidEmail,
  detectImageFormat,
  escapeHtml,
  resolveAppOrigin,
} = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");
const {
  createGoogleAuthFromEnv,
  safeNextPath,
  randomToken,
  pkceChallenge,
  timingSafeEqualString,
} = require("../lib/google-auth");

// Hash dummy bcrypt valid (cost 10) untuk menyamakan waktu komputasi saat email tidak ditemukan.
const DUMMY_PASSWORD_HASH = "$2b$10$N9qo8uLOickgx2ZMRZoMyeIjZAgcfl7p92ldGxad68LJZdL17lhWy";

const AVATAR_MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
const AVATAR_CACHE_MAX = 50;
const AVATAR_CACHE_TTL_MS = 5 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
const VERIFY_TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const avatarCache = new Map();

function hashToken(raw) {
  return crypto.createHash("sha256").update(String(raw)).digest("hex");
}

function uniqueEmailKey(email) {
  return Buffer.from(String(email)).toString("base64url");
}

// Indeks unik google_sub mengikuti pola _unique_users (kunci base64url ->
// { id }), di koleksi terpisah agar satu akun Google tidak bisa tertaut ke
// dua akun KontribusiQ walau callback berjalan bersamaan.
function uniqueGoogleKey(sub) {
  return Buffer.from(String(sub)).toString("base64url");
}

const GOOGLE_OAUTH_TTL_MS = 10 * 60 * 1000;

function getCachedAvatar(publicId) {
  const hit = avatarCache.get(publicId);
  if (!hit) return null;
  if (Date.now() >= hit.until) {
    avatarCache.delete(publicId);
    return null;
  }
  return hit;
}

function setCachedAvatar(publicId, buffer, format) {
  if (!publicId || !Buffer.isBuffer(buffer) || buffer.length > 2 * 1024 * 1024) return;
  if (avatarCache.size >= AVATAR_CACHE_MAX && !avatarCache.has(publicId)) {
    const oldest = avatarCache.keys().next().value;
    if (oldest !== undefined) avatarCache.delete(oldest);
  }
  avatarCache.set(publicId, { buffer, format, until: Date.now() + AVATAR_CACHE_TTL_MS });
}

function evictCachedAvatar(publicId) {
  if (publicId) avatarCache.delete(publicId);
}

function isTokenExpired(expiresAt, expiresAtMs) {
  if (typeof expiresAtMs === "number" && Number.isFinite(expiresAtMs)) {
    return expiresAtMs <= Date.now();
  }
  if (!expiresAt) return true;
  if (typeof expiresAt.toMillis === "function") return expiresAt.toMillis() <= Date.now();
  if (typeof expiresAt === "object") {
    const secs = expiresAt._seconds ?? expiresAt.seconds;
    if (typeof secs === "number" && Number.isFinite(secs)) return secs * 1000 <= Date.now();
  }
  const ms = Number(expiresAt);
  return !Number.isFinite(ms) || ms <= Date.now();
}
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
  put = store.put,
  update = store.update,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  storage = cloudinaryStorage,
  mailer = defaultMailer,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
  resetUtSandboxScope,
  // undefined = baca GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET dari env saat
  // pertama dipakai; null = login Google dimatikan (feature flag).
  googleAuth,
} = {}) {
  let resolvedGoogleAuth = googleAuth;
  function getGoogleAuth() {
    if (resolvedGoogleAuth === undefined) {
      resolvedGoogleAuth = createGoogleAuthFromEnv();
    }
    return resolvedGoogleAuth;
  }
  function googleLoginEnabled() {
    const auth = getGoogleAuth();
    return Boolean(auth && auth.enabled);
  }
  const useUserCache = get === store.get;
  const effectiveResetUtSandboxScope =
    resetUtSandboxScope !== undefined ? resetUtSandboxScope : useUserCache ? defaultResetUtSandboxScope : null;
  const useAvatarCache = storage === cloudinaryStorage;
  const accessDeps = { get, getMany, list, listIn, validId, getMember };
  const router = express.Router();

  async function maybeResetUtSandboxForUser(userId) {
    if (!userId || typeof effectiveResetUtSandboxScope !== "function") {
      return { reset: false, scope: null };
    }
    const user = await get("users", userId);
    const scope = user ? getUtLogoutScope(user) : null;
    if (!scope) {
      return { reset: false, scope: null };
    }
    try {
      await effectiveResetUtSandboxScope(scope);
    } finally {
      // Reset membuat ulang semua akun scope (bukan hanya user yang
      // logout), jadi kosongkan seluruh cache user agar record lama scope
      // itu tidak melayani request berikutnya. Di finally: reset yang
      // gagal di tengah jalan bisa sudah membuat ulang sebagian akun.
      invalidateUserCache();
    }
    return { reset: true, scope };
  }

  // Sesi yang sama untuk login password, daftar, dan login Google. Bila
  // redirectTo diisi (callback Google), responsnya redirect, bukan JSON.
  function masuk(req, res, user, status, redirectTo) {
    invalidateUserCache(user.id);
    req.session.regenerate((err) => {
      if (err) {
        if (redirectTo) return res.redirect(302, "/masuk?google=gagal");
        return res.status(500).json({ error: "Gagal membuat sesi." });
      }
      req.session.userId = user.id;
      req.session.sessionVersion = user.session_version || 1;
      const sendResponse = () => {
        if (redirectTo) return res.redirect(302, redirectTo);
        return res.status(status).json({
          user: {
            id: user.id,
            nama: user.nama,
            email: user.email,
            role: user.role,
            avatar_url: buildAvatarUrl(user),
          },
        });
      };
      if (typeof req.session.save === "function") {
        return req.session.save((saveErr) => {
          if (saveErr) {
            if (redirectTo) return res.redirect(302, "/masuk?google=gagal");
            return res.status(500).json({ error: "Gagal menyimpan sesi." });
          }
          sendResponse();
        });
      }
      sendResponse();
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
    if (!isValidEmail(email)) {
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
        auth_provider: "password",
        role: "mahasiswa",
        status: "aktif",
        email_verified: false,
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
    // Akun Google tanpa password tidak punya password_hash: bandingkan ke
    // hash dummy (waktu komputasi sama) dan balas 401 normal.
    const passwordMatch = await bcrypt.compare(
      password,
      user && user.password_hash ? user.password_hash : DUMMY_PASSWORD_HASH
    );
    if (!user || !user.password_hash || !passwordMatch) {
      return res.status(401).json({ error: "Email atau password salah." });
    }
    if (user.status === "nonaktif") {
      return res.status(403).json({ error: "Akun ini tidak aktif." });
    }
    masuk(req, res, user, 200);
  });

  const googleAuthIpLimiter = limiters.googleAuthIp || ((_req, _res, next) => next());
  const googleCallbackIpLimiter = limiters.googleCallbackIp || ((_req, _res, next) => next());

  function googleRedirectUri(req) {
    return `${resolveAppOrigin(req)}/api/auth/google/callback`;
  }

  // Konfigurasi publik untuk frontend: hanya flag aktif/tidak, tanpa
  // client_id apalagi secret.
  router.get("/auth/config", (_req, res) => {
    res.json({ google_login: googleLoginEnabled() });
  });

  router.get("/auth/google", googleAuthIpLimiter, (req, res) => {
    if (!googleLoginEnabled()) {
      return res.status(503).json({ error: "Login dengan Google belum tersedia." });
    }
    if (!req.session) {
      return res.status(503).json({ error: "Login dengan Google belum tersedia." });
    }
    let authorizationUrl;
    const state = randomToken();
    const nonce = randomToken();
    const codeVerifier = randomToken(48);
    try {
      authorizationUrl = getGoogleAuth().buildAuthorizationUrl({
        redirectUri: googleRedirectUri(req),
        state,
        nonce,
        codeChallenge: pkceChallenge(codeVerifier),
      });
    } catch (error) {
      console.error("Login Google belum bisa dimulai:", error.message);
      return res.status(503).json({ error: "Login dengan Google belum tersedia." });
    }
    // State/nonce/verifier hanya hidup di sesi server dan sekali pakai:
    // callback menghapusnya sebelum menukar code.
    req.session.googleOAuth = {
      state,
      nonce,
      codeVerifier,
      next: safeNextPath(typeof req.query.next === "string" ? req.query.next : ""),
      createdAt: Date.now(),
    };
    if (typeof req.session.save === "function") {
      return req.session.save((saveErr) => {
        if (saveErr) return res.redirect(302, "/masuk?google=gagal");
        return res.redirect(302, authorizationUrl);
      });
    }
    return res.redirect(302, authorizationUrl);
  });

  async function kirimEmailPenautanGoogle(req, user) {
    const emailConfigured =
      typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : false;
    if (!emailConfigured) return;
    try {
      const resetLink = `${resolveAppOrigin(req)}/lupa-password`;
      await mailer.sendEmail({
        to: user.email,
        subject: "Akun Google ditautkan ke KontribusiQ",
        text: `Halo ${user.nama},\n\nAkun Google dengan email ini baru saja ditautkan ke akun KontribusiQ Anda. Karena email akun sebelumnya belum terverifikasi, sesi lama di perangkat lain telah dikeluarkan.\n\nJika ini bukan Anda, segera atur ulang password melalui ${resetLink} dan hubungi admin.`,
        html: `<p>Halo <strong>${escapeHtml(user.nama)}</strong>,</p><p>Akun Google dengan email ini baru saja ditautkan ke akun KontribusiQ Anda. Karena email akun sebelumnya belum terverifikasi, sesi lama di perangkat lain telah dikeluarkan.</p><p>Jika ini bukan Anda, segera atur ulang password melalui <a href="${escapeHtml(resetLink)}">${escapeHtml(resetLink)}</a> dan hubungi admin.</p>`,
      });
    } catch (error) {
      console.error("Gagal mengirim email notifikasi penautan Google:", error.message);
    }
  }

  // Akun yang sudah tertaut (ditemukan lewat google_sub): pastikan indeks
  // uniknya ada dan email yang sama dengan email Google terverifikasi.
  // Role/status tidak pernah diubah di sini.
  async function pastikanTautanGoogle(user, claims) {
    if (user.status === "nonaktif") return { nonaktif: true };
    return transaction(async (tx) => {
      const userRef = ref("users", user.id);
      const googleUniqueRef = ref("_unique_users_google", uniqueGoogleKey(claims.sub));
      const [userSnap, googleUniqueSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(googleUniqueRef),
      ]);
      const fresh = userSnap.exists ? userSnap.data() : null;
      if (!fresh || fresh.google_sub !== claims.sub) return { konflik: true };
      if (fresh.status === "nonaktif") return { nonaktif: true };
      if (googleUniqueSnap.exists && googleUniqueSnap.data().id !== fresh.id) {
        return { konflik: true };
      }
      const patch = {};
      const authProvider = fresh.password_hash ? "password+google" : "google";
      if (fresh.auth_provider !== authProvider) patch.auth_provider = authProvider;
      if (String(fresh.email || "").toLowerCase() === claims.email && !fresh.email_verified) {
        patch.email_verified = true;
        patch.email_verified_at = now();
      }
      if (!googleUniqueSnap.exists) tx.create(googleUniqueRef, { id: fresh.id });
      if (Object.keys(patch).length) tx.update(userRef, patch);
      return { user: { ...fresh, ...patch } };
    });
  }

  // Email Google sama dengan akun lama (mahasiswa/dosen/admin): tautkan
  // tanpa mengubah role/status. Bila email lama belum terverifikasi, akun
  // itu bisa saja dibuat orang lain memakai email pemilik Google, jadi
  // session_version dinaikkan (sesi lama mati; sesi Google ini memakai
  // versi baru) dan pemilik email diberi notifikasi.
  async function tautkanAkunLama(user, claims) {
    return transaction(async (tx) => {
      const userRef = ref("users", user.id);
      const googleUniqueRef = ref("_unique_users_google", uniqueGoogleKey(claims.sub));
      const [userSnap, googleUniqueSnap] = await Promise.all([
        tx.get(userRef),
        tx.get(googleUniqueRef),
      ]);
      const fresh = userSnap.exists ? userSnap.data() : null;
      if (!fresh) return { konflik: true };
      if (fresh.status === "nonaktif") return { nonaktif: true };
      if (String(fresh.email || "").toLowerCase() !== claims.email) return { konflik: true };
      if (fresh.google_sub && fresh.google_sub !== claims.sub) return { konflik: true };
      if (googleUniqueSnap.exists && googleUniqueSnap.data().id !== fresh.id) {
        return { konflik: true };
      }
      if (fresh.google_sub === claims.sub) return { user: fresh };
      const belumTerverifikasi = !fresh.email_verified;
      const patch = {
        google_sub: claims.sub,
        auth_provider: fresh.password_hash ? "password+google" : "google",
        email_verified: true,
        email_verified_at: now(),
        google_linked_at: now(),
      };
      if (belumTerverifikasi) {
        patch.session_version = (fresh.session_version || 1) + 1;
      }
      tx.update(userRef, patch);
      if (!googleUniqueSnap.exists) tx.create(googleUniqueRef, { id: fresh.id });
      return {
        user: { ...fresh, ...patch },
        tautanBaruBelumTerverifikasi: belumTerverifikasi,
      };
    });
  }

  // Email baru: mahasiswa aktif langsung, tanpa password_hash. Kedua indeks
  // unik (email + google_sub) dan counter ditulis dalam satu transaksi
  // mengikuti pola createUnique di lib/store.js.
  async function buatAkunGoogle(claims) {
    return transaction(async (tx) => {
      const emailUniqueRef = ref("_unique_users", uniqueEmailKey(claims.email));
      const googleUniqueRef = ref("_unique_users_google", uniqueGoogleKey(claims.sub));
      const counterRef = ref("_meta", "counter_users");
      const [emailUniqueSnap, googleUniqueSnap, counterSnap] = await Promise.all([
        tx.get(emailUniqueRef),
        tx.get(googleUniqueRef),
        tx.get(counterRef),
      ]);
      if (emailUniqueSnap.exists || googleUniqueSnap.exists) return { ulang: true };
      const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
      const user = {
        id,
        nama: claims.name || claims.email.split("@")[0].slice(0, 100),
        email: claims.email,
        google_sub: claims.sub,
        auth_provider: "google",
        google_linked_at: now(),
        role: "mahasiswa",
        status: "aktif",
        email_verified: true,
        email_verified_at: now(),
        session_version: 1,
        created_at: now(),
      };
      tx.set(counterRef, { value: id });
      tx.create(ref("users", id), user);
      tx.create(emailUniqueRef, { id });
      tx.create(googleUniqueRef, { id });
      return { user };
    });
  }

  async function selesaikanAkunGoogle(claims) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const bySub = await find("users", [["google_sub", "==", claims.sub]]);
      if (bySub) return pastikanTautanGoogle(bySub, claims);
      const byEmail = await find("users", [["email", "==", claims.email]]);
      if (byEmail) {
        if (byEmail.google_sub && byEmail.google_sub !== claims.sub) return { konflik: true };
        if (byEmail.status === "nonaktif") return { nonaktif: true };
        return tautkanAkunLama(byEmail, claims);
      }
      const dibuat = await buatAkunGoogle(claims);
      if (!dibuat.ulang) return dibuat;
      // Balapan dengan register/callback lain: cari ulang akunnya sekali.
    }
    return { konflik: true };
  }

  router.get("/auth/google/callback", googleCallbackIpLimiter, async (req, res) => {
    if (!googleLoginEnabled()) {
      return res.status(503).json({ error: "Login dengan Google belum tersedia." });
    }
    const gagal = () => res.redirect(302, "/masuk?google=gagal");
    const oauth = req.session ? req.session.googleOAuth : null;
    if (req.session) delete req.session.googleOAuth;
    try {
      const code = typeof req.query.code === "string" ? req.query.code : "";
      const state = typeof req.query.state === "string" ? req.query.state : "";
      if (
        req.query.error ||
        !oauth ||
        !code ||
        code.length > 2048 ||
        Date.now() - (oauth.createdAt || 0) > GOOGLE_OAUTH_TTL_MS ||
        !timingSafeEqualString(state, oauth.state)
      ) {
        return gagal();
      }
      const auth = getGoogleAuth();
      const idToken = await auth.exchangeCode({
        code,
        codeVerifier: oauth.codeVerifier,
        redirectUri: googleRedirectUri(req),
      });
      const claims = await auth.verifyIdToken(idToken, { nonce: oauth.nonce });
      const hasil = await selesaikanAkunGoogle(claims);
      if (hasil.nonaktif) return res.redirect(302, "/masuk?nonaktif=1");
      if (!hasil.user) return gagal();
      if (hasil.tautanBaruBelumTerverifikasi) {
        await kirimEmailPenautanGoogle(req, hasil.user);
      }
      return masuk(req, res, hasil.user, 200, safeNextPath(oauth.next));
    } catch (error) {
      // Detail error/token Google tidak diteruskan ke browser.
      console.error("Login Google gagal:", error.message);
      return gagal();
    }
  });

  router.post("/logout", (req, res) => {
    const cookieOpts = getSessionCookieOptions();
    const logoutUserId = req.session && req.session.userId ? req.session.userId : null;
    const hasSessionCookie = typeof req.get === "function" && String(req.get("cookie") || "").includes("connect.sid=");
    if (!req.session || (!req.session.userId && !hasSessionCookie)) {
      res.clearCookie("connect.sid", cookieOpts);
      return res.json({ ok: true });
    }
    req.session.destroy(async (err) => {
      if (err) {
        console.error("Gagal menghapus sesi:", err);
        return res.status(500).json({ error: "Gagal mengakhiri sesi." });
      }
      res.clearCookie("connect.sid", cookieOpts);
      let utResult = { reset: false, scope: null };
      if (logoutUserId) {
        try {
          utResult = await maybeResetUtSandboxForUser(logoutUserId);
        } catch (resetErr) {
          console.error("[ut-sandbox] Gagal auto-reset saat logout:", resetErr);
        }
      }
      res.json({
        ok: true,
        ...(utResult.reset ? { ut_reset: true, ut_scope: utResult.scope } : {}),
      });
    });
  });

  router.post("/logout-all", requireLogin, limiters.passwordUser, async (req, res) => {
    const logoutUserId = req.user.id;
    try {
      await transaction(async (tx) => {
        const userRef = ref("users", logoutUserId);
        const snap = await tx.get(userRef);
        if (!snap.exists) return;
        const cur = snap.data();
        const nextVer = (cur.session_version || 1) + 1;
        tx.update(userRef, { session_version: nextVer });
      });
      if (useUserCache) invalidateUserCache(logoutUserId);
      await clearSession(req, res);
      let utResult = { reset: false, scope: null };
      try {
        utResult = await maybeResetUtSandboxForUser(logoutUserId);
      } catch (resetErr) {
        console.error("[ut-sandbox] Gagal auto-reset saat logout-all:", resetErr);
      }
      res.json({
        ok: true,
        message: "Semua sesi di seluruh perangkat telah dikeluarkan.",
        ...(utResult.reset ? { ut_reset: true, ut_scope: utResult.scope } : {}),
      });
    } catch (error) {
      console.error("Gagal mengeluarkan semua sesi:", error);
      res.status(500).json({ error: "Gagal mengeluarkan semua sesi." });
    }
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
        if (Array.isArray(memberships) && memberships.some((m) => m && m.peran_proyek === "ketua")) {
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
        email_verified: Boolean(user.email_verified),
        has_password: Boolean(user.password_hash),
        google_linked: Boolean(user.google_sub),
        email_reminder_enabled: Boolean(user.email_reminder_enabled),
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
        email_verified: Boolean(updated && updated.email_verified),
        email_reminder_enabled: Boolean(updated && updated.email_reminder_enabled),
        nim: (updated && updated.nim) || "",
        prodi: (updated && updated.prodi) || "",
        bio: (updated && updated.bio) || "",
        created_at: (updated && updated.created_at) || null,
      },
    });
  });

  router.patch("/profile/preferences", requireLogin, async (req, res) => {
    const body = req.body || {};
    if (typeof body.email_reminder_enabled !== "boolean") {
      return res.status(400).json({ error: "Format preferensi pengingat email tidak valid." });
    }
    const updated = await update("users", req.user.id, {
      email_reminder_enabled: body.email_reminder_enabled,
    });
    invalidateUserCache(req.user.id);
    res.json({
      ok: true,
      email_reminder_enabled: Boolean(updated && updated.email_reminder_enabled),
      email_verified: Boolean(updated && updated.email_verified),
      message: body.email_reminder_enabled
        ? "Pengingat email harian diaktifkan."
        : "Pengingat email harian dinonaktifkan.",
    });
  });

  router.patch("/profile/email", requireLogin, limiters.passwordResetIp, async (req, res) => {
    const body = req.body || {};
    const emailRes = readString(body.email_baru);
    const passRes = readString(body.password);
    if (!emailRes.ok || !passRes.ok) {
      return res.status(400).json({ error: "Format email baru dan password tidak valid." });
    }
    const emailBaru = emailRes.value.trim().toLowerCase();
    const password = passRes.value;
    const kirimVerifikasi = body.kirim_verifikasi !== false;

    if (!emailBaru) {
      return res.status(400).json({ error: "Email baru wajib diisi." });
    }
    if (!isValidEmail(emailBaru)) {
      return res.status(400).json({ error: "Format email baru tidak valid." });
    }

    const currentUser = await get("users", req.user.id);
    if (!currentUser || currentUser.status === "nonaktif") {
      return res.status(403).json({ error: "Akun tidak ditemukan atau tidak aktif." });
    }
    // Ganti email tetap mewajibkan konfirmasi password; akun Google tanpa
    // password diarahkan mengatur password pertama kali di profil.
    if (!currentUser.password_hash) {
      return res
        .status(400)
        .json({ error: "Atur password dulu di Keamanan akun untuk mengganti email." });
    }
    if (!password) {
      return res.status(400).json({ error: "Password saat ini wajib diisi untuk mengganti email." });
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "Password saat ini salah." });
    }
    const passwordMatch = await bcrypt.compare(password, currentUser.password_hash);
    if (!passwordMatch) {
      return res.status(400).json({ error: "Password saat ini salah." });
    }
    const currentEmail = String(currentUser.email || "").trim().toLowerCase();
    if (emailBaru === currentEmail) {
      return res.status(400).json({ error: "Email baru sama dengan email saat ini." });
    }

    const existingOwner = await find("users", [["email", "==", emailBaru]]);
    if (existingOwner && existingOwner.id !== req.user.id) {
      return res.status(409).json({ error: "Email sudah digunakan akun lain." });
    }

    let updatedUser = null;
    try {
      updatedUser = await transaction(async (tx) => {
        const userRef = ref("users", req.user.id);
        const newUniqueRef = ref("_unique_users", uniqueEmailKey(emailBaru));
        const userSnap = await tx.get(userRef);
        const freshUser = userSnap.exists ? userSnap.data() : null;
        if (!freshUser || freshUser.status === "nonaktif") {
          const err = new Error("Akun tidak ditemukan atau tidak aktif.");
          err.status = 403;
          throw err;
        }
        const freshOldEmail = String(freshUser.email || "").trim().toLowerCase();
        if (freshOldEmail === emailBaru) {
          const err = new Error("Email baru sama dengan email saat ini.");
          err.status = 400;
          throw err;
        }

        const oldUniqueRef =
          freshOldEmail && freshOldEmail !== emailBaru
            ? ref("_unique_users", uniqueEmailKey(freshOldEmail))
            : null;
        const reads = [tx.get(newUniqueRef)];
        if (oldUniqueRef) reads.push(tx.get(oldUniqueRef));
        const [newUniqueSnap, oldUniqueSnap] = await Promise.all(reads);

        if (newUniqueSnap.exists && newUniqueSnap.data().id !== req.user.id) {
          const err = new Error("Email sudah digunakan akun lain.");
          err.status = 409;
          throw err;
        }

        const patch = {
          email: emailBaru,
          email_verified: false,
          email_verified_at: null,
        };
        tx.update(userRef, patch);
        tx.set(newUniqueRef, { id: req.user.id });
        if (oldUniqueRef && oldUniqueSnap && oldUniqueSnap.exists && oldUniqueSnap.data().id === req.user.id) {
          tx.delete(oldUniqueRef);
        }
        return { ...freshUser, ...patch };
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(req.user.id);

    let verificationSent = false;
    const emailConfigured = typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : false;
    if (kirimVerifikasi && emailConfigured) {
      try {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = hashToken(rawToken);
        const expMs = Date.now() + VERIFY_TOKEN_TTL_MS;
        await put("_email_verifications", tokenHash, {
          token_hash: tokenHash,
          user_id: req.user.id,
          email: emailBaru,
          used: false,
          created_at: now(),
          expires_at_ms: expMs,
          expiresAt: Timestamp.fromMillis(expMs),
        });
        const verifyLink = `${resolveAppOrigin(req)}/profil?verify_token=${rawToken}`;
        const safeVerifyLink = escapeHtml(verifyLink);
        const mailRes = await mailer.sendEmail({
          to: emailBaru,
          subject: "Verifikasi Email Baru Akun KontribusiQ",
          text: `Halo ${updatedUser.nama},\n\nEmail akun KontribusiQ Anda telah diperbarui. Klik tautan berikut untuk memverifikasi email baru Anda (berlaku 24 jam):\n${verifyLink}`,
          html: `<p>Halo <strong>${escapeHtml(updatedUser.nama)}</strong>,</p><p>Email akun KontribusiQ Anda telah diperbarui. Klik tautan berikut untuk memverifikasi email baru Anda (berlaku 24 jam):</p><p><a href="${safeVerifyLink}">${safeVerifyLink}</a></p>`,
        });
        verificationSent = Boolean(mailRes && mailRes.sent);
      } catch (error) {
        console.error("Gagal mengirim email verifikasi setelah ganti email:", error.message);
      }
    }

    res.json({
      ok: true,
      verification_sent: verificationSent,
      email_configured: emailConfigured,
      message: verificationSent
        ? "Email berhasil diganti dan tautan verifikasi telah dikirim ke email baru Anda."
        : "Email berhasil diganti. Silakan klik Verifikasi email untuk memverifikasi alamat baru Anda.",
      user: {
        id: updatedUser.id,
        nama: updatedUser.nama,
        email: emailBaru,
        role: updatedUser.role,
        email_verified: false,
        avatar_url: buildAvatarUrl(updatedUser),
        nim: updatedUser.nim || "",
        prodi: updatedUser.prodi || "",
        bio: updatedUser.bio || "",
        created_at: updatedUser.created_at || null,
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

  async function streamUserAvatar(target, req, res) {
    if (!target || !target.avatar_cloudinary_id) {
      return res.status(404).json({ error: "Foto profil tidak ditemukan." });
    }
    const format = AVATAR_MIME[target.avatar_format] ? target.avatar_format : "png";
    const cacheHeader = req.query && req.query.v ? "private, max-age=3600, immutable" : "private, max-age=300";

    if (useAvatarCache) {
      const cached = getCachedAvatar(target.avatar_cloudinary_id);
      if (cached) {
        res.setHeader("Content-Type", AVATAR_MIME[cached.format] || AVATAR_MIME[format]);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", cacheHeader);
        return res.end(cached.buffer);
      }
    }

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
    res.setHeader("Cache-Control", cacheHeader);

    if (useAvatarCache) {
      const chunks = [];
      let total = 0;
      asset.stream.on("data", (chunk) => {
        total += chunk.length;
        if (total <= 2 * 1024 * 1024) chunks.push(chunk);
      });
      asset.stream.on("end", () => {
        if (total > 0 && total <= 2 * 1024 * 1024) {
          setCachedAvatar(target.avatar_cloudinary_id, Buffer.concat(chunks), format);
        }
      });
    }

    res.on("close", () => {
      if (!res.writableEnded && asset.stream && typeof asset.stream.destroy === "function") {
        asset.stream.destroy();
      }
    });
    asset.stream.on("error", () => {
      if (!res.headersSent) res.status(502).end();
      else res.destroy();
    });
    asset.stream.pipe(res);
  }

  router.get("/profile/avatar", requireLogin, limiters.avatarUser, async (req, res) => {
    const user = useUserCache ? await getCachedUser(req.user.id) : await get("users", req.user.id);
    return streamUserAvatar(user, req, res);
  });

  router.get("/users/:userId/avatar", requireLogin, limiters.avatarUser, async (req, res) => {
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
      if (!boleh && myProjectIds.size > 0) {
        const myProjects = await getMany("projects", [...myProjectIds]);
        const courseIds = [...myProjects.values()]
          .map((p) => p && p.course_id)
          .filter((cid) => cid !== null && cid !== undefined);
        if (courseIds.length > 0) {
          const courseMap = await getMany("courses", courseIds);
          boleh = [...courseMap.values()].some((c) => c && c.dosen_id === targetId);
        }
      }
    }

    if (!boleh) return res.status(404).json({ error: "Foto profil tidak ditemukan." });
    const target = useUserCache ? await getCachedUser(targetId) : await get("users", targetId);
    return streamUserAvatar(target, req, res);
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
    if (useAvatarCache) {
      evictCachedAvatar(oldPublicId);
      setCachedAvatar(uploaded.publicId, req.file.buffer, uploaded.format || format);
    }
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
    if (useAvatarCache) evictCachedAvatar(oldPublicId);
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
    if (!baru) {
      return res.status(400).json({ error: "Password lama dan password baru wajib diisi." });
    }
    if (baru.length < 8) return res.status(400).json({ error: "Password baru minimal 8 karakter." });
    if (Buffer.byteLength(baru, "utf8") > 72) {
      return res.status(400).json({ error: "Password baru maksimal 72 byte." });
    }

    const user = await get("users", req.user.id);
    if (!user) {
      return res.status(400).json({ error: "Password lama tidak benar." });
    }
    // Akun Google tanpa password mengatur password pertama kali tanpa
    // password lama (sesi login Google yang mengautentikasi); akun yang
    // sudah punya password tetap wajib membuktikan password lamanya.
    const aturPertamaKali = !user.password_hash;
    if (!aturPertamaKali) {
      if (!lama) {
        return res.status(400).json({ error: "Password lama dan password baru wajib diisi." });
      }
      if (Buffer.byteLength(lama, "utf8") > 72) {
        return res.status(400).json({ error: "Password lama tidak benar." });
      }
      if (!(await bcrypt.compare(lama, user.password_hash))) {
        return res.status(400).json({ error: "Password lama tidak benar." });
      }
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
        if (aturPertamaKali && cur.password_hash) {
          const err = new Error("Password lama tidak benar.");
          err.status = 400;
          throw err;
        }
        const nextVer = (cur.session_version || 1) + 1;
        tx.update(userRef, {
          password_hash,
          auth_provider: cur.google_sub ? "password+google" : "password",
          session_version: nextVer,
        });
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
      if (typeof req.session.save === "function") {
        return req.session.save((saveErr) => {
          if (saveErr) return res.status(500).json({ error: "Password diperbarui, tetapi gagal menyimpan sesi." });
          res.json({ ok: true });
        });
      }
      res.json({ ok: true });
    });
  });

  const forgotPasswordEmailLimiter =
    limiters.forgotPasswordEmail || ((_req, _res, next) => next());

  router.post("/forgot-password", limiters.passwordResetIp, forgotPasswordEmailLimiter, async (req, res) => {
    const emailRes = readString((req.body || {}).email);
    if (!emailRes.ok) return res.status(400).json({ error: "Format email tidak valid." });
    const email = emailRes.value.trim().toLowerCase();
    if (!email || !isValidEmail(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }

    const emailConfigured = typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : true;
    const appOrigin = emailConfigured ? resolveAppOrigin(req) : null;

    if (emailConfigured) {
      const user = await find("users", [["email", "==", email]]);
      if (user && user.status !== "nonaktif") {
        const rawToken = crypto.randomBytes(32).toString("hex");
        const tokenHash = hashToken(rawToken);
        const expMs = Date.now() + RESET_TOKEN_TTL_MS;
        await put("_password_resets", tokenHash, {
          token_hash: tokenHash,
          user_id: user.id,
          email: user.email,
          session_version: user.session_version || 1,
          used: false,
          created_at: now(),
          expires_at_ms: expMs,
          expiresAt: Timestamp.fromMillis(expMs),
        });
        const resetLink = `${appOrigin}/reset-password?token=${rawToken}`;
        const safeResetLink = escapeHtml(resetLink);
        try {
          await mailer.sendEmail({
            to: user.email,
            subject: "Reset Password Akun KontribusiQ",
            text: `Halo ${user.nama},\n\nKlik tautan berikut untuk mengatur ulang password akun KontribusiQ Anda (berlaku 30 menit):\n${resetLink}\n\nJika Anda tidak meminta reset password, abaikan email ini.`,
            html: `<p>Halo <strong>${escapeHtml(user.nama)}</strong>,</p><p>Klik tautan berikut untuk mengatur ulang password akun KontribusiQ Anda (berlaku 30 menit):</p><p><a href="${safeResetLink}">${safeResetLink}</a></p><p>Jika Anda tidak meminta reset password, abaikan email ini.</p>`,
          });
        } catch (error) {
          console.error("Gagal mengirim email reset password:", error.message);
        }
      }
    }

    res.json({
      ok: true,
      email_configured: emailConfigured,
      message: "Jika email terdaftar dan aktif, tautan reset password telah dikirim.",
    });
  });

  router.post("/reset-password", limiters.passwordResetIp, async (req, res) => {
    const body = req.body || {};
    const tokenRes = readString(body.token);
    const passRes = readString(body.password_baru);
    if (!tokenRes.ok || !passRes.ok) {
      return res.status(400).json({ error: "Format permintaan reset password tidak valid." });
    }
    const rawToken = tokenRes.value.trim();
    const passwordBaru = passRes.value;
    if (!/^[a-f0-9]{64}$/i.test(rawToken)) {
      return res.status(400).json({ error: "Tautan reset password tidak valid atau sudah kedaluwarsa." });
    }
    if (passwordBaru.length < 8) {
      return res.status(400).json({ error: "Password baru minimal 8 karakter." });
    }
    if (Buffer.byteLength(passwordBaru, "utf8") > 72) {
      return res.status(400).json({ error: "Password baru maksimal 72 byte." });
    }

    const tokenHash = hashToken(rawToken);
    const precheckToken = await get("_password_resets", tokenHash);
    if (!precheckToken || precheckToken.used || isTokenExpired(precheckToken.expiresAt, precheckToken.expires_at_ms)) {
      return res.status(400).json({ error: "Tautan reset password tidak valid atau sudah kedaluwarsa." });
    }

    const password_hash = await bcrypt.hash(passwordBaru, 10);
    let targetUserId = null;

    try {
      targetUserId = await transaction(async (tx) => {
        const tokenRef = ref("_password_resets", tokenHash);
        const tokenSnap = await tx.get(tokenRef);
        const tokenDoc = tokenSnap.exists ? tokenSnap.data() : null;
        if (!tokenDoc || tokenDoc.used || isTokenExpired(tokenDoc.expiresAt, tokenDoc.expires_at_ms)) {
          const err = new Error("Tautan reset password tidak valid atau sudah kedaluwarsa.");
          err.status = 400;
          throw err;
        }
        const userRef = ref("users", tokenDoc.user_id);
        const userSnap = await tx.get(userRef);
        const user = userSnap.exists ? userSnap.data() : null;
        if (!user || user.status === "nonaktif") {
          const err = new Error("Akun tidak ditemukan atau tidak aktif.");
          err.status = 403;
          throw err;
        }
        const currentVer = user.session_version || 1;
        if (
          (tokenDoc.session_version !== undefined && tokenDoc.session_version !== currentVer) ||
          (tokenDoc.email && tokenDoc.email !== user.email)
        ) {
          const err = new Error("Tautan reset password tidak valid atau sudah kedaluwarsa.");
          err.status = 400;
          throw err;
        }
        const nextVer = currentVer + 1;
        // User Google-only yang lupa password bisa membuat password lewat
        // tautan email ini, lalu masuk dengan Google maupun password.
        tx.update(userRef, {
          password_hash,
          auth_provider: user.google_sub ? "password+google" : "password",
          session_version: nextVer,
        });
        tx.update(tokenRef, { used: true, used_at: now() });
        return user.id;
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(targetUserId);
    res.json({ ok: true, message: "Password berhasil diatur ulang. Silakan masuk dengan password baru." });
  });

  router.post("/verify-email/request", requireLogin, limiters.passwordResetIp, async (req, res) => {
    const user = useUserCache ? await getCachedUser(req.user.id) : await get("users", req.user.id);
    if (!user) return res.status(401).json({ error: "Belum login." });
    if (user.email_verified) {
      return res.json({ ok: true, already_verified: true, message: "Email akun ini sudah terverifikasi." });
    }

    const emailConfigured = typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : true;
    if (!emailConfigured) {
      return res.json({
        ok: true,
        sent: false,
        email_configured: false,
        message: "Layanan email belum dikonfigurasi di server.",
      });
    }

    const rawToken = crypto.randomBytes(32).toString("hex");
    const tokenHash = hashToken(rawToken);
    const expMs = Date.now() + VERIFY_TOKEN_TTL_MS;
    await put("_email_verifications", tokenHash, {
      token_hash: tokenHash,
      user_id: user.id,
      email: user.email,
      used: false,
      created_at: now(),
      expires_at_ms: expMs,
      expiresAt: Timestamp.fromMillis(expMs),
    });

    const verifyLink = `${resolveAppOrigin(req)}/profil?verify_token=${rawToken}`;
    const safeVerifyLink = escapeHtml(verifyLink);
    let mailRes = { sent: false, reason: "unconfigured" };
    try {
      mailRes = await mailer.sendEmail({
        to: user.email,
        subject: "Verifikasi Email Akun KontribusiQ",
        text: `Halo ${user.nama},\n\nKlik tautan berikut untuk memverifikasi email akun KontribusiQ Anda (berlaku 24 jam):\n${verifyLink}`,
        html: `<p>Halo <strong>${escapeHtml(user.nama)}</strong>,</p><p>Klik tautan berikut untuk memverifikasi email akun KontribusiQ Anda (berlaku 24 jam):</p><p><a href="${safeVerifyLink}">${safeVerifyLink}</a></p>`,
      });
    } catch (error) {
      console.error("Gagal mengirim email verifikasi:", error.message);
      return res.status(502).json({ error: "Gagal mengirim email verifikasi. Coba lagi nanti." });
    }

    res.json({
      ok: true,
      sent: Boolean(mailRes.sent),
      email_configured: typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : Boolean(mailRes.sent),
      message: mailRes.sent
        ? "Tautan verifikasi telah dikirim ke email Anda."
        : "Layanan email belum dikonfigurasi di server.",
    });
  });

  router.post("/verify-email/confirm", limiters.passwordResetIp, async (req, res) => {
    const tokenRes = readString((req.body || {}).token);
    if (!tokenRes.ok || !/^[a-f0-9]{64}$/i.test(tokenRes.value.trim())) {
      return res.status(400).json({ error: "Tautan verifikasi email tidak valid atau sudah kedaluwarsa." });
    }
    const tokenHash = hashToken(tokenRes.value.trim());
    let verifiedUserId = null;

    try {
      verifiedUserId = await transaction(async (tx) => {
        const tokenRef = ref("_email_verifications", tokenHash);
        const tokenSnap = await tx.get(tokenRef);
        const tokenDoc = tokenSnap.exists ? tokenSnap.data() : null;
        if (!tokenDoc || tokenDoc.used || isTokenExpired(tokenDoc.expiresAt, tokenDoc.expires_at_ms)) {
          const err = new Error("Tautan verifikasi email tidak valid atau sudah kedaluwarsa.");
          err.status = 400;
          throw err;
        }
        const userRef = ref("users", tokenDoc.user_id);
        const userSnap = await tx.get(userRef);
        const user = userSnap.exists ? userSnap.data() : null;
        if (!user || user.status === "nonaktif") {
          const err = new Error("Akun tidak ditemukan atau tidak aktif.");
          err.status = 403;
          throw err;
        }
        if (tokenDoc.email && String(tokenDoc.email).toLowerCase() !== String(user.email || "").toLowerCase()) {
          const err = new Error("Tautan verifikasi tidak cocok dengan email akun saat ini. Minta tautan baru.");
          err.status = 400;
          throw err;
        }
        tx.update(userRef, { email_verified: true, email_verified_at: now() });
        tx.update(tokenRef, { used: true, used_at: now() });
        return user.id;
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    invalidateUserCache(verifiedUserId);
    res.json({ ok: true, message: "Email berhasil diverifikasi." });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;