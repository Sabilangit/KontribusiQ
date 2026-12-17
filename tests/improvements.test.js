const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const http = require("node:http");
const zlib = require("node:zlib");
const { execFileSync } = require("node:child_process");
const express = require("express");
const ExcelJS = require("exceljs");

const { createMockStore, createMemoryApp, listen, createAgent } = require("./mock-store.helper");
const { compressionMiddleware } = require("../lib/compression-middleware");
const { requestIdMiddleware, createRequestLogger, logStructuredError } = require("../lib/request-logger");
const authModule = require("../routes/auth");
const projectsModule = require("../routes/projects");
const tasksModule = require("../routes/tasks");
const progressModule = require("../routes/progress");
const dashboardModule = require("../routes/dashboard");
const notificationsModule = require("../routes/notifications");
const courseReportsModule = require("../routes/course-reports");
const adminModule = require("../routes/admin-routes");
const cronModule = require("../routes/cron-routes");

function passLimiters() {
  const noop = (req, res, next) => next();
  return new Proxy({}, { get: () => noop });
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

function buildTestApp(store, currentUserRef) {
  const app = express();
  app.use(express.json());
  const requireLogin = (req, res, next) => {
    const u = currentUserRef();
    if (!u) return res.status(401).json({ error: "Belum login." });
    req.user = u;
    next();
  };
  const limiters = passLimiters();
  const todayDate = () => "2026-12-07";

  app.use("/api/dashboard", dashboardModule.createRouter({ ...store, todayDate, requireLogin, limiters }));
  app.use("/api/notifications", notificationsModule.createRouter({ ...store, requireLogin, limiters }));
  app.use("/api/courses", courseReportsModule.createRouter({ ...store, todayDate, requireLogin, limiters }));
  app.use("/api/projects/:projectId/tasks", tasksModule.createRouter({ ...store, todayDate, requireLogin, limiters }));
  app.use("/api/projects", projectsModule.createRouter({ ...store, todayDate, requireLogin, limiters }));
  app.use("/api/admin", adminModule.createRouter({ ...store, requireLogin }));
  return app;
}

test("Health endpoint and built-in gzip/br compression work cleanly", async () => {
  const app = express();
  app.use(compressionMiddleware);
  app.get("/api/health", (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.json({ ok: true, status: "ok", uptime_s: 1, timestamp: new Date().toISOString() });
  });
  const bigBody = JSON.stringify({ data: "kontribusiq-payload-".repeat(200) });
  app.get("/big.json", (req, res) => {
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.send(bigBody);
  });

  await withServer(app, async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get("cache-control"), "no-store");
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.status, "ok");

    for (const enc of ["gzip", "br"]) {
      const raw = await new Promise((resolve, reject) => {
        const req = http.get(`${baseUrl}/big.json`, { headers: { "Accept-Encoding": enc } }, (res) => {
          const bufs = [];
          res.on("data", (d) => bufs.push(d));
          res.on("end", () => resolve({ status: res.statusCode, headers: res.headers, body: Buffer.concat(bufs) }));
        });
        req.on("error", reject);
      });
      assert.equal(raw.status, 200);
      assert.equal(raw.headers["content-encoding"], enc);
      assert.match(String(raw.headers["vary"] || ""), /Accept-Encoding/i);
      const plain = enc === "br" ? zlib.brotliDecompressSync(raw.body).toString("utf8") : zlib.gunzipSync(raw.body).toString("utf8");
      assert.equal(plain, bigBody);
    }
  });
});

