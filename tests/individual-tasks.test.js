process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const individualTasksRouter = require("../routes/individual-tasks");
const dashboardRouter = require("../routes/dashboard");
const searchRouter = require("../routes/search-routes");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
const { FRONTEND, readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

function setupApp(store, { nowParts } = {}) {
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
    next();
  };

  return createMemoryApp((app) => {
    app.use(
      "/api/individual-tasks",
      individualTasksRouter.createRouter({
        ...store,
        requireLogin,
        limiters,
        ...(nowParts ? { nowParts } : {}),
      })
    );
    app.use(
      "/api/dashboard",
      dashboardRouter.createRouter({
        ...store,
        requireLogin,
        limiters,
        ...(nowParts ? { nowParts } : {}),
      })
    );
    app.use(
      "/api/search",
      searchRouter.createRouter({
        ...store,
        requireLogin,
        limiters,
      })
    );
  });
}

test("Tugas Individu CRUD lifecycle, derived overdue status, deadline sorting, complete & reopen", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Budi", email: "budi@x.com", role: "mahasiswa", status: "aktif" },
    },
  });

  // Fixed clock: 2026-12-01 14:00:00 Asia/Makassar
  const fixedNow = () => ({
    tanggal: "2026-12-01",
    waktu: "14:00",
    waktuDetik: "14:00:00",
    timezone: "Asia/Makassar",
  });

  const baseUrl = await listen(t, setupApp(store, { nowParts: fixedNow }));
  const headers = { "x-user-id": "1", "content-type": "application/json" };

  // 1. Empty initial list
  const emptyRes = await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "1" } });
  assert.equal(emptyRes.status, 200);
  const emptyData = await emptyRes.json();
  assert.deepEqual(emptyData.tugas, []);
  assert.deepEqual(emptyData.ringkasan, {
    total: 0,
    belum_dikerjakan: 0,
    sedang_dikerjakan: 0,
    selesai: 0,
    terlambat: 0,
    segera: 0,
  });

  // 2. Create upcoming task (2026-12-05, no optional time)
  const createUpcoming = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Resume Jaringan Komputer",
      mata_kuliah: "Jaringan Komputer",
      deskripsi: "Bab 4 dan 5",
      deadline_tanggal: "2026-12-05",
      prioritas: "rendah",
    }),
  });
  assert.equal(createUpcoming.status, 201);
  const upcomingTask = (await createUpcoming.json()).tugas;
  assert.equal(upcomingTask.user_id, 1);
  assert.equal(upcomingTask.deadline_waktu, null);
  assert.equal(upcomingTask.is_terlambat, false);
  assert.equal(upcomingTask.status_efektif, "belum_dikerjakan");
  assert.equal(upcomingTask.sisa_hari, 4);

  // 3. Create task due today WITHOUT optional time (must NOT be overdue today)
  const createTodayNoTime = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Latihan SQL",
      mata_kuliah: "Basis Data",
      deadline_tanggal: "2026-12-01",
      prioritas: "sedang",
      status: "sedang_dikerjakan",
    }),
  });
  assert.equal(createTodayNoTime.status, 201);
  const todayNoTime = (await createTodayNoTime.json()).tugas;
  assert.equal(todayNoTime.is_hari_ini, true);
  assert.equal(todayNoTime.is_terlambat, false);
  assert.equal(todayNoTime.is_segera, true);
  assert.equal(todayNoTime.status_efektif, "sedang_dikerjakan");

  // 4. Create task due today WITH past time (13:30 < 14:00 -> overdue!)
  const createTodayPastTime = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Kuis Pagi",
      deadline_tanggal: "2026-12-01",
      deadline_waktu: "13:30",
      prioritas: "tinggi",
    }),
  });
  assert.equal(createTodayPastTime.status, 201);
  const todayPastTime = (await createTodayPastTime.json()).tugas;
  assert.equal(todayPastTime.is_terlambat, true);
  assert.equal(todayPastTime.status_efektif, "terlambat");
  assert.equal(todayPastTime.sisa_menit, -30);

  // 5. Create task with past date (2026-11-29 -> overdue, must stay accessible)
  const createPastDate = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Laporan Praktikum",
      deadline_tanggal: "2026-11-29",
      deadline_waktu: "23:59",
      prioritas: "tinggi",
    }),
  });
  assert.equal(createPastDate.status, 201);
  const pastDateTask = (await createPastDate.json()).tugas;
  assert.equal(pastDateTask.is_terlambat, true);
  assert.equal(pastDateTask.sisa_hari, -2);

  // 6. Verify list sorting by nearest deadline and summary counts
  const listRes = await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "1" } });
  assert.equal(listRes.status, 200);
  const listData = await listRes.json();
  assert.deepEqual(
    listData.tugas.map((item) => item.judul),
    ["Laporan Praktikum", "Kuis Pagi", "Latihan SQL", "Resume Jaringan Komputer"]
  );
  assert.deepEqual(listData.ringkasan, {
    total: 4,
    belum_dikerjakan: 3,
    sedang_dikerjakan: 1,
    selesai: 0,
    terlambat: 2,
    segera: 1,
  });

  // 7. Complete an overdue task -> must no longer be treated as overdue!
  const completeRes = await fetch(`${baseUrl}/api/individual-tasks/${pastDateTask.id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ status: "selesai" }),
  });
  assert.equal(completeRes.status, 200);
  const completedTask = (await completeRes.json()).tugas;
  assert.equal(completedTask.status, "selesai");
  assert.equal(completedTask.status_efektif, "selesai");
  assert.equal(completedTask.is_terlambat, false);
  assert.ok(completedTask.completed_at);

  // 8. Reopen the completed past-deadline task -> immediately becomes overdue again!
  const reopenRes = await fetch(`${baseUrl}/api/individual-tasks/${pastDateTask.id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ status: "sedang_dikerjakan" }),
  });
  assert.equal(reopenRes.status, 200);
  const reopenedTask = (await reopenRes.json()).tugas;
  assert.equal(reopenedTask.status, "sedang_dikerjakan");
  assert.equal(reopenedTask.status_efektif, "terlambat");
  assert.equal(reopenedTask.is_terlambat, true);
  assert.equal(reopenedTask.completed_at, null);

  // 9. Edit deadline to future date -> clears overdue
  const rescheduleRes = await fetch(`${baseUrl}/api/individual-tasks/${pastDateTask.id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      judul: "Laporan Praktikum (Revisi)",
      deadline_tanggal: "2026-12-03",
      deadline_waktu: "18:00",
    }),
  });
  assert.equal(rescheduleRes.status, 200);
  const rescheduled = (await rescheduleRes.json()).tugas;
  assert.equal(rescheduled.judul, "Laporan Praktikum (Revisi)");
  assert.equal(rescheduled.is_terlambat, false);
  assert.equal(rescheduled.is_segera, true);
  assert.equal(rescheduled.status_efektif, "sedang_dikerjakan");

  // 10. Delete task -> removed cleanly
  const delRes = await fetch(`${baseUrl}/api/individual-tasks/${upcomingTask.id}`, {
    method: "DELETE",
    headers: { "x-user-id": "1" },
  });
  assert.equal(delRes.status, 200);
  assert.deepEqual(await delRes.json(), { ok: true, id: upcomingTask.id });

  const afterDel = await (await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(afterDel.tugas.length, 3);
  assert.equal(afterDel.tugas.some((x) => x.id === upcomingTask.id), false);
});

test("Tugas Individu enforces strict student ownership, role boundaries, and input validation", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mahasiswa A", email: "a@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Mahasiswa B", email: "b@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Dosen", email: "d@x.com", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
      5: { id: 5, nama: "Nonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif" },
    },
  });

  const baseUrl = await listen(t, setupApp(store));

  // Unauthenticated -> 401
  assert.equal((await fetch(`${baseUrl}/api/individual-tasks`)).status, 401);

  // Dosen, Admin, and Inactive student -> 403
  assert.equal((await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "3" } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "4" } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "5" } })).status, 403);

  // Student A creates a task (attempting to spoof user_id=2 must be ignored)
  const createRes = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({
      user_id: 2,
      judul: "Tugas Rahasia A",
      deadline_tanggal: "2026-12-10",
    }),
  });
  assert.equal(createRes.status, 201);
  const taskA = (await createRes.json()).tugas;
  assert.equal(taskA.user_id, 1);

  // Student B sees empty list, gets 404 on PATCH and DELETE of Student A's task
  const listB = await (await fetch(`${baseUrl}/api/individual-tasks`, { headers: { "x-user-id": "2" } })).json();
  assert.deepEqual(listB.tugas, []);

  assert.equal(
    (
      await fetch(`${baseUrl}/api/individual-tasks/${taskA.id}`, {
        method: "PATCH",
        headers: { "x-user-id": "2", "content-type": "application/json" },
        body: JSON.stringify({ judul: "Dibajak B" }),
      })
    ).status,
    404
  );

  assert.equal(
    (
      await fetch(`${baseUrl}/api/individual-tasks/${taskA.id}`, {
        method: "DELETE",
        headers: { "x-user-id": "2" },
      })
    ).status,
    404
  );

  // Validation checks
  const badCases = [
    { judul: "", deadline_tanggal: "2026-12-10" }, // missing title
    { judul: "A".repeat(151), deadline_tanggal: "2026-12-10" }, // title too long
    { judul: "Valid", deadline_tanggal: "" }, // missing deadline
    { judul: "Valid", deadline_tanggal: "2026-02-30" }, // invalid calendar date
    { judul: "Valid", deadline_tanggal: "2026-12-10", deadline_waktu: "25:00" }, // invalid time
    { judul: "Valid", deadline_tanggal: "2026-12-10", prioritas: "kritis" }, // invalid priority
    { judul: "Valid", deadline_tanggal: "2026-12-10", status: "terlambat" }, // manual overdue forbidden
  ];
  for (const body of badCases) {
    const res = await fetch(`${baseUrl}/api/individual-tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    assert.equal(res.status, 400, `Expected 400 for payload: ${JSON.stringify(body)}`);
  }

  // Invalid non-numeric ID -> 404
  assert.equal(
    (
      await fetch(`${baseUrl}/api/individual-tasks/abc`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ judul: "X" }),
      })
    ).status,
    404
  );

  // Global search scoping: Student A finds own task; Student B, Dosen, and Admin do NOT
  const searchA = await (await fetch(`${baseUrl}/api/search?q=rahasia`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(searchA.results.length, 1);
  assert.equal(searchA.results[0].type, "Tugas Individu");
  assert.equal(searchA.results[0].href, "/tugas-individu.html");

  const searchB = await (await fetch(`${baseUrl}/api/search?q=rahasia`, { headers: { "x-user-id": "2" } })).json();
  assert.equal(searchB.results.length, 0);

  const searchDosen = await (await fetch(`${baseUrl}/api/search?q=rahasia`, { headers: { "x-user-id": "3" } })).json();
  assert.equal(searchDosen.results.length, 0);

  const searchAdmin = await (await fetch(`${baseUrl}/api/search?q=rahasia`, { headers: { "x-user-id": "4" } })).json();
  assert.equal(searchAdmin.results.length, 0);
});

