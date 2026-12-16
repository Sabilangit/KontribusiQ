if (!process.env.FIRESTORE_EMULATOR_HOST) {
  throw new Error("firestore-emulator.integration.js harus dijalankan menggunakan Firestore Emulator.");
}
process.env.FIREBASE_PROJECT_ID = "test-project";
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "emulator-integration-secret-0123456789abcdef";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const http = require("node:http");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const express = require("express");
const ExcelJS = require("exceljs");
const { Timestamp } = require("firebase-admin/firestore");
const app = require("../server");
const store = require("../lib/store");
const FirestoreSessionStore = require("../lib/session-store");
const { createFirestoreRateLimitStore, createRateLimiter } = require("../lib/rate-limit");

async function clearEmulator() {
  const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/test-project/databases/(default)/documents`;
  const res = await fetch(url, { method: "DELETE" });
  assert.equal(res.status, 200, "Gagal membersihkan Firestore Emulator");
}

async function startRealServer(t) {
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => server.close(resolve)));
  await new Promise((resolve) => server.once("listening", resolve));
  return `http://127.0.0.1:${server.address().port}`;
}

function rawHttpGet(baseUrl, rawPath) {
  const target = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      { hostname: target.hostname, port: target.port, path: rawPath, method: "GET" },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

function createAgent(baseUrl) {
  let cookie = "";
  return async function req(urlPath, { method = "GET", body, headers = {}, skipCsrf = false } = {}) {
    const h = { ...headers };
    const upperMethod = String(method || "GET").toUpperCase();
    const hasXrw = Object.keys(h).some((k) => k.toLowerCase() === "x-requested-with");
    if (!skipCsrf && !hasXrw && !["GET", "HEAD", "OPTIONS"].includes(upperMethod)) {
      h["x-requested-with"] = "fetch";
    }
    if (cookie) h.cookie = cookie;
    let payload = body;
    if (body && typeof body === "object" && !(body instanceof FormData) && !Buffer.isBuffer(body)) {
      h["content-type"] = "application/json";
      payload = JSON.stringify(body);
    }
    const res = await fetch(`${baseUrl}${urlPath}`, { method, headers: h, body: payload, redirect: "manual" });
    const setCookie = res.headers.get("set-cookie");
    if (setCookie) cookie = setCookie.split(";")[0];
    return res;
  };
}

test.beforeEach(async () => {
  await clearEmulator();
});

test("real server.js: headers, CSP, static blocks, register/login, session revocation & logout on Firestore Emulator", async (t) => {
  const baseUrl = await startRealServer(t);

  // Blocked stray static paths (case-insensitive, URL-encoded, slash/dot normalization, malformed encoding)
  const blockedVariants = [
    "/namafile.txt",
    "/NAMAFILE.TXT",
    "/%6eamafile.txt",
    "/masuk.htm",
    "/MASUK.HTM",
    "//namafile.txt",
    "//masuk.htm",
    "/./namafile.txt",
    "/%2e/namafile.txt",
    "/%2fnamafile.txt",
    "/%5cnamafile.txt",
    "/sub/../namafile.txt",
    "/namafile.txt/",
    "/namafile.txt?x=1",
    "/namafile.txt.",
    "/namafile.txt%20",
    "/%ZZnamafile.txt",
  ];
  for (const variant of blockedVariants) {
    const blocked = await rawHttpGet(baseUrl, variant);
    assert.equal(blocked.status, 404, `Expected 404 on real server.js for ${variant}`);
    assert.equal(blocked.text, "", `Expected empty body on real server.js for ${variant}`);
  }

  // CSP & Security Headers on public page
  const page = await fetch(`${baseUrl}/masuk.html`);
  assert.equal(page.status, 200);
  assert.equal(page.headers.get("x-powered-by"), null);
  assert.equal(page.headers.get("x-frame-options"), "DENY");
  assert.equal(page.headers.get("x-content-type-options"), "nosniff");
  assert.match(page.headers.get("content-security-policy"), /script-src 'self'[^;]*; style-src 'self'/);

  // Register student on Device 1, verify duplicate 409 & _unique_users in Firestore
  const d1 = createAgent(baseUrl);
  const regRes = await d1("/api/register", {
    method: "POST",
    body: { nama: "Ayu Emulator", email: "Ayu@Test.com", password: "Password123" },
  });
  assert.equal(regRes.status, 201);
  assert.equal(regRes.headers.get("cache-control"), "no-store");
  const regBody = await regRes.json();
  assert.equal(regBody.user.role, "mahasiswa");
  assert.equal(regBody.user.email, "ayu@test.com");

  const dupReg = await createAgent(baseUrl)("/api/register", {
    method: "POST",
    body: { nama: "Duplikat", email: "ayu@test.com", password: "Password123" },
  });
  assert.equal(dupReg.status, 409);

  // Login Device 2 -> 2 active sessions exist in Firestore _sessions (consume body so express-session finishes save)
  const d2 = createAgent(baseUrl);
  const d2Login = await d2("/api/login", { method: "POST", body: { email: "ayu@test.com", password: "Password123" } });
  assert.equal(d2Login.status, 200);
  await d2Login.json();
  const sessionsBefore = await store.list("_sessions");
  assert.equal(sessionsBefore.length, 2);
  for (const s of sessionsBefore) {
    assert.equal(s.userId, regBody.user.id);
    assert.ok(s.expiresAt instanceof Timestamp);
  }

  // CSRF rejects cross-origin POST on real server
  const csrfFail = await fetch(`${baseUrl}/api/logout`, {
    method: "POST",
    headers: { origin: "https://evil.example" },
  });
  assert.equal(csrfFail.status, 403);

  // Change password on Device 1 -> revokes Device 2 session in Firestore
  const pwRes = await d1("/api/password", {
    method: "PATCH",
    body: { password_lama: "Password123", password_baru: "PasswordBaru123" },
  });
  assert.equal(pwRes.status, 200);
  assert.equal((await d1("/api/me")).status, 200);

  const d2Me = await d2("/api/me");
  assert.equal(d2Me.status, 401);
  assert.equal(d2Me.headers.get("cache-control"), "no-store");

  // Logout Device 1 deletes remaining _sessions doc in Firestore
  assert.equal((await d1("/api/logout", { method: "POST" })).status, 200);
  assert.equal((await d1("/api/me")).status, 401);
  assert.equal((await store.list("_sessions")).length, 0);
});

test("real FirestoreSessionStore handles expiration, missing cookie.expires, and concurrent refresh", async () => {
  const sessStore = new FirestoreSessionStore(store.db);
  const getSess = (id) => new Promise((resolve, reject) => sessStore.get(id, (e, val) => (e ? reject(e) : resolve(val))));
  const setSess = (id, val) => new Promise((resolve, reject) => sessStore.set(id, val, (e) => (e ? reject(e) : resolve())));
  const touchSess = (id, val) => new Promise((resolve, reject) => sessStore.touch(id, val, (e) => (e ? reject(e) : resolve())));

  await setSess("no-exp", { userId: 1, cookie: { originalMaxAge: -10 } });
  const doc = await store.get("_sessions", "no-exp");
  assert.ok(doc.expiresAt instanceof Timestamp);
  assert.ok(doc.expiresAt.toMillis() > Date.now());

  // Expired session is atomically removed from real Firestore on get()
  await store.db.collection("_sessions").doc("exp-1").set({
    userId: 1,
    session: { userId: 1 },
    expiresAt: Timestamp.fromMillis(Date.now() - 5000),
  });
  const gotExp = await getSess("exp-1");
  assert.equal(gotExp, null);
  assert.equal(await store.get("_sessions", "exp-1"), null);

  // SEC-H2: touch() on a missing/deleted session must NOT resurrect it in real Firestore
  await touchSess("missing-session-id", {
    userId: 42,
    cookie: { expires: new Date(Date.now() + 60000).toISOString() },
  });
  assert.equal(await store.get("_sessions", "missing-session-id"), null);

  // Stale initial get() read racing with concurrent touch() on real Firestore must NOT delete refreshed session
  await store.db.collection("_sessions").doc("race-refresh").set({
    userId: 42,
    session: { userId: 42, rev: 1 },
    expiresAt: Timestamp.fromMillis(Date.now() - 5000),
  });
  const origRunTransaction = store.db.runTransaction.bind(store.db);
  let triggeredTouch = false;
  store.db.runTransaction = async (fn, ...rest) => {
    if (!triggeredTouch) {
      triggeredTouch = true;
      await touchSess("race-refresh", {
        userId: 42,
        rev: 1,
        cookie: { expires: new Date(Date.now() + 60000).toISOString() },
      });
    }
    return origRunTransaction(fn, ...rest);
  };
  let gotRace;
  try {
    gotRace = await getSess("race-refresh");
  } finally {
    store.db.runTransaction = origRunTransaction;
  }
  assert.equal(triggeredTouch, true);
  assert.equal(gotRace.userId, 42);
  assert.equal(gotRace.rev, 1);
  const persistedRace = await store.get("_sessions", "race-refresh");
  assert.ok(persistedRace, "Refreshed session should not be deleted by stale read");
  assert.equal(persistedRace.session.rev, 1);
  assert.ok(persistedRace.expiresAt.toMillis() > Date.now());

  // Parallel active get() + set() + get() on real Firestore remains consistent
  await store.db.collection("_sessions").doc("race-live").set({
    userId: 42,
    session: { userId: 42, rev: 1 },
    expiresAt: Timestamp.fromMillis(Date.now() + 60000),
  });
  const [liveA, , liveB] = await Promise.all([
    getSess("race-live"),
    setSess("race-live", {
      userId: 42,
      rev: 2,
      cookie: { expires: new Date(Date.now() + 60000).toISOString() },
    }),
    getSess("race-live"),
  ]);
  assert.equal(liveA.userId, 42);
  assert.equal(liveB.userId, 42);
  const finalLive = await getSess("race-live");
  assert.equal(finalLive.rev, 2);
  const storedLive = await store.get("_sessions", "race-live");
  assert.equal(storedLive.session.rev, 2);
  assert.ok(storedLive.expiresAt.toMillis() > Date.now());
});

test("real FirestoreRateLimitStore enforces distributed 429 & sanitizes corrupted docs", async (t) => {
  const rlStore = createFirestoreRateLimitStore(store.db);
  const testApp = express();
  testApp.post(
    "/ping",
    createRateLimiter({ name: "emu_ping", windowMs: 60000, max: 3, store: rlStore, failClosed: true }),
    (req, res) => res.json({ ok: true })
  );
  const srv = testApp.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  await new Promise((resolve) => srv.once("listening", resolve));
  const url = `http://127.0.0.1:${srv.address().port}/ping`;

  for (let i = 0; i < 3; i++) {
    assert.equal((await fetch(url, { method: "POST" })).status, 200);
  }
  const limited = await fetch(url, { method: "POST" });
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("retry-after")) >= 1);

  const docs = await store.list("_rate_limits");
  assert.equal(docs.length, 1);
  assert.ok(docs[0].expiresAt instanceof Timestamp);

  // Corrupted negative/string count on the SAME document key cannot bypass limit on real Firestore
  const corruptKey = "emu_corrupt_same_key";
  let corruptWindowMs = 600000;
  if (corruptWindowMs - (Date.now() % corruptWindowMs) < 15000) corruptWindowMs = 900000;
  const first = await rlStore.increment(corruptKey, corruptWindowMs);
  assert.equal(first.count, 1);

  const keyHash = crypto.createHash("sha256").update(corruptKey).digest("hex").slice(0, 32);
  const beforeSnap = await store.db.collection("_rate_limits").get();
  const docsCountBefore = beforeSnap.size;
  const targetDoc = beforeSnap.docs.find((d) => d.id === keyHash);
  assert.ok(targetDoc, "Target rate-limit doc must exist in Firestore");
  assert.equal(targetDoc.data().count, 1);

  await targetDoc.ref.set({
    count: -100,
    expiresAt: Timestamp.fromMillis(Date.now() + corruptWindowMs),
    corruptMarker: "neg",
  });
  const afterNeg = await rlStore.increment(corruptKey, corruptWindowMs);
  assert.equal(afterNeg.count, 1);
  const afterNegDoc = await targetDoc.ref.get();
  assert.equal(afterNegDoc.exists, true);
  assert.equal(afterNegDoc.data().count, 1);
  assert.equal(afterNegDoc.data().corruptMarker, undefined);

  await targetDoc.ref.set({
    count: "invalid-str",
    expiresAt: Timestamp.fromMillis(Date.now() + corruptWindowMs),
    corruptMarker: "str",
  });
  const afterStr = await rlStore.increment(corruptKey, corruptWindowMs);
  assert.equal(afterStr.count, 1);
  const afterStrDoc = await targetDoc.ref.get();
  assert.equal(afterStrDoc.exists, true);
  assert.equal(afterStrDoc.data().count, 1);
  assert.equal(afterStrDoc.data().corruptMarker, undefined);

  const afterNext = await rlStore.increment(corruptKey, corruptWindowMs);
  assert.equal(afterNext.count, 2);
  assert.equal((await store.db.collection("_rate_limits").get()).size, docsCountBefore);

  // Real server.js login rate limit kicks in at 11th attempt (limit 10)
  const realBase = await startRealServer(t);
  for (let i = 0; i < 10; i++) {
    const res = await fetch(`${realBase}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-requested-with": "fetch" },
      body: JSON.stringify({ email: "rate@test.com", password: "wrongpassword" }),
    });
    assert.equal(res.status, 401);
  }
  const res11 = await fetch(`${realBase}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-requested-with": "fetch" },
    body: JSON.stringify({ email: "rate@test.com", password: "wrongpassword" }),
  });
  assert.equal(res11.status, 429);
  assert.ok(Number(res11.headers.get("retry-after")) >= 1);
});