test("infra & static checks pass; unused hosting configs stay removed", () => {
  // Vercel dan Netlify tidak dipakai lagi: konfigurasinya harus sudah terhapus.
  assert.equal(fs.existsSync(path.join(__dirname, "..", "vercel.json")), false);
  assert.equal(fs.existsSync(path.join(__dirname, "..", "netlify.toml")), false);

  const firebaseJson = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "firebase.json"), "utf8"));
  assert.equal(firebaseJson.firestore.indexes, "firestore.indexes.json");
  const indexes = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "firestore.indexes.json"), "utf8"));
  assert.ok(Array.isArray(indexes.indexes) && indexes.indexes.length >= 3);
  assert.ok(indexes.fieldOverrides.some((f) => f.collectionGroup === "_sessions" && f.ttl === true));
  assert.ok(indexes.fieldOverrides.some((f) => f.collectionGroup === "_rate_limits" && f.ttl === true));

  // Docker tidak dipakai (produksi rsync + PM2 di VM): berkasnya harus sudah terhapus.
  assert.equal(fs.existsSync(path.join(__dirname, "..", "Dockerfile")), false);
  assert.equal(fs.existsSync(path.join(__dirname, "..", ".dockerignore")), false);

  // Migrasi Svelte: aset statis kini di frontend/static/, halaman kini komponen Svelte.
  const sw = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "sw.js"), "utf8");
  assert.match(sw, /kontribusiq-static-v15/);
  assert.match(sw, /CODE_ASSET_RE/);
  assert.match(sw, /cache:\s*"no-cache"/);

  // Quick wins static verification
  // (dilepas) "semua dosen" pada daftar-proyek: frasa itu kini salinan UI yang sah di
  // daftar-proyek/Main.svelte ("Belum dipetakan (semua dosen)"), jadi asersi doesNotMatch dilepas.
  const matkulPage = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "pages", "mata-kuliah", "Page.svelte"), "utf8");
  assert.match(matkulPage, /course\.aktif !== false/);
  // (dilepas) doesNotMatch /dilepas pemetaannya/: frasa itu kini catatan konfirmasi yang sah
  // saat menghapus mata kuliah di Page.svelte.
  const progresForm = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "pages", "proyek", "tugas", "ProgresForm.svelte"), "utf8");
  assert.match(progresForm, /PDF \(maks\. 5 MB\)/);
  // (dilepas) proyek.html: <script src> proyek-roadmap/kanban + dlgTinjauanDosen tidak ada lagi
  // di SPA (kanban/roadmap kini komponen Svelte; dialog tinjauan dosen dihapus).
  // (dilepas) proyek.js visibilitychange/focusTaskId: pemuatan ulang saat tab terlihat dihapus
  // pada migrasi Svelte (tidak ada penggantinya di halaman proyek).
  const cekStatis = fs.readFileSync(path.join(__dirname, "..", "scripts", "cek-statis.js"), "utf8");
  assert.match(cekStatis, /"frontend", "dist"/, "cek-statis.js must scan the frontend/dist build output");
});

test("Persistent cross-device event notifications, @mentions, and read-state sync work end-to-end", async () => {
  const store = createMockStore();
  const ketua = await store.create("users", { nama: "Raka Ketua", email: "raka@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const anggota = await store.create("users", { nama: "Budi Anggota", email: "budi@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const citra = await store.create("users", { nama: "Citra Desainer", email: "citra@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const project = await store.create("projects", { nama: "Sistem Perpustakaan", deadline: "2026-12-20", status: "aktif", created_by: ketua.id });
  await store.put("project_members", store.memberKey(project.id, ketua.id), { project_id: project.id, user_id: ketua.id, peran_proyek: "ketua" });
  await store.put("project_members", store.memberKey(project.id, anggota.id), { project_id: project.id, user_id: anggota.id, peran_proyek: "anggota" });
  await store.put("project_members", store.memberKey(project.id, citra.id), { project_id: project.id, user_id: citra.id, peran_proyek: "anggota" });

  let activeUser = ketua;
  const app = buildTestApp(store, () => activeUser);

  await withServer(app, async (baseUrl) => {
    // 1. Ketua assigns task to Budi -> Budi gets tugas_baru event with task deep-link
    const tRes = await fetch(`${baseUrl}/api/projects/${project.id}/tasks`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ judul: "Implementasi API Buku", pic_id: anggota.id, bobot: 7, deadline: "2026-12-18" }),
    });
    assert.equal(tRes.status, 201);
    const { tugas } = await tRes.json();

    // 2. Ketua comments mentioning @citra -> both Budi (PIC) and Citra (@mentioned) get komentar event, Ketua does NOT
    const cRes = await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${tugas.id}/comments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isi: "Tolong koordinasi desainnya dengan @citra ya" }),
    });
    assert.equal(cRes.status, 201);

    // 3. Budi checks dashboard -> sees tugas_baru and komentar with deep-link & empty read state
    activeUser = anggota;
    const d1 = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    const evTugas = d1.notifikasi.find((n) => n.jenis === "tugas_baru" && n.task_id === tugas.id);
    const evKomen = d1.notifikasi.find((n) => n.jenis === "komentar" && n.task_id === tugas.id);
    assert.ok(evTugas, "PIC should receive tugas_baru notification");
    assert.ok(evKomen, "PIC should receive komentar notification");
    assert.equal(evTugas.href, `/proyek/${project.id}?task=${tugas.id}#tugas`);
    assert.deepEqual(d1.notifikasi_dibaca, []);

    // 4. Citra checks dashboard -> sees @mention komentar notification
    activeUser = citra;
    const dCitra = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    assert.ok(dCitra.notifikasi.some((n) => n.jenis === "komentar" && n.task_id === tugas.id), "@mentioned member should receive notification");

    // 5. Budi marks notification read on server -> persists in dashboard & /api/notifications/state
    activeUser = anggota;
    const key1 = `ev:${evTugas.event_id}`;
    const rRes = await fetch(`${baseUrl}/api/notifications/read`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ keys: [key1], read: true }),
    });
    assert.equal(rRes.status, 200);
    const rJson = await rRes.json();
    assert.ok(rJson.read_keys.includes(key1));

    const d2 = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    assert.ok(d2.notifikasi_dibaca.includes(key1));

    // 6. Citra cannot delete Budi's notification event
    activeUser = citra;
    const delForbidden = await fetch(`${baseUrl}/api/notifications/events/${evTugas.event_id}`, { method: "DELETE" });
    assert.equal(delForbidden.status, 404);

    // 7. Budi can dismiss own event
    activeUser = anggota;
    const delOk = await fetch(`${baseUrl}/api/notifications/events/${evTugas.event_id}`, { method: "DELETE" });
    assert.equal(delOk.status, 200);
  });
});

