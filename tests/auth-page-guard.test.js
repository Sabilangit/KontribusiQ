process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createAuthPageGuard } = require("../lib/auth-middleware");

function jalankan(guard, req) {
  return new Promise((resolve, reject) => {
    const hasil = { headers: {}, redirect: null, next: false };
    const res = {
      setHeader: (k, v) => { hasil.headers[k] = v; },
      redirect: (status, tujuan) => { hasil.redirect = { status, tujuan }; resolve(hasil); },
    };
    guard(req, res, (err) => {
      if (err) return reject(err);
      hasil.next = true;
      resolve(hasil);
    });
  });
}

test("auth page guard: sesi valid dialihkan, sesi dicabut/nonaktif dibersihkan tanpa pantulan", async () => {
  const users = {
    1: { id: 1, status: "aktif", session_version: 2 },
    2: { id: 2, status: "nonaktif", session_version: 1 },
  };
  let dibersihkan = 0;
  const guard = createAuthPageGuard({
    get: async (_col, id) => users[id] || null,
    clearSession: async () => { dibersihkan++; },
  });
  const req = (userId, sessionVersion) => ({
    method: "GET",
    path: "/masuk.html",
    session: userId ? { userId, sessionVersion } : {},
  });

  // Belum login: halaman masuk disajikan.
  assert.equal((await jalankan(guard, req(null))).next, true);
  // Sesi valid & versi cocok: ke dashboard.
  assert.deepEqual((await jalankan(guard, req(1, 2))).redirect, { status: 302, tujuan: "/dashboard" });
  // Versi sesi lama (dicabut): dibersihkan, halaman masuk disajikan (bukan pantulan).
  assert.equal((await jalankan(guard, req(1, 1))).next, true);
  // Akun nonaktif dan user hilang: sama.
  assert.equal((await jalankan(guard, req(2, 1))).next, true);
  assert.equal((await jalankan(guard, req(99, 1))).next, true);
  assert.equal(dibersihkan, 3);
  // Bukan halaman auth: lewat begitu saja.
  assert.equal((await jalankan(guard, { method: "GET", path: "/dashboard.html", session: { userId: 1 } })).next, true);
});
