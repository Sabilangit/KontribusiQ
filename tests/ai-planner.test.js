process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const test = require("node:test");
const tasksRouter = require("../routes/tasks");
const {
  createAiPlanner,
  computeDeadlineFromRatio,
  computeScheduleFromRatios,
  sanitizePrasyaratTahap,
  getLocalTemplates,
} = require("../lib/ai-planner");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
const { readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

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
  assert.ok(appTpl.ringkasan_alur);
  assert.equal(appTpl.tasks.some((t) => t.judul === "Desain wireframe & alur layar utama"), false);
  assert.ok(
    appTpl.tasks.every(
      (t) =>
        /^\d{4}-\d{2}-\d{2}$/.test(t.deadline) &&
        Boolean(t.tahap) &&
        Array.isArray(t.langkah) &&
        t.langkah.length >= 2 &&
        Boolean(t.target_selesai) &&
        Boolean(t.saran_bukti) &&
        /Langkah kerja:/.test(t.deskripsi)
    )
  );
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
    ringkasan_alur: "Mulai dari skema data lalu kerjakan fitur login dan jadwal secara paralel.",
    tasks: [
      {
        tahap: "Riset",
        judul: "Sudah Ada",
        langkah: ["Langkah A", "Langkah B"],
        target_selesai: "Selesai",
        saran_bukti: "Docs",
        bobot: 5,
        posisi_timeline: 0.3,
      },
      {
        tahap: "Arsitektur",
        judul: "Rancang skema ```js alert(1)```",
        langkah: ["Identifikasi entitas", "Buat relasi tabel"],
        target_selesai: "ERD disetujui tim",
        saran_bukti: "Screenshot ERD",
        bobot: 99,
        posisi_timeline: 0.5,
      },
      {
        tahap: "Fitur",
        judul: "Implementasi modul login",
        langkah: ["Buat form masuk", "Validasi sesi"],
        target_selesai: "User bisa login dan logout",
        saran_bukti: "Commit GitHub",
        bobot: -3,
        posisi_timeline: 1.0,
      },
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
    kedalaman: "detail",
    gaya: "modul",
  });

  assert.equal(capturedRequest.model, "gemini-3.5-flash-lite");
  assert.equal(capturedRequest.store, false);
  assert.equal(capturedRequest.generation_config.thinking_level, "minimal");
  assert.equal(capturedRequest.response_format.mime_type, "application/json");
  assert.match(capturedRequest.input, /<data_proyek>/);
  assert.match(capturedRequest.input, /12 sampai 15 tugas/);
  assert.match(capturedRequest.input, /FITUR \/ MODUL/);

  assert.equal(okRes.valid, true);
  assert.match(okRes.ringkasan_alur, /skema data/i);
  assert.equal(okRes.tasks.length, 2);
  assert.equal(okRes.tasks[0].judul, "Rancang skema");
  assert.equal(okRes.tasks[0].bobot, 10);
  assert.equal(okRes.tasks[0].deadline, "2026-12-11");
  assert.equal(okRes.tasks[0].langkah.length, 2);
  assert.match(okRes.tasks[0].deskripsi, /1\. Identifikasi entitas/);
  assert.match(okRes.tasks[0].deskripsi, /Target selesai: ERD disetujui tim/);
  assert.match(okRes.tasks[0].deskripsi, /Bukti disarankan: Screenshot ERD/);
  assert.equal(okRes.tasks[1].bobot, 1);
  assert.equal(okRes.tasks[1].deadline, "2026-12-21");

  // Uji splitSingleTask (pecah 1 tugas besar jadi subtugas spesifik)
  mockOutput = JSON.stringify({
    valid: true,
    tasks: [
      {
        tahap: "Fitur",
        judul: "Buat UI form login",
        langkah: ["Rancang input email/password", "Tambah pesan validasi"],
        target_selesai: "Form responsif tampil rapi",
        saran_bukti: "Screenshot halaman login",
        bobot: 4,
        posisi_timeline: 0.5,
      },
      {
        tahap: "Fitur",
        judul: "Hubungkan API autentikasi",
        langkah: ["Kirim kredensial ke /api/login", "Tangani redirect & error"],
        target_selesai: "Login berhasil menyimpan sesi",
        saran_bukti: "Commit GitHub",
        bobot: 5,
        posisi_timeline: 1.0,
      },
    ],
  });
  const splitRes = await planner.splitSingleTask({
    projectName: "Sistem Lab",
    taskTitle: "Implementasi modul login",
    taskBobot: 8,
    taskDeadline: "2026-12-15",
    today: "2026-12-01",
  });
  assert.equal(splitRes.valid, true);
  assert.equal(splitRes.tasks.length, 2);
  assert.equal(splitRes.tasks[0].deadline, "2026-12-08");
  assert.equal(splitRes.tasks[1].deadline, "2026-12-15");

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
        return { valid: false, reason: "Di luar topik pembagian tugas akademik.", ringkasan_alur: "", tasks: [] };
      }
      return {
        valid: true,
        reason: "",
        ringkasan_alur: "Selesaikan riset dulu baru implementasi jadwal.",
        tasks: [
          { tahap: "Riset", judul: "Riset kebutuhan lab", deskripsi: "Wawancara admin lab", langkah: ["Siapkan pertanyaan", "Catat hasil"], target_selesai: "Daftar kebutuhan siap", saran_bukti: "Docs", bobot: 5, deadline: "2026-12-08" },
          { tahap: "Fitur", judul: "Implementasi jadwal", deskripsi: "Buat kalender ruang", langkah: ["Buat tabel jadwal", "Tambah filter ruang"], target_selesai: "Jadwal tampil akurat", saran_bukti: "Screenshot", bobot: 8, deadline: "2026-12-16" },
        ],
      };
    },
    async splitSingleTask({ taskTitle }) {
      return {
        valid: true,
        reason: "",
        tasks: [
          { tahap: "Fitur", judul: `${taskTitle} — Bagian UI`, deskripsi: "Langkah 1", langkah: ["Buat UI"], target_selesai: "UI siap", saran_bukti: "Screenshot", bobot: 4, deadline: "2026-12-12" },
          { tahap: "Fitur", judul: `${taskTitle} — Bagian API`, deskripsi: "Langkah 2", langkah: ["Buat API"], target_selesai: "API siap", saran_bukti: "Commit", bobot: 4, deadline: "2026-12-16" },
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

  // Endpoint /ai-split hanya boleh Ketua -> 403 bagi anggota, 200 bagi ketua
  assert.equal(
    (
      await fetch(`${baseUrl}/api/projects/100/tasks/ai-split`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": "2" },
        body: JSON.stringify({ judul: "Implementasi jadwal" }),
      })
    ).status,
    403
  );
  res = await fetch(`${baseUrl}/api/projects/100/tasks/ai-split`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "Implementasi jadwal", bobot: 8, deadline: "2026-12-16" }),
  });
  assert.equal(res.status, 200);
  const splitHttpBody = await res.json();
  assert.equal(splitHttpBody.tasks.length, 2);

  // Rate limit aiPlanUser (12/jam): sudah terpakai 3 kali (2 ai-plan + 1 ai-split), 9 kali lagi masih boleh, ke-13 ditolak 429
  for (let i = 0; i < 9; i++) {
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
    body: JSON.stringify({ deskripsi: "Request ke-13 harus kena limit" }),
  });
  assert.equal(limited.status, 429);
});