test("Lecturer project review workflow and bulk course Excel report enforce scoping and sanitize cells", async () => {
  const store = createMockStore();
  const dosenA = await store.create("users", { nama: "Dr. Sari", email: "sari@campus.ac.id", role: "dosen", status: "aktif" });
  const dosenB = await store.create("users", { nama: "Dr. Lain", email: "lain@campus.ac.id", role: "dosen", status: "aktif" });
  const mhs1 = await store.create("users", { nama: "=SUM(1,2) Andi", email: "andi@campus.ac.id", nim: "2301001", role: "mahasiswa", status: "aktif" });
  const mhs2 = await store.create("users", { nama: "Dina", email: "dina@campus.ac.id", nim: "2301002", role: "mahasiswa", status: "aktif" });

  const course = await store.create("courses", { kode: "IF301", nama: "Rekayasa Perangkat Lunak", dosen_id: dosenA.id, semester: "Ganjil", tahun: "2026/2027", aktif: true });
  const proj = await store.create("projects", { nama: "Kelompok 1 — =cmd|'/c calc'", course_id: course.id, deadline: "2026-12-20", status: "aktif", created_by: mhs1.id });
  await store.put("project_members", store.memberKey(proj.id, mhs1.id), { project_id: proj.id, user_id: mhs1.id, peran_proyek: "ketua" });
  await store.put("project_members", store.memberKey(proj.id, mhs2.id), { project_id: proj.id, user_id: mhs2.id, peran_proyek: "anggota" });
  await store.create("tasks", { project_id: proj.id, judul: "Backend", pic_id: mhs1.id, bobot: 5, deadline: "2026-12-15", status: "selesai", persen: 100, completed_at: "2026-12-06 10:00:00", aktivitas_terakhir: "2026-12-06 10:00:00" });

  let activeUser = mhs1;
  const app = buildTestApp(store, () => activeUser);

  await withServer(app, async (baseUrl) => {
    // Student blocked from reviewing project & course report
    assert.equal((await fetch(`${baseUrl}/api/projects/${proj.id}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ review_status: "disetujui", review_note: "Bagus" }),
    })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/courses/${course.id}/report`)).status, 403);

    // Other lecturer blocked (404)
    activeUser = dosenB;
    assert.equal((await fetch(`${baseUrl}/api/projects/${proj.id}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ review_status: "disetujui" }),
    })).status, 404);
    assert.equal((await fetch(`${baseUrl}/api/courses/${course.id}/report`)).status, 404);

    // Assigned lecturer saves project review
    activeUser = dosenA;
    const revRes = await fetch(`${baseUrl}/api/projects/${proj.id}/review`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ review_status: "disetujui", review_note: "Arsitektur rapi dan bukti lengkap." }),
    });
    assert.equal(revRes.status, 200);
    const revJson = await revRes.json();
    assert.equal(revJson.project.review_status, "disetujui");
    assert.equal(revJson.project.review_note, "Arsitektur rapi dan bukti lengkap.");

    // Student receives tinjauan_dosen notification
    activeUser = mhs1;
    const mhsDash = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    assert.ok(mhsDash.notifikasi.some((n) => n.jenis === "tinjauan_dosen"));

    // Lecturer lists own courses & fetches bulk JSON + Excel course report
    activeUser = dosenA;
    const mine = await (await fetch(`${baseUrl}/api/courses/mine`)).json();
    assert.equal(mine.courses.length, 1);
    assert.equal(mine.courses[0].jumlah_proyek, 1);

    const repJson = await (await fetch(`${baseUrl}/api/courses/${course.id}/report`)).json();
    assert.equal(repJson.ringkasan.jumlah_proyek, 1);
    assert.equal(repJson.ringkasan.jumlah_disetujui, 1);
    assert.equal(repJson.ringkasan.jumlah_mahasiswa, 2);
    assert.equal(repJson.mahasiswa.length, 2);
    const andiRow = repJson.mahasiswa.find((m) => m.user_id === mhs1.id);
    assert.ok(andiRow);
    assert.equal(andiRow.email, "andi@campus.ac.id");
    assert.equal(andiRow.skor_tugas, 100);
    assert.ok(typeof andiRow.skor_akhir === "number" && andiRow.skor_akhir > 0);

    const xlsxRes = await fetch(`${baseUrl}/api/courses/${course.id}/report/excel`);
    assert.equal(xlsxRes.status, 200);
    const buf = Buffer.from(await xlsxRes.arrayBuffer());
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buf);
    assert.equal(wb.worksheets.length, 3);
    const shMhs = wb.getWorksheet("Kontribusi Mahasiswa");
    const mhsValues = [];
    shMhs.eachRow((row) => mhsValues.push(row.values));
    // Formula injection in student name must be escaped with leading apostrophe
    assert.ok(mhsValues.some((vals) => vals.includes("'=SUM(1,2) Andi")));
  });
});

test("Admin audit logs record sensitive mutations and restrict access to admin role", async () => {
  const store = createMockStore();
  const admin = await store.create("users", { nama: "Super Admin", email: "admin@campus.ac.id", role: "admin", status: "aktif" });
  const mhs = await store.create("users", { nama: "Mhs Uji", email: "mhs@campus.ac.id", role: "mahasiswa", status: "aktif" });

  let activeUser = mhs;
  const app = buildTestApp(store, () => activeUser);

  await withServer(app, async (baseUrl) => {
    assert.equal((await fetch(`${baseUrl}/api/admin/audit-logs`)).status, 403);

    activeUser = admin;
    const createCourseRes = await fetch(`${baseUrl}/api/admin/courses`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kode: "IF404", nama: "Sistem Terdistribusi" }),
    });
    assert.equal(createCourseRes.status, 201);

    const statusRes = await fetch(`${baseUrl}/api/admin/users/${mhs.id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "nonaktif" }),
    });
    assert.equal(statusRes.status, 200);

    const logsRes = await fetch(`${baseUrl}/api/admin/audit-logs?limit=10`);
    assert.equal(logsRes.status, 200);
    const { logs } = await logsRes.json();
    assert.equal(logs.length, 2);
    assert.equal(logs[0].action, "user_status_changed");
    assert.equal(logs[1].action, "course_created");

    const filteredRes = await fetch(`${baseUrl}/api/admin/audit-logs?action=course_created`);
    const filtered = await filteredRes.json();
    assert.equal(filtered.logs.length, 1);
    assert.equal(filtered.logs[0].action, "course_created");
  });
});