test("real store.js: createUnique, createMany overwrite guard, update missing guard, getMany & >30-item listIn", async () => {
  const uniq1 = await store.createUnique("users", { nama: "U1", email: "uniq@test.com", role: "mahasiswa" }, "email");
  assert.ok(uniq1 && uniq1.id);
  const uniqDup = await store.createUnique("users", { nama: "U2", email: "uniq@test.com", role: "mahasiswa" }, "email");
  assert.equal(uniqDup, null);

  await assert.rejects(
    () => store.createMany([{ name: "projects", id: 1, data: { nama: "A" } }, { name: "projects", id: 1, data: { nama: "B" } }]),
    /Cannot insert then insert|INVALID_ARGUMENT|ALREADY_EXISTS/i
  );

  await store.create("projects", { nama: "Existing" }, 500);
  await assert.rejects(
    () => store.createMany([{ name: "projects", id: 500, data: { nama: "Overwrite" } }]),
    /ALREADY_EXISTS|already exists/i
  );

  await assert.rejects(() => store.update("projects", 9999, { nama: "Ghost" }), /NOT_FOUND|No document to update/i);

  // Seed 35 tasks and test listIn (>30 Firestore 'in' chunk limit) + getMany
  const writes = [];
  for (let i = 1; i <= 35; i++) {
    writes.push({ name: "tasks", id: i, data: { project_id: 2000 + i, judul: `T${i}` } });
  }
  await store.createMany(writes);

  const ids = Array.from({ length: 35 }, (_, i) => 2001 + i);
  const foundTasks = await store.listIn("tasks", "project_id", ids);
  assert.equal(foundTasks.length, 35);

  const taskMap = await store.getMany("tasks", [1, 15, 35, 999]);
  assert.equal(taskMap.size, 3);
  assert.equal(taskMap.get(35).judul, "T35");
});