test("generateIndividualSubtasks sanitizes, deduplicates, rejects misuse, and handles unconfigured state", async () => {
  const unconfigured = createAiPlanner({ env: {} });
  await assert.rejects(
    () => unconfigured.generateIndividualSubtasks({ judul: "Resume Bab 4 Sistem Operasi" }),
    (err) => err.status === 503 && err.code === "AI_UNCONFIGURED"
  );

  let capturedPayload = null;
  const planner = createAiPlanner({
    env: { GEMINI_API_KEY: "test-key" },
    createClientImpl: async () => ({
      interactions: {
        create: async (payload) => {
          capturedPayload = payload;
          return {
            output_text: JSON.stringify({
              valid: true,
              subtugas: [
                "1. Baca materi Bab 4",
                "Baca materi Bab 4",
                "- Catat poin penting penjadwalan CPU",
                "2) Buat diagram perbandingan algoritma",
                "Tulis ringkasan 2 halaman dalam PDF",
                "Periksa ejaan lalu unggah ke LMS",
              ],
            }),
          };
        },
      },
    }),
  });

  const res = await planner.generateIndividualSubtasks({
    judul: "Resume Bab 4 Sistem Operasi",
    mataKuliah: "Sistem Operasi",
    deskripsi: "Bahas algoritma penjadwalan CPU",
    existingSubtasks: ["Baca materi Bab 4"],
    maxItems: 5,
  });
  assert.equal(res.valid, true);
  assert.equal(capturedPayload.store, false);
  assert.equal(capturedPayload.response_format.mime_type, "application/json");
  assert.deepEqual(res.subtugas, [
    "Catat poin penting penjadwalan CPU",
    "Buat diagram perbandingan algoritma",
    "Tulis ringkasan 2 halaman dalam PDF",
    "Periksa ejaan lalu unggah ke LMS",
  ]);

  const rejectPlanner = createAiPlanner({
    env: { GEMINI_API_KEY: "test-key" },
    createClientImpl: async () => ({
      interactions: {
        create: async () => ({
          output_text: JSON.stringify({
            valid: false,
            alasan_penolakan: "Permintaan ini bukan pemecahan langkah tugas akademik.",
            subtugas: [],
          }),
        }),
      },
    }),
  });
  const rejected = await rejectPlanner.generateIndividualSubtasks({
    judul: "Kerjakan soal ujian saya sekarang",
  });
  assert.equal(rejected.valid, false);
  assert.match(rejected.reason, /akademik/i);
  assert.deepEqual(rejected.subtugas, []);
});

