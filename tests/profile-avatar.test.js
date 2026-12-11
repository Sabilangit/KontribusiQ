process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { Readable } = require("stream");
const bcrypt = require("bcryptjs");
const authRouter = require("../routes/auth");
const projectsRouter = require("../routes/projects");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
const { readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);
const JPG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);

function createMemoryStorage() {
  const objects = new Map();
  const destroyed = [];
  return {
    objects,
    destroyed,
    async upload(buffer, { publicId, format }) {
      objects.set(publicId, { buffer: Buffer.from(buffer), format });
      return { publicId, format };
    },
    async download(publicId) {
      const hit = objects.get(publicId);
      if (!hit) return null;
      return { stream: Readable.from([hit.buffer]) };
    },
    async destroy(publicId) {
      destroyed.push(publicId);
      objects.delete(publicId);
    },
  };
}

function setupAvatarApp(store, storage) {
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
    next();
  };

  return createMemoryApp((app) => {
    app.use("/api", authRouter.createRouter({ ...store, storage, requireLogin, limiters }));
    app.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin, limiters }));
  });
}

test("profile avatar upload, private proxy delivery, replace cleanup, delete, validation, and isolation", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Budi", email: "budi@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Siti", email: "siti@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
    },
  });
  const storage = createMemoryStorage();
  const baseUrl = await listen(t, setupAvatarApp(store, storage));

  // Unauthenticated blocked
  assert.equal((await fetch(`${baseUrl}/api/profile/avatar`)).status, 401);

  // Reject invalid magic bytes
  const badForm = new FormData();
  badForm.append("avatar", new Blob([Buffer.from("not-an-image")], { type: "image/png" }), "fake.png");
  const badRes = await fetch(`${baseUrl}/api/profile/avatar`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: badForm,
  });
  assert.equal(badRes.status, 400);

  // Upload valid PNG
  const form1 = new FormData();
  form1.append("avatar", new Blob([PNG_BYTES], { type: "image/png" }), "me.png");
  const up1 = await fetch(`${baseUrl}/api/profile/avatar`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: form1,
  });
  assert.equal(up1.status, 200);
  const body1 = await up1.json();
  assert.equal(body1.user.avatar_url, "/api/profile/avatar?v=1");
  assert.equal(storage.objects.size, 1);
  const firstPublicId = [...storage.objects.keys()][0];

  // GET streams authenticated user's own PNG bytes
  const get1 = await fetch(`${baseUrl}/api/profile/avatar`, { headers: { "x-user-id": "1" } });
  assert.equal(get1.status, 200);
  assert.equal(get1.headers.get("content-type"), "image/png");
  assert.equal(get1.headers.get("x-content-type-options"), "nosniff");
  assert.deepEqual(Buffer.from(await get1.arrayBuffer()), PNG_BYTES);

  // User 2 does not see User 1's avatar
  const getOther = await fetch(`${baseUrl}/api/profile/avatar`, { headers: { "x-user-id": "2" } });
  assert.equal(getOther.status, 404);

  // Replace with JPG -> increments version and cleans up old Cloudinary asset
  const form2 = new FormData();
  form2.append("avatar", new Blob([JPG_BYTES], { type: "image/jpeg" }), "me2.jpg");
  const up2 = await fetch(`${baseUrl}/api/profile/avatar`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: form2,
  });
  assert.equal(up2.status, 200);
  const body2 = await up2.json();
  assert.equal(body2.user.avatar_url, "/api/profile/avatar?v=2");
  assert.ok(storage.destroyed.includes(firstPublicId));
  assert.equal(storage.objects.size, 1);
  const secondPublicId = [...storage.objects.keys()][0];

  const get2 = await fetch(`${baseUrl}/api/profile/avatar`, { headers: { "x-user-id": "1" } });
  assert.equal(get2.status, 200);
  assert.equal(get2.headers.get("content-type"), "image/jpeg");
  assert.deepEqual(Buffer.from(await get2.arrayBuffer()), JPG_BYTES);

  // Delete avatar -> clears avatar_url, destroys Cloudinary object, GET returns 404
  const delRes = await fetch(`${baseUrl}/api/profile/avatar`, {
    method: "DELETE",
    headers: { "x-user-id": "1" },
  });
  assert.equal(delRes.status, 200);
  const delBody = await delRes.json();
  assert.equal(delBody.user.avatar_url, null);
  assert.ok(storage.destroyed.includes(secondPublicId));
  assert.equal(storage.objects.size, 0);

  const getAfterDel = await fetch(`${baseUrl}/api/profile/avatar`, { headers: { "x-user-id": "1" } });
  assert.equal(getAfterDel.status, 404);
});

