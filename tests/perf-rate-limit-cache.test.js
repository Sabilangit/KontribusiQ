const assert = require("node:assert/strict");
const test = require("node:test");
const { Timestamp } = require("firebase-admin/firestore");

const {
  createAppLimiters,
  createMemoryRateLimitStore,
} = require("../lib/rate-limit");
const { createUserCache, createRequireLogin } = require("../lib/auth-middleware");
const FirestoreSessionStore = require("../lib/session-store");

function countingStore() {
  const inner = createMemoryRateLimitStore();
  const store = {
    calls: 0,
    keys: [],
    async increment(key, windowMs) {
      store.calls += 1;
      store.keys.push(key);
      return inner.increment(key, windowMs);
    },
  };
  return store;
}

async function jalankanLimiter(middleware, req) {
  const hasil = { status: null, lanjut: false, headers: {} };
  const res = {
    setHeader(k, v) { hasil.headers[k] = v; },
    status(code) {
      hasil.status = code;
      return { json() { return this; } };
    },
  };
  await middleware(req, res, () => { hasil.lanjut = true; });
  return hasil;
}

test("limiter GET memakai store baca dan tetap 429 setelah batas; login/tulis/ekspor tetap store bersama", async () => {
  const bersama = countingStore();
  const baca = countingStore();
  const limiters = createAppLimiters({ store: bersama, readStore: baca });
  const reqUser = () => ({ user: { id: 7 }, ip: "203.0.113.9", body: {} });

  // dashboardUser: batas 60/menit.
  for (let i = 0; i < 60; i += 1) {
    const r = await jalankanLimiter(limiters.dashboardUser, reqUser());
    assert.equal(r.lanjut, true, `permintaan GET ke-${i + 1} lolos`);
  }
  const ditolak = await jalankanLimiter(limiters.dashboardUser, reqUser());
  assert.equal(ditolak.status, 429);
  assert.ok(ditolak.headers["Retry-After"]);
  assert.equal(baca.calls, 61);
  assert.equal(bersama.calls, 0, "GET tidak menyentuh store bersama/Firestore");

  // Limiter lain tidak ikut pindah ke memori baca.
  await jalankanLimiter(limiters.loginIp, { ip: "203.0.113.9", body: {} });
  await jalankanLimiter(limiters.taskMutateUser, reqUser());
  await jalankanLimiter(limiters.reportExportUser, reqUser());
  await jalankanLimiter(limiters.ratingUser, reqUser());
  assert.equal(bersama.calls, 4);
  assert.deepEqual(
    bersama.keys.map((k) => k.split(":")[0]),
    ["login_ip", "task_mutate", "report_export", "rating_user"]
  );

  // Semua limiter GET terautentikasi lain juga di store baca.
  for (const nama of ["searchUser", "projectListUser", "reportViewUser", "avatarUser", "screenshotUser", "notifikasiUser"]) {
    const sebelum = baca.calls;
    const r = await jalankanLimiter(limiters[nama], reqUser());
    assert.equal(r.lanjut, true, nama);
    assert.equal(baca.calls, sebelum + 1, nama);
  }
  assert.equal(bersama.calls, 4);
});

test("limiter GET bawaan (tanpa store suntikan) berjalan di memori, bukan Firestore", async () => {
  const limiters = createAppLimiters();
  const idUnik = 900000 + Math.floor(Math.random() * 90000);
  const r = await jalankanLimiter(limiters.dashboardUser, { user: { id: idUnik }, ip: "203.0.113.10", body: {} });
  assert.equal(r.lanjut, true);
  assert.equal(r.status, null);
});

test("cache user 5 detik: satu bacaan, invalidasi dan kedaluwarsa memaksa bacaan baru", async () => {
  let bacaan = 0;
  let peran = "mahasiswa";
  let waktu = 1000;
  const cache = createUserCache(
    async () => {
      bacaan += 1;
      return { id: 3, nama: "Budi", role: peran, status: "aktif", session_version: 1 };
    },
    { ttlMs: 5000, now: () => waktu }
  );

  const a = await cache.get(3);
  a.role = "admin"; // mutasi salinan tidak boleh mencemari cache
  const b = await cache.get(3);
  assert.equal(b.role, "mahasiswa");
  assert.equal(bacaan, 1);

  // Perubahan peran + invalidasi eksplisit (jalur admin di instance ini): seketika.
  peran = "dosen";
  cache.invalidate(3);
  assert.equal((await cache.get(3)).role, "dosen");
  assert.equal(bacaan, 2);

  // Tanpa invalidasi (instance lain): berlaku setelah TTL, tidak lebih lama.
  peran = "admin";
  waktu += 4999;
  assert.equal((await cache.get(3)).role, "dosen");
  waktu += 2;
  assert.equal((await cache.get(3)).role, "admin");
  assert.equal(bacaan, 3);

  cache.invalidate(); // tanpa argumen: kosongkan semua (hook admin)
  await cache.get(3);
  assert.equal(bacaan, 4);
});