test("Dashboard integrates student Tugas Individu notifications and summary without leaking to dosen/admin", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mahasiswa A", email: "a@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Mahasiswa B", email: "b@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Dosen", email: "d@x.com", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    individual_tasks: {
      10: {
        id: 10,
        user_id: 1,
        judul: "Esai Etika Profesi",
        mata_kuliah: "Etika Profesi",
        deskripsi: "",
        deadline_tanggal: "2026-11-29",
        deadline_waktu: "23:59",
        prioritas: "tinggi",
        status: "belum_dikerjakan",
        completed_at: null,
        created_at: "2026-11-20 08:00:00",
        updated_at: "2026-11-20 08:00:00",
      },
      11: {
        id: 11,
        user_id: 1,
        judul: "Latihan Jaringan",
        mata_kuliah: "Jarkom",
        deskripsi: "",
        deadline_tanggal: "2026-12-03",
        deadline_waktu: null,
        prioritas: "sedang",
        status: "sedang_dikerjakan",
        completed_at: null,
        created_at: "2026-11-28 08:00:00",
        updated_at: "2026-11-28 08:00:00",
      },
      12: {
        id: 12,
        user_id: 1,
        judul: "Tugas Sudah Beres",
        mata_kuliah: "",
        deskripsi: "",
        deadline_tanggal: "2026-11-25",
        deadline_waktu: null,
        prioritas: "rendah",
        status: "selesai",
        completed_at: "2026-11-24 10:00:00",
        created_at: "2026-11-20 08:00:00",
        updated_at: "2026-11-24 10:00:00",
      },
    },
  });

  const fixedNow = () => ({
    tanggal: "2026-12-01",
    waktu: "14:00",
    waktuDetik: "14:00:00",
    timezone: "Asia/Makassar",
  });
  const baseUrl = await listen(t, setupApp(store, { nowParts: fixedNow }));

  // Student A gets overdue + imminent individual notifications (completed task excluded)
  const dashA = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "1" } })).json();
  assert.deepEqual(dashA.tugas_individu_ringkasan, {
    total: 3,
    belum_dikerjakan: 1,
    sedang_dikerjakan: 1,
    selesai: 1,
    terlambat: 1,
    segera: 1,
  });
  assert.equal(dashA.tugas_individu_segera.length, 2);
  const indNotifs = dashA.notifikasi.filter((n) => n.sumber === "tugas_individu");
  assert.equal(indNotifs.length, 2);
  assert.equal(indNotifs[0].jenis, "terlambat");
  assert.equal(indNotifs[0].href, "/tugas-individu.html");
  assert.equal(indNotifs[1].jenis, "segera");
  assert.equal(indNotifs[1].href, "/tugas-individu.html");

  // Student B sees zero of Student A's personal tasks
  const dashB = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "2" } })).json();
  assert.equal(dashB.tugas_individu_ringkasan.total, 0);
  assert.equal(dashB.notifikasi.length, 0);

  // Dosen & Admin do not receive any student personal task data or notifications
  const dashDosen = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "3" } })).json();
  assert.equal(dashDosen.tugas_individu_ringkasan, null);
  assert.deepEqual(dashDosen.tugas_individu_segera, []);
  assert.equal(dashDosen.notifikasi.some((n) => n.sumber === "tugas_individu"), false);

  const dashAdmin = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "4" } })).json();
  assert.equal(dashAdmin.tugas_individu_ringkasan, null);
  assert.deepEqual(dashAdmin.tugas_individu_segera, []);
});