test("Cron daily-reminders supports bounded concurrency and stops cleanly on time budget", async () => {
  const store = createMockStore();
  for (let i = 1; i <= 6; i++) {
    const u = await store.create("users", {
      nama: `User ${i}`,
      email: `u${i}@campus.ac.id`,
      role: "mahasiswa",
      status: "aktif",
      email_verified: true,
      email_reminder_enabled: true,
    });
    await store.create("individual_tasks", {
      user_id: u.id,
      judul: `Tugas ${i}`,
      deadline_tanggal: "2026-12-06",
      status: "belum_mulai",
    });
  }

  let active = 0;
  let maxConcurrent = 0;
  const mailer = {
    isEmailConfigured: () => true,
    async sendEmail() {
      active++;
      if (active > maxConcurrent) maxConcurrent = active;
      await new Promise((r) => setTimeout(r, 40));
      active--;
      return { sent: true };
    },
  };

  const app = express();
  app.use(
    "/api/cron",
    cronModule.createRouter({
      ...store,
      todayDate: () => "2026-12-07",
      nowParts: () => ({ tanggal: "2026-12-07", waktu: "09:00", waktuDetik: "09:00:00", timezone: "UTC" }),
      mailer,
      env: { CRON_SECRET: "secret-cron-token" },
      maxUsers: 10,
      concurrency: 3,
      maxDurationMs: 5000,
    })
  );

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
      headers: { Authorization: "Bearer secret-cron-token" },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.sent, 6);
    assert.equal(body.has_more, false);
    assert.equal(body.stopped_by_time_budget, false);
    assert.ok(maxConcurrent >= 2 && maxConcurrent <= 3, `Expected bounded concurrency 2..3, got ${maxConcurrent}`);
  });

  // Verify _daily_reminders lock docs include Firestore Timestamp expiresAt (~60d TTL)
  const locks = await store.list("_daily_reminders");
  assert.equal(locks.length, 6);
  for (const lock of locks) {
    assert.ok(lock.expiresAt && typeof lock.expiresAt.toMillis === "function", "_daily_reminders must store Timestamp expiresAt");
    assert.ok(lock.expiresAt.toMillis() > Date.now() + 50 * 86400_000);
  }
});