test("HTTP /api/individual-tasks/ai-subtasks enforces student role, validates inputs, rejects misuse 422, and returns subtasks", async (t) => {
  const individualTasksRouter = require("../routes/individual-tasks");
  const fs = require("fs");
  const path = require("path");

  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mahasiswa A", email: "mhs@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Dosen B", email: "dosen@kampus.ac.id", role: "dosen", status: "aktif" },
    },
  });

  const fakePlanner = {
    generateIndividualSubtasks: async ({ judul }) => {
      if (/komersial|curang/i.test(judul)) {
        return { valid: false, reason: "Permintaan di luar cakupan checklist tugas akademik.", subtugas: [] };
      }
      return {
        valid: true,
        reason: "",
        subtugas: [
          "Kumpulkan minimal 3 referensi jurnal terkait",
          "Susun kerangka laporan praktikum",
          "Lengkapi analisis data dan grafik",
          "Periksa format sitasi lalu unggah PDF",
        ],
      };
    },
  };

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((routerApp) => {
    routerApp.use(
      "/api/individual-tasks",
      individualTasksRouter.createRouter({
        ...store,
        requireLogin: makeRequireLogin(store),
        limiters,
        aiPlanner: fakePlanner,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // Dosen ditolak 403
  let res = await fetch(`${baseUrl}/api/individual-tasks/ai-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "2" },
    body: JSON.stringify({ judul: "Laporan Praktikum Jaringan" }),
  });
  assert.equal(res.status, 403);

  // Judul terlalu pendek -> 400
  res = await fetch(`${baseUrl}/api/individual-tasks/ai-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "AB" }),
  });
  assert.equal(res.status, 400);

  // Sudah 20 sub-tugas -> 400
  res = await fetch(`${baseUrl}/api/individual-tasks/ai-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      judul: "Makalah Basis Data",
      existing_subtugas: Array.from({ length: 20 }, (_, i) => `Langkah ${i + 1}`),
    }),
  });
  assert.equal(res.status, 400);

  // Prompt menyimpang -> 422
  res = await fetch(`${baseUrl}/api/individual-tasks/ai-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "Buatkan website komersial toko online" }),
  });
  assert.equal(res.status, 422);

  // Valid -> 200
  res = await fetch(`${baseUrl}/api/individual-tasks/ai-subtasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      judul: "Laporan Praktikum Jaringan Komputer",
      mata_kuliah: "Jaringan Komputer",
      deskripsi: "Analisis paket TCP dan UDP di Wireshark",
      existing_subtugas: ["Install Wireshark"],
    }),
  });
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.subtugas.length, 4);

  // Verifikasi statis Panduan Kerja visual & tombol AI sub-tugas individu
  // Migrasi Svelte: parsePanduanTugas di tugas-util.js, kartu panduan di PanduanTugas.svelte.
  const tugasUtil = readFrontend("tugas-util.js", "proyek/tugas");
  assert.match(tugasUtil, /function parsePanduanTugas/);
  const panduanTugas = readFrontend("PanduanTugas.svelte", "proyek/tugas");
  assert.match(panduanTugas, /task-guide-card/);
  const indHtml = readFrontend("tugas-individu.html");
  assert.match(indHtml, /id="btnAiSubtugas"/);
  assert.doesNotMatch(indHtml, /\bstyle\s*=/i);
});

test("Roadmap schedule helpers, local templates, batch/patch validation, and proyek UI contracts", async (t) => {
  const fs = require("fs");
  const path = require("path");

  // 1. computeScheduleFromRatios & sanitizePrasyaratTahap
  assert.deepEqual(
    computeScheduleFromRatios("2026-12-05", "2026-12-15", 0.0, 0.2),
    { tanggal_mulai: "2026-12-05", deadline: "2026-12-07" }
  );
  assert.deepEqual(
    computeScheduleFromRatios("2026-12-05", "2026-12-15", 0.3, 0.5),
    { tanggal_mulai: "2026-12-08", deadline: "2026-12-10" }
  );
  // Rasio terbalik otomatis ditukar agar tanggal_mulai <= deadline
  assert.deepEqual(
    computeScheduleFromRatios("2026-12-05", "2026-12-15", 0.8, 0.3),
    { tanggal_mulai: "2026-12-08", deadline: "2026-12-13" }
  );
  // Tanpa deadline proyek -> default 14 hari
  assert.deepEqual(
    computeScheduleFromRatios("2026-12-01", null, 0.0, 0.5),
    { tanggal_mulai: "2026-12-01", deadline: "2026-12-08" }
  );
  // Anti-siklus prasyarat tahap
  assert.deepEqual(sanitizePrasyaratTahap([3, 1, 2, 1, 5, 0, -1], 3), [1, 2]);
  assert.deepEqual(sanitizePrasyaratTahap([1, 2], 1), []);

  // 2. Template lokal memiliki struktur tahap, tanggal_mulai, deadline, & paralel
  const tpls = getLocalTemplates("2026-12-05", "2026-12-15", []);
  const appTpl = tpls.find((x) => x.id === "aplikasi");
  assert.ok(appTpl && appTpl.tasks.length >= 6);
  assert.ok(
    appTpl.tasks.every(
      (item) =>
        Number.isInteger(item.urutan_tahap) &&
        item.urutan_tahap >= 1 &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.tanggal_mulai) &&
        /^\d{4}-\d{2}-\d{2}$/.test(item.deadline) &&
        item.tanggal_mulai <= item.deadline &&
        Array.isArray(item.prasyarat_tahap)
    )
  );
  // Tahap 2 & Tahap 3 di template aplikasi sama-sama bergantung pada Tahap 1 (paralel)
  const t2 = appTpl.tasks.find((x) => x.urutan_tahap === 2);
  const t3 = appTpl.tasks.find((x) => x.urutan_tahap === 3);
  assert.deepEqual(t2.prasyarat_tahap, [1]);
  assert.deepEqual(t3.prasyarat_tahap, [1]);

  // 3. HTTP /batch & PATCH validasi tahap, tanggal_mulai, prasyarat_tahap, dan roadmap_ringkasan
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua Raka", email: "raka@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota Siti", email: "siti@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      200: { id: 200, nama: "Proyek Roadmap", deskripsi: "Uji roadmap", deadline: "2026-12-15", created_by: 1 },
    },
    project_members: {
      "200_1": { project_id: 200, user_id: 1, peran_proyek: "ketua" },
      "200_2": { project_id: 200, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {},
    task_history: {},
    _meta: { counter_tasks: { value: 0 }, counter_task_history: { value: 0 } },
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use(
      "/api/projects/:projectId/tasks",
      tasksRouter.createRouter({
        ...store,
        todayDate: () => "2026-12-05",
        requireLogin: makeRequireLogin(store),
        limiters,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // Tolak tanggal_mulai > deadline (400)
  let res = await fetch(`${baseUrl}/api/projects/200/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      tasks: [
        {
          judul: "Riset awal",
          deskripsi: "",
          pic_id: 1,
          bobot: 5,
          urutan_tahap: 1,
          tahap: "Riset",
          tanggal_mulai: "2026-12-10",
          deadline: "2026-12-08",
        },
      ],
    }),
  });
  assert.equal(res.status, 400);

  // Tolak prasyarat >= urutan_tahap (anti-siklus, 400)
  res = await fetch(`${baseUrl}/api/projects/200/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      tasks: [
        {
          judul: "Analisis data",
          deskripsi: "",
          pic_id: 2,
          bobot: 6,
          urutan_tahap: 2,
          tahap: "Analisis",
          prasyarat_tahap: [2],
          tanggal_mulai: "2026-12-08",
          deadline: "2026-12-10",
        },
      ],
    }),
  });
  assert.equal(res.status, 400);

  // Simpan batch valid dengan multi-PIC pada Tahap 2 + roadmap_ringkasan
  res = await fetch(`${baseUrl}/api/projects/200/tasks/batch`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      roadmap_ringkasan: "Mulai riset lalu finalisasi bersama.",
      tasks: [
        {
          judul: "Riset & pengumpulan data",
          deskripsi: "Langkah 1",
          pic_id: 1,
          bobot: 5,
          urutan_tahap: 1,
          tahap: "Riset & Data",
          prasyarat_tahap: [],
          tanggal_mulai: "2026-12-05",
          deadline: "2026-12-07",
        },
        {
          judul: "Review isi laporan",
          deskripsi: "Langkah 2",
          pic_id: 1,
          bobot: 5,
          urutan_tahap: 2,
          tahap: "Review & Finalisasi",
          prasyarat_tahap: [1],
          tanggal_mulai: "2026-12-08",
          deadline: "2026-12-10",
        },
        {
          judul: "Finalisasi slide presentasi",
          deskripsi: "Langkah 3",
          pic_id: 2,
          bobot: 5,
          urutan_tahap: 2,
          tahap: "Review & Finalisasi",
          prasyarat_tahap: [1],
          tanggal_mulai: "2026-12-08",
          deadline: "2026-12-10",
        },
      ],
    }),
  });
  assert.equal(res.status, 201);
  const saved = await res.json();
  assert.equal(saved.count, 3);
  assert.equal(saved.tugas[1].tahap, "Review & Finalisasi");
  assert.equal(saved.tugas[1].urutan_tahap, 2);
  assert.equal(saved.tugas[1].tanggal_mulai, "2026-12-08");
  assert.deepEqual(saved.tugas[1].prasyarat_tahap, [1]);
  const updatedProj = await store.get("projects", 200);
  assert.equal(updatedProj.roadmap_ringkasan, "Mulai riset lalu finalisasi bersama.");

  // PATCH parsial: tolak jika tanggal_mulai baru melewati deadline tersimpan
  const task1Id = saved.tugas[0].id;
  res = await fetch(`${baseUrl}/api/projects/200/tasks/${task1Id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ tanggal_mulai: "2026-12-09" }),
  });
  assert.equal(res.status, 400);

  // PATCH valid mengubah tahap & tanggal_mulai tercatat di task_history
  res = await fetch(`${baseUrl}/api/projects/200/tasks/${task1Id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ tahap: "Riset Awal", tanggal_mulai: "2026-12-06" }),
  });
  assert.equal(res.status, 200);
  const patched = await res.json();
  assert.equal(patched.tugas.tahap, "Riset Awal");
  assert.equal(patched.tugas.tanggal_mulai, "2026-12-06");
  const histRes = await fetch(`${baseUrl}/api/projects/200/tasks/${task1Id}/history`, {
    headers: { "x-user-id": "1" },
  });
  const histBody = await histRes.json();
  assert.ok(histBody.riwayat.some((h) => h.field === "tahap" && h.nilai_baru === "Riset Awal"));
  assert.ok(histBody.riwayat.some((h) => h.field === "tanggal mulai" && h.nilai_baru === "2026-12-06"));

  // 4. Verifikasi kontrak HTML/JS halaman proyek (CSP-safe & auto-switch ke Roadmap)
  // Migrasi Svelte: btnAiViewRoadmap hanya dirender saat dialog AI dibuka (tidak ada di
  // prerender), jadi dicek di sumber Svelte; simpanViewTugas("roadmap") dihapus (view kini
  // state Svelte) sehingga asersi itu dilepas; sisanya tersebar ke file barunya.
  const proyekHtml = readFrontend("proyek-detail.html");
  const dialogAi = readFrontend("DialogAiTugas.svelte", "proyek/tugas");
  const tugasUtil = readFrontend("tugas-util.js", "proyek/tugas");
  const roadmapJs = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "proyek-roadmap.js"), "utf8");
  const roadmapWa = readFrontend("roadmap-wa.js", "proyek/tugas");
  assert.match(dialogAi, /id="btnAiViewRoadmap"/);
  // Dialog AI dan dialog tugas dimuat malas (chunk terpisah), jadi id-nya
  // dicek di sumber komponen, bukan prerender halaman.
  assert.match(dialogAi, /id="aiStartDate"/);
  assert.match(readFrontend("DialogTugas.svelte", "proyek/tugas"), /id="tugasTahap"/);
  assert.doesNotMatch(proyekHtml, /\bstyle\s*=/i);
  assert.match(tugasUtil, /function kelompokkanTahapRoadmap/);
  assert.match(roadmapJs, /function tampilanRoadmap/);
  assert.match(roadmapWa, /ROADMAP & PEMBAGIAN TUGAS/);
});