test("PATCH /api/profile saves optional academic identity fields with length validation", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Budi", email: "budi@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
    },
  });
  const baseUrl = await listen(t, setupAvatarApp(store, createMemoryStorage()));

  const okRes = await fetch(`${baseUrl}/api/profile`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({
      nama: "Budi Santoso",
      nim: "2301010042",
      prodi: "Teknik Informatika",
      bio: "Fokus di frontend dan UI/UX.",
    }),
  });
  assert.equal(okRes.status, 200);
  const okBody = await okRes.json();
  assert.equal(okBody.user.nama, "Budi Santoso");
  assert.equal(okBody.user.nim, "2301010042");
  assert.equal(okBody.user.prodi, "Teknik Informatika");
  assert.equal(okBody.user.bio, "Fokus di frontend dan UI/UX.");

  // Reject over-long bio
  const badRes = await fetch(`${baseUrl}/api/profile`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ nama: "Budi", bio: "x".repeat(241) }),
  });
  assert.equal(badRes.status, 400);
});

test("scoped /api/users/:userId/avatar allows teammates, assigned dosen, and admin while blocking outsiders", async (t) => {
  const storage = createMemoryStorage();
  await storage.upload(PNG_BYTES, { publicId: "kontribusiq/avatars/u_1_abc", format: "png" });

  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua A", email: "a@x.com", role: "mahasiswa", status: "aktif", avatar_cloudinary_id: "kontribusiq/avatars/u_1_abc", avatar_format: "png", avatar_version: 3 },
      2: { id: 2, nama: "Teman Proyek", email: "b@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Mahasiswa Luar", email: "c@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Dosen Pengampu", email: "d1@x.com", role: "dosen", status: "aktif" },
      5: { id: 5, nama: "Dosen Lain", email: "d2@x.com", role: "dosen", status: "aktif" },
      6: { id: 6, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: 4, aktif: true },
      11: { id: 11, kode: "IF102", nama: "Basdat", dosen_id: 5, aktif: true },
    },
    projects: {
      100: { id: 100, nama: "Proyek Tim A", deskripsi: "", deadline: null, course_id: 10, created_by: 1 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
    },
  });

  const baseUrl = await listen(t, setupAvatarApp(store, storage));

  // Project detail exposes avatar_url for member 1 and null for member 2
  const projRes = await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "2" } });
  assert.equal(projRes.status, 200);
  const projData = await projRes.json();
  const m1 = projData.anggota.find((m) => m.id === 1);
  const m2 = projData.anggota.find((m) => m.id === 2);
  assert.equal(m1.avatar_url, "/api/users/1/avatar?v=3");
  assert.equal(m2.avatar_url, null);

  // Teammate, assigned dosen, and admin can fetch member 1's avatar
  assert.equal((await fetch(`${baseUrl}/api/users/1/avatar`, { headers: { "x-user-id": "2" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/users/1/avatar`, { headers: { "x-user-id": "4" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/users/1/avatar`, { headers: { "x-user-id": "6" } })).status, 200);

  // Outsider student and unrelated dosen receive 404
  assert.equal((await fetch(`${baseUrl}/api/users/1/avatar`, { headers: { "x-user-id": "3" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/users/1/avatar`, { headers: { "x-user-id": "5" } })).status, 404);
});

test("profil page exposes interactive avatar cropper dialog and controls", () => {
  const html = readFrontend("profil.html");
  const page = readFrontend("Main.svelte", "profil");

  assert.match(html, /id="dlgCropAvatar"/);
  assert.match(html, /id="cropCanvas"/);
  assert.match(html, /id="cropZoom"/);
  assert.match(html, /id="simpanCropAvatar"/);
  assert.match(html, /id="profilStats"/);
  assert.match(html, /id="pwMeter"/);
  assert.match(html, /id="prefTema"/);
  assert.match(page, /selectedTheme === theme\.key/);
  assert.match(page, /selectedAccent === accent\.key/);
  assert.match(page, /passwordStrength\.label/);
  assert.match(page, /onsubmit=\{changePassword\}/);
  assert.match(page, /onsubmit=\{saveProfile\}/);
  assert.match(page, /onsubmit=\{changeEmail\}/);
  assert.match(page, /api\("\/api\/profile\/email"/);
  assert.match(page, /id="toggleEmailHarian"/);
  assert.match(page, /profileBio\.length\}\/240/);
  assert.match(page, /initializeProfile\(\)/);
  assert.match(page, /exportCropBlob/);
  assert.match(page, /onclick=\{saveAvatar\}/);
  assert.match(page, /onclick=\{deleteAvatar\}/);
  assert.match(page, /onpointerdown=\{startCropDrag\}/);
  assert.match(page, /MAX_SOURCE_BYTES/);
  assert.doesNotMatch(page, /kontribusiq:profile-user/);
  assert.match(html, /id="btnGantiEmail"/);
  assert.match(html, /id="dlgGantiEmail"/);
});

test("PATCH /api/profile/email atomically swaps unique email, resets verification, blocks old token, and auto-sends verification", async (t) => {
  const hash = await bcrypt.hash("rahasia123", 4);
  const oldKey = Buffer.from("asal@invalid.local").toString("base64url");
  const otherKey = Buffer.from("oranglain@kampus.ac.id").toString("base64url");
  const sentEmails = [];
  const memMailer = {
    isEmailConfigured: () => true,
    async sendEmail(payload) {
      sentEmails.push(payload);
      return { sent: true, provider: "smtp" };
    },
  };

  const store = createMockStore({
    users: {
      1: {
        id: 1,
        nama: "Budi Santoso",
        email: "asal@invalid.local",
        password_hash: hash,
        role: "mahasiswa",
        status: "aktif",
        email_verified: true,
        session_version: 1,
      },
      2: {
        id: 2,
        nama: "Siti Aminah",
        email: "oranglain@kampus.ac.id",
        password_hash: hash,
        role: "mahasiswa",
        status: "aktif",
        email_verified: true,
        session_version: 1,
      },
    },
    _unique_users: {
      [oldKey]: { id: 1 },
      [otherKey]: { id: 2 },
    },
    _email_verifications: {},
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
    next();
  };

  const app = createMemoryApp((a) => {
    a.use("/api", authRouter.createRouter({ ...store, mailer: memMailer, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  // 1. Password salah ditolak 400
  let res = await fetch(`${baseUrl}/api/profile/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ email_baru: "budi.asli@gmail.com", password: "salahpassword" }),
  });
  assert.equal(res.status, 400);

  // 2. Email sudah dipakai user lain ditolak 409
  res = await fetch(`${baseUrl}/api/profile/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ email_baru: "oranglain@kampus.ac.id", password: "rahasia123" }),
  });
  assert.equal(res.status, 409);

  // 3. Email sama dengan saat ini ditolak 400
  res = await fetch(`${baseUrl}/api/profile/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ email_baru: "asal@invalid.local", password: "rahasia123" }),
  });
  assert.equal(res.status, 400);

  // Simpan token verifikasi palsu milik email lama untuk uji proteksi stale token
  const staleRaw = "a".repeat(64);
  const crypto = require("crypto");
  const staleHash = crypto.createHash("sha256").update(staleRaw).digest("hex");
  await store.put("_email_verifications", staleHash, {
    token_hash: staleHash,
    user_id: 1,
    email: "asal@invalid.local",
    used: false,
    expires_at_ms: Date.now() + 60_000,
  });

  // 4. Ganti email valid -> sukses, _unique_users ditukar atomik, status verifikasi reset, email verifikasi terkirim
  res = await fetch(`${baseUrl}/api/profile/email`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ email_baru: "Budi.Asli@gmail.com", password: "rahasia123", kirim_verifikasi: true }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.verification_sent, true);
  assert.equal(body.user.email, "budi.asli@gmail.com");
  assert.equal(body.user.email_verified, false);

  const saved = await store.get("users", 1);
  assert.equal(saved.email, "budi.asli@gmail.com");
  assert.equal(saved.email_verified, false);

  const newKey = Buffer.from("budi.asli@gmail.com").toString("base64url");
  assert.equal(await store.get("_unique_users", oldKey), null);
  assert.deepEqual(await store.get("_unique_users", newKey), { id: 1 });

  // 5. Token verifikasi untuk email lama ditolak 400
  res = await fetch(`${baseUrl}/api/verify-email/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: staleRaw }),
  });
  assert.equal(res.status, 400);

  // 6. Token verifikasi baru yang dikirim ke email baru berhasil memverifikasi akun
  assert.equal(sentEmails.length, 1);
  assert.equal(sentEmails[0].to, "budi.asli@gmail.com");
  const match = sentEmails[0].text.match(/verify_token=([a-f0-9]{64})/i);
  assert.ok(match, "Verification email should include a 64-hex verify_token");
  res = await fetch(`${baseUrl}/api/verify-email/confirm`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: match[1] }),
  });
  assert.equal(res.status, 200);
  const afterVerify = await store.get("users", 1);
  assert.equal(afterVerify.email_verified, true);
});