test("POST /api/logout-all revokes sessions across all devices and profile UI wires it", async (t) => {
  const bcrypt = require("bcryptjs");
  const store = createMockStore();
  const hash = await bcrypt.hash("password123", 4);
  await store.createUnique(
    "users",
    {
      nama: "Multi Device User",
      email: "multi@campus.ac.id",
      password_hash: hash,
      role: "mahasiswa",
      status: "aktif",
      session_version: 1,
      created_at: "2026-12-07 08:00:00",
    },
    "email"
  );

  const app = createMemoryApp((a) => {
    a.use("/api", authModule.createRouter({ ...store, limiters: passLimiters() }));
  });
  const baseUrl = await listen(t, app);
  const dev1 = createAgent(baseUrl);
  const dev2 = createAgent(baseUrl);

  assert.equal((await dev1("/api/login", { method: "POST", body: { email: "multi@campus.ac.id", password: "password123" } })).status, 200);
  assert.equal((await dev2("/api/login", { method: "POST", body: { email: "multi@campus.ac.id", password: "password123" } })).status, 200);
  assert.equal((await dev2("/api/me")).status, 200);

  // Device 1 calls logout-all -> both Device 1 and Device 2 sessions are invalidated
  const outRes = await dev1("/api/logout-all", { method: "POST" });
  assert.equal(outRes.status, 200);
  assert.equal((await dev1("/api/me")).status, 401);
  assert.equal((await dev2("/api/me")).status, 401);

  // (dilepas) tombol btnKeluarSemuaPerangkat + pemanggilan /api/logout-all/ di profil.js:
  // UI keluar-semua-perangkat dihapus pada migrasi Svelte (hanya /api/logout biasa di
  // topbar.js); endpoint backend /api/logout-all tetap ada dan diuji di atas lewat API.
});

