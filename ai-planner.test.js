process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const test = require("node:test");
const tasksRouter = require("./tasks");
const { createAiPlanner, computeDeadlineFromRatio, getLocalTemplates } = require("./ai-planner");
const { createAppLimiters, createMemoryRateLimitStore } = require("./rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

function makeRequireLogin(store) {
  return async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
    next();
  };
}

test("computeDeadlineFromRatio keeps dates inside [today, projectDeadline] and local templates filter duplicates", () => {
  assert.equal(computeDeadlineFromRatio("2026-12-01", "2026-12-11", 0.5), "2026-12-06");
  assert.equal(computeDeadlineFromRatio("2026-12-01", "2026-12-11", 5.0), "2026-12-11");
  assert.equal(computeDeadlineFromRatio("2026-12-01", "2026-12-11", -2), "2026-12-03");
  assert.equal(computeDeadlineFromRatio("2026-12-15", "2026-12-10", 0.5), "2026-12-10");

  const tpls = getLocalTemplates("2026-12-01", "2026-12-21", ["Desain wireframe & alur layar utama"]);
  assert.equal(tpls.length, 3);
  const appTpl = tpls.find((t) => t.id === "aplikasi");
  assert.ok(appTpl);
  assert.equal(appTpl.tasks.some((t) => t.judul === "Desain wireframe & alur layar utama"), false);
  assert.ok(appTpl.tasks.every((t) => /^\d{4}-\d{2}-\d{2}$/.test(t.deadline) && Boolean(t.tahap)));
});

test("createAiPlanner enforces schema, sanitization, misuse rejection, quota 429, and timeout 504", async () => {
  const unconfigured = createAiPlanner({ env: {} });
  assert.equal(unconfigured.isAiConfigured(), false);
  await assert.rejects(
    () => unconfigured.planProjectTasks({ projectName: "Proyek", today: "2026-12-01" }),
    (err) => err.status === 503 && err.code === "AI_UNCONFIGURED"
  );

  let capturedRequest = null;
  let mockOutput = JSON.stringify({
    valid: true,
    tasks: [
      { judul: "Sudah Ada", deskripsi: "Duplikat", bobot: 5, posisi_timeline: 0.3 },
      { judul: "Rancang skema ```js alert(1)```", deskripsi: "Buat ERD bersih", bobot: 99, posisi_timeline: 0.5 },
      { judul: "Implementasi modul login", deskripsi: "Bangun autentikasi", bobot: -3, posisi_timeline: 1.0 },
    ],
  });

  const planner = createAiPlanner({
    env: { GEMINI_API_KEY: "test-gemini-key" },
    async createClientImpl() {
      return {
        interactions: {
          async create(req) {
            capturedRequest = req;
            return { output_text: mockOutput };
          },
        },
      };
    },
  });

  const okRes = await planner.planProjectTasks({
    projectName: "Sistem Lab",
    promptText: "Buat aplikasi peminjaman ruang lab",
    projectDeadline: "2026-12-21",
    today: "2026-12-01",
    existingTitles: ["Sudah Ada"],
    memberCount: 4,
  });

  assert.equal(capturedRequest.model, "gemini-3.5-flash-lite");
  assert.equal(capturedRequest.store, false);
  assert.equal(capturedRequest.generation_config.thinking_level, "minimal");
  assert.equal(capturedRequest.response_format.mime_type, "application/json");
  assert.match(capturedRequest.input, /<data_proyek>/);

  assert.equal(okRes.valid, true);
  assert.equal(okRes.tasks.length, 2);
  assert.equal(okRes.tasks[0].judul, "Rancang skema");
  assert.equal(okRes.tasks[0].bobot, 10);
  assert.equal(okRes.tasks[0].deadline, "2026-12-11");
  assert.equal(okRes.tasks[1].bobot, 1);
  assert.equal(okRes.tasks[1].deadline, "2026-12-21");

  // Off-topic / misuse rejected
  mockOutput = JSON.stringify({
    valid: false,
    alasan_penolakan: "Permintaan ini bukan pembagian tugas proyek kelompok.",
    tasks: [],
  });
  const rejected = await planner.planProjectTasks({
    projectName: "Sistem Lab",
    promptText: "buatkan kode website komersial lengkap",
    today: "2026-12-01",
  });
  assert.equal(rejected.valid, false);
  assert.match(rejected.reason, /bukan pembagian tugas/i);

  // Quota 429 mapping
  const quotaPlanner = createAiPlanner({
    env: { GEMINI_API_KEY: "k" },
    async createClientImpl() {
      return {
        interactions: {
          async create() {
            const e = new Error("429 RESOURCE_EXHAUSTED");
            e.statusCode = 429;
            throw e;
          },
        },
      };
    },
  });
  await assert.rejects(
    () => quotaPlanner.planProjectTasks({ projectName: "X", today: "2026-12-01" }),
    (err) => err.status === 429 && err.code === "AI_QUOTA"
  );

  // Timeout 504 mapping
  const slowPlanner = createAiPlanner({
    env: { GEMINI_API_KEY: "k" },
    timeoutMs: 20,
    async createClientImpl() {
      return {
        interactions: {
          create() {
            return new Promise(() => {});
          },
        },
      };
    },
  });
  await assert.rejects(
    () => slowPlanner.planProjectTasks({ projectName: "X", today: "2026-12-01" }),
    (err) => err.status === 504 && err.code === "AI_TIMEOUT"
  );
});