test("end-to-end multi-role authorization, transactions, anonymity, scoring, and exports on real server.js + Firestore", async (t) => {
  const adminHash = await bcrypt.hash("AdminPass123", 8);
  await store.createUnique(
    "users",
    { nama: "Admin", email: "admin@test.com", password_hash: adminHash, role: "admin", status: "aktif", session_version: 1, created_at: store.now() },
    "email"
  );

  const baseUrl = await startRealServer(t);
  const admin = createAgent(baseUrl);
  const ketua = createAgent(baseUrl);
  const a1 = createAgent(baseUrl);
  const a2 = createAgent(baseUrl);
  const dosenA = createAgent(baseUrl);
  const dosenB = createAgent(baseUrl);

  assert.equal((await admin("/api/login", { method: "POST", body: { email: "admin@test.com", password: "AdminPass123" } })).status, 200);
  assert.equal((await ketua("/api/register", { method: "POST", body: { nama: "Ketua", email: "ketua@test.com", password: "Password123" } })).status, 201);
  assert.equal((await a1("/api/register", { method: "POST", body: { nama: "Anggota 1", email: "a1@test.com", password: "Password123" } })).status, 201);
  assert.equal((await a2("/api/register", { method: "POST", body: { nama: "Anggota 2", email: "a2@test.com", password: "Password123" } })).status, 201);

  const dARes = await (await admin("/api/admin/users", { method: "POST", body: { nama: "Dosen A", email: "da@test.com", password: "Password123" } })).json();
  const dBRes = await (await admin("/api/admin/users", { method: "POST", body: { nama: "Dosen B", email: "db@test.com", password: "Password123" } })).json();
  assert.equal((await dosenA("/api/login", { method: "POST", body: { email: "da@test.com", password: "Password123" } })).status, 200);
  assert.equal((await dosenB("/api/login", { method: "POST", body: { email: "db@test.com", password: "Password123" } })).status, 200);

  // Admin creates courses; atomic code swap; demoting assigned dosen blocked 409
  const c1 = (await (await admin("/api/admin/courses", { method: "POST", body: { kode: "IF101", nama: "RPL", dosen_id: dARes.user.id } })).json()).course;
  const c2 = (await (await admin("/api/admin/courses", { method: "POST", body: { kode: "IF102", nama: "Basdat", dosen_id: dBRes.user.id } })).json()).course;
  assert.equal((await admin(`/api/admin/courses/${c1.id}`, { method: "PATCH", body: { kode: "IF101X" } })).status, 200);
  assert.equal(await store.get("_unique_courses", Buffer.from("IF101").toString("base64url")), null);
  assert.deepEqual(await store.get("_unique_courses", Buffer.from("IF101X").toString("base64url")), { id: c1.id });
  assert.equal((await admin(`/api/admin/users/${dARes.user.id}/role`, { method: "PATCH", body: { role: "mahasiswa" } })).status, 409);

  // Ketua creates scoped project (c1) & legacy unscoped project (null) without phantom counter_project_members
  const p1 = (await (await ketua("/api/projects", { method: "POST", body: { nama: "=FormulaProj", course_id: c1.id } })).json()).project;
  const pLegacy = (await (await ketua("/api/projects", { method: "POST", body: { nama: "Proyek Lama" } })).json()).project;
  assert.equal(await store.get("_meta", "counter_project_members"), null);

  // Strict course scoping verified across /projects, /dashboard, /search, /report (course_id=null hidden from dosen)
  const dAList = await (await dosenA("/api/projects")).json();
  assert.deepEqual(dAList.projects.map((p) => p.id), [p1.id]);
  assert.equal((await dosenA(`/api/projects/${pLegacy.id}`)).status, 404);
  assert.equal((await dosenA(`/api/projects/${p1.id}`)).status, 200);
  assert.equal((await dosenB(`/api/projects/${p1.id}`)).status, 404);
  assert.equal((await dosenB(`/api/projects/${pLegacy.id}`)).status, 404);
  assert.deepEqual((await (await dosenB("/api/dashboard")).json()).proyek, []);
  assert.equal((await (await dosenB("/api/search?q=Formula")).json()).results.length, 0);
  assert.equal((await (await dosenA("/api/search?q=Formula")).json()).results.length, 1);
  assert.equal((await (await dosenA("/api/search?q=Proyek%20Lama")).json()).results.length, 0);
  // Dosen cannot mutate academic tasks even inside their own course project
  assert.equal((await dosenA(`/api/projects/${p1.id}/tasks`, {
    method: "POST",
    body: { judul: "Illegal", pic_id: 1, bobot: 2 },
  })).status, 403);

  // Add members & create task, atomic concurrent PATCH, progress duplicate guard & PIC lock
  assert.equal((await ketua(`/api/projects/${p1.id}/members`, { method: "POST", body: { email: "a1@test.com" } })).status, 201);
  assert.equal((await ketua(`/api/projects/${p1.id}/members`, { method: "POST", body: { email: "a2@test.com" } })).status, 201);
  const a1Me = (await (await a1("/api/me")).json()).user;
  const a2Me = (await (await a2("/api/me")).json()).user;

  const t1 = (await (await ketua(`/api/projects/${p1.id}/tasks`, {
    method: "POST",
    body: { judul: "+Task1", pic_id: a1Me.id, bobot: 5 },
  })).json()).tugas;

  const [tp1, tp2] = await Promise.all([
    ketua(`/api/projects/${p1.id}/tasks/${t1.id}`, { method: "PATCH", body: { bobot: 8 } }),
    ketua(`/api/projects/${p1.id}/tasks/${t1.id}`, { method: "PATCH", body: { deskripsi: "@Updated" } }),
  ]);
  assert.equal(tp1.status, 200);
  assert.equal(tp2.status, 200);
  const hist = await (await ketua(`/api/projects/${p1.id}/tasks/${t1.id}/history`)).json();
  assert.equal(hist.riwayat.length, 3); // dibuat + bobot + deskripsi

  assert.equal((await a1(`/api/projects/${p1.id}/tasks/${t1.id}/progress`, {
    method: "POST",
    body: { persen: 100, catatan: "=1+1" },
  })).status, 201);
  assert.equal((await a1(`/api/projects/${p1.id}/tasks/${t1.id}/progress`, {
    method: "POST",
    body: { persen: 100, catatan: "=1+1" },
  })).status, 409);
  assert.equal((await ketua(`/api/projects/${p1.id}/tasks/${t1.id}`, {
    method: "PATCH",
    body: { pic_id: a2Me.id },
  })).status, 409);

  // Concurrent rating upsert & 3-person anonymity check
  await Promise.all([
    ketua(`/api/projects/${p1.id}/ratings/${a1Me.id}`, { method: "PUT", body: { skor: 5 } }),
    a2(`/api/projects/${p1.id}/ratings/${a1Me.id}`, { method: "PUT", body: { skor: 2 } }),
  ]);
  const ketuaContrib = await (await ketua(`/api/projects/${p1.id}/contribution`)).json();
  const kRow = ketuaContrib.anggota.find((x) => x.id === a1Me.id);
  assert.equal(kRow.penilaian.tersembunyi_anonim, true);
  assert.equal(kRow.penilaian.rata_rata, null);

  const dosenContrib = await (await dosenA(`/api/projects/${p1.id}/contribution`)).json();
  const dRow = dosenContrib.anggota.find((x) => x.id === a1Me.id);
  assert.equal(dRow.penilaian.rata_rata, 3.5);
  assert.equal(dRow.penilaian.skor, 70);

  // Real PDF and sanitized XLSX from real Firestore data
  const pdfRes = await dosenA(`/api/projects/${p1.id}/report/pdf`);
  assert.equal(pdfRes.status, 200);
  assert.equal(Buffer.from(await pdfRes.arrayBuffer()).subarray(0, 5).toString("ascii"), "%PDF-");

  const xlsRes = await dosenA(`/api/projects/${p1.id}/report/excel`);
  assert.equal(xlsRes.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await xlsRes.arrayBuffer()));
  assert.equal(wb.getWorksheet("Tugas").getRow(2).getCell(1).value, "'+Task1");

  // Deactivating Anggota 1 revokes their active session immediately (first transfer any sole ketua if applicable),
  // while Ketua can STILL edit non-PIC fields of t1 OR recover PIC after a1Me becomes nonaktif,
  // and concurrent POST /progress + PATCH /tasks on an active task never commits an inconsistent pair
  const tConcurrent = (await (await ketua(`/api/projects/${p1.id}/tasks`, {
    method: "POST",
    body: { judul: "ConcurrentRace", pic_id: a2Me.id, bobot: 4 },
  })).json()).tugas;
  const [raceProg, raceSwap] = await Promise.all([
    a2(`/api/projects/${p1.id}/tasks/${tConcurrent.id}/progress`, {
      method: "POST",
      body: { persen: 35, catatan: "mulai kerja" },
    }),
    ketua(`/api/projects/${p1.id}/tasks/${tConcurrent.id}`, {
      method: "PATCH",
      body: { pic_id: a1Me.id },
    }),
  ]);
  // Serializability invariant: either progress saved (201) & swap blocked (409), OR swap saved (200) & progress rejected (403)
  assert.ok(
    (raceProg.status === 201 && raceSwap.status === 409) ||
      (raceSwap.status === 200 && raceProg.status === 403),
    `Unexpected concurrent outcome: prog=${raceProg.status}, swap=${raceSwap.status}`
  );

  const tInProg = (await (await ketua(`/api/projects/${p1.id}/tasks`, {
    method: "POST",
    body: { judul: "InProgressTask", pic_id: a1Me.id, bobot: 3 },
  })).json()).tugas;
  assert.equal((await a1(`/api/projects/${p1.id}/tasks/${tInProg.id}/progress`, {
    method: "POST",
    body: { persen: 50, catatan: "setengah" },
  })).status, 201);

  assert.equal((await admin(`/api/admin/users/${a1Me.id}/status`, { method: "PATCH", body: { status: "nonaktif" } })).status, 200);
  assert.equal((await a1("/api/me")).status, 401);
  assert.equal((await ketua(`/api/projects/${p1.id}/tasks/${t1.id}`, {
    method: "PATCH",
    body: { judul: "+Task1 Updated", pic_id: a1Me.id },
  })).status, 200);
  // REV-04: selesai task t1 rejects PIC change 409 even after a1Me becomes nonaktif
  assert.equal((await ketua(`/api/projects/${p1.id}/tasks/${t1.id}`, {
    method: "PATCH",
    body: { pic_id: a2Me.id },
  })).status, 409);
  // Recover in-progress task tInProg's PIC from nonaktif a1Me to active a2Me despite existing progress_logs
  const recoverRes = await ketua(`/api/projects/${p1.id}/tasks/${tInProg.id}`, {
    method: "PATCH",
    body: { pic_id: a2Me.id },
  });
  assert.equal(recoverRes.status, 200);
  assert.equal((await recoverRes.json()).tugas.pic_id, a2Me.id);
  const tInProgLogsAfter = await (await ketua(`/api/projects/${p1.id}/tasks/${tInProg.id}/progress`)).json();
  assert.equal(tInProgLogsAfter.progres[0].pengirim, "Anggota 1");

  assert.equal((await ketua(`/api/projects/${p1.id}/tasks`, {
    method: "POST",
    body: { judul: "Task Inactive PIC", pic_id: a1Me.id, bobot: 3 },
  })).status, 400);
  assert.equal((await admin(`/api/admin/projects/${pLegacy.id}/course`, {
    method: "PATCH",
    body: { course_id: c1.id },
  })).status, 200);
  assert.equal((await dosenB(`/api/projects/${pLegacy.id}`)).status, 404);
  assert.equal((await dosenA(`/api/projects/${pLegacy.id}`)).status, 200);
});

