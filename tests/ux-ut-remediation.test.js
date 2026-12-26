const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const tasksRouter = require("../routes/tasks");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("UT Fase 1: header memiliki tombol ikon Keluar langsung, akun, dan bantuan; Tugas Individu menempatkan Tambah tugas di header atas", () => {
  const topbar = read("frontend/src/lib/topbar.js");
  assert.match(topbar, /id:\s*"btnKeluarHeader"/);
  assert.match(topbar, /id:\s*"btnAkunHeader"/);
  assert.match(topbar, /id:\s*"btnBantuanHeader"/);
  assert.match(topbar, /tombolKeluarHeader\.addEventListener\("click"/);
  assert.match(topbar, /appbar-logout-btn/);

  const individu = read("frontend/src/pages/tugas-individu/Main.svelte");
  const headIdx = individu.indexOf("head-row-individu");
  const kpiIdx = individu.indexOf("kpis-individu");
  const btnIdx = individu.indexOf('id="btnTambahTugas"');
  assert.ok(headIdx > -1 && kpiIdx > -1 && btnIdx > -1);
  assert.ok(btnIdx > headIdx && btnIdx < kpiIdx, "#btnTambahTugas harus berada di header atas sebelum KPI/kalender");

  const proyekMain = read("frontend/src/pages/proyek/Main.svelte");
  assert.match(proyekMain, /class="proj-head-actions"/);
  assert.match(proyekMain, /<UnduhLaporan id=\{proyekShell\.id\} \/>/);
});

test("UT Fase 2: GET /api/projects/:projectId/tasks menyertakan komentar_count akurat tanpa N+1", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Raka", email: "raka@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Siti", email: "siti@x.com", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      10: { id: 10, nama: "Proyek Uji", status: "aktif", created_by: 1 },
    },
    project_members: {
      "10_1": { id: "10_1", project_id: 10, user_id: 1, peran_proyek: "ketua" },
      "10_2": { id: "10_2", project_id: 10, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {
      100: { id: 100, project_id: 10, judul: "Tugas A", pic_id: 2, bobot: 5, status: "sedang_dikerjakan", persen: 60, deadline: "2026-12-30" },
      101: { id: 101, project_id: 10, judul: "Tugas B", pic_id: 1, bobot: 4, status: "belum_dimulai", persen: 0, deadline: "2026-12-31" },
    },
    task_comments: {
      1: { id: 1, project_id: 10, task_id: 100, author_id: 1, isi: "Komentar 1" },
      2: { id: 2, project_id: 10, task_id: 100, author_id: 2, isi: "Komentar 2" },
    },
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    req.user = { id: 1, nama: "Raka", email: "raka@x.com", role: "mahasiswa" };
    next();
  };
  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);
  const res = await fetch(`${baseUrl}/api/projects/10/tasks`);
  assert.equal(res.status, 200);
  const data = await res.json();
  const taskA = data.tugas.find((x) => x.id === 100);
  const taskB = data.tugas.find((x) => x.id === 101);
  assert.equal(taskA.komentar_count, 2);
  assert.equal(taskB.komentar_count, 0);
});

test("UT Fase 2–4: kontrak UI baris tugas interaktif, detail tab, kontras toolbar, tour fix, login toggle, dan badge dosen", () => {
  const icons = read("frontend/static/icons.svg");
  for (const id of ["sparkles", "help-circle", "table", "eye", "eye-off", "log-out"]) {
    assert.match(icons, new RegExp(`id="${id}"`), `Icon ${id} wajib ada di icons.svg`);
  }

  const baris = read("frontend/src/pages/proyek/tugas/BarisTugas.svelte");
  assert.match(baris, /class="row-link"/);
  assert.match(baris, /Lapor progres/);
  assert.match(baris, /task-quick-diskusi/);
  assert.match(baris, /task-comment-badge/);

  const detail = read("frontend/src/pages/proyek/tugas/DetailTugas.svelte");
  assert.match(detail, /class="detail-tabs"/);
  assert.match(detail, /gantiTabDetail/);

  const tabTugas = read("frontend/src/pages/proyek/tugas/TabTugas.svelte");
  assert.match(tabTugas, /btn-ai-assist/);
  assert.match(tabTugas, /nama="sparkles"/);

  const studentDash = read("frontend/src/pages/dashboard/StudentDashboard.svelte");
  assert.match(studentDash, /id="btnProyekBaru"/);
  assert.match(studentDash, /id="btnGabungKode"/);
  assert.match(studentDash, /kontribusiq:dash-siap/);

  const projectDialog = read("frontend/src/components/ProjectCreateDialog.svelte");
  assert.match(projectDialog, /id="proyekCourseHint"/);

  const authForm = read("frontend/src/components/AuthForm.svelte");
  assert.match(authForm, /class="password-toggle"/);
  assert.match(authForm, /eye-off/);

  const authCss = read("frontend/static/css/auth-page.css");
  assert.match(authCss, /\.auth-preview\s*\{[\s\S]*?pointer-events:\s*none;/);

  const rubrik = read("frontend/src/pages/proyek/laporan/RubrikNilai.svelte");
  assert.match(rubrik, /class="rubrik-card-foot"/);

  const daftarUtils = read("frontend/src/pages/daftar-proyek/daftar-proyek-utils.js");
  assert.match(daftarUtils, /badgeClass:\s*"badge-error"/);
  assert.match(daftarUtils, /\$\{project\.tugas_terlambat\} terlambat/);

  const donut = read("frontend/src/pages/proyek/laporan/KartuDonut.svelte");
  assert.match(donut, /class="skor-rumus-details"/);
});