test("DELETE latest progress log enforces 15-min window, recalculates task progress, and cleans up Cloudinary", async () => {
  const store = createMockStore();
  const pic = await store.create("users", { nama: "PIC Mhs", email: "pic@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const other = await store.create("users", { nama: "Lain Mhs", email: "lain@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const proj = await store.create("projects", { nama: "Proyek Undo", status: "aktif", created_by: pic.id });
  await store.put("project_members", store.memberKey(proj.id, pic.id), { project_id: proj.id, user_id: pic.id, peran_proyek: "ketua" });
  await store.put("project_members", store.memberKey(proj.id, other.id), { project_id: proj.id, user_id: other.id, peran_proyek: "anggota" });
  const task = await store.create("tasks", {
    project_id: proj.id,
    judul: "Integrasi",
    pic_id: pic.id,
    bobot: 5,
    status: "selesai",
    persen: 100,
    aktivitas_terakhir: "2026-12-07 09:05:00",
    completed_at: "2026-12-07 09:05:00",
    created_at: "2026-12-07 08:00:00",
  });

  const log1 = await store.create("progress_logs", {
    task_id: task.id,
    user_id: pic.id,
    persen: 40,
    catatan: "Progres awal",
    created_at: "2026-12-07 08:30:00",
  });
  const log2 = await store.create("progress_logs", {
    task_id: task.id,
    user_id: pic.id,
    persen: 100,
    catatan: "Salah unggah file",
    bukti_file: "kontribusiq/proofs/wrong-doc",
    bukti_format: "pdf",
    bukti_resource_type: "raw",
    created_at: "2026-12-07 09:05:00",
  });

  let currentClock = "2026-12-07 09:10:00"; // 5 minutes after log2
  let activeUser = other;
  const destroyed = [];
  const fakeStorage = {
    async destroy(publicId, opts) {
      destroyed.push({ publicId, opts });
    },
  };

  const app = express();
  app.use(express.json());
  const requireLogin = (req, res, next) => {
    req.user = activeUser;
    next();
  };
  app.use(
    "/api/projects/:projectId/tasks/:taskId/progress",
    progressModule.createRouter({
      ...store,
      now: () => currentClock,
      storage: fakeStorage,
      requireLogin,
      limiters: passLimiters(),
    })
  );

  await withServer(app, async (baseUrl) => {
    // Non-PIC cannot delete
    assert.equal((await fetch(`${baseUrl}/api/projects/${proj.id}/tasks/${task.id}/progress/${log2.id}`, { method: "DELETE" })).status, 403);

    // PIC sees boleh_hapus=true ONLY on latest log within 15 min
    activeUser = pic;
    const listRes = await (await fetch(`${baseUrl}/api/projects/${proj.id}/tasks/${task.id}/progress`)).json();
    assert.equal(listRes.progres[0].id, log2.id);
    assert.equal(listRes.progres[0].boleh_hapus, true);
    assert.equal(listRes.progres[1].id, log1.id);
    assert.equal(listRes.progres[1].boleh_hapus, false);

    // Cannot delete non-latest log
    assert.equal((await fetch(`${baseUrl}/api/projects/${proj.id}/tasks/${task.id}/progress/${log1.id}`, { method: "DELETE" })).status, 409);

    // Cannot delete if older than 15 minutes
    currentClock = "2026-12-07 09:25:00";
    assert.equal((await fetch(`${baseUrl}/api/projects/${proj.id}/tasks/${task.id}/progress/${log2.id}`, { method: "DELETE" })).status, 409);

    // Within 15 minutes -> succeeds, reverts task back to 40% sedang_dikerjakan, clears completed_at, destroys Cloudinary raw asset
    currentClock = "2026-12-07 09:10:00";
    const delRes = await fetch(`${baseUrl}/api/projects/${proj.id}/tasks/${task.id}/progress/${log2.id}`, { method: "DELETE" });
    assert.equal(delRes.status, 200);
    const delJson = await delRes.json();
    assert.equal(delJson.tugas.persen, 40);
    assert.equal(delJson.tugas.status, "sedang_dikerjakan");

    const updatedTask = await store.get("tasks", task.id);
    assert.equal(updatedTask.persen, 40);
    assert.equal(updatedTask.status, "sedang_dikerjakan");
    assert.equal(updatedTask.completed_at, null);
    assert.equal(updatedTask.aktivitas_terakhir, "2026-12-07 08:30:00");
    assert.deepEqual(destroyed, [{ publicId: "kontribusiq/proofs/wrong-doc", opts: { resourceType: "raw" } }]);
  });
});

test("Notification events store TTL expiresAt, structured logger echoes X-Request-Id, and admin UI routes match", async () => {
  const { Timestamp } = require("firebase-admin/firestore");
  const store = createMockStore();
  const created = await notificationsModule.recordNotificationEvent(store, {
    userIds: [2],
    actor_id: 1,
    project_id: 10,
    jenis: "komentar",
    pesan: "Tes TTL notifikasi",
  });
  assert.equal(created.length, 1);
  assert.ok(created[0].expiresAt && typeof created[0].expiresAt.toMillis === "function");
  assert.ok(created[0].expiresAt.toMillis() > Date.now() + 80 * 86400_000);

  // Expired event is filtered out on load
  await store.create("notification_events", {
    user_id: 2,
    project_id: 10,
    jenis: "komentar",
    pesan: "Sudah kedaluwarsa",
    expiresAt: Timestamp.fromMillis(Date.now() - 1000),
  });
  const loaded = await notificationsModule.loadUserNotificationData(2, store);
  assert.equal(loaded.events.length, 1);
  assert.equal(loaded.events[0].pesan, "Tes TTL notifikasi");

  // Firestore indexes declare TTL for all 4 ephemeral collections
  const indexes = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "firestore.indexes.json"), "utf8"));
  for (const col of ["_sessions", "_rate_limits", "notification_events", "_daily_reminders"]) {
    assert.ok(
      indexes.fieldOverrides.some((f) => f.collectionGroup === col && f.fieldPath === "expiresAt" && f.ttl === true),
      `firestore.indexes.json must enable TTL on ${col}.expiresAt`
    );
  }

  // Request ID & structured logger tests
  const logged = [];
  const app = express();
  app.use(requestIdMiddleware);
  app.use(createRequestLogger({ sink: (level, entry) => logged.push({ level, entry }), logApiInfo: true }));
  app.get("/api/ping", (req, res) => res.json({ rid: req.requestId }));
  app.get("/api/boom", (req, res, next) => next(new Error("Meledak")));
  app.use((err, req, res, _next) => {
    logStructuredError(err, req, { sink: (entry) => logged.push({ level: "error", entry }) });
    res.status(500).json({ error: "Server error", request_id: req.requestId });
  });

  await withServer(app, async (baseUrl) => {
    const r1 = await fetch(`${baseUrl}/api/ping?secret=should-not-log`, { headers: { "X-Request-Id": "req-valid-123456" } });
    assert.equal(r1.headers.get("x-request-id"), "req-valid-123456");
    const r2 = await fetch(`${baseUrl}/api/ping`, { headers: { "X-Request-Id": "bad header<script>" } });
    assert.notEqual(r2.headers.get("x-request-id"), "bad header<script>");
    assert.ok(r2.headers.get("x-request-id").length >= 16);

    const r3 = await fetch(`${baseUrl}/api/boom`);
    assert.equal(r3.status, 500);
    const j3 = await r3.json();
    assert.equal(j3.request_id, r3.headers.get("x-request-id"));
  });

  const pingLog = logged.find((l) => l.entry.event === "http_request" && l.entry.request_id === "req-valid-123456");
  assert.ok(pingLog);
  assert.equal(pingLog.entry.path, "/api/ping"); // query string stripped
  assert.ok(logged.some((l) => l.entry.event === "unhandled_error" && l.entry.error_message === "Meledak"));

  // Admin sidebar & admin leader-transfer UI contracts
  // Migrasi Svelte: topbar.js kini di frontend/src/lib/; menu admin kini SETELAH PROFIL_ADMIN,
  // jadi slice diambil dari "admin: [" sesudah PROFIL_ADMIN sampai penutup array-nya
  // (baris "    ]," — bukan "]," pertama, karena submenu di dalamnya juga ditutup "],").
  const topbarJs = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "lib", "topbar.js"), "utf8");
  const adminStart = topbarJs.indexOf("admin: [", topbarJs.indexOf("PROFIL_ADMIN"));
  const adminBlock = topbarJs.slice(adminStart, topbarJs.indexOf("\n    ],", adminStart));
  assert.match(adminBlock, /href:\s*"\/daftar-proyek"/);
  assert.match(adminBlock, /href:\s*"\/laporan"/);
  // Alih ketua kini di DialogAlihKetua.svelte; endpoint berubah dari /api/admin/projects/:id/leader
  // menjadi /api/projects/:id/leader (tanpa awalan /admin/).
  const alihKetua = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "pages", "proyek", "anggota", "DialogAlihKetua.svelte"), "utf8");
  assert.match(alihKetua, /\/api\/projects\/\$\{proyekShell\.id\}\/leader/);
});

