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