test("requireLogin tetap menolak revokasi: session_version, nonaktif, peran terbaca dari record terbaru", async () => {
  let record = { id: 5, nama: "Sari", email: "s@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 2 };
  const requireLogin = createRequireLogin({ get: async () => record });

  async function coba(sessionVersion) {
    const req = { session: { userId: 5, sessionVersion, destroy(cb) { cb(); } } };
    const hasil = { status: null, lanjut: false };
    const res = {
      clearCookie() {},
      status(code) { hasil.status = code; return { json() { return this; } }; },
    };
    await requireLogin(req, res, () => { hasil.lanjut = true; });
    return { ...hasil, user: req.user };
  }

  assert.equal((await coba(2)).lanjut, true);
  // logout-all menaikkan session_version: sesi lama ditolak.
  record = { ...record, session_version: 3 };
  assert.equal((await coba(2)).status, 401);
  assert.equal((await coba(3)).lanjut, true);
  // Akun dinonaktifkan: ditolak.
  record = { ...record, status: "nonaktif" };
  assert.equal((await coba(3)).status, 403);
  // Perubahan peran terbaca apa adanya.
  record = { ...record, status: "aktif", role: "dosen" };
  assert.equal((await coba(3)).user.role, "dosen");
});

test("cache sesi opt-in: get kedua tanpa bacaan DB, destroy (logout) menginvalidasi seketika", async () => {
  const docs = new Map();
  let bacaan = 0;
  const fakeDb = {
    collection: () => ({
      doc: (id) => ({
        async get() {
          bacaan += 1;
          const data = docs.get(id);
          return { exists: Boolean(data), data: () => data };
        },
        async set(data) { docs.set(id, data); },
        async delete() { docs.delete(id); },
        async update(patch) { docs.set(id, { ...docs.get(id), ...patch }); },
      }),
    }),
    async runTransaction(fn) {
      return fn({ async get(ref) { return ref.get(); }, delete(ref) { return ref.delete(); } });
    },
  };
  const store = new FirestoreSessionStore(fakeDb, { cacheTtlMs: 5000 });
  const panggil = (fn) => new Promise((resolve, reject) => fn((err, val) => (err ? reject(err) : resolve(val))));

  await panggil((cb) => store.set("sid-1", { userId: 9, sessionVersion: 1, cookie: { originalMaxAge: 60000 } }, cb));
  const pertama = await panggil((cb) => store.get("sid-1", cb));
  assert.equal(pertama.userId, 9);
  const bacaanSetelahSet = bacaan;
  await panggil((cb) => store.get("sid-1", cb));
  await panggil((cb) => store.get("sid-1", cb));
  assert.equal(bacaan, bacaanSetelahSet, "get berulang dilayani cache, bukan Firestore");

  await panggil((cb) => store.destroy("sid-1", cb));
  const sesudahLogout = await panggil((cb) => store.get("sid-1", cb));
  assert.equal(sesudahLogout, null, "logout di instance ini langsung membatalkan cache sesi");
});

// Penanda bahwa Timestamp memang dipakai bentuk dokumen sesi produksi.
test("dokumen sesi kedaluwarsa tidak dilayani dari cache", async () => {
  const docs = new Map([
    ["sid-x", { userId: 1, session: { userId: 1 }, expiresAt: Timestamp.fromMillis(Date.now() - 1000) }],
  ]);
  const fakeDb = {
    collection: () => ({
      doc: (id) => ({
        async get() {
          const data = docs.get(id);
          return { exists: Boolean(data), data: () => data };
        },
        async delete() { docs.delete(id); },
      }),
    }),
    async runTransaction(fn) {
      return fn({
        async get(ref) { return ref.get(); },
        delete(ref) { docs.delete("sid-x"); },
      });
    },
  };
  const store = new FirestoreSessionStore(fakeDb, { cacheTtlMs: 5000 });
  const val = await new Promise((resolve, reject) =>
    store.get("sid-x", (err, v) => (err ? reject(err) : resolve(v)))
  );
  assert.equal(val, null);
});

// Race invalidasi vs pembacaan berjalan: record basi yang sedang dibaca saat
// invalidasi terjadi tidak boleh ditulis ke cache sesudahnya.
test("cache user: invalidasi saat pembacaan berjalan mencegah record basi ter-cache", async () => {
  let peran = "mahasiswa";
  let bacaan = 0;
  let lepasBacaan;
  const cache = createUserCache(async () => {
    bacaan += 1;
    const hasil = { id: 8, nama: "Dina", role: peran, status: "aktif", session_version: 1 };
    if (bacaan === 1) await new Promise((resolve) => { lepasBacaan = resolve; });
    return hasil;
  });

  const berjalan = cache.get(8);
  peran = "dosen"; // perubahan + invalidasi di tengah pembacaan
  cache.invalidate(8);
  lepasBacaan();
  assert.equal((await berjalan).role, "mahasiswa", "pemanggil berjalan menerima hasil bacaannya");

  // Pembacaan berikutnya wajib membaca ulang, bukan record basi dari race.
  assert.equal((await cache.get(8)).role, "dosen");
  assert.equal(bacaan, 2);
  // Dan hasil segar itu ter-cache seperti biasa.
  assert.equal((await cache.get(8)).role, "dosen");
  assert.equal(bacaan, 2);

  // Epoch global: invalidate() tanpa argumen juga membatalkan penulisan berjalan.
  let lepasKedua;
  const cache2 = createUserCache(async () => {
    const hasil = { id: 9, role: peran };
    await new Promise((resolve) => { lepasKedua = resolve; });
    return hasil;
  });
  const berjalan2 = cache2.get(9);
  cache2.invalidate();
  lepasKedua();
  await berjalan2;
  peran = "admin";
  const ketiga = cache2.get(9);
  lepasKedua();
  assert.equal((await ketiga).role, "admin", "sesudah invalidate() global pembacaan berikutnya segar");
});

test("cache sesi: SESSION_CACHE_TTL_MS di-clamp maks 15000", () => {
  const fakeDb = { collection: () => ({ doc: () => ({}) }) };
  assert.equal(new FirestoreSessionStore(fakeDb, { cacheTtlMs: 60 * 60 * 1000 }).cacheTtlMs, 15000);
  assert.equal(new FirestoreSessionStore(fakeDb, { cacheTtlMs: 5000 }).cacheTtlMs, 5000);
  assert.equal(new FirestoreSessionStore(fakeDb, { cacheTtlMs: -5 }).cacheTtlMs, 0);
  assert.equal(FirestoreSessionStore.MAX_CACHE_TTL_MS, 15000);
});

// Reset UT sandbox membuat ulang akun scope: cache user wajib dikosongkan
// sesudah reset, baik lewat route reset maupun jalur logout yang mereset scope.
test("reset UT sandbox menginvalidasi seluruh cache user sesudah reset", async (t) => {
  const express = require("express");
  const { listen } = require("./mock-store.helper");
  const utSandboxModule = require("../routes/ut-sandbox");

  const urutan = [];
  const app = express();
  app.use(express.json());
  app.use("/api/ut-sandbox", utSandboxModule.createUtSandboxRouter({
    resetUtSandbox: async ({ scope }) => { urutan.push(`reset:${scope}`); return { ok: true, scope }; },
    invalidateUserCache: () => { urutan.push("invalidate"); },
  }));
  const base = await listen(t, app);

  const sebelum = process.env.UT_RESET_SECRET;
  process.env.UT_RESET_SECRET = "kunci-uji";
  t.after(() => {
    if (sebelum === undefined) delete process.env.UT_RESET_SECRET;
    else process.env.UT_RESET_SECRET = sebelum;
  });
  const res = await fetch(`${base}/api/ut-sandbox/reset`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-ut-reset-key": "kunci-uji" },
    body: JSON.stringify({ scope: "anggota" }),
  });
  assert.equal(res.status, 200);
  assert.deepEqual(urutan, ["reset:anggota", "invalidate"]);

  // Reset yang gagal di tengah jalan bisa sudah membuat ulang sebagian
  // akun: invalidasi tetap jalan (finally) walau responsnya 500.
  const urutanGagal = [];
  const appGagal = express();
  appGagal.use(express.json());
  appGagal.use("/api/ut-sandbox", utSandboxModule.createUtSandboxRouter({
    resetUtSandbox: async ({ scope }) => { urutanGagal.push(`reset:${scope}`); throw new Error("gagal di tengah"); },
    invalidateUserCache: () => { urutanGagal.push("invalidate"); },
  }));
  const baseGagal = await listen(t, appGagal);
  const resGagal = await fetch(`${baseGagal}/api/ut-sandbox/reset`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-ut-reset-key": "kunci-uji" },
    body: JSON.stringify({ scope: "anggota" }),
  });
  assert.equal(resGagal.status, 500);
  assert.deepEqual(urutanGagal, ["reset:anggota", "invalidate"]);

  // Jalur logout/logout-all (maybeResetUtSandboxForUser) mengosongkan seluruh
  // cache, bukan hanya user yang logout, karena semua akun scope dibuat ulang.
  const fs = require("node:fs");
  const path = require("node:path");
  const auth = fs.readFileSync(path.join(__dirname, "..", "routes", "auth.js"), "utf8");
  const blok = auth.slice(auth.indexOf("async function maybeResetUtSandboxForUser"));
  assert.match(
    blok.slice(0, blok.indexOf("return { reset: true")),
    /await effectiveResetUtSandboxScope\(scope\);[\s\S]*\} finally \{[\s\S]*invalidateUserCache\(\);/,
    "reset scope saat logout menginvalidasi cache di finally (termasuk reset gagal sebagian)"
  );
});
