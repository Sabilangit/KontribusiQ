process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const individualTasksRouter = require("./individual-tasks");
const searchRouter = require("./search-routes");
const { createAppLimiters, createMemoryRateLimitStore } = require("./rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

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

test("Tugas Individu static page and topbar navigation wiring stay role-scoped", () => {
  const html = fs.readFileSync(path.join(__dirname, "public", "tugas-individu.html"), "utf8");
  const topbar = fs.readFileSync(path.join(__dirname, "public", "topbar.js"), "utf8");

  assert.match(html, /id="dlgTugas"/);
  assert.match(html, /id="formTugas"/);
  assert.match(html, /id="kpis"/);
  assert.match(html, /id="filterPrioritas"/);
  assert.match(html, /id="urutkan"/);
  assert.match(html, /src="tugas-individu\.js"/);

  assert.match(topbar, /kunci:\s*"tugas-individu"/);
  assert.match(topbar, /href:\s*"\/tugas-individu\.html"/);
});