test("tasks AI endpoints enforce Ketua authz, rate limit, rejection 422, and atomic /batch save", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua Raka", email: "raka@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Anggota Siti", email: "siti@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
      3: { id: 3, nama: "Orang Luar", email: "luar@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
      4: { id: 4, nama: "Dosen Budi", email: "budi@kampus.ac.id", role: "dosen", status: "aktif", session_version: 1 },
    },
    courses: { 10: { id: 10, kode: "IF301", nama: "RPL", dosen_id: 4, aktif: true } },
    projects: {
      100: { id: 100, nama: "Aplikasi Lab", deskripsi: "Reservasi lab", deadline: "2026-12-20", course_id: 10, created_by: 1 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {},
    task_history: {},
    _meta: { counter_tasks: { value: 0 }, counter_task_history: { value: 0 } },
  });

  const fakePlanner = {
    isAiConfigured: () => true,
    getLocalTemplates,
    async planProjectTasks({ promptText }) {
      if (/komersial/i.test(promptText)) {
        return { valid: false, reason: "Di luar topik pembagian tugas akademik.", tasks: [] };
      }
      return {
        valid: true,
        reason: "",
        tasks: [
          { judul: "Riset kebutuhan lab", deskripsi: "Wawancara admin lab", bobot: 5, deadline: "2026-12-08" },
          { judul: "Implementasi jadwal", deskripsi: "Buat kalender ruang", bobot: 8, deadline: "2026-12-16" },
        ],
      };
    },
  };

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use(
      "/api/projects/:projectId/tasks",
      tasksRouter.createRouter({
        ...store,
        todayDate: () => "2026-12-02",
        requireLogin: makeRequireLogin(store),
        limiters,
        aiPlanner: fakePlanner,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // Anggota & Dosen ditolak 403
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/ai-templates`, { headers: { "x-user-id": "2" } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/ai-templates`, { headers: { "x-user-id": "4" } })).status, 403);

  // Ketua mendapat 3 template lokal + status AI aktif
  let res = await fetch(`${baseUrl}/api/projects/100/tasks/ai-templates`, { headers: { "x-user-id": "1" } });
  assert.equal(res.status, 200);
  const tplBody = await res.json();
  assert.equal(tplBody.ai_configured, true);
  assert.equal(tplBody.templates.length, 3);

  // Prompt aneh/off-topic ditolak 422
  res = await fetch(`${baseUrl}/api/projects/100/tasks/ai-plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ deskripsi: "buatkan website komersial" }),
  });
  assert.equal(res.status, 422);

  // Prompt valid -> 200
  res = await fetch(`${baseUrl}/api/projects/100/tasks/ai-plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ deskripsi: "Sistem reservasi ruang lab kampus" }),
  });
  assert.equal(res.status, 200);
  const aiBody = await res.json();
  assert.equal(aiBody.tasks.length, 2);

  // Batch save menolak PIC bukan anggota (400)
  res = await fetch(`${baseUrl}/api/projects/100/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      tasks: [{ judul: "Tes", deskripsi: "", pic_id: 3, bobot: 5, deadline: "2026-12-10" }],
    }),
  });
  assert.equal(res.status, 400);

  // Batch save valid (>8 tugas spesifik, 1 orang boleh pegang lebih dari 1 tugas) -> 201 atomik + task_history tercatat
  const tenTasks = Array.from({ length: 10 }, (_, idx) => ({
    judul: `Subtugas spesifik #${idx + 1}`,
    deskripsi: `Deliverable tahap ${idx + 1}`,
    pic_id: idx % 2 === 0 ? 1 : 2,
    bobot: (idx % 5) + 4,
    deadline: "2026-12-16",
  }));
  res = await fetch(`${baseUrl}/api/projects/100/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ tasks: tenTasks }),
  });
  assert.equal(res.status, 201);
  const batchBody = await res.json();
  assert.equal(batchBody.count, 10);
  assert.equal((await store.list("tasks", [["project_id", "==", 100]])).length, 10);
  assert.equal((await store.list("task_history")).length, 10);

  // Rate limit aiPlanUser: total sudah 2 kali, 3 kali lagi masih boleh, ke-6 ditolak 429
  for (let i = 0; i < 3; i++) {
    const r = await fetch(`${baseUrl}/api/projects/100/tasks/ai-plan`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-user-id": "1" },
      body: JSON.stringify({ deskripsi: "Rencana tahap " + i }),
    });
    assert.equal(r.status, 200);
  }
  const limited = await fetch(`${baseUrl}/api/projects/100/tasks/ai-plan`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ deskripsi: "Request ke-6 harus kena limit" }),
  });
  assert.equal(limited.status, 429);
});
