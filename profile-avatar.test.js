process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { Readable } = require("node:stream");
const authRouter = require("./auth");
const { createAppLimiters, createMemoryRateLimitStore } = require("./rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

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

test("profil page exposes interactive avatar cropper dialog and controls", () => {
  const html = fs.readFileSync(path.join(__dirname, "public", "profil.html"), "utf8");
  const js = fs.readFileSync(path.join(__dirname, "public", "profil.js"), "utf8");

  assert.match(html, /id="dlgCropAvatar"/);
  assert.match(html, /id="cropCanvas"/);
  assert.match(html, /id="cropZoom"/);
  assert.match(html, /id="simpanCropAvatar"/);
  assert.match(html, /id="profilStats"/);
  assert.match(html, /id="pwMeter"/);
  assert.match(html, /id="prefTema"/);
  assert.match(js, /eksporCropBlob/);
  assert.match(js, /pointerdown/);
});