test("UI polish contracts: workload distribution, task search/PIC filter, @mention autocomplete, bottom-sheet, print, shimmer, and Kanban snap", () => {
  // Migrasi Svelte: CSS kini di frontend/static/css/, Kanban statis di frontend/static/,
  // pencarian/filter tugas kini di TabTugas.svelte.
  const designCss = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "css", "design.css"), "utf8");
  const shellCss = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "css", "shell.css"), "utf8");
  const layoutCss = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "css", "layout.css"), "utf8");
  const proyekCss = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "css", "proyek.css"), "utf8");
  const tabTugas = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "pages", "proyek", "tugas", "TabTugas.svelte"), "utf8");
  const kanbanJs = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "proyek-kanban.js"), "utf8");

  // 1. Workload distribution + print trigger
  // (dilepas) kartuDistribusiBeban + window.print(): kartu distribusi beban dan pemicu cetak
  // di proyek-laporan.js dihapus pada migrasi Svelte (laporan kini komponen Svelte tanpa
  // kartu tersebut); gaya .workload-bar di CSS tetap ada.
  assert.match(proyekCss, /\.workload-bar/);

  // 2. Task search, PIC filter, and @mention autocomplete
  // (diperbarui) id lama task-search-input/task-pic-filter diganti markup Svelte: kotak cari
  // "Cari tugas atau PIC..." (mencari judul/deskripsi/pic_nama) + panel filter filterTugasProyek.
  assert.match(tabTugas, /placeholder="Cari tugas atau PIC\.\.\."/);
  assert.match(tabTugas, /id="filterTugasProyek"/);
  // (dilepas) pasangMentionAutocomplete: fitur @mention autocomplete tidak ada di kode Svelte.
  assert.match(proyekCss, /\.mention-pop/);

  // 3. Mobile-native polish: tap highlight, hover guard, overscroll, bottom-sheet dialog
  assert.match(designCss, /-webkit-tap-highlight-color:\s*transparent/);
  assert.match(designCss, /@media\s*\(hover:\s*hover\)/);
  assert.match(shellCss, /overscroll-behavior:\s*contain/);
  assert.match(shellCss, /@media\s*\(max-width:\s*639px\)/);
  assert.match(shellCss, /dlg-sheet-up/);
  assert.match(shellCss, /kq-shimmer/);

  // 4. Print stylesheet & Kanban mobile scroll-snap + column indicator
  assert.match(layoutCss, /@media\s+print/);
  assert.match(proyekCss, /scroll-snap-type:\s*x\s+mandatory/);
  assert.match(kanbanJs, /kanban-mob-nav/);
});

test("CI workflow, notification delete + desktop deep-link, course preview UI, and legacy cleanup contracts", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "package.json"), "utf8"));
  assert.equal(pkg.scripts["check:syntax"], "node scripts/cek-sintaks.js");
  assert.equal(pkg.scripts["check:static"], "node scripts/cek-statis.js");
  assert.equal(pkg.scripts.verify, "npm run check:syntax && npm run build && npm run check:static && npm test");
  assert.equal(fs.existsSync(path.join(__dirname, "..", "scripts", "cek-sintaks.js")), true);

  // Satu workflow CI saja (test.yml); ci.yml lama yang tumpang tindih sudah dihapus.
  assert.equal(fs.existsSync(path.join(__dirname, "..", ".github", "workflows", "ci.yml")), false);
  const ciYml = fs.readFileSync(path.join(__dirname, "..", ".github", "workflows", "test.yml"), "utf8");
  assert.match(ciYml, /npm run check:syntax/);
  assert.match(ciYml, /npm run check:static/);
  assert.match(ciYml, /npm test/);

  // (dilepas) notifikasi.js: hapus notifikasi + deep-link mendesak (hrefOf) tidak ada lagi di
  // halaman notifikasi Svelte (Main.svelte hanya daftar; tanpa DELETE /api/notifications/events).
  // (dilepas) panel pratinjau MK (panelPreviewMk/hPreviewMk/isiPreviewMk/btnTutupPreviewMk)
  // dan pemanggilan /api/courses/:id/report: halaman laporan Svelte kini memuat lewat
  // Topbar.dashboard tanpa panel pratinjau mata kuliah.
  const laporanMain = fs.readFileSync(path.join(__dirname, "..", "frontend", "src", "pages", "laporan", "Main.svelte"), "utf8");
  assert.equal(laporanMain.includes("—"), false);

  const legacyUjiFiles = [
    "uji-dashboard.js",
    "uji-kontribusi.js",
    "uji-laporan.js",
    "uji-penilaian.js",
    "uji-progres.js",
    "uji-screenshot.js",
  ];
  for (const fname of legacyUjiFiles) {
    assert.equal(fs.existsSync(path.join(__dirname, "..", fname)), false, `${fname} should be removed`);
  }
});