test("firestore.rules denies direct unauthenticated client access on Firestore Emulator", async () => {
  await store.create("users", { nama: "Secret", email: "s@test.com" }, 1);
  const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/test-project/databases/(default)/documents/users/1`;
  const res = await fetch(url);
  assert.equal(res.status, 403);
});

test("Stage 1-5 real Firestore Emulator: scalable admin queries, atomic leader transfer, and cross-role anonymity Excel export", async (t) => {
  const baseUrl = await startRealServer(t);
  const passwordHash = await bcrypt.hash("Password123!", 4);
  const fmtTs = (ms) => new Date(ms).toISOString().slice(0, 19).replace("T", " ");
  const nowMs = Date.now();

  const batch = store.db.batch();
  for (let i = 1; i <= 205; i++) {
    const pad = String(i).padStart(3, "0");
    let role = i % 10 === 0 ? "dosen" : "mahasiswa";
    let nama = `User ${pad}`;
    let email = `user${pad}@emu.test`;
    if (i === 1) {
      role = "admin";
      nama = "Admin Emulator";
      email = "admin@emu.test";
    } else if (i === 2) {
      role = "mahasiswa";
      nama = "Ketua Emulator";
      email = "ketua@emu.test";
    } else if (i === 3) {
      role = "mahasiswa";
      nama = "Mhs Tiga";
      email = "mhs3@emu.test";
    } else if (i === 4) {
      role = "mahasiswa";
      nama = "Mhs Empat";
      email = "mhs4@emu.test";
    } else if (i === 205) {
      role = "mahasiswa";
      nama = "Zara Emulator 205";
      email = "zara205@emu.test";
    }

    batch.set(store.db.collection("users").doc(String(i)), {
      id: i,
      nama,
      email,
      password_hash: passwordHash,
      role,
      status: "aktif",
      session_version: 1,
      created_at: fmtTs(nowMs - (206 - i) * 60000),
    });
  }
  batch.set(store.db.collection("_meta").doc("counter_users"), { value: 205 });
  await batch.commit();

  const admin = createAgent(baseUrl);
  const ketua = createAgent(baseUrl);
  const mhs3 = createAgent(baseUrl);
  const promotedDosen = createAgent(baseUrl);

  assert.equal((await admin("/api/login", { method: "POST", body: { email: "admin@emu.test", password: "Password123!" } })).status, 200);
  assert.equal((await ketua("/api/login", { method: "POST", body: { email: "ketua@emu.test", password: "Password123!" } })).status, 200);
  assert.equal((await mhs3("/api/login", { method: "POST", body: { email: "mhs3@emu.test", password: "Password123!" } })).status, 200);

  // 1. Stage 5 real Firestore queries (zero composite index errors)
  const summaryRes = await admin("/api/admin/users/summary");
  assert.equal(summaryRes.status, 200);
  const summary = await summaryRes.json();
  assert.equal(summary.counts.total, 205);
  assert.equal(summary.counts.admin, 1);
  assert.equal(summary.counts.dosen, 20);
  assert.equal(summary.counts.mahasiswa, 184);
  assert.equal(summary.terbaru.length, 5);
  assert.deepEqual(summary.terbaru.map((u) => u.id), [205, 204, 203, 202, 201]);

  let cursor = null;
  const pageSizes = [];
  const pagedIds = [];
  do {
    const res = await admin(`/api/admin/users?limit=50${cursor ? `&cursor=${cursor}` : ""}`);
    assert.equal(res.status, 200);
    const page = await res.json();
    pageSizes.push(page.users.length);
    pagedIds.push(...page.users.map((u) => u.id));
    cursor = page.has_more ? page.next_cursor : null;
  } while (cursor);
  assert.deepEqual(pageSizes, [50, 50, 50, 50, 5]);
  assert.equal(pagedIds.length, 205);
  assert.equal(new Set(pagedIds).size, 205);
  assert.equal(pagedIds[0], 1);
  assert.equal(pagedIds[204], 205);

  const dosenRes = await admin("/api/admin/users?role=dosen");
  assert.equal(dosenRes.status, 200);
  const dosenBody = await dosenRes.json();
  assert.equal(dosenBody.users.length, 20);
  assert.ok(dosenBody.users.every((u) => u.role === "dosen"));

  const searchEmailRes = await admin("/api/search?q=zara205");
  assert.equal(searchEmailRes.status, 200);
  const searchEmail = await searchEmailRes.json();
  assert.equal(searchEmail.results.length, 1);
  assert.equal(searchEmail.results[0].detail, "zara205@emu.test");
  assert.equal(searchEmail.truncated, true);
  assert.match(searchEmail.notice || "", /200 pengguna pertama/i);

  const searchEmptyRes = await admin("/api/search?q=zznone");
  assert.equal(searchEmptyRes.status, 200);
  const searchEmpty = await searchEmptyRes.json();
  assert.equal(searchEmpty.results.length, 0);
  assert.equal(searchEmpty.truncated, true);
  assert.match(searchEmpty.notice || "", /200 pengguna pertama/i);

  // 2. Stage 2 & Stage 1/4 end-to-end: project setup, ratings before promotion, 409 sole-Ketua, atomic transfer, and AUD-X1 Excel col 14
  const projCreateRes = await ketua("/api/projects", { method: "POST", body: { nama: "Proyek Transisi Audit" } });
  assert.equal(projCreateRes.status, 201);
  const proj = (await projCreateRes.json()).project;

  assert.equal((await ketua(`/api/projects/${proj.id}/members`, { method: "POST", body: { email: "mhs3@emu.test" } })).status, 201);
  assert.equal((await ketua(`/api/projects/${proj.id}/members`, { method: "POST", body: { email: "mhs4@emu.test" } })).status, 201);

  assert.equal((await ketua(`/api/projects/${proj.id}/ratings/4`, { method: "PUT", body: { skor: 5 } })).status, 200);
  assert.equal((await mhs3(`/api/projects/${proj.id}/ratings/4`, { method: "PUT", body: { skor: 3 } })).status, 200);

  const blockedRes = await admin("/api/admin/users/2/role", { method: "PATCH", body: { role: "dosen" } });
  assert.equal(blockedRes.status, 409);
  const blockedBody = await blockedRes.json();
  const bp = blockedBody.blocked_projects.find((p) => p.id === proj.id);
  assert.ok(bp);
  assert.deepEqual(bp.candidates.map((c) => c.id).sort((a, b) => a - b), [3, 4]);

  const transferRes = await admin("/api/admin/users/2/role", {
    method: "PATCH",
    body: { role: "dosen", leader_transfers: [{ project_id: proj.id, new_leader_id: 3 }] },
  });
  assert.equal(transferRes.status, 200);
  assert.equal((await store.get("users", 2)).role, "dosen");
  assert.equal((await store.get("project_members", store.memberKey(proj.id, 2))).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", store.memberKey(proj.id, 3))).peran_proyek, "ketua");

  const standaloneRes = await admin(`/api/admin/projects/${proj.id}/leader`, {
    method: "PATCH",
    body: { new_leader_id: 4 },
  });
  assert.equal(standaloneRes.status, 200);
  assert.equal((await store.get("project_members", store.memberKey(proj.id, 4))).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", store.memberKey(proj.id, 3))).peran_proyek, "anggota");

  // User 2 re-authenticates as promoted dosen; strict course scoping blocks null-course project until mapped by admin
  assert.equal((await promotedDosen("/api/login", { method: "POST", body: { email: "ketua@emu.test", password: "Password123!" } })).status, 200);
  assert.equal((await promotedDosen(`/api/projects/${proj.id}`)).status, 404);

  const courseCreateRes = await admin("/api/admin/courses", {
    method: "POST",
    body: { kode: "IF404", nama: "Arsitektur Audit", dosen_id: 2 },
  });
  assert.equal(courseCreateRes.status, 201);
  const mappedCourse = (await courseCreateRes.json()).course;
  assert.equal((await admin(`/api/admin/projects/${proj.id}/course`, {
    method: "PATCH",
    body: { course_id: mappedCourse.id },
  })).status, 200);

  const ratingSummaryRes = await promotedDosen(`/api/projects/${proj.id}/ratings/summary`);
  assert.equal(ratingSummaryRes.status, 200);
  const ratingSummary = await ratingSummaryRes.json();
  const mhs4Rating = ratingSummary.anggota.find((row) => row.id === 4);
  assert.ok(mhs4Rating);
  assert.equal(mhs4Rating.tersembunyi_anonim, true);
  assert.equal(mhs4Rating.rata_rata, null);

  const xlsRes = await promotedDosen(`/api/projects/${proj.id}/report/excel`);
  assert.equal(xlsRes.status, 200);
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(Buffer.from(await xlsRes.arrayBuffer()));
  const kSheet = wb.getWorksheet("Kontribusi");
  let mhs4Row = null;
  for (let r = 1; r <= kSheet.rowCount; r++) {
    if (kSheet.getRow(r).getCell(1).value === "Mhs Empat") {
      mhs4Row = kSheet.getRow(r);
      break;
    }
  }
  assert.ok(mhs4Row);
  assert.notEqual(typeof mhs4Row.getCell(9).value, "number");
  assert.equal(mhs4Row.getCell(14).value, "Disembunyikan untuk menjaga anonimitas");
});

test("REV-01..REV-05 real Firestore Emulator: controlled barrier tx overlap concurrency & composite-index-free queries", async (t) => {
  const projectsRouter = require("../routes/projects");
  const adminRouter = require("../routes/admin-routes");
  const tasksRouter = require("../routes/tasks");
  const searchRouter = require("../routes/search-routes");

  function createBarrierHarness() {
    let barrier = null;
    const transaction = (callback) => {
      if (!barrier) return store.transaction(callback);
      const b = barrier;
      let firstAttempt = true;
      return store.transaction(async (realTx) => {
        b.executions += 1;
        const myFirst = firstAttempt;
        firstAttempt = false;
        const result = await callback(realTx);
        if (myFirst) {
          b.reached += 1;
          if (b.reached >= b.parties) b.release();
          else await Promise.race([b.gate, new Promise((r) => setTimeout(r, 2000))]);
        }
        return result;
      });
    };

    const requireLogin = async (req, res, next) => {
      const uid = Number(req.header("x-user-id"));
      const u = uid ? await store.get("users", uid) : null;
      if (!u || u.status === "nonaktif") return res.status(401).json({ error: "Unauthorized" });
      req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
      next();
    };
    const requireRole = (...roles) => (req, res, next) =>
      roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Forbidden" });

    const appHarness = express();
    appHarness.use(express.json());
    appHarness.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, transaction, requireLogin }));
    appHarness.use("/api/projects", projectsRouter.createRouter({ ...store, transaction, requireLogin, requireRole }));
    appHarness.use("/api/admin", adminRouter.createRouter({ ...store, transaction, requireLogin, requireRole }));
    appHarness.use(
      "/api/search",
      searchRouter.createRouter({ ...store, requireLogin, limiters: { searchUser: (_req, _res, next) => next() } })
    );

    return {
      appHarness,
      withBarrier(parties = 2) {
        let release;
        const gate = new Promise((r) => (release = r));
        barrier = { parties, reached: 0, executions: 0, gate, release };
        return barrier;
      },
      clearBarrier() {
        barrier = null;
      },
    };
  }

  const harness = createBarrierHarness();
  const srv = harness.appHarness.listen(0, "127.0.0.1");
  t.after(() => new Promise((resolve) => srv.close(resolve)));
  await new Promise((resolve) => srv.once("listening", resolve));
  const baseUrl = `http://127.0.0.1:${srv.address().port}`;

  // Seed users 1..25 (1 admin, 2..6 active students, 7..25 alpha users incl. dosen at 20,24) + project 100
  const batch = store.db.batch();
  batch.set(store.db.collection("users").doc("1"), { id: 1, nama: "Admin", email: "adm@race.test", role: "admin", status: "aktif", session_version: 1 });
  batch.set(store.db.collection("users").doc("2"), { id: 2, nama: "Mhs Race U", email: "u2@race.test", role: "mahasiswa", status: "aktif", session_version: 1 });
  batch.set(store.db.collection("users").doc("3"), { id: 3, nama: "Mhs Ketua A", email: "u3@race.test", role: "mahasiswa", status: "aktif", session_version: 1 });
  batch.set(store.db.collection("users").doc("4"), { id: 4, nama: "Mhs Cand B", email: "u4@race.test", role: "mahasiswa", status: "aktif", session_version: 1 });
  batch.set(store.db.collection("users").doc("5"), { id: 5, nama: "Mhs Cand C", email: "u5@race.test", role: "mahasiswa", status: "aktif", session_version: 1 });
  batch.set(store.db.collection("users").doc("6"), { id: 6, nama: "Mhs Race D", email: "u6@race.test", role: "mahasiswa", status: "aktif", session_version: 1 });
  for (let i = 7; i <= 25; i++) {
    batch.set(store.db.collection("users").doc(String(i)), {
      id: i,
      nama: i >= 20 ? `Dosen Alpha ${i}` : `Mhs Alpha ${i}`,
      email: `alpha${String(i).padStart(2, "0")}@race.test`,
      role: i === 20 || i === 24 ? "dosen" : "mahasiswa",
      status: "aktif",
      session_version: 1,
    });
  }
  batch.set(store.db.collection("projects").doc("100"), { id: 100, nama: "Proyek Race 100", deskripsi: "Alpha", deadline: null, course_id: null });
  batch.set(store.db.collection("project_members").doc("100_3"), { project_id: 100, user_id: 3, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" });
  batch.set(store.db.collection("project_members").doc("100_4"), { project_id: 100, user_id: 4, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" });
  batch.set(store.db.collection("project_members").doc("100_5"), { project_id: 100, user_id: 5, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" });
  batch.set(store.db.collection("_meta").doc("counter_projects"), { value: 200 });
  for (let p = 101; p <= 106; p++) {
    batch.set(store.db.collection("projects").doc(String(p)), { id: p, nama: `Alpha Proj ${p}`, deskripsi: "", deadline: null, course_id: null });
  }
  await batch.commit();

  // Race 1: POST /api/projects (by user 2) || PATCH /api/admin/users/2/role (-> dosen)
  {
    const b = harness.withBarrier(2);
    const [projRes, promoRes] = await Promise.all([
      fetch(`${baseUrl}/api/projects`, {
        method: "POST",
        headers: { "x-user-id": "2", "content-type": "application/json" },
        body: JSON.stringify({ nama: "Proyek Balapan" }),
      }),
      fetch(`${baseUrl}/api/admin/users/2/role`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ role: "dosen" }),
      }),
    ]);
    harness.clearBarrier();
    assert.ok(b.executions >= 3, `Race 1 expected real Firestore tx conflict & retry (got ${b.executions} executions)`);
    const u2 = await store.get("users", 2);
    if (projRes.status === 201) {
      assert.equal(promoRes.status, 409);
      assert.equal(u2.role, "mahasiswa");
    } else {
      assert.equal(projRes.status, 403);
      assert.equal(promoRes.status, 200);
      assert.equal(u2.role, "dosen");
      const memberships2 = await store.list("project_members", [["user_id", "==", 2]]);
      assert.equal(memberships2.length, 0);
    }
  }

  // Race 2: Two parallel PATCH /api/admin/projects/100/leader (-> 4 and -> 5)
  {
    const b = harness.withBarrier(2);
    const [rB, rC] = await Promise.all([
      fetch(`${baseUrl}/api/admin/projects/100/leader`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ new_leader_id: 4 }),
      }),
      fetch(`${baseUrl}/api/admin/projects/100/leader`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ new_leader_id: 5 }),
      }),
    ]);
    harness.clearBarrier();
    assert.equal(rB.status, 200);
    assert.equal(rC.status, 200);
    assert.ok(b.executions >= 3, `Race 2 expected real Firestore tx conflict & retry (got ${b.executions} executions)`);
    const p100Members = await store.list("project_members", [["project_id", "==", 100]]);
    const ketuas = p100Members.filter((m) => m.peran_proyek === "ketua");
    assert.equal(ketuas.length, 1, "Must never leave dual ketuas on project 100");
    assert.ok([4, 5].includes(ketuas[0].user_id));
    assert.equal(p100Members.find((m) => m.user_id === 3).peran_proyek, "anggota");
  }

  // Reset project 100 leader back to 3 cleanly, then Race 3: role promotion of 3 (transfer 100 -> 4) || deactivation of 4
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/100/leader`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ new_leader_id: 3 }),
  })).status, 200);

  {
    const b = harness.withBarrier(2);
    const [promo3, deact4] = await Promise.all([
      fetch(`${baseUrl}/api/admin/users/3/role`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ role: "dosen", leader_transfers: [{ project_id: 100, new_leader_id: 4 }] }),
      }),
      fetch(`${baseUrl}/api/admin/users/4/status`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ status: "nonaktif" }),
      }),
    ]);
    harness.clearBarrier();
    assert.ok(b.executions >= 3, `Race 3 expected real Firestore tx conflict & retry (got ${b.executions} executions)`);
    const u3 = await store.get("users", 3);
    const u4 = await store.get("users", 4);
    const p100Members = await store.list("project_members", [["project_id", "==", 100]]);
    const ketuas = p100Members.filter((m) => m.peran_proyek === "ketua");
    assert.equal(ketuas.length, 1);
    const kUser = await store.get("users", ketuas[0].user_id);
    assert.equal(kUser.role, "mahasiswa");
    assert.notEqual(kUser.status, "nonaktif");
    if (promo3.status === 200) {
      assert.equal(deact4.status, 409);
      assert.equal(u3.role, "dosen");
      assert.equal(u4.status, "aktif");
      assert.equal(ketuas[0].user_id, 4);
    } else {
      assert.equal(promo3.status, 400);
      assert.equal(deact4.status, 200);
      assert.equal(u3.role, "mahasiswa");
      assert.equal(u4.status, "nonaktif");
      assert.equal(ketuas[0].user_id, 3);
    }
  }

  // Reactivate 4 & ensure 3 is mahasiswa/ketua on fresh proj 107 for Race 4: role promo of 6 (transfer 107 -> 5) || PATCH /projects/107/leader (-> 4)
  await store.put("projects", 107, { id: 107, nama: "Proyek Race 107", deskripsi: "", deadline: null, course_id: null });
  await store.put("project_members", "107_6", { project_id: 107, user_id: 6, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" });
  await store.put("project_members", "107_4", { project_id: 107, user_id: 4, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" });
  await store.put("project_members", "107_5", { project_id: 107, user_id: 5, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" });
  if ((await store.get("users", 4)).status === "nonaktif") {
    assert.equal((await fetch(`${baseUrl}/api/admin/users/4/status`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ status: "aktif" }),
    })).status, 200);
  }

  {
    const b = harness.withBarrier(2);
    const [promo6, swap107] = await Promise.all([
      fetch(`${baseUrl}/api/admin/users/6/role`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ role: "dosen", leader_transfers: [{ project_id: 107, new_leader_id: 5 }] }),
      }),
      fetch(`${baseUrl}/api/admin/projects/107/leader`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ new_leader_id: 4 }),
      }),
    ]);
    harness.clearBarrier();
    assert.ok(b.executions >= 3, `Race 4 expected real Firestore tx conflict & retry (got ${b.executions} executions)`);
    assert.equal(swap107.status, 200);
    const p107Members = await store.list("project_members", [["project_id", "==", 107]]);
    const ketuas = p107Members.filter((m) => m.peran_proyek === "ketua");
    assert.equal(ketuas.length, 1, "Race 4 must never produce dual or missing ketua");
    assert.equal(ketuas[0].user_id, 4);
    assert.ok([200, 400].includes(promo6.status));
  }

  // REV-03 & REV-05 real Firestore index verification
  const qPage1 = await (await fetch(`${baseUrl}/api/admin/users?q=alpha&limit=5`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(qPage1.users.length, 5);
  assert.equal(qPage1.has_more, true);
  assert.equal(qPage1.truncated, false);
  const qPageDosen = await (await fetch(`${baseUrl}/api/admin/users?role=dosen&q=alpha`, { headers: { "x-user-id": "1" } })).json();
  assert.deepEqual(qPageDosen.users.map((u) => u.id), [20, 24]);

  const gSearch = await (await fetch(`${baseUrl}/api/search?q=alpha`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(gSearch.results.length, 12);
  assert.equal(gSearch.results.filter((r) => r.type === "Proyek").length, 4);
  assert.equal(gSearch.truncated, true);
  assert.doesNotMatch(gSearch.notice || "", /mencakup seluruh/i);

  // REV-04 real Firestore verification on selesai task with nonaktif PIC
  await store.put("users", 25, { id: 25, nama: "Off Selesai", email: "alpha25@race.test", role: "mahasiswa", status: "nonaktif" });
  await store.put("project_members", "107_25", { project_id: 107, user_id: 25, peran_proyek: "anggota" });
  await store.put("tasks", 900, { id: 900, project_id: 107, judul: "Done Task", deskripsi: "", pic_id: 25, bobot: 5, deadline: null, status: "selesai" });
  assert.equal((await fetch(`${baseUrl}/api/projects/107/tasks/900`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 5 }),
  })).status, 409);
  assert.equal((await fetch(`${baseUrl}/api/projects/107/tasks/900`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ judul: "Done Task Renamed" }),
  })).status, 200);
});