test("Tugas Individu supports optional reference URL and subtasks checklist with validation", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Budi", email: "budi@x.com", role: "mahasiswa", status: "aktif" },
    },
  });
  const baseUrl = await listen(t, setupApp(store));
  const headers = { "x-user-id": "1", "content-type": "application/json" };

  // Create with valid URL + subtasks
  const createRes = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Makalah AI",
      deadline_tanggal: "2026-12-10",
      tautan_url: "https://classroom.google.com/c/123",
      subtugas: [
        { id: "s1", teks: "Cari jurnal", selesai: true },
        { id: "s2", teks: "Tulis draf", selesai: false },
      ],
    }),
  });
  assert.equal(createRes.status, 201);
  const created = (await createRes.json()).tugas;
  assert.equal(created.tautan_url, "https://classroom.google.com/c/123");
  assert.equal(created.subtugas_total, 2);
  assert.equal(created.subtugas_selesai, 1);

  // Toggle subtask via PATCH
  const patchRes = await fetch(`${baseUrl}/api/individual-tasks/${created.id}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({
      subtugas: [
        { id: "s1", teks: "Cari jurnal", selesai: true },
        { id: "s2", teks: "Tulis draf", selesai: true },
      ],
    }),
  });
  assert.equal(patchRes.status, 200);
  const patched = (await patchRes.json()).tugas;
  assert.equal(patched.subtugas_selesai, 2);

  // Reject unsafe URL protocol
  const badUrlRes = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "XSS URL",
      deadline_tanggal: "2026-12-10",
      tautan_url: "javascript:alert(1)",
    }),
  });
  assert.equal(badUrlRes.status, 400);

  // Reject > 20 subtasks
  const tooManySubs = Array.from({ length: 21 }, (_, i) => ({ teks: `Langkah ${i + 1}`, selesai: false }));
  const badSubRes = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      judul: "Terlalu banyak langkah",
      deadline_tanggal: "2026-12-10",
      subtugas: tooManySubs,
    }),
  });
  assert.equal(badSubRes.status, 400);
});

test("Tugas Individu static page and topbar navigation wiring stay role-scoped", () => {
  const html = readFrontend("tugas-individu.html");
  const notifHtml = fs.readFileSync(path.join(FRONTEND, "src", "pages", "notifikasi", "Main.svelte"), "utf8");
  const indexSource = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  const topbar = readFrontend("topbar.js");
  const panduan = fs.readFileSync(path.join(FRONTEND, "src", "pages", "panduan", "panduan-data.js"), "utf8");
  const tour = readFrontend("tour.js");

  assert.match(html, /id="dlgTugas"/);
  assert.match(html, /id="formTugas"/);
  assert.match(html, /id="kpis"/);
  assert.match(html, /id="kalenderDeadline"/);
  assert.match(html, /id="daftarMataKuliah"/);
  assert.match(html, /id="inputTautan"/);
  assert.match(html, /id="inputSubtugasBaru"/);
  assert.match(html, /id="filterPrioritas"/);
  assert.match(html, /id="urutkan"/);
  assert.match(indexSource, /<script type="module" src="\/src\/app\/main\.js"><\/script>/);
  assert.match(fs.readFileSync(path.join(FRONTEND, "src", "app", "routes.js"), "utf8"), /pages\/tugas-individu\/Main\.svelte/);

  // Migrasi Svelte: daftar tugas individu di dashboard kini menyatu ke daftar "Fokus &
  // deadline terdekat" (tab filter "individu"); tidak ada lagi elemen daftarIndividuDash,
  // dan prerender dashboard.html kosong (butuh sesi login). Dicek di sumber StudentDashboard.
  const studentDashboard = readFrontend("StudentDashboard.svelte", "dashboard");
  assert.match(studentDashboard, /id:\s*"individu", label:\s*"Individu"/);
  assert.match(studentDashboard, /href="\/tugas-individu\.html"/);
  assert.match(notifHtml, /id="filterSumber"/);
  assert.match(notifHtml, /id="filterBaca"/);
  assert.match(notifHtml, /id="btnTandaiSemua"/);
  assert.match(topbar, /kunci:\s*"tugas-individu"/);
  assert.match(topbar, /href:\s*"\/tugas-individu\.html"/);
  assert.match(panduan, /Tugas Individu/);
  assert.match(tour, /Tugas Individu/);
});