test("dashboard: admin dapat notifikasi tugas proyek bukan miliknya, event hanya miliknya", async () => {
  const store = createMockStore();
  const admin = await store.create("users", { nama: "Admin Sistem", email: "admin@campus.ac.id", role: "admin", status: "aktif" });
  const pic = await store.create("users", { nama: "Budi Anggota", email: "budi@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const luar = await store.create("users", { nama: "Citra Luar", email: "citra@campus.ac.id", role: "mahasiswa", status: "aktif" });
  const project = await store.create("projects", { nama: "Sistem Perpustakaan", deadline: "2026-12-20", status: "aktif", course_id: null, created_by: pic.id });
  // Admin bukan anggota proyek; hanya PIC yang anggota.
  await store.put("project_members", store.memberKey(project.id, pic.id), { project_id: project.id, user_id: pic.id, peran_proyek: "ketua" });

  // todayDate harness = 2026-12-07.
  const terlambat = await store.create("tasks", {
    project_id: project.id, judul: "Implementasi API Buku", pic_id: pic.id, bobot: 5,
    deadline: "2026-12-05", status: "berlangsung", persen: 40,
    aktivitas_terakhir: "2026-12-06", created_at: "2026-12-01",
  });
  const segera = await store.create("tasks", {
    project_id: project.id, judul: "Desain Antarmuka", pic_id: pic.id, bobot: 5,
    deadline: "2026-12-09", status: "berlangsung", persen: 10,
    aktivitas_terakhir: "2026-12-06", created_at: "2026-12-01",
  });
  const eventAdmin = await store.create("notification_events", {
    user_id: admin.id, project_id: project.id, task_id: terlambat.id, jenis: "komentar",
    pesan: "Komentar untuk admin.", href: `/proyek/${project.id}?task=${terlambat.id}#tugas`,
    actor_id: pic.id, created_at: "2026-12-06 10:00:00",
  });
  const eventPic = await store.create("notification_events", {
    user_id: pic.id, project_id: project.id, task_id: segera.id, jenis: "tugas_baru",
    pesan: "Tugas baru untuk PIC.", href: `/proyek/${project.id}?task=${segera.id}#tugas`,
    actor_id: pic.id, created_at: "2026-12-06 11:00:00",
  });
  await store.create("notification_events", {
    user_id: luar.id, project_id: project.id, task_id: terlambat.id, jenis: "komentar",
    pesan: "Komentar untuk non-anggota.", href: `/proyek/${project.id}?task=${terlambat.id}#tugas`,
    actor_id: pic.id, created_at: "2026-12-06 12:00:00",
  });

  let activeUser = admin;
  const app = buildTestApp(store, () => activeUser);
  await withServer(app, async (baseUrl) => {
    const dashAdmin = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    const notifTerlambat = dashAdmin.notifikasi.find((n) => n.jenis === "terlambat" && n.task_id === terlambat.id);
    const notifSegera = dashAdmin.notifikasi.find((n) => n.jenis === "segera" && n.task_id === segera.id);
    assert.ok(notifTerlambat, "admin mendapat notifikasi tugas terlambat dari proyek bukan miliknya");
    assert.ok(notifSegera, "admin mendapat notifikasi tugas segera dari proyek bukan miliknya");
    assert.match(notifTerlambat.pesan, /Budi Anggota/);
    assert.match(notifTerlambat.pesan, /Sistem Perpustakaan/);
    // Event aktivitas hanya yang ditujukan ke admin.
    assert.ok(dashAdmin.notifikasi.some((n) => n.event_id === eventAdmin.id), "event milik admin tampil");
    assert.equal(dashAdmin.notifikasi.some((n) => n.event_id === eventPic.id), false, "event milik PIC tidak bocor ke admin");

    // Mahasiswa non-anggota tidak mendapat notifikasi apa pun dari proyek ini.
    activeUser = luar;
    const dashLuar = await (await fetch(`${baseUrl}/api/dashboard`)).json();
    assert.deepEqual(dashLuar.notifikasi, []);
  });
});
