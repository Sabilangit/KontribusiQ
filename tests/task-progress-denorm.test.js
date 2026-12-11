process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const tasksRouter = require("../routes/tasks");
const progressRouter = require("../routes/progress");
const dashboardRouter = require("../routes/dashboard");
const contributionRouter = require("../routes/contribution");
const { getAccessibleProjects } = require("../lib/access");
const { backfillTaskProgress } = require("../scripts/backfill-task-progress");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
const { readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

function makeRequireLogin(store) {
  return async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role, email_verified: Boolean(u.email_verified) };
    next();
  };
}

test("task creation & progress transitions maintain persen, aktivitas_terakhir, and completed_at with 0 progress_logs reads on hot endpoints", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "ketua@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota", email: "anggota@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      10: { id: 10, nama: "Proyek Cepat", deadline: "2026-12-20", created_by: 1 },
    },
    project_members: {
      "10_1": { project_id: 10, user_id: 1, peran_proyek: "ketua" },
      "10_2": { project_id: 10, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {},
    progress_logs: {},
    task_history: {},
    peer_ratings: {},
  });

  let progressLogsListReads = 0;
  let progressLogsListInReads = 0;
  const countingStore = {
    ...store,
    async list(col, filters, order) {
      if (col === "progress_logs") progressLogsListReads++;
      return store.list(col, filters, order);
    },
    async listIn(col, field, values) {
      if (col === "progress_logs") progressLogsListInReads++;
      return store.listIn(col, field, values);
    },
  };

  let clockIdx = 0;
  const timestamps = [
    "2026-12-01 08:00:00", // create task
    "2026-12-02 09:00:00", // 50%
    "2026-12-03 10:00:00", // 100% (first completion)
    "2026-12-04 11:00:00", // 50% (reopen -> completed_at resets to null)
    "2026-12-05 12:00:00", // 100% (re-completed -> Dec 5)
    "2026-12-08 13:00:00", // 100% again (must preserve Dec 5, NOT overwrite with Dec 8)
    "2026-12-09 14:00:00", // batch create
  ];
  const nextNow = () => timestamps[Math.min(clockIdx++, timestamps.length - 1)];

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = makeRequireLogin(store);
  const app = createMemoryApp((a) => {
    a.use(
      "/api/projects/:projectId/tasks/:taskId/progress",
      progressRouter.createRouter({ ...store, now: nextNow, requireLogin, limiters })
    );
    a.use(
      "/api/projects/:projectId/tasks",
      tasksRouter.createRouter({ ...countingStore, now: nextNow, requireLogin, limiters })
    );
    a.use(
      "/api/projects/:projectId/contribution",
      contributionRouter.createRouter({ ...countingStore, todayDate: () => "2026-12-06", requireLogin, limiters })
    );
    a.use(
      "/api/dashboard",
      dashboardRouter.createRouter({
        ...countingStore,
        todayDate: () => "2026-12-06",
        nowParts: () => ({ tanggal: "2026-12-06", waktu: "10:00", waktuDetik: "10:00:00", timezone: "UTC" }),
        requireLogin,
        limiters,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // 1. Create task -> initialized with persen=0, aktivitas_terakhir, completed_at=null
  const createRes = await fetch(`${baseUrl}/api/projects/10/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "Fitur Auth", pic_id: 2, bobot: 5, deadline: "2026-12-06" }),
  });
  assert.equal(createRes.status, 201);
  const taskId = (await createRes.json()).tugas.id;
  let storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.persen, 0);
  assert.equal(storedTask.aktivitas_terakhir, "2026-12-01 08:00:00");
  assert.equal(storedTask.completed_at, null);

  async function postProgress(persen, catatan) {
    const fd = new FormData();
    fd.append("persen", String(persen));
    fd.append("catatan", catatan);
    const res = await fetch(`${baseUrl}/api/projects/10/tasks/${taskId}/progress`, {
      method: "POST",
      headers: { "x-user-id": "2" },
      body: fd,
    });
    assert.equal(res.status, 201);
  }

  // 2. 0 -> 50 -> 100 -> 50 -> 100 -> 100 transition accuracy
  await postProgress(50, "Setengah jalan");
  storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.persen, 50);
  assert.equal(storedTask.aktivitas_terakhir, "2026-12-02 09:00:00");
  assert.equal(storedTask.completed_at, null);

  await postProgress(100, "Selesai tahap 1");
  storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.completed_at, "2026-12-03 10:00:00");

  await postProgress(50, "Perlu revisi");
  storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.completed_at, null);

  await postProgress(100, "Selesai final");
  storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.completed_at, "2026-12-05 12:00:00");

  await postProgress(100, "Tambahan catatan akhir");
  storedTask = await store.get("tasks", taskId);
  assert.equal(storedTask.persen, 100);
  assert.equal(storedTask.aktivitas_terakhir, "2026-12-08 13:00:00");
  assert.equal(storedTask.completed_at, "2026-12-05 12:00:00");

  // 3. Batch create also sets denormalized defaults
  const batchRes = await fetch(`${baseUrl}/api/projects/10/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ tasks: [{ judul: "Batch 1", pic_id: 2, bobot: 3, deadline: "2026-12-10" }] }),
  });
  assert.equal(batchRes.status, 201);
  const batchId = (await batchRes.json()).tugas[0].id;
  const batchStored = await store.get("tasks", batchId);
  assert.equal(batchStored.persen, 0);
  assert.equal(batchStored.aktivitas_terakhir, "2026-12-09 14:00:00");
  assert.equal(batchStored.completed_at, null);

  // 4. Reset read counters and call GET /tasks, PATCH /tasks/:id, GET /dashboard, GET /contribution, collectUrgentReminders
  progressLogsListReads = 0;
  progressLogsListInReads = 0;

  const listRes = await fetch(`${baseUrl}/api/projects/10/tasks`, { headers: { "x-user-id": "1" } });
  assert.equal(listRes.status, 200);
  const listBody = await listRes.json();
  assert.equal(listBody.tugas.find((x) => x.id === taskId).persen, 100);

  const patchRes = await fetch(`${baseUrl}/api/projects/10/tasks/${batchId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "Batch 1 Revisi" }),
  });
  assert.equal(patchRes.status, 200);
  assert.equal((await patchRes.json()).tugas.persen, 0);

  const dashRes = await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "2" } });
  assert.equal(dashRes.status, 200);
  const dashBody = await dashRes.json();
  assert.equal(dashBody.ringkasan.tugas_selesai, 1);

  const contribRes = await fetch(`${baseUrl}/api/projects/10/contribution`, { headers: { "x-user-id": "1" } });
  assert.equal(contribRes.status, 200);
  const contribBody = await contribRes.json();
  const anggotaScore = contribBody.anggota.find((a) => a.id === 2);
  // Task completed on Dec 5 against Dec 6 deadline -> on time! (Not Dec 8!)
  assert.equal(anggotaScore.waktu.tepat, 1);
  assert.equal(anggotaScore.waktu.terlambat, 0);

  const reminders = await dashboardRouter.collectUrgentReminders(
    { id: 2, role: "mahasiswa" },
    {
      ...countingStore,
      todayDate: () => "2026-12-08",
      nowParts: () => ({ tanggal: "2026-12-08", waktu: "10:00", waktuDetik: "10:00:00", timezone: "UTC" }),
    }
  );
  assert.equal(reminders.length, 1); // Only batch task (deadline Dec 10), not completed task

  // ZERO reads to progress_logs across all 5 read paths!
  assert.equal(progressLogsListReads, 0);
  assert.equal(progressLogsListInReads, 0);
});

test("mixed legacy + denormalized tasks fallback read-only to progress_logs only for legacy task IDs", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "ketua@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      10: { id: 10, nama: "Proyek Campuran", deadline: "2026-12-20", created_by: 1 },
    },
    project_members: {
      "10_1": { project_id: 10, user_id: 1, peran_proyek: "ketua" },
    },
    tasks: {
      // Legacy task (no persen / aktivitas_terakhir / completed_at)
      1: { id: 1, project_id: 10, judul: "Legacy Task", pic_id: 1, bobot: 5, deadline: "2026-12-10", status: "selesai", created_at: "2026-12-01 08:00:00" },
      // Modern denormalized task
      2: { id: 2, project_id: 10, judul: "Modern Task", pic_id: 1, bobot: 5, deadline: "2026-12-10", status: "sedang_dikerjakan", persen: 40, aktivitas_terakhir: "2026-12-04 08:00:00", completed_at: null, created_at: "2026-12-01 08:00:00" },
    },
    progress_logs: {
      10: { id: 10, task_id: 1, user_id: 1, persen: 100, catatan: "Done legacy", created_at: "2026-12-05 09:00:00" },
      11: { id: 11, task_id: 2, user_id: 1, persen: 40, catatan: "Modern log", created_at: "2026-12-04 08:00:00" },
    },
    peer_ratings: {},
  });

  const queriedLogTaskIds = [];
  const spyStore = {
    ...store,
    async listIn(col, field, values) {
      if (col === "progress_logs" && field === "task_id") queriedLogTaskIds.push(...values);
      return store.listIn(col, field, values);
    },
  };

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = makeRequireLogin(store);
  const app = createMemoryApp((a) => {
    a.use("/api/dashboard", dashboardRouter.createRouter({
      ...spyStore,
      todayDate: () => "2026-12-06",
      nowParts: () => ({ tanggal: "2026-12-06", waktu: "10:00", waktuDetik: "10:00:00", timezone: "UTC" }),
      requireLogin,
      limiters,
    }));
    a.use("/api/projects/:projectId/contribution", contributionRouter.createRouter({
      ...spyStore,
      todayDate: () => "2026-12-06",
      requireLogin,
      limiters,
    }));
  });
  const baseUrl = await listen(t, app);

  const dashRes = await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "1" } });
  assert.equal(dashRes.status, 200);
  const dashBody = await dashRes.json();
  assert.equal(dashBody.ringkasan.tugas_selesai, 1);
  assert.equal(dashBody.proyek[0].progres_persen, 70); // (100*5 + 40*5)/10

  const contribRes = await fetch(`${baseUrl}/api/projects/10/contribution`, { headers: { "x-user-id": "1" } });
  assert.equal(contribRes.status, 200);
  const contribBody = await contribRes.json();
  assert.equal(contribBody.anggota[0].tugas.skor, 70);
  assert.equal(contribBody.anggota[0].waktu.tepat, 1);

  // Only legacy task id=1 was queried from progress_logs, NEVER modern task id=2!
  assert.deepEqual(queriedLogTaskIds, [1, 1]);
  // Read-only fallback must NOT mutate legacy task document during GET
  assert.equal((await store.get("tasks", 1)).persen, undefined);
});

test("legacy completed task re-submission at 100% preserves original historical completed_at", async (t) => {
  const store = createMockStore({
    users: { 1: { id: 1, nama: "PIC", email: "pic@kampus.ac.id", role: "mahasiswa", status: "aktif" } },
    projects: { 10: { id: 10, nama: "P", created_by: 1 } },
    project_members: { "10_1": { project_id: 10, user_id: 1, peran_proyek: "ketua" } },
    tasks: {
      1: { id: 1, project_id: 10, judul: "Legacy Done", pic_id: 1, bobot: 5, deadline: "2026-12-02", status: "selesai", created_at: "2026-12-01 08:00:00" },
    },
    progress_logs: {
      1: { id: 1, task_id: 1, user_id: 1, persen: 100, catatan: "Done on time", created_at: "2026-12-02 09:00:00" },
    },
    _meta: {
      counter_progress_logs: { value: 1 },
    },
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use(
      "/api/projects/:projectId/tasks/:taskId/progress",
      progressRouter.createRouter({
        ...store,
        now: () => "2026-12-08 10:00:00",
        requireLogin: makeRequireLogin(store),
        limiters,
      })
    );
  });
  const baseUrl = await listen(t, app);

  const fd = new FormData();
  fd.append("persen", "100");
  fd.append("catatan", "Tambah tautan bukti susulan");
  const res = await fetch(`${baseUrl}/api/projects/10/tasks/1/progress`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: fd,
  });
  assert.equal(res.status, 201);
  const updated = await store.get("tasks", 1);
  assert.equal(updated.persen, 100);
  assert.equal(updated.aktivitas_terakhir, "2026-12-08 10:00:00");
  assert.equal(updated.completed_at, "2026-12-02 09:00:00");
});

test("access.js getAccessibleProjects scopes dosen projects via listIn instead of full collection scan", async () => {
  const store = createMockStore({
    courses: {
      10: { id: 10, kode: "IF101", dosen_id: 5 },
      20: { id: 20, kode: "IF202", dosen_id: 6 },
    },
    projects: {
      1: { id: 1, nama: "P1", course_id: 10 },
      2: { id: 2, nama: "P2", course_id: 20 },
      3: { id: 3, nama: "P3", course_id: null },
    },
  });

  let fullProjectScans = 0;
  let scopedProjectQueries = 0;
  const spyDeps = {
    ...store,
    async list(col, filters, order) {
      if (col === "projects" && (!filters || filters.length === 0)) fullProjectScans++;
      return store.list(col, filters, order);
    },
    async listIn(col, field, values) {
      if (col === "projects" && field === "course_id") scopedProjectQueries++;
      return store.listIn(col, field, values);
    },
  };

  // Dosen with 1 course -> uses listIn, 0 full scans
  const d5Projects = await getAccessibleProjects({ id: 5, role: "dosen" }, spyDeps);
  assert.deepEqual(d5Projects.map((p) => p.id), [1]);
  assert.equal(fullProjectScans, 0);
  assert.equal(scopedProjectQueries, 1);

  // Dosen with 0 courses -> returns [] with 0 project reads
  const d99Projects = await getAccessibleProjects({ id: 99, role: "dosen" }, spyDeps);
  assert.deepEqual(d99Projects, []);
  assert.equal(fullProjectScans, 0);
  assert.equal(scopedProjectQueries, 1);
});

test("backfillTaskProgress supports --dry-run, idempotent updates, and --force recomputation", async () => {
  const store = createMockStore({
    tasks: {
      1: { id: 1, project_id: 10, judul: "Legacy Done", status: "selesai", created_at: "2026-12-01 08:00:00" },
      2: { id: 2, project_id: 10, judul: "Legacy Empty", status: "belum_dimulai", created_at: "2026-12-01 09:00:00" },
      3: { id: 3, project_id: 10, judul: "Already Done", status: "sedang_dikerjakan", persen: 60, aktivitas_terakhir: "2026-12-02 10:00:00", completed_at: null, created_at: "2026-12-01 08:00:00" },
    },
    progress_logs: {
      10: { id: 10, task_id: 1, persen: 100, created_at: "2026-12-02 08:00:00" },
      11: { id: 11, task_id: 1, persen: 50, created_at: "2026-12-03 08:00:00" },
      12: { id: 12, task_id: 1, persen: 100, created_at: "2026-12-04 08:00:00" },
      13: { id: 13, task_id: 1, persen: 100, created_at: "2026-12-05 08:00:00" },
      14: { id: 14, task_id: 3, persen: 60, created_at: "2026-12-02 10:00:00" },
    },
  });

  const noopLog = () => {};

  // 1. Dry-run finds 2 legacy tasks and writes nothing
  const dry = await backfillTaskProgress({ dryRun: true, deps: store, log: noopLog });
  assert.equal(dry.scanned, 3);
  assert.equal(dry.candidates, 2);
  assert.equal(dry.updated, 0);
  assert.equal((await store.get("tasks", 1)).persen, undefined);

  // 2. Real run updates only the 2 legacy tasks accurately
  const run1 = await backfillTaskProgress({ dryRun: false, deps: store, log: noopLog });
  assert.equal(run1.updated, 2);

  const t1 = await store.get("tasks", 1);
  assert.equal(t1.persen, 100);
  assert.equal(t1.aktivitas_terakhir, "2026-12-05 08:00:00");
  assert.equal(t1.completed_at, "2026-12-04 08:00:00");
  assert.equal(t1.status, "selesai");

  const t2 = await store.get("tasks", 2);
  assert.equal(t2.persen, 0);
  assert.equal(t2.aktivitas_terakhir, "2026-12-01 09:00:00");
  assert.equal(t2.completed_at, null);

  // 3. Second run is idempotent (0 candidates)
  const run2 = await backfillTaskProgress({ dryRun: false, deps: store, log: noopLog });
  assert.equal(run2.candidates, 0);
  assert.equal(run2.updated, 0);

  // 4. Force run processes all 3 tasks
  const forced = await backfillTaskProgress({ dryRun: false, force: true, deps: store, log: noopLog });
  assert.equal(forced.candidates, 3);
  assert.equal(forced.updated, 3);
});

test("Kanban instant drag supports 0% sedang_dikerjakan, 100% selesai, reopen, PIC-only authz, and UI drag contracts", async (t) => {
  const fs = require("fs");
  const path = require("path");
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "ketua@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota PIC", email: "pic@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      20: { id: 20, nama: "Proyek Kanban", deadline: "2026-12-20", created_by: 1 },
    },
    project_members: {
      "20_1": { project_id: 20, user_id: 1, peran_proyek: "ketua" },
      "20_2": { project_id: 20, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {
      5: {
        id: 5,
        project_id: 20,
        judul: "Susun instrumen survei",
        pic_id: 2,
        bobot: 6,
        deadline: "2026-12-15",
        status: "belum_dimulai",
        persen: 0,
        aktivitas_terakhir: "2026-12-03 08:00:00",
        completed_at: null,
        created_at: "2026-12-03 08:00:00",
      },
    },
    progress_logs: {},
    peer_ratings: {},
    _meta: { counter_progress_logs: { value: 0 } },
  });

  let tick = 0;
  const times = [
    "2026-12-03 09:00:00",
    "2026-12-03 09:01:00",
    "2026-12-03 09:02:00",
    "2026-12-03 09:03:00",
  ];
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = makeRequireLogin(store);
  const app = createMemoryApp((a) => {
    a.use(
      "/api/projects/:projectId/tasks/:taskId/progress",
      progressRouter.createRouter({
        ...store,
        now: () => times[Math.min(tick++, times.length - 1)],
        requireLogin,
        limiters,
      })
    );
    a.use(
      "/api/projects/:projectId/contribution",
      contributionRouter.createRouter({
        ...store,
        todayDate: () => "2026-12-03",
        requireLogin,
        limiters,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // Ketua bukan PIC tugas #5 -> ditolak 403
  let res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ persen: 0, status: "sedang_dikerjakan", catatan: "Coba pindah" }),
  });
  assert.equal(res.status, 403);

  // Status invalid -> 400
  res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({ persen: 0, status: "ngawur", catatan: "Status invalid" }),
  });
  assert.equal(res.status, 400);

  // 1. Drag Belum dimulai (0%) -> Sedang dikerjakan (tetap 0%, tanpa inflasi skor!)
  res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({
      persen: 0,
      status: "sedang_dikerjakan",
      catatan: "Memulai pengerjaan tugas (Sedang dikerjakan) melalui Kanban.",
    }),
  });
  assert.equal(res.status, 201);
  let body = await res.json();
  assert.equal(body.tugas.status, "sedang_dikerjakan");
  assert.equal(body.tugas.persen, 0);
  let taskDoc = await store.get("tasks", 5);
  assert.equal(taskDoc.status, "sedang_dikerjakan");
  assert.equal(taskDoc.persen, 0);
  assert.equal(taskDoc.completed_at, null);

  // Skor tugas tetap 0 saat 0% sedang_dikerjakan
  const contrib0 = await (await fetch(`${baseUrl}/api/projects/20/contribution`, { headers: { "x-user-id": "2" } })).json();
  assert.equal(contrib0.anggota[0].tugas.skor, 0);

  // 2. Drag Sedang dikerjakan (0%) -> Selesai (otomatis 100% + completed_at terisi)
  res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({
      persen: 100,
      status: "selesai",
      catatan: "Menyelesaikan tugas (100%) melalui Kanban.",
    }),
  });
  assert.equal(res.status, 201);
  body = await res.json();
  assert.equal(body.tugas.status, "selesai");
  assert.equal(body.tugas.persen, 100);
  taskDoc = await store.get("tasks", 5);
  assert.equal(taskDoc.completed_at, "2026-12-03 09:01:00");

  // 3. Reopen Selesai -> Sedang dikerjakan (50%, completed_at kembali null)
  res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({
      persen: 50,
      status: "sedang_dikerjakan",
      catatan: "Membuka kembali tugas ke Sedang dikerjakan (50%) melalui Kanban.",
    }),
  });
  assert.equal(res.status, 201);
  taskDoc = await store.get("tasks", 5);
  assert.equal(taskDoc.status, "sedang_dikerjakan");
  assert.equal(taskDoc.persen, 50);
  assert.equal(taskDoc.completed_at, null);

  // 4. Drag balik ke Belum dimulai (0%)
  res = await fetch(`${baseUrl}/api/projects/20/tasks/5/progress`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({
      persen: 0,
      status: "belum_dimulai",
      catatan: "Memindahkan status tugas ke Belum dimulai melalui Kanban.",
    }),
  });
  assert.equal(res.status, 201);
  taskDoc = await store.get("tasks", 5);
  assert.equal(taskDoc.status, "belum_dimulai");
  assert.equal(taskDoc.persen, 0);
  assert.equal((await store.list("progress_logs", [["task_id", "==", 5]])).length, 4);

  // 5. Kontrak UI drag-and-drop & animasi khusus Kanban
  // Migrasi Svelte: fungsi Kanban kini di frontend/static/proyek-kanban.js (bukan proyek.js).
  const proyekJs = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "proyek-kanban.js"), "utf8");
  const proyekCss = readFrontend("proyek.css");
  const iconsSvg = readFrontend("icons.svg");
  assert.match(proyekJs, /function pasangDragKanban/);
  assert.match(proyekJs, /function pindahStatusKanban/);
  assert.match(proyekCss, /\.kanban-drag-ghost/);
  assert.match(proyekCss, /\.kanban-drop-placeholder/);
  assert.match(iconsSvg, /id="grip-vertical"/);
});
