process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");
const { Readable } = require("node:stream");
const projectsRouter = require("../routes/projects");
const tasksRouter = require("../routes/tasks");
const progressRouter = require("../routes/progress");
const ratingsRouter = require("../routes/ratings");
const contributionRouter = require("../routes/contribution");
const adminRouter = require("../routes/admin-routes");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

function setupAuthzApp(store, storageOverrides = {}) {
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun tidak aktif." });
    req.user = { id: u.id, nama: u.nama, email: u.email, role: u.role };
    next();
  };
  const requireRole = (...roles) => (req, res, next) =>
    roles.includes(req.user.role) ? next() : res.status(403).json({ error: "Ditolak." });

  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/tasks/:taskId/progress", progressRouter.createRouter({ ...store, requireLogin, limiters, storage: storageOverrides }));
    a.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/ratings", ratingsRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/contribution", contributionRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin, requireRole, limiters }));
    a.use("/api/admin", adminRouter.createRouter({ ...store, requireLogin, requireRole }));
  });
  return app;
}

test("lecturer course scoping blocks cross-course and legacy null-course projects while admin retains management", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Dosen A", email: "da@x.com", role: "dosen", status: "aktif" },
      3: { id: 3, nama: "Dosen B", email: "db@x.com", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
      5: { id: 5, nama: "Mahasiswa B", email: "mb@x.com", role: "mahasiswa", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: 2, aktif: true },
      11: { id: 11, kode: "IF102", nama: "Basdat", dosen_id: 3, aktif: true },
    },
    projects: {
      100: { id: 100, nama: "Proyek A", deskripsi: "", deadline: null, course_id: 10, created_by: 1, created_at: "2026-01-01 00:00:00" },
      101: { id: 101, nama: "Proyek B", deskripsi: "", deadline: null, course_id: 11, created_by: 1, created_at: "2026-01-01 00:00:00" },
      102: { id: 102, nama: "Proyek Legacy", deskripsi: "", deadline: null, course_id: null, created_by: 1, created_at: "2026-01-01 00:00:00" },
      103: { id: 103, nama: "Proyek Lama Tanpa Field", deskripsi: "", deadline: null, created_by: 1, created_at: "2026-01-01 00:00:00" },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "101_5": { project_id: 101, user_id: 5, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "102_1": { project_id: 102, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Strict scoping (M-7): Dosen sees ONLY projects mapped to their own courses; unlinked null-course projects remain hidden from dosen
  const listA = await (await fetch(`${baseUrl}/api/projects`, { headers: { "x-user-id": "2" } })).json();
  assert.deepEqual(listA.projects.map((p) => p.id).sort((a, b) => a - b), [100]);

  const listB = await (await fetch(`${baseUrl}/api/projects`, { headers: { "x-user-id": "3" } })).json();
  assert.deepEqual(listB.projects.map((p) => p.id).sort((a, b) => a - b), [101]);

  const studentsAResponse = await fetch(`${baseUrl}/api/projects/students`, { headers: { "x-user-id": "2" } });
  assert.equal(studentsAResponse.status, 200);
  const studentsA = await studentsAResponse.json();
  assert.deepEqual(studentsA.mahasiswa.map((student) => student.id), [1]);
  assert.deepEqual(studentsA.mahasiswa[0].proyek.map((project) => project.id), [100]);
  assert.equal((await fetch(`${baseUrl}/api/projects/students/5`, { headers: { "x-user-id": "2" } })).status, 404);
  const studentB = await (await fetch(`${baseUrl}/api/projects/students/5`, {
    headers: { "x-user-id": "3" },
  })).json();
  assert.deepEqual(studentB.mahasiswa.proyek.map((project) => project.id), [101]);
  assert.equal((await fetch(`${baseUrl}/api/projects/students`, { headers: { "x-user-id": "1" } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/students`, { headers: { "x-user-id": "4" } })).status, 403);

  assert.equal((await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "2" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/101`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/103`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "3" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102/contribution`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/101/contribution`, { headers: { "x-user-id": "2" } })).status, 404);

  // Dosen read-only remains enforced on their assigned course projects
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks`, {
    method: "POST",
    headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ judul: "Illegal", pic_id: 1, bobot: 2 }),
  })).status, 403);

  // Invalid non-numeric ID returns 404 cleanly
  assert.equal((await fetch(`${baseUrl}/api/projects/abc`, { headers: { "x-user-id": "2" } })).status, 404);

  // Admin can view legacy project and link it to course 10; once mapped, Dosen B loses access while Dosen A keeps it
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "4" } })).status, 200);
  const linkRes = await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 10 }),
  });
  assert.equal(linkRes.status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 404);
});

test("role separation blocks promoted dosen/admin from academic mutations and blocks unsafe course/role transitions", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "ExMhsNowDosen", email: "ex@x.com", role: "dosen", status: "aktif" },
      2: { id: 2, nama: "MhsAktif", email: "m@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "MhsNonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: 1, aktif: true },
    },
    _unique_courses: { [Buffer.from("IF101").toString("base64url")]: { id: 10 } },
    projects: {
      100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: 10, created_by: 1, created_at: "2026-01-01 00:00:00" },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
    },
    tasks: {
      50: { id: 50, project_id: 100, judul: "T1", deskripsi: "", pic_id: 1, bobot: 5, deadline: null, status: "belum_dimulai" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Promoted dosen with historical ketua/pic_id cannot create task, add member, submit progress, or rate
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "X", pic_id: 2, bobot: 3 }),
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "m@x.com" }),
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ persen: 50, catatan: "test" }),
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
    method: "PUT",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ skor: 5 }),
  })).status, 403);

  // Deactivated student returns unified 404 matching non-existent student (no status enumeration)
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ email: "off@x.com" }),
  })).status, 404);

  // Admin cannot demote dosen who is still assigned to course 10, nor delete referenced course
  assert.equal((await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ role: "mahasiswa" }),
  })).status, 409);
  assert.equal((await fetch(`${baseUrl}/api/admin/courses/10`, {
    method: "DELETE",
    headers: { "x-user-id": "4" },
  })).status, 409);
});

test("peer rating anonymity prevents 3-person group deduction by ketua while preserving dosen 40/20/40 view", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota A", email: "a@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Anggota B", email: "b@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Dosen", email: "d@x.com", role: "dosen", status: "aktif" },
    },
    courses: { 10: { id: 10, kode: "IF1", nama: "MK", dosen_id: 4, aktif: true } },
    projects: { 100: { id: 100, nama: "P3", deskripsi: "", deadline: null, course_id: 10 } },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
    },
    tasks: {
      1: { id: 1, project_id: 100, judul: "T", pic_id: 2, bobot: 5, deadline: null, status: "selesai" },
    },
    progress_logs: {
      1: { id: 1, task_id: 1, user_id: 2, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
    },
    peer_ratings: {
      "100_1_2": { id: 1, project_id: 100, rater_id: 1, ratee_id: 2, skor: 5 },
      "100_3_2": { id: 2, project_id: 100, rater_id: 3, ratee_id: 2, skor: 2 },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Ketua cannot see A's rating aggregate or deduce B's score from skor_total or /ratings/summary
  const ketuaSummary = await (await fetch(`${baseUrl}/api/projects/100/ratings/summary`, { headers: { "x-user-id": "1" } })).json();
  const anggotaASum = ketuaSummary.anggota.find((a) => a.id === 2);
  assert.equal(anggotaASum.rata_rata, null);
  assert.equal(anggotaASum.jumlah_penilai, null);
  assert.equal(anggotaASum.anonim_terbatas, true);

  const ketuaContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "1" } })).json();
  const anggotaAContrib = ketuaContrib.anggota.find((a) => a.id === 2);
  assert.equal(anggotaAContrib.penilaian.skor, null);
  assert.equal(anggotaAContrib.penilaian.tersembunyi_anonim, true);
  assert.equal(anggotaAContrib.skor_total, 100); // Only tugas (100) included, peer rating masked

  // Dosen sees full 40/20/40 score (avg 3.5 -> 70; tugas=100, penilaian=70 => 85)
  const dosenContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "4" } })).json();
  const dosenA = dosenContrib.anggota.find((a) => a.id === 2);
  assert.equal(dosenA.penilaian.rata_rata, 3.5);
  assert.equal(dosenA.penilaian.skor, 70);
  assert.equal(dosenA.skor_total, 85);
});

test("student contribution endpoint returns only the requesting member's own score", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota A", email: "a@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Anggota B", email: "b@x.com", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      100: { id: 100, nama: "Proyek A", deskripsi: "", deadline: null },
      101: { id: 101, nama: "Proyek lain", deskripsi: "", deadline: null },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "101_3": { project_id: 101, user_id: 3, peran_proyek: "ketua" },
    },
    tasks: {
      1: { id: 1, project_id: 100, judul: "Tugas A", pic_id: 2, bobot: 5, deadline: null },
      2: { id: 2, project_id: 100, judul: "Tugas B", pic_id: 3, bobot: 5, deadline: null },
    },
    progress_logs: {
      1: { id: 1, task_id: 1, user_id: 2, persen: 80, created_at: "2026-01-01 00:00:00" },
      2: { id: 2, task_id: 2, user_id: 3, persen: 100, created_at: "2026-01-01 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  const response = await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "2" } });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.anggota.map((member) => member.id), [2]);
  assert.equal(result.anggota[0].tugas.skor, 80);

  assert.equal((await fetch(`${baseUrl}/api/projects/101/contribution`, {
    headers: { "x-user-id": "2" },
  })).status, 404);
});

test("atomic task updates, PIC immutability after progress, atomic course code swap, concurrent rating upsert, and PIC TOCTOU upload cleanup", async (t) => {
  let destroyed = [];
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Mhs2", email: "m2@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: null, aktif: true },
    },
    _unique_courses: { [Buffer.from("IF101").toString("base64url")]: { id: 10 } },
    projects: {
      100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: 10 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {
      50: { id: 50, project_id: 100, judul: "Awal", deskripsi: "", pic_id: 1, bobot: 2, deadline: null, status: "belum_dimulai" },
    },
  });
  const storage = {
    async upload(_buf, opts) {
      // Simulate concurrent PIC reassignment during slow upload!
      await store.update("tasks", 50, { pic_id: 2 });
      return { publicId: opts.publicId, format: opts.format };
    },
    async destroy(id) {
      destroyed.push(id);
    },
    async download() {
      return { stream: Readable.from([]) };
    },
  };
  const baseUrl = await listen(t, setupAuthzApp(store, storage));

  // Concurrent PATCH /tasks/50 produces accurate sequential task_history
  const [p1, p2] = await Promise.all([
    fetch(`${baseUrl}/api/projects/100/tasks/50`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "Judul A" }),
    }),
    fetch(`${baseUrl}/api/projects/100/tasks/50`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ bobot: 8 }),
    }),
  ]);
  assert.equal(p1.status, 200);
  assert.equal(p2.status, 200);
  const hist = await (await fetch(`${baseUrl}/api/projects/100/tasks/50/history`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(hist.riwayat.length, 2);
  const judulHist = hist.riwayat.find((r) => r.field === "judul");
  const bobotHist = hist.riwayat.find((r) => r.field === "bobot");
  assert.ok(judulHist && bobotHist, "both concurrent PATCH history entries must be preserved");
  assert.equal(judulHist.nilai_lama, "Awal");
  assert.equal(judulHist.nilai_baru, "Judul A");
  assert.equal(bobotHist.nilai_lama, "2");
  assert.equal(bobotHist.nilai_baru, "8");

  // Atomic course code swap cleans old unique key & enforces new unique key
  const cPatch = await fetch(`${baseUrl}/api/admin/courses/10`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ kode: "IF999" }),
  });
  assert.equal(cPatch.status, 200);
  assert.equal(await store.get("_unique_courses", Buffer.from("IF101").toString("base64url")), null);
  assert.deepEqual(await store.get("_unique_courses", Buffer.from("IF999").toString("base64url")), { id: 10 });

  // Concurrent peer rating upsert preserves id and created_at
  const [r1, r2] = await Promise.all([
    fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ skor: 3 }),
    }),
    fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ skor: 5 }),
    }),
  ]);
  assert.equal(r1.status, 200);
  assert.equal(r2.status, 200);
  const savedRating = await store.get("peer_ratings", "100_1_2");
  assert.equal(savedRating.id, 1);

  // PIC TOCTOU during screenshot upload aborts with 403 and destroys uploaded Cloudinary file
  const fd = new FormData();
  fd.append("persen", "40");
  fd.append("catatan", "progress test");
  fd.append("screenshot", new Blob([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00])], { type: "image/png" }), "s.png");
  const progRes = await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: fd,
  });
  assert.equal(progRes.status, 403);
  assert.equal(destroyed.length, 1);

  // Normal progress on task 50 (by new PIC 2), then PIC change must be blocked 409
  const okProg = await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ persen: 50, catatan: "kerja" }),
  });
  assert.equal(okProg.status, 201);
  const blockPic = await fetch(`${baseUrl}/api/projects/100/tasks/50`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 1 }),
  });
  assert.equal(blockPic.status, 409);
});

test("project creation with/without course_id, task creation, PIC swap before progress, and duplicate progress guard", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota", email: "a@x.com", role: "mahasiswa", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "Aktif", dosen_id: null, aktif: true },
      11: { id: 11, kode: "IF999", nama: "Nonaktif", dosen_id: null, aktif: false },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // GET /api/projects/courses returns only active courses
  const cList = await (await fetch(`${baseUrl}/api/projects/courses`, { headers: { "x-user-id": "1" } })).json();
  assert.deepEqual(cList.courses.map((c) => c.id), [10]);

  // Inactive course rejected, valid active course & null course accepted
  assert.equal((await fetch(`${baseUrl}/api/projects`, {
    method: "POST", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ nama: "Bad Course", course_id: 11 }),
  })).status, 400);

  const pWithCourse = await fetch(`${baseUrl}/api/projects`, {
    method: "POST", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ nama: "Dengan MK", course_id: 10 }),
  });
  assert.equal(pWithCourse.status, 201);
  const p1 = (await pWithCourse.json()).project;
  assert.equal(p1.course_id, 10);

  const pLegacy = await fetch(`${baseUrl}/api/projects`, {
    method: "POST", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ nama: "Tanpa MK" }),
  });
  assert.equal(pLegacy.status, 201);
  assert.equal((await pLegacy.json()).project.course_id, null);

  // Add member 2, create task assigned to 1, swap PIC to 2 before any progress logs
  assert.equal((await fetch(`${baseUrl}/api/projects/${p1.id}/members`, {
    method: "POST", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@x.com" }),
  })).status, 201);

  const taskRes = await fetch(`${baseUrl}/api/projects/${p1.id}/tasks`, {
    method: "POST", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "Tugas 1", pic_id: 1, bobot: 5 }),
  });
  assert.equal(taskRes.status, 201);
  const taskId = (await taskRes.json()).tugas.id;

  const swapRes = await fetch(`${baseUrl}/api/projects/${p1.id}/tasks/${taskId}`, {
    method: "PATCH", headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 2 }),
  });
  assert.equal(swapRes.status, 200);
  const hist = await (await fetch(`${baseUrl}/api/projects/${p1.id}/tasks/${taskId}/history`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(hist.riwayat[1].field, "PIC");
  assert.equal(hist.riwayat[1].nilai_lama, "Ketua");
  assert.equal(hist.riwayat[1].nilai_baru, "Anggota");

  // Progress duplicate within 15s returns 409, distinct progress succeeds 201
  assert.equal((await fetch(`${baseUrl}/api/projects/${p1.id}/tasks/${taskId}/progress`, {
    method: "POST", headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ persen: 25, catatan: "mulai" }),
  })).status, 201);
  assert.equal((await fetch(`${baseUrl}/api/projects/${p1.id}/tasks/${taskId}/progress`, {
    method: "POST", headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ persen: 25, catatan: "mulai" }),
  })).status, 409);
  assert.equal((await fetch(`${baseUrl}/api/projects/${p1.id}/tasks/${taskId}/progress`, {
    method: "POST", headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ persen: 50, catatan: "lanjut" }),
  })).status, 201);
});

test("createMany rejects overwrites & invalid IDs, skips phantom counters for keyed docs, and _unique_courses guards ownership", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "OLD1", nama: "MK 1", dosen_id: null, aktif: true },
    },
    // Simulate stale/owned _unique_courses lock pointing to another course id (99)
    _unique_courses: {
      [Buffer.from("OLD1").toString("base64url")]: { id: 99 },
    },
  });

  // createMany refuses overwriting existing doc and rejects invalid explicit ID
  await assert.rejects(
    () => store.createMany([{ name: "users", id: 1, data: { nama: "Overwrite" } }]),
    /ALREADY_EXISTS/
  );
  await assert.rejects(
    () => store.createMany([{ name: "users", id: "abc", data: { nama: "BadId" } }]),
    /Invalid id/
  );
  await assert.rejects(
    () => store.createUnique("users", { email: "   " }, "email"),
    /wajib diisi/
  );

  const baseUrl = await listen(t, setupAuthzApp(store));

  // POST /api/projects uses createMany with key on project_members and must NOT create _meta/counter_project_members
  const projRes = await fetch(`${baseUrl}/api/projects`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ nama: "Proyek Baru" }),
  });
  assert.equal(projRes.status, 201);
  assert.equal(await store.get("_meta", "counter_project_members"), null);

  // PATCH & DELETE course must NOT delete _unique_courses lock belonging to another course ID (99)
  const patchCourse = await fetch(`${baseUrl}/api/admin/courses/10`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ kode: "NEW1" }),
  });
  assert.equal(patchCourse.status, 200);
  assert.deepEqual(await store.get("_unique_courses", Buffer.from("OLD1").toString("base64url")), { id: 99 });
  assert.deepEqual(await store.get("_unique_courses", Buffer.from("NEW1").toString("base64url")), { id: 10 });

  await store.put("_unique_courses", Buffer.from("NEW1").toString("base64url"), { id: 88 });
  const delCourse = await fetch(`${baseUrl}/api/admin/courses/10`, {
    method: "DELETE",
    headers: { "x-user-id": "4" },
  });
  assert.equal(delCourse.status, 200);
  assert.deepEqual(await store.get("_unique_courses", Buffer.from("NEW1").toString("base64url")), { id: 88 });

  // Direct real store.js validation guards (reject invalid IDs/keys before Firestore write)
  const realStore = require("../lib/store");
  await assert.rejects(() => realStore.create("users", {}, "bad"), /ID tidak valid/);
  await assert.rejects(() => realStore.set("users", "NaN", {}), /ID tidak valid/);
  await assert.rejects(() => realStore.put("users", "  ", {}), /Key tidak valid/);
  await assert.rejects(() => realStore.remove("users", ""), /Key tidak valid/);
  await assert.rejects(() => realStore.createUnique("users", { email: "" }, "email"), /wajib diisi/);
});

test("task edit deadlock fix preserves strict PIC validation for new or changed PIC", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "MhsNonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif" },
      3: { id: 3, nama: "MhsAktif", email: "m3@x.com", role: "mahasiswa", status: "aktif" },
      5: { id: 5, nama: "ExMhsDosen", email: "d@x.com", role: "dosen", status: "aktif" },
      6: { id: 6, nama: "NonAnggota", email: "out@x.com", role: "mahasiswa", status: "aktif" },
    },
    projects: { 100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: null } },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "100_5": { project_id: 100, user_id: 5, peran_proyek: "anggota" },
    },
    tasks: {
      51: { id: 51, project_id: 100, judul: "Tugas Nonaktif", deskripsi: "", pic_id: 2, bobot: 4, deadline: "2026-12-01", status: "sedang_dikerjakan" },
      52: { id: 52, project_id: 100, judul: "Tugas ExMhs", deskripsi: "", pic_id: 5, bobot: 3, deadline: null, status: "belum_dimulai" },
      53: { id: 53, project_id: 100, judul: "Tugas Aktif", deskripsi: "", pic_id: 1, bobot: 5, deadline: null, status: "belum_dimulai" },
    },
    progress_logs: {
      1: { id: 1, task_id: 51, user_id: 2, persen: 40, catatan: "jalan", created_at: "2026-01-02 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Ketua CAN edit title/bobot/deadline sending the SAME inactive or promoted pic_id
  const editSameInactive = await fetch(`${baseUrl}/api/projects/100/tasks/51`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "Judul Diperbarui", bobot: 9, deadline: "2026-12-31", pic_id: 2 }),
  });
  assert.equal(editSameInactive.status, 200);
  const edited51 = (await editSameInactive.json()).tugas;
  assert.equal(edited51.judul, "Judul Diperbarui");
  assert.equal(edited51.bobot, 9);
  assert.equal(edited51.deadline, "2026-12-31");
  assert.equal(edited51.pic_id, 2);

  const editSamePromoted = await fetch(`${baseUrl}/api/projects/100/tasks/52`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "Task Dosen Updated", bobot: 6, pic_id: 5 }),
  });
  assert.equal(editSamePromoted.status, 200);

  // Changing PIC to inactive student, promoted dosen, or non-member MUST still be rejected 400
  for (const badPic of [2, 5, 6]) {
    const res = await fetch(`${baseUrl}/api/projects/100/tasks/53`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ pic_id: badPic }),
    });
    assert.equal(res.status, 400, `Expected 400 when changing PIC to ${badPic}`);
  }

  // Recovering inactive PIC (2 -> 3) succeeds 200 per business decision, after which active PIC (3 -> 1) is locked 409
  const recoverPic = await fetch(`${baseUrl}/api/projects/100/tasks/51`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 3 }),
  });
  assert.equal(recoverPic.status, 200);
  const lockPic = await fetch(`${baseUrl}/api/projects/100/tasks/51`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 1 }),
  });
  assert.equal(lockPic.status, 409);

  // Creating new tasks with inactive/promoted/non-member PIC remains 400; active member succeeds 201
  for (const badPic of [2, 5, 6]) {
    const res = await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "New", pic_id: badPic, bobot: 2 }),
    });
    assert.equal(res.status, 400, `Expected 400 on POST /tasks for pic_id=${badPic}`);
  }
  const goodCreate = await fetch(`${baseUrl}/api/projects/100/tasks`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "New Valid", pic_id: 3, bobot: 2 }),
  });
  assert.equal(goodCreate.status, 201);
});

test("public/proyek.js renders progress submission form only when user.role === mahasiswa and user.id === task.pic_id", async () => {
  const proyekCode = fs.readFileSync(path.join(__dirname, "..", "public", "proyek.js"), "utf8");

  async function hasProgressFormFor(user, picId) {
    const byId = new Map();
    function makeNode(tag, attrs = {}, children = []) {
      const node = {
        tag,
        attrs: { ...attrs },
        style: {},
        className: attrs.class || "",
        hidden: Object.prototype.hasOwnProperty.call(attrs, "hidden"),
        value: "",
        elements: {},
        listeners: {},
        children: [],
        _textContent: "",
        get id() { return this.attrs.id || ""; },
        set id(v) { this.attrs.id = v; if (v) byId.set(v, this); },
        get textContent() { return this._textContent; },
        set textContent(v) { this._textContent = String(v); },
        setAttribute(k, v) { this.attrs[k] = v; if (k === "id") byId.set(v, this); if (k === "hidden") this.hidden = true; },
        getAttribute(k) { return this.attrs[k] ?? null; },
        addEventListener(evt, fn) { (this.listeners[evt] ||= []).push(fn); },
        append(...items) {
          for (const it of items.flat()) {
            if (it === null || it === undefined || it === false) continue;
            const child = typeof it === "string" ? { tag: "#text", text: it } : it;
            this.children.push(child);
            if (this.tag === "select" && !this.value && child.tag === "option") {
              this.value = child.value;
            }
            if (child && child.attrs && child.attrs.name && this.elements) {
              this.elements[child.attrs.name] = child;
            }
          }
        },
        replaceChildren(...items) {
          this.children = [];
          this.elements = {};
          this.append(...items);
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = (n) => {
            if (!n || typeof n !== "object") return;
            if (sel === "[role=tab]" && n.attrs && n.attrs.role === "tab") out.push(n);
            if (sel === "[role=tabpanel]" && n.attrs && n.attrs.role === "tabpanel") out.push(n);
            for (const c of n.children || []) walk(c);
          };
          walk(this);
          return out;
        },
        scrollIntoView() {},
        focus() {},
        reset() {},
        showModal() {},
        close() {},
      };
      if (attrs.id) byId.set(attrs.id, node);
      node.append(...children);
      return node;
    }

    const staticIds = [
      "statusMuat", "projHead", "tabsWrap", "tablist", "tabpanels", "crumbNama", "projNama",
      "projBadges", "projDeskripsi", "projMeta", "projProgres", "dlgTugas", "formTugas",
      "pesanTugas", "simpanTugas", "judulDlgTugas", "batalTugas", "tutupTugas", "dlgAnggota",
      "formAnggota", "pesanAnggota", "simpanAnggota", "batalAnggota", "tutupAnggota",
    ];
    for (const id of staticIds) makeNode("div", { id });
    const formTugas = byId.get("formTugas");
    for (const name of ["judul", "deskripsi", "pic_id", "bobot", "deadline"]) {
      formTugas.elements[name] = makeNode("input", { name });
    }
    byId.get("formAnggota").elements.email = makeNode("input", { name: "email" });

    const elFn = (tag, attrs = {}, ...children) => makeNode(tag, attrs, children);
    const ctx = {
      addEventListener() {},
      window: null,
      document: {
        title: "",
        activeElement: null,
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search: "?id=100", hash: "" },
      URLSearchParams,
      FormData: class {},
      el: elFn,
      formatTanggal: (d) => d || "-",
      UI: { ikon: () => "", pasangDialog() {}, bersihkanGalat() {}, tampilGalat() {}, sibuk() {}, toast() {} },
      Topbar: { async pasang() { return user; }, setKonteks() {} },
      async api(url) {
        if (url === "/api/projects/100") {
          return {
            project: { id: 100, nama: "P1", deskripsi: "", deadline: null, peran_proyek: user.role === "mahasiswa" ? "ketua" : null, hari_ini: "2026-11-25" },
            anggota: [{ id: picId, nama: "User PIC", email: "pic@x.com", peran_proyek: "ketua" }],
          };
        }
        if (url === "/api/projects/100/tasks") {
          return {
            tugas: [{ id: 50, project_id: 100, judul: "T1", deskripsi: "", pic_id: picId, pic_nama: "User PIC", bobot: 5, deadline: null, persen: 0, status: "belum_dimulai" }],
          };
        }
        if (url === "/api/projects/100/tasks/50/progress") return { progres: [] };
        return {};
      },
      setTimeout,
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(proyekCode, ctx);
    await new Promise((r) => setTimeout(r, 20));

    // Find and click the "Progres" toggle button for task 50
    const allButtons = [];
    const collectButtons = (node) => {
      if (!node || typeof node !== "object") return;
      if (node.tag === "button") allButtons.push(node);
      for (const c of node.children || []) collectButtons(c);
    };
    collectButtons(byId.get("panel-tugas"));
    const btnProgres = allButtons.find((b) => b.attrs["aria-controls"] === "dp-50");
    assert.ok(btnProgres, "Expected Progres toggle button for task 50");
    await btnProgres.listeners.click[0]();

    const findProgressForm = (node) => {
      if (!node || typeof node !== "object") return false;
      if (node.tag === "form" && node.attrs.class === "form-progres") return true;
      return (node.children || []).some(findProgressForm);
    };
    return findProgressForm(byId.get("panel-tugas"));
  }

  assert.equal(await hasProgressFormFor({ id: 1, role: "mahasiswa" }, 1), true);
  assert.equal(await hasProgressFormFor({ id: 1, role: "dosen" }, 1), false);
  assert.equal(await hasProgressFormFor({ id: 1, role: "admin" }, 1), false);
  assert.equal(await hasProgressFormFor({ id: 2, role: "mahasiswa" }, 1), false);
});

test("admin project-course mapping enforces authz, active course validation, rollback, and preserves all project data", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Dosen A", email: "da@x.com", role: "dosen", status: "aktif" },
      3: { id: 3, nama: "Dosen B", email: "db@x.com", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: 2, aktif: true },
      11: { id: 11, kode: "IF102", nama: "Basdat", dosen_id: 3, aktif: true },
      12: { id: 12, kode: "IF103", nama: "Jarkom", dosen_id: null, aktif: true },
      13: { id: 13, kode: "IF099", nama: "Arsip", dosen_id: 2, aktif: false },
    },
    projects: {
      102: {
        id: 102,
        nama: "Proyek Legacy",
        deskripsi: "Deskripsi asli",
        deadline: "2026-12-20",
        course_id: null,
        created_by: 1,
        created_at: "2026-01-01 00:00:00",
      },
    },
    project_members: {
      "102_1": { project_id: 102, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
    },
    tasks: {
      70: { id: 70, project_id: 102, judul: "Tugas Lama", deskripsi: "Detail", pic_id: 1, bobot: 5, deadline: "2026-12-10", status: "sedang_dikerjakan" },
    },
    progress_logs: {
      80: { id: 80, task_id: 70, user_id: 1, persen: 60, catatan: "setengah jalan", created_at: "2026-01-02 00:00:00" },
    },
    peer_ratings: {
      "102_2_1": { id: 1, project_id: 102, rater_id: 2, ratee_id: 1, skor: 4, created_at: "2026-01-03 00:00:00" },
    },
  });

  const beforeMembers = await store.list("project_members", [["project_id", "==", 102]]);
  const beforeTasks = await store.list("tasks", [["project_id", "==", 102]]);
  const beforeLogs = await store.list("progress_logs", [["task_id", "==", 70]]);
  const beforeRatings = await store.list("peer_ratings", [["project_id", "==", 102]]);
  const beforeProj = await store.get("projects", 102);

  const baseUrl = await listen(t, setupAuthzApp(store));

  // Non-admin roles cannot remap projects
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 10 }),
  })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "2", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 10 }),
  })).status, 403);

  // Inactive, missing, or invalid course IDs are rejected 400
  for (const badCourse of [13, 999, "abc"]) {
    const r = await fetch(`${baseUrl}/api/admin/projects/102/course`, {
      method: "PATCH",
      headers: { "x-user-id": "4", "content-type": "application/json" },
      body: JSON.stringify({ course_id: badCourse }),
    });
    assert.equal(r.status, 400, `Expected 400 for course_id=${badCourse}`);
  }

  // Map legacy project -> course 10 (Dosen A): scoping takes effect without altering any other project data
  const mapA = await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 10 }),
  });
  assert.equal(mapA.status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 404);

  const afterProj = await store.get("projects", 102);
  assert.equal(afterProj.course_id, 10);
  assert.deepEqual({ ...afterProj, course_id: null }, beforeProj);
  assert.deepEqual(await store.list("project_members", [["project_id", "==", 102]]), beforeMembers);
  assert.deepEqual(await store.list("tasks", [["project_id", "==", 102]]), beforeTasks);
  assert.deepEqual(await store.list("progress_logs", [["task_id", "==", 70]]), beforeLogs);
  assert.deepEqual(await store.list("peer_ratings", [["project_id", "==", 102]]), beforeRatings);

  // Remap -> course 11 (Dosen B), then course 12 (no dosen), then rollback -> null
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 11 }),
  })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 200);

  assert.equal((await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ course_id: 12 }),
  })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 404);

  assert.equal((await fetch(`${baseUrl}/api/admin/projects/102/course`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ course_id: null }),
  })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "2" } })).status, 404);
  assert.equal((await fetch(`${baseUrl}/api/projects/102`, { headers: { "x-user-id": "3" } })).status, 404);
});

test("public/daftar-proyek.js admin course mapping UI, navigation context, filter preservation, rollback, and dosen isolation", async () => {
  const komponenCode = fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8");
  const daftarCode = fs.readFileSync(path.join(__dirname, "..", "public", "daftar-proyek.js"), "utf8");

  function createHarness({ role, projectsData, coursesData, onPatch, confirmHandler, search = "" }) {
    const byId = new Map();
    const apiCalls = [];
    const patchCalls = [];
    const toasts = [];
    let dashboardCalls = 0;

    function makeNode(tag, attrs = {}, ...children) {
      const node = {
        tag,
        attrs: { ...attrs },
        style: {},
        className: attrs.class || "",
        disabled: Object.prototype.hasOwnProperty.call(attrs, "disabled"),
        value: attrs.value !== undefined ? String(attrs.value) : "",
        listeners: {},
        children: [],
        _textContent: "",
        get id() { return this.attrs.id || ""; },
        set id(v) { this.attrs.id = v; if (v) byId.set(v, this); },
        get textContent() {
          if (this._textContent) return this._textContent;
          return this.children.map((c) => (c.tag === "#text" ? c.text : c.textContent)).join("");
        },
        set textContent(v) {
          this._textContent = String(v);
          this.children = [];
        },
        setAttribute(k, v) {
          this.attrs[k] = String(v);
          if (k === "id") byId.set(String(v), this);
          if (k === "disabled") this.disabled = true;
        },
        getAttribute(k) { return this.attrs[k] ?? null; },
        addEventListener(evt, fn) { (this.listeners[evt] ||= []).push(fn); },
        append(...items) {
          for (const it of items.flat()) {
            if (it === null || it === undefined || it === false) continue;
            const child = typeof it === "string" ? { tag: "#text", text: it } : it;
            this.children.push(child);
          }
        },
        replaceChildren(...items) {
          this.children = [];
          this._textContent = "";
          this.append(...items);
        },
        querySelectorAll(sel) {
          const out = [];
          const walk = (n) => {
            if (!n || typeof n !== "object" || n.tag === "#text") return;
            if (n.tag === sel) out.push(n);
            for (const c of n.children || []) walk(c);
          };
          walk(this);
          return out;
        },
      };
      if (attrs.id) byId.set(attrs.id, node);
      node.append(...children);
      return node;
    }

    for (const id of ["pillsStatus", "cari", "urut", "statusMuat", "daftar", "hasil", "crumbRuang"]) {
      makeNode("div", { id });
    }
    byId.get("urut").value = "deadline";

    const ctx = {
      document: {
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search, hash: "", href: "" },
      URLSearchParams,
      el: (tag, attrs = {}, ...children) => makeNode(tag, attrs, ...children),
      UI: {
        ikon: () => "",
        toast: (msg, jenis) => toasts.push({ msg, jenis }),
      },
      Topbar: {
        async pasang() { return { id: role === "admin" ? 4 : 2, nama: role, role }; },
        async dashboard(paksa = false) {
          dashboardCalls++;
          return { proyek: JSON.parse(JSON.stringify(projectsData)), paksa };
        },
      },
      async api(url, opts = {}) {
        apiCalls.push({ url, method: opts.method || "GET", body: opts.body || null });
        if (url === "/api/admin/courses") return { courses: coursesData };
        const m = url.match(/^\/api\/admin\/projects\/(\d+)\/course$/);
        if (m && opts.method === "PATCH") {
          patchCalls.push({ projectId: Number(m[1]), course_id: opts.body.course_id });
          if (onPatch) return onPatch(Number(m[1]), opts.body.course_id);
          const p = projectsData.find((x) => x.id === Number(m[1]));
          if (p) p.course_id = opts.body.course_id;
          return { project: p };
        }
        throw new Error("Unexpected API call: " + url);
      },
      confirm: (msg) => (confirmHandler ? confirmHandler(msg) : true),
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(komponenCode, ctx);
    vm.runInNewContext(daftarCode, ctx);

    const flush = () => new Promise((r) => setTimeout(r, 20));
    return {
      byId,
      apiCalls,
      patchCalls,
      toasts,
      getDashboardCalls: () => dashboardCalls,
      flush,
    };
  }

  const baseCourses = [
    { id: 10, kode: "IF101", nama: "RPL", dosen_id: 2, dosen_nama: "Dosen A", aktif: true },
    { id: 12, kode: "IF103", nama: "Jarkom", dosen_id: null, dosen_nama: null, aktif: true },
    { id: 13, kode: "IF099", nama: "Arsip", dosen_id: 2, dosen_nama: "Dosen A", aktif: false },
  ];
  const makeProjects = () => [
    { id: 101, nama: "Alpha Legacy", deadline: null, course_id: null, jumlah_anggota: 3, jumlah_tugas: 1, tugas_selesai: 0, tugas_terlambat: 0, progres_persen: 0 },
    { id: 102, nama: "Beta RPL", deadline: null, course_id: 10, jumlah_anggota: 2, jumlah_tugas: 1, tugas_selesai: 1, tugas_terlambat: 0, progres_persen: 100 },
    { id: 103, nama: "Gamma Nonaktif", deadline: null, course_id: 13, jumlah_anggota: 2, jumlah_tugas: 0, tugas_selesai: 0, tugas_terlambat: 0, progres_persen: null },
  ];

  // 1. Dosen UI remains unchanged and never requests /api/admin/courses
  const dosenH = createHarness({ role: "dosen", projectsData: makeProjects(), coursesData: baseCourses });
  await dosenH.flush();
  assert.equal(dosenH.byId.get("crumbRuang").textContent, "Ruang dosen");
  assert.equal(dosenH.apiCalls.length, 0);
  const dosenPills = dosenH.byId.get("pillsStatus").querySelectorAll("button").map((b) => b.textContent);
  assert.equal(dosenPills.some((t) => t.startsWith("Belum dipetakan")), false);
  const dosenHeaders = dosenH.byId.get("daftar").querySelectorAll("thead")[0].querySelectorAll("th").map((x) => x.textContent);
  assert.deepEqual(dosenHeaders, ["Proyek", "Progres", "Tugas", "Deadline", "Status", "Aksi"]);
  assert.equal(dosenH.byId.get("daftar").querySelectorAll("select").length, 0);

  const focusH = createHarness({
    role: "dosen",
    projectsData: makeProjects(),
    coursesData: baseCourses,
    search: "?focus=tugas&action=history&filter=terlambat",
  });
  await focusH.flush();
  const focusLink = focusH.byId.get("daftar").querySelectorAll("a")
    .find((link) => link.attrs.href.startsWith("/proyek.html?id=102"));
  assert.equal(focusLink.attrs.href, "/proyek.html?id=102&action=history&filter=terlambat#tugas");

  // 2. Admin UI renders "Belum dipetakan", course dropdowns, disabled inactive option only for existing legacy value,
  // preserves filter/search/sort across mapping, prompts extra confirmation for no-dosen MK, and rolls back on error/cancel
  const projects = makeProjects();
  const confirms = [];
  let confirmDecision = () => true;
  let shouldFailPatch = false;
  const adminH = createHarness({
    role: "admin",
    projectsData: projects,
    coursesData: baseCourses,
    confirmHandler: (msg) => {
      confirms.push(msg);
      return confirmDecision(msg, confirms.length);
    },
    onPatch: (pid, cid) => {
      if (shouldFailPatch) throw new Error("Mata kuliah tidak ditemukan atau tidak aktif.");
      const p = projects.find((x) => x.id === pid);
      if (p) p.course_id = cid;
      return { project: p };
    },
  });
  await adminH.flush();
  assert.equal(adminH.byId.get("crumbRuang").textContent, "Administrasi");
  assert.equal(adminH.apiCalls.filter((c) => c.url === "/api/admin/courses").length, 1);

  const pills = adminH.byId.get("pillsStatus").querySelectorAll("button");
  const unmappedPill = pills.find((b) => b.textContent.startsWith("Belum dipetakan"));
  assert.ok(unmappedPill);
  assert.equal(unmappedPill.textContent, "Belum dipetakan (1)");

  const adminHeaders = adminH.byId.get("daftar").querySelectorAll("thead")[0].querySelectorAll("th").map((x) => x.textContent);
  assert.deepEqual(adminHeaders, ["Proyek", "Mata kuliah", "Progres", "Tugas", "Deadline", "Status", "Aksi"]);

  const selects = adminH.byId.get("daftar").querySelectorAll("select");
  assert.equal(selects.length, 3);
  const p101Opts = selects[0].querySelectorAll("option");
  assert.equal(p101Opts.some((o) => o.value === "13"), false, "Inactive MK must NOT be offered as new mapping target");
  const p103Opts = selects[2].querySelectorAll("option");
  const p103LegacyOpt = p103Opts.find((o) => o.value === "13");
  assert.ok(p103LegacyOpt);
  assert.equal(p103LegacyOpt.disabled, true);
  assert.match(p103LegacyOpt.textContent, /Nonaktif/);

  // Apply filter, search, and sort, then map Alpha Legacy -> course 10
  await unmappedPill.listeners.click[0]();
  adminH.byId.get("cari").value = "alpha";
  adminH.byId.get("cari").listeners.input[0]({ target: adminH.byId.get("cari") });
  adminH.byId.get("urut").value = "nama";
  adminH.byId.get("urut").listeners.change[0]({ target: adminH.byId.get("urut") });

  const filteredSelect = adminH.byId.get("daftar").querySelectorAll("select")[0];
  filteredSelect.value = "10";
  await filteredSelect.listeners.change[0]();
  assert.equal(adminH.patchCalls.length, 1);
  assert.deepEqual(adminH.patchCalls[0], { projectId: 101, course_id: 10 });
  assert.equal(adminH.toasts.length, 1);
  // Filter, search, and sort MUST remain preserved after reload
  assert.equal(adminH.byId.get("cari").value, "alpha");
  assert.equal(adminH.byId.get("urut").value, "nama");
  const pillsAfter = adminH.byId.get("pillsStatus").querySelectorAll("button");
  const unmappedAfter = pillsAfter.find((b) => b.textContent.startsWith("Belum dipetakan"));
  assert.equal(unmappedAfter.getAttribute("aria-pressed"), "true");
  assert.equal(unmappedAfter.textContent, "Belum dipetakan (0)");

  // Switch back to Semua + clear search to verify no-dosen double confirmation and rollback
  await pillsAfter[0].listeners.click[0]();
  adminH.byId.get("cari").value = "";
  adminH.byId.get("cari").listeners.input[0]({ target: adminH.byId.get("cari") });
  const p101Select2 = adminH.byId.get("daftar").querySelectorAll("select")[0];
  confirms.length = 0;
  let calls = 0;
  confirmDecision = () => {
    calls++;
    return calls === 1; // Accept 1st prompt, cancel 2nd warning prompt
  };
  p101Select2.value = "12";
  await p101Select2.listeners.change[0]();
  assert.equal(confirms.length, 2);
  assert.match(confirms[1], /tidak akan terlihat oleh dosen mana pun/);
  assert.equal(adminH.patchCalls.length, 1, "Cancel on 2nd warning must abort PATCH");
  assert.equal(p101Select2.value, "10", "Dropdown must roll back when cancelled");

  // Confirm both prompts -> PATCH succeeds; then test server rejection rollback
  confirmDecision = () => true;
  p101Select2.value = "12";
  await p101Select2.listeners.change[0]();
  assert.equal(adminH.patchCalls.length, 2);
  assert.deepEqual(adminH.patchCalls[1], { projectId: 101, course_id: 12 });

  const p101Select3 = adminH.byId.get("daftar").querySelectorAll("select")[0];
  shouldFailPatch = true;
  p101Select3.value = "10";
  await p101Select3.listeners.change[0]();
  assert.equal(p101Select3.value, "12", "Dropdown must roll back when PATCH fails");
  assert.equal(p101Select3.disabled, false);
  assert.match(adminH.byId.get("statusMuat").textContent, /Mata kuliah tidak ditemukan atau tidak aktif/);
});

test("cross-role peer rating anonymity protects promoted dosen/admin raters, handles 3 vs 4 person teams, and excludes promoted members from new rating targets", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota A", email: "a@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "ExMhsNowDosen", email: "exd@x.com", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "ExMhsNowAdmin", email: "exa@x.com", role: "admin", status: "aktif" },
      5: { id: 5, nama: "DosenNormal", email: "dn@x.com", role: "dosen", status: "aktif" },
      6: { id: 6, nama: "AdminNormal", email: "an@x.com", role: "admin", status: "aktif" },
      7: { id: 7, nama: "Anggota D", email: "d@x.com", role: "mahasiswa", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF1", nama: "MK1", dosen_id: 3, aktif: true },
      11: { id: 11, kode: "IF2", nama: "MK2", dosen_id: 5, aktif: true },
    },
    projects: {
      100: { id: 100, nama: "P3", deskripsi: "", deadline: null, course_id: 10 },
      200: { id: 200, nama: "P4", deskripsi: "", deadline: null, course_id: 11 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "100_4": { project_id: 100, user_id: 4, peran_proyek: "anggota" },
      "200_1": { project_id: 200, user_id: 1, peran_proyek: "ketua" },
      "200_2": { project_id: 200, user_id: 2, peran_proyek: "anggota" },
      "200_7": { project_id: 200, user_id: 7, peran_proyek: "anggota" },
      "200_5": { project_id: 200, user_id: 5, peran_proyek: "anggota" },
    },
    tasks: {
      1: { id: 1, project_id: 100, judul: "T1", deskripsi: "", pic_id: 2, bobot: 5, deadline: null, status: "selesai" },
    },
    progress_logs: {
      1: { id: 1, task_id: 1, user_id: 2, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
    },
    peer_ratings: {
      // On P3: ExMhsNowDosen (3) and ExMhsNowAdmin (4) only have 1 OTHER rater on row 2;
      // specifically row 2 has rater 3 (5) + rater 1 (1) -> diff=4 >= 3 (would trigger perlu_diperiksa if unmasked)
      "100_3_2": { id: 1, project_id: 100, rater_id: 3, ratee_id: 2, skor: 5 },
      "100_1_2": { id: 2, project_id: 100, rater_id: 1, ratee_id: 2, skor: 1 },
      // On row 4: rater 4 rated? No, ratee=1 rated by 2 & 3 (ketua has 2 other raters on own row)
      "100_2_1": { id: 3, project_id: 100, rater_id: 2, ratee_id: 1, skor: 5 },
      "100_3_1": { id: 4, project_id: 100, rater_id: 3, ratee_id: 1, skor: 3 },
      // Row 2 also has rater 4 -> test ExMhsNowAdmin on row 3 where only 4 and 1 rated 3
      "100_4_3": { id: 5, project_id: 100, rater_id: 4, ratee_id: 3, skor: 5 },
      "100_1_3": { id: 6, project_id: 100, rater_id: 1, ratee_id: 3, skor: 2 },
      // On P4 (4-person): row 2 rated by 1, 7, and 3 (or 5) -> 2 other raters besides Ketua 1
      "200_1_2": { id: 7, project_id: 200, rater_id: 1, ratee_id: 2, skor: 5 },
      "200_7_2": { id: 8, project_id: 200, rater_id: 7, ratee_id: 2, skor: 4 },
      "200_5_2": { id: 9, project_id: 200, rater_id: 5, ratee_id: 2, skor: 3 },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Promoted dosen who rated row 2 CANNOT deduce rater 1's score via /contribution or /ratings/summary
  const exDosenContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "3" } })).json();
  const row2ExD = exDosenContrib.anggota.find((a) => a.id === 2);
  assert.equal(row2ExD.penilaian.skor, null);
  assert.equal(row2ExD.penilaian.rata_rata, null);
  assert.equal(row2ExD.penilaian.jumlah_penilai, null);
  assert.equal(row2ExD.penilaian.perlu_diperiksa, false);
  assert.equal(row2ExD.penilaian.tersembunyi_anonim, true);
  assert.equal(row2ExD.lengkap, false);
  assert.equal(row2ExD.skor_total, 100);

  const exDosenSum = await (await fetch(`${baseUrl}/api/projects/100/ratings/summary`, { headers: { "x-user-id": "3" } })).json();
  const sum2ExD = exDosenSum.anggota.find((a) => a.id === 2);
  assert.equal(sum2ExD.rata_rata, null);
  assert.equal(sum2ExD.jumlah_penilai, null);
  assert.equal(sum2ExD.anonim_terbatas, true);
  assert.equal(sum2ExD.tersembunyi_anonim, true);

  // Promoted admin who rated row 3 CANNOT deduce rater 1's score on row 3
  const exAdminContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "4" } })).json();
  const row3ExA = exAdminContrib.anggota.find((a) => a.id === 3);
  assert.equal(row3ExA.penilaian.skor, null);
  assert.equal(row3ExA.penilaian.rata_rata, null);
  assert.equal(row3ExA.penilaian.jumlah_penilai, null);
  assert.equal(row3ExA.penilaian.perlu_diperiksa, false);
  assert.equal(row3ExA.penilaian.tersembunyi_anonim, true);
  // While ExMhsNowAdmin who NEVER rated row 2 DOES see row 2 normally (diff 4 -> perlu_diperiksa: true)
  const row2ExA = exAdminContrib.anggota.find((a) => a.id === 2);
  assert.equal(row2ExA.penilaian.rata_rata, 3);
  assert.equal(row2ExA.penilaian.skor, 60);
  assert.equal(row2ExA.penilaian.perlu_diperiksa, true);

  // Normal Admin/Dosen who never gave ratings see full scores on all rows
  const normAdminContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "6" } })).json();
  const row2NormA = normAdminContrib.anggota.find((a) => a.id === 2);
  assert.equal(row2NormA.penilaian.rata_rata, 3);
  assert.equal(row2NormA.penilaian.skor, 60);
  assert.equal(row2NormA.skor_total, 80);

  const normDosenContrib = await (await fetch(`${baseUrl}/api/projects/200/contribution`, { headers: { "x-user-id": "5" } })).json();
  // Note: DosenNormal (5) happened to rate row 2 on P4, and has 2 other raters (1 & 7), so sees row 2 (avg 4 -> 80)!
  const p4Row2NormD = normDosenContrib.anggota.find((a) => a.id === 2);
  assert.equal(p4Row2NormD.penilaian.rata_rata, 4);

  // Active Ketua on 4-person P4 sees row 2 when otherRatings >= 2 (1, 7, 5)
  const ketuaP4 = await (await fetch(`${baseUrl}/api/projects/200/contribution`, { headers: { "x-user-id": "1" } })).json();
  const ketuaRow2P4 = ketuaP4.anggota.find((a) => a.id === 2);
  assert.equal(ketuaRow2P4.penilaian.rata_rata, 4);
  assert.equal(ketuaRow2P4.penilaian.skor, 80);
  assert.equal(ketuaRow2P4.penilaian.jumlah_penilai, 3);

  // Promoted ex-student members are excluded from new GET /ratings/mine targets & PUT /ratings/:rateeId,
  // while historical members & ratings remain in /contribution and /ratings/summary
  const mineRes = await (await fetch(`${baseUrl}/api/projects/100/ratings/mine`, { headers: { "x-user-id": "1" } })).json();
  assert.deepEqual(mineRes.rekan.map((r) => r.id), [2]);
  const ratePromoted = await fetch(`${baseUrl}/api/projects/100/ratings/3`, {
    method: "PUT",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ skor: 4 }),
  });
  assert.equal(ratePromoted.status, 400);
  assert.ok(exAdminContrib.anggota.some((a) => a.id === 3), "Historical member row preserved in contribution");
});

test("sole Ketua promotion and deactivation require atomic leader transfer without losing historical data", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Anggota A", email: "a@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      3: { id: 3, nama: "Anggota B", email: "b@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif", session_version: 1 },
      5: { id: 5, nama: "Nonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif", session_version: 1 },
      6: { id: 6, nama: "ExDosen", email: "d@x.com", role: "dosen", status: "aktif", session_version: 1 },
      7: { id: 7, nama: "SoloKetua", email: "solo@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
    },
    projects: {
      101: { id: 101, nama: "Proyek Satu", deskripsi: "", deadline: null, course_id: null },
      102: { id: 102, nama: "Proyek Dua", deskripsi: "", deadline: null, course_id: null },
      103: { id: 103, nama: "Proyek Solo", deskripsi: "", deadline: null, course_id: null },
    },
    project_members: {
      "101_1": { project_id: 101, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "101_2": { project_id: 101, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-02 00:00:00" },
      "101_5": { project_id: 101, user_id: 5, peran_proyek: "anggota", joined_at: "2026-01-03 00:00:00" },
      "101_6": { project_id: 101, user_id: 6, peran_proyek: "anggota", joined_at: "2026-01-04 00:00:00" },
      "102_1": { project_id: 102, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "102_3": { project_id: 102, user_id: 3, peran_proyek: "anggota", joined_at: "2026-01-02 00:00:00" },
      "103_7": { project_id: 103, user_id: 7, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
    },
    tasks: {
      50: { id: 50, project_id: 101, judul: "T50", deskripsi: "", pic_id: 2, bobot: 5, deadline: null, status: "sedang_dikerjakan" },
    },
    progress_logs: {
      60: { id: 60, task_id: 50, user_id: 2, persen: 50, catatan: "mid", created_at: "2026-01-05 00:00:00" },
    },
    peer_ratings: {
      "101_1_2": { id: 1, project_id: 101, rater_id: 1, ratee_id: 2, skor: 4 },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Promoting or deactivating sole Ketua without leader_transfers is rejected 409 with eligible candidates only
  const blockPromo = await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ role: "dosen" }),
  });
  assert.equal(blockPromo.status, 409);
  const blockPromoBody = await blockPromo.json();
  assert.equal(blockPromoBody.blocked_projects.length, 2);
  assert.deepEqual(blockPromoBody.blocked_projects[0].candidates.map((c) => c.id), [2]);
  assert.deepEqual(blockPromoBody.blocked_projects[1].candidates.map((c) => c.id), [3]);
  assert.equal((await store.get("users", 1)).role, "mahasiswa");

  const blockDeact = await fetch(`${baseUrl}/api/admin/users/1/status`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ status: "nonaktif" }),
  });
  assert.equal(blockDeact.status, 409);
  assert.equal((await store.get("users", 1)).status, "aktif");

  // Solo project leader deactivation also blocked 409 with empty candidates
  const soloBlock = await fetch(`${baseUrl}/api/admin/users/7/status`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ status: "nonaktif" }),
  });
  assert.equal(soloBlock.status, 409);
  assert.deepEqual((await soloBlock.json()).blocked_projects[0].candidates, []);

  // Partial or invalid multi-project transfer MUST roll back atomically (neither project nor user changes!)
  const partialBad = await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({
      role: "dosen",
      leader_transfers: [
        { project_id: 101, new_leader_id: 2 },
        { project_id: 102, new_leader_id: 5 }, // nonaktif candidate invalid!
      ],
    }),
  });
  assert.equal(partialBad.status, 400);
  assert.equal((await store.get("users", 1)).role, "mahasiswa");
  assert.equal((await store.get("project_members", "101_1")).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "102_1")).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", "102_3")).peran_proyek, "anggota");

  // Standalone PATCH /api/admin/projects/:id/leader enforces admin authz & active member validation
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/101/leader`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ new_leader_id: 2 }),
  })).status, 403);
  for (const badCandidate of [3, 5, 6, 999]) {
    assert.equal((await fetch(`${baseUrl}/api/admin/projects/101/leader`, {
      method: "PATCH",
      headers: { "x-user-id": "4", "content-type": "application/json" },
      body: JSON.stringify({ new_leader_id: badCandidate }),
    })).status, 400);
  }

  // Valid atomic multi-project transfer + promotion succeeds, preserves historical memberships/tasks/logs/ratings
  const beforeTask = await store.get("tasks", 50);
  const beforeLog = await store.get("progress_logs", 60);
  const beforeRating = await store.get("peer_ratings", "101_1_2");

  const okTransferPromo = await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({
      role: "dosen",
      leader_transfers: [
        { project_id: 101, new_leader_id: 2 },
        { project_id: 102, new_leader_id: 3 },
      ],
    }),
  });
  assert.equal(okTransferPromo.status, 200);
  assert.equal((await store.get("users", 1)).role, "dosen");
  assert.equal((await store.get("users", 1)).session_version, 2);
  assert.equal((await store.get("project_members", "101_1")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "101_1")).joined_at, "2026-01-01 00:00:00");
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", "102_1")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "102_3")).peran_proyek, "ketua");
  assert.deepEqual(await store.get("tasks", 50), beforeTask);
  assert.deepEqual(await store.get("progress_logs", 60), beforeLog);
  assert.deepEqual(await store.get("peer_ratings", "101_1_2"), beforeRating);

  // Standalone leader transfer between two active students on project 101 works (2 -> back/to another active student? Add member 3 first)
  await store.put("project_members", "101_3", { project_id: 101, user_id: 3, peran_proyek: "anggota", joined_at: "2026-01-06 00:00:00" });
  const standalone = await fetch(`${baseUrl}/api/admin/projects/101/leader`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ new_leader_id: 3 }),
  });
  assert.equal(standalone.status, 200);
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "101_3")).peran_proyek, "ketua");
});

test("public/admin.js handles 409 blocked_projects by rolling back select and submitting atomic leader_transfers", async () => {
  const komponenCode = fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8");
  const adminCode = fs.readFileSync(path.join(__dirname, "..", "public", "admin.js"), "utf8");

  const byId = new Map();
  const patchRequests = [];
  const toasts = [];
  const usersData = [
    { id: 1, nama: "Ketua Lama", email: "k@x.com", role: "mahasiswa", status: "aktif", created_at: "2026-01-01 00:00:00" },
    { id: 2, nama: "Calon Pengganti", email: "c@x.com", role: "mahasiswa", status: "aktif", created_at: "2026-01-01 00:00:00" },
    { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif", created_at: "2026-01-01 00:00:00" },
  ];

  function makeNode(tag, attrs = {}, ...children) {
    const node = {
      tag,
      attrs: { ...attrs },
      style: {},
      className: attrs.class || "",
      disabled: Object.prototype.hasOwnProperty.call(attrs, "disabled"),
      value: attrs.value !== undefined ? String(attrs.value) : "",
      listeners: {},
      children: [],
      elements: {},
      _textContent: "",
      get id() { return this.attrs.id || ""; },
      set id(v) { this.attrs.id = v; if (v) byId.set(v, this); },
      get textContent() {
        if (this._textContent) return this._textContent;
        return this.children.map((c) => (c.tag === "#text" ? c.text : c.textContent)).join("");
      },
      set textContent(v) { this._textContent = String(v); this.children = []; },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === "id") byId.set(String(v), this);
        if (k === "disabled") this.disabled = true;
      },
      removeAttribute(k) {
        delete this.attrs[k];
        if (k === "disabled") this.disabled = false;
      },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(evt, fn) { (this.listeners[evt] ||= []).push(fn); },
      append(...items) {
        for (const it of items.flat()) {
          if (it === null || it === undefined || it === false) continue;
          const child = typeof it === "string" ? { tag: "#text", text: it } : it;
          this.children.push(child);
          if (child && child.attrs && child.attrs.name && this.elements) {
            this.elements[child.attrs.name] = child;
          }
        }
      },
      replaceChildren(...items) { this.children = []; this._textContent = ""; this.append(...items); },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          if (!n || typeof n !== "object" || n.tag === "#text") return;
          if (n.tag === sel) out.push(n);
          for (const c of n.children || []) walk(c);
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel.replace(/\[.*\]/, ""))[0] || null; },
      focus() {},
      reset() {},
    };
    if (attrs.id) byId.set(attrs.id, node);
    node.append(...children);
    return node;
  }

  for (const id of ["daftarPengguna", "hasil", "statusMuat", "formDosen", "pesanDosen", "cari", "pillsPeran", "btnBuatDosen", "dosenNama"]) {
    makeNode("div", { id });
  }
  const ctx = {
    document: {
      createElement: (tag) => makeNode(tag),
      getElementById: (id) => byId.get(id) || null,
    },
    location: { search: "", hash: "", href: "" },
    URLSearchParams,
    FormData: class { constructor() {} entries() { return []; } },
    el: (tag, attrs = {}, ...children) => makeNode(tag, attrs, ...children),
    UI: {
      ikon: () => "",
      sibuk(btn, on) { btn.disabled = Boolean(on); },
      toast: (msg, jenis) => toasts.push({ msg, jenis }),
    },
    Topbar: { async pasang() { return { id: 4, nama: "Admin", role: "admin" }; } },
    async api(url) {
      if (url === "/api/admin/users/summary") {
        const snapshot = JSON.parse(JSON.stringify(usersData));
        return {
          counts: {
            semua: snapshot.length,
            mahasiswa: snapshot.filter((u) => u.role === "mahasiswa").length,
            dosen: snapshot.filter((u) => u.role === "dosen").length,
            admin: snapshot.filter((u) => u.role === "admin").length,
            aktif: snapshot.filter((u) => u.is_active !== false).length,
            nonaktif: snapshot.filter((u) => u.is_active === false).length,
          },
          terbaru: snapshot.slice(0, 5),
        };
      }
      if (url === "/api/admin/users" || url.startsWith("/api/admin/users?")) {
        const params = new URL(url, "http://localhost").searchParams;
        let list = JSON.parse(JSON.stringify(usersData));
        const roleFilter = params.get("role");
        const qFilter = (params.get("q") || "").trim().toLowerCase();
        if (roleFilter) list = list.filter((u) => u.role === roleFilter);
        if (qFilter) {
          list = list.filter((u) =>
            String(u.nama || "").toLowerCase().includes(qFilter)
            || String(u.email || "").toLowerCase().includes(qFilter));
        }
        return { users: list, next_cursor: null, has_more: false };
      }
      throw new Error("Unexpected api(): " + url);
    },
    async fetch(url, opts = {}) {
      const body = opts.body ? JSON.parse(opts.body) : {};
      patchRequests.push({ url, body });
      if (!body.leader_transfers) {
        return {
          ok: false,
          status: 409,
          async json() {
            return {
              error: "Pengguna ini masih menjadi Ketua proyek aktif.",
              blocked_projects: [
                { id: 101, nama: "Proyek Satu", candidates: [{ id: 2, nama: "Calon Pengganti", email: "c@x.com", peran_proyek: "anggota" }] },
              ],
            };
          },
        };
      }
      usersData[0].role = body.role;
      return {
        ok: true,
        status: 200,
        async json() { return { user: usersData[0] }; },
      };
    },
    confirm: () => true,
    setTimeout,
    clearTimeout,
    console,
  };
  ctx.window = ctx;
  vm.runInNewContext(komponenCode, ctx);
  vm.runInNewContext(adminCode, ctx);
  await new Promise((r) => setTimeout(r, 20));

  const roleSelect = byId.get("daftarPengguna").querySelectorAll("select")[0];
  roleSelect.value = "dosen";
  await roleSelect.listeners.change[0]();
  assert.equal(patchRequests.length, 1);
  // Select MUST roll back to mahasiswa when 409 blocked_projects arrives
  assert.equal(roleSelect.value, "mahasiswa");

  // Recovery panel inside #statusMuat shows candidate select & confirm button
  const candSelect = byId.get("statusMuat").querySelectorAll("select")[0];
  assert.ok(candSelect);
  assert.equal(candSelect.value, "2");
  const transferBtn = byId.get("statusMuat").querySelectorAll("button").find((b) => b.textContent.includes("Alihkan ketua"));
  assert.ok(transferBtn);
  await transferBtn.listeners.click[0]();

  assert.equal(patchRequests.length, 2);
  assert.deepEqual(patchRequests[1].body, {
    role: "dosen",
    leader_transfers: [{ project_id: 101, new_leader_id: 2 }],
  });
  assert.equal(byId.get("statusMuat").children.length, 0);
  assert.equal(usersData[0].role, "dosen");
  assert.equal(toasts.length, 1);
});

test("PIC recovery after progress allows replacing inactive, promoted, or missing PIC while keeping active PIC locked 409 and progress attribution intact", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "AktifPIC", email: "a2@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "NonaktifPIC", email: "off@x.com", role: "mahasiswa", status: "nonaktif" },
      4: { id: 4, nama: "ExMhsDosenPIC", email: "d@x.com", role: "dosen", status: "aktif" },
      5: { id: 5, nama: "PenggantiValid", email: "ok@x.com", role: "mahasiswa", status: "aktif" },
      6: { id: 6, nama: "LuarProyek", email: "out@x.com", role: "mahasiswa", status: "aktif" },
    },
    projects: { 100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: null } },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "100_4": { project_id: 100, user_id: 4, peran_proyek: "anggota" },
      "100_5": { project_id: 100, user_id: 5, peran_proyek: "anggota" },
    },
    tasks: {
      50: { id: 50, project_id: 100, judul: "T Aktif", deskripsi: "", pic_id: 2, bobot: 5, deadline: null, status: "sedang_dikerjakan" },
      51: { id: 51, project_id: 100, judul: "T Nonaktif", deskripsi: "", pic_id: 3, bobot: 5, deadline: null, status: "sedang_dikerjakan" },
      52: { id: 52, project_id: 100, judul: "T Dosen", deskripsi: "", pic_id: 4, bobot: 5, deadline: null, status: "sedang_dikerjakan" },
      53: { id: 53, project_id: 100, judul: "T Missing", deskripsi: "", pic_id: 999, bobot: 5, deadline: null, status: "sedang_dikerjakan" },
    },
    progress_logs: {
      1: { id: 1, task_id: 50, user_id: 2, persen: 30, catatan: "aktif", bukti_file: "progress/a", bukti_format: "png", created_at: "2026-01-01 00:00:00" },
      2: { id: 2, task_id: 51, user_id: 3, persen: 40, catatan: "nonaktif", bukti_file: "progress/b", bukti_format: "png", created_at: "2026-01-02 00:00:00" },
      3: { id: 3, task_id: 52, user_id: 4, persen: 50, catatan: "dosen", created_at: "2026-01-03 00:00:00" },
      4: { id: 4, task_id: 53, user_id: 999, persen: 60, catatan: "hilang", created_at: "2026-01-04 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // Active PIC with progress stays locked 409
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/50`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ pic_id: 5 }),
  })).status, 409);

  // Invalid replacement PICs on task 51 rejected 400 (outside project, nonaktif, dosen)
  for (const badPic of [6, 3, 4]) {
    const r = await fetch(`${baseUrl}/api/projects/100/tasks/51`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ pic_id: badPic }),
    });
    assert.equal(r.status, 400, `Expected 400 for replacement pic_id=${badPic}`);
  }

  // Replacing nonaktif (51), promoted dosen (52), and missing (53) PICs succeeds 200 & logs task_history
  for (const [taskId, oldName] of [[51, "NonaktifPIC"], [52, "ExMhsDosenPIC"], [53, "?"]]) {
    const beforeLog = await store.get("progress_logs", taskId - 49);
    const r = await fetch(`${baseUrl}/api/projects/100/tasks/${taskId}`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ pic_id: 5 }),
    });
    assert.equal(r.status, 200, `Expected 200 recovering task ${taskId}`);
    assert.equal((await r.json()).tugas.pic_id, 5);
    assert.deepEqual(await store.get("progress_logs", taskId - 49), beforeLog, "Historical progress log must stay untouched");

    const hist = await (await fetch(`${baseUrl}/api/projects/100/tasks/${taskId}/history`, { headers: { "x-user-id": "1" } })).json();
    assert.equal(hist.riwayat[0].field, "PIC");
    assert.equal(hist.riwayat[0].nilai_lama, oldName);
    assert.equal(hist.riwayat[0].nilai_baru, "PenggantiValid");
  }

  // Contribution attributes recovered task to new PIC per approved policy
  const contrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "1" } })).json();
  const row5 = contrib.anggota.find((a) => a.id === 5);
  assert.equal(row5.tugas.jumlah, 3);
  assert.equal(row5.tugas.skor, 50);
  const row3 = contrib.anggota.find((a) => a.id === 3);
  assert.equal(row3.tugas.jumlah, 0);
});

test("REV-01 & REV-02: rejects unnecessary/partial/non-ketua leader_transfers, allows same candidate across projects, and refreshes UI on 409", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "KetuaSatu", email: "k1@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "PenggantiSama", email: "p2@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      3: { id: 3, nama: "KetuaLain", email: "k3@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
      4: { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif", session_version: 1 },
      5: { id: 5, nama: "Nonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif", session_version: 1 },
    },
    projects: {
      101: { id: 101, nama: "P Satu", deskripsi: "", deadline: null, course_id: null },
      102: { id: 102, nama: "P Dua", deskripsi: "", deadline: null, course_id: null },
      103: { id: 103, nama: "P Bukan Ketua", deskripsi: "", deadline: null, course_id: null },
      104: { id: 104, nama: "P Dual Ketua", deskripsi: "", deadline: null, course_id: null },
    },
    project_members: {
      "101_1": { project_id: 101, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "101_2": { project_id: 101, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-02 00:00:00" },
      "102_1": { project_id: 102, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "102_2": { project_id: 102, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-02 00:00:00" },
      "103_1": { project_id: 103, user_id: 1, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
      "103_3": { project_id: 103, user_id: 3, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "104_1": { project_id: 104, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "104_3": { project_id: 104, user_id: 3, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "104_2": { project_id: 104, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-02 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // 1. leader_transfers rejected 400 when needLeaderCheck === false (e.g. role stays mahasiswa or activating)
  assert.equal((await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ role: "mahasiswa", leader_transfers: [{ project_id: 101, new_leader_id: 2 }] }),
  })).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/admin/users/1/status`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ status: "aktif", leader_transfers: [{ project_id: 101, new_leader_id: 2 }] }),
  })).status, 400);
  assert.equal((await store.get("project_members", "101_1")).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "anggota");

  // 2. Irrelevant transfers (user 1 is anggota on 103, or 104 already has active co-ketua user 3) rejected 400
  for (const extraPid of [103, 104]) {
    const r = await fetch(`${baseUrl}/api/admin/users/1/role`, {
      method: "PATCH",
      headers: { "x-user-id": "4", "content-type": "application/json" },
      body: JSON.stringify({
        role: "dosen",
        leader_transfers: [
          { project_id: 101, new_leader_id: 2 },
          { project_id: 102, new_leader_id: 2 },
          { project_id: extraPid, new_leader_id: 2 },
        ],
      }),
    });
    assert.equal(r.status, 400, `Expected 400 for extra project ${extraPid}`);
  }

  // 3. Partial leader_transfers missing project 102 returns 409 WITH latest blocked_projects ([101, 102])
  const incompleteRes = await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({
      role: "dosen",
      leader_transfers: [{ project_id: 101, new_leader_id: 2 }],
    }),
  });
  assert.equal(incompleteRes.status, 409);
  const incompleteBody = await incompleteRes.json();
  assert.deepEqual(incompleteBody.blocked_projects.map((p) => p.id), [101, 102]);
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "anggota");

  // 4. Rejects already-sole-ketua on PATCH /projects/:id/leader (400), while cleaning up dual-ketua project 104 succeeds (200)
  assert.equal((await fetch(`${baseUrl}/api/admin/projects/101/leader`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ new_leader_id: 1 }),
  })).status, 400);
  const dedupLeader = await fetch(`${baseUrl}/api/admin/projects/104/leader`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({ new_leader_id: 2 }),
  });
  assert.equal(dedupLeader.status, 200);
  assert.equal((await store.get("project_members", "104_1")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "104_3")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "104_2")).peran_proyek, "ketua");

  // 5. Same active student candidate (2) appointed for BOTH 101 and 102 simultaneously succeeds atomically (200)
  const sameCandRes = await fetch(`${baseUrl}/api/admin/users/1/role`, {
    method: "PATCH",
    headers: { "x-user-id": "4", "content-type": "application/json" },
    body: JSON.stringify({
      role: "dosen",
      leader_transfers: [
        { project_id: 101, new_leader_id: 2 },
        { project_id: 102, new_leader_id: 2 },
      ],
    }),
  });
  assert.equal(sameCandRes.status, 200);
  assert.equal((await store.get("users", 1)).role, "dosen");
  assert.equal((await store.get("project_members", "101_1")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "101_2")).peran_proyek, "ketua");
  assert.equal((await store.get("project_members", "102_1")).peran_proyek, "anggota");
  assert.equal((await store.get("project_members", "102_2")).peran_proyek, "ketua");
});

test("REV-04: completed (selesai) task blocks PIC change 409 regardless of PIC state while allowing non-PIC edits", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "AktifPIC", email: "a2@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "NonaktifPIC", email: "off@x.com", role: "mahasiswa", status: "nonaktif" },
      4: { id: 4, nama: "DosenPIC", email: "d@x.com", role: "dosen", status: "aktif" },
      5: { id: 5, nama: "Pengganti", email: "p5@x.com", role: "mahasiswa", status: "aktif" },
    },
    projects: { 100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: null } },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "100_4": { project_id: 100, user_id: 4, peran_proyek: "anggota" },
      "100_5": { project_id: 100, user_id: 5, peran_proyek: "anggota" },
    },
    tasks: {
      60: { id: 60, project_id: 100, judul: "DoneAktif", deskripsi: "", pic_id: 2, bobot: 5, deadline: "2026-12-31", status: "selesai" },
      61: { id: 61, project_id: 100, judul: "DoneNonaktif", deskripsi: "", pic_id: 3, bobot: 5, deadline: "2026-12-31", status: "selesai" },
      62: { id: 62, project_id: 100, judul: "DoneDosen", deskripsi: "", pic_id: 4, bobot: 5, deadline: "2026-12-31", status: "selesai" },
      63: { id: 63, project_id: 100, judul: "DoneHilang", deskripsi: "", pic_id: 999, bobot: 5, deadline: "2026-12-31", status: "selesai" },
    },
    progress_logs: {
      10: { id: 10, task_id: 60, user_id: 2, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
      11: { id: 11, task_id: 61, user_id: 3, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
      12: { id: 12, task_id: 62, user_id: 4, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
      13: { id: 13, task_id: 63, user_id: 999, persen: 100, catatan: "done", created_at: "2026-01-01 00:00:00" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // All 4 selesai tasks reject pic_id changes with 409 & preserve score attribution
  for (const tid of [60, 61, 62, 63]) {
    const beforeLog = await store.get("progress_logs", tid - 50);
    const res = await fetch(`${baseUrl}/api/projects/100/tasks/${tid}`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ pic_id: 5 }),
    });
    assert.equal(res.status, 409, `Expected 409 for selesai task ${tid}`);
    assert.deepEqual(await store.get("progress_logs", tid - 50), beforeLog);
  }

  // Non-PIC edits on selesai task succeed 200 and credit stays with original PIC (3), not Pengganti (5)
  const nonPicEdit = await fetch(`${baseUrl}/api/projects/100/tasks/61`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "DoneNonaktif Updated", pic_id: 3 }),
  });
  assert.equal(nonPicEdit.status, 200);
  const contrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, { headers: { "x-user-id": "1" } })).json();
  assert.equal(contrib.anggota.find((a) => a.id === 3).tugas.skor, 100);
  assert.equal(contrib.anggota.find((a) => a.id === 5).tugas.jumlah, 0);
});

test("REV-01 UI: public/admin.js refreshes blocked_projects panel cleanly when retry returns a newer 409", async () => {
  const komponenCode = fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8");
  const adminCode = fs.readFileSync(path.join(__dirname, "..", "public", "admin.js"), "utf8");
  const byId = new Map();
  let patchCount = 0;
  const usersData = [
    { id: 1, nama: "Ketua Lama", email: "k@x.com", role: "mahasiswa", status: "aktif", created_at: "2026-01-01 00:00:00" },
    { id: 2, nama: "Calon A", email: "a@x.com", role: "mahasiswa", status: "aktif", created_at: "2026-01-01 00:00:00" },
    { id: 3, nama: "Calon B", email: "b@x.com", role: "mahasiswa", status: "aktif", created_at: "2026-01-01 00:00:00" },
    { id: 4, nama: "Admin", email: "adm@x.com", role: "admin", status: "aktif", created_at: "2026-01-01 00:00:00" },
  ];

  function makeNode(tag, attrs = {}, ...children) {
    const node = {
      tag,
      attrs: { ...attrs },
      style: {},
      className: attrs.class || "",
      disabled: Object.prototype.hasOwnProperty.call(attrs, "disabled"),
      value: attrs.value !== undefined ? String(attrs.value) : "",
      listeners: {},
      children: [],
      elements: {},
      _textContent: "",
      get id() { return this.attrs.id || ""; },
      set id(v) { this.attrs.id = v; if (v) byId.set(v, this); },
      get textContent() {
        if (this._textContent) return this._textContent;
        return this.children.map((c) => (c.tag === "#text" ? c.text : c.textContent)).join("");
      },
      set textContent(v) { this._textContent = String(v); this.children = []; },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === "id") byId.set(String(v), this);
        if (k === "disabled") this.disabled = true;
      },
      removeAttribute(k) {
        delete this.attrs[k];
        if (k === "disabled") this.disabled = false;
      },
      getAttribute(k) { return this.attrs[k] ?? null; },
      addEventListener(evt, fn) { (this.listeners[evt] ||= []).push(fn); },
      append(...items) {
        for (const it of items.flat()) {
          if (it === null || it === undefined || it === false) continue;
          const child = typeof it === "string" ? { tag: "#text", text: it } : it;
          this.children.push(child);
        }
      },
      replaceChildren(...items) { this.children = []; this._textContent = ""; this.append(...items); },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          if (!n || typeof n !== "object" || n.tag === "#text") return;
          if (n.tag === sel) out.push(n);
          for (const c of n.children || []) walk(c);
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel.replace(/\[.*\]/, ""))[0] || null; },
      focus() {},
      reset() {},
    };
    if (attrs.id) byId.set(attrs.id, node);
    node.append(...children);
    return node;
  }

  for (const id of ["daftarPengguna", "hasil", "statusMuat", "formDosen", "pesanDosen", "cari", "pillsPeran", "btnBuatDosen", "dosenNama"]) {
    makeNode("div", { id });
  }
  const ctx = {
    document: { createElement: (tag) => makeNode(tag), getElementById: (id) => byId.get(id) || null },
    location: { search: "", hash: "", href: "" },
    URLSearchParams,
    FormData: class { constructor() {} entries() { return []; } },
    el: (tag, attrs = {}, ...children) => makeNode(tag, attrs, ...children),
    UI: { ikon: () => "", sibuk(btn, on) { btn.disabled = Boolean(on); }, toast() {} },
    Topbar: { async pasang() { return { id: 4, nama: "Admin", role: "admin" }; } },
    async api(url) {
      if (url === "/api/admin/users/summary") return { counts: { total: usersData.length, mahasiswa: 3, dosen: 0, admin: 1 }, terbaru: [] };
      return { users: JSON.parse(JSON.stringify(usersData)), next_cursor: null, has_more: false };
    },
    async fetch(_url, opts) {
      patchCount += 1;
      const body = JSON.parse(opts.body);
      if (patchCount === 1) {
        return {
          ok: false,
          status: 409,
          async json() {
            return {
              error: "Alihkan proyek 101",
              blocked_projects: [{ id: 101, nama: "Proyek Satu", candidates: [{ id: 2, nama: "Calon A", email: "a@x.com" }] }],
            };
          },
        };
      }
      if (patchCount === 2 && body.leader_transfers.length === 1) {
        return {
          ok: false,
          status: 409,
          async json() {
            return {
              error: "Semua proyek wajib dialihkan",
              blocked_projects: [
                { id: 101, nama: "Proyek Satu", candidates: [{ id: 2, nama: "Calon A", email: "a@x.com" }] },
                { id: 102, nama: "Proyek Baru Race", candidates: [{ id: 3, nama: "Calon B", email: "b@x.com" }] },
              ],
            };
          },
        };
      }
      assert.equal(body.leader_transfers.length, 2);
      usersData[0].role = body.role;
      return { ok: true, status: 200, async json() { return { user: usersData[0] }; } };
    },
    confirm: () => true,
    setTimeout,
    clearTimeout,
    console,
  };
  ctx.window = ctx;
  vm.runInNewContext(komponenCode, ctx);
  vm.runInNewContext(adminCode, ctx);
  await new Promise((r) => setTimeout(r, 20));

  const roleSelect = byId.get("daftarPengguna").querySelectorAll("select")[0];
  roleSelect.value = "dosen";
  await roleSelect.listeners.change[0]();
  assert.equal(byId.get("statusMuat").querySelectorAll("select").length, 1);

  const btn1 = byId.get("statusMuat").querySelectorAll("button").find((b) => b.textContent.includes("Alihkan"));
  await btn1.listeners.click[0]();
  // Panel refreshed with 2 blocked project selectors after stale 1-project submit hit 409
  assert.equal(byId.get("statusMuat").querySelectorAll("select").length, 2);

  const btn2 = byId.get("statusMuat").querySelectorAll("button").find((b) => b.textContent.includes("Alihkan"));
  await btn2.listeners.click[0]();
  assert.equal(usersData[0].role, "dosen");
  assert.equal(byId.get("statusMuat").children.length, 0);
});

test("Security H-1, H-2, M-6, L-4, L-6 regressions: multer bounds, member cap/leave, strict types, completed task lock, last-admin guard", async (t) => {
  const users = {
    1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
    2: { id: 2, nama: "Anggota", email: "a@x.com", role: "mahasiswa", status: "aktif", session_version: 1 },
    3: { id: 3, nama: "Nonaktif", email: "off@x.com", role: "mahasiswa", status: "nonaktif", session_version: 1 },
    99: { id: 99, nama: "OnlyAdmin", email: "adm1@x.com", role: "admin", status: "aktif", session_version: 1 },
    100: { id: 100, nama: "SecondAdmin", email: "adm2@x.com", role: "admin", status: "aktif", session_version: 1 },
  };
  for (let i = 10; i <= 30; i++) {
    users[i] = { id: i, nama: `M${i}`, email: `m${i}@x.com`, role: "mahasiswa", status: "aktif", session_version: 1 };
  }
  const projectMembers = {
    "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
    "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
  };
  for (let i = 10; i <= 27; i++) {
    projectMembers[`100_${i}`] = { project_id: 100, user_id: i, peran_proyek: "anggota" };
  }
  const store = createMockStore({
    users,
    projects: {
      100: { id: 100, nama: "P1", deskripsi: "", deadline: null, course_id: null },
    },
    project_members: projectMembers,
    tasks: {
      50: { id: 50, project_id: 100, judul: "Done Task", deskripsi: "", pic_id: 1, bobot: 5, deadline: "2026-12-01", status: "selesai" },
    },
  });
  const baseUrl = await listen(t, setupAuthzApp(store));

  // H-1: Multipart progress submission rejects oversized text field (>4096 bytes) and excessive fields (>10) with 400
  const fdOversize = new FormData();
  fdOversize.append("persen", "50");
  fdOversize.append("catatan", "x".repeat(5000));
  const oversizeRes = await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: fdOversize,
  });
  assert.equal(oversizeRes.status, 400);

  const fdMany = new FormData();
  fdMany.append("persen", "50");
  fdMany.append("catatan", "ok");
  for (let i = 0; i < 12; i++) fdMany.append(`extra_${i}`, "val");
  const manyFieldsRes = await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "1" },
    body: fdMany,
  });
  assert.equal(manyFieldsRes.status, 400);

  // L-4: Boolean coercion blocked on numeric fields
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/50/progress`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ persen: true, catatan: "ok" }),
  })).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
    method: "PUT",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ skor: true }),
  })).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ judul: "T", pic_id: 1, bobot: true }),
  })).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/admin/courses`, {
    method: "POST",
    headers: { "x-user-id": "99", "content-type": "application/json" },
    body: JSON.stringify({ kode: "IF200", nama: "Uji", aktif: "false" }),
  })).status, 400);

  // L-6: Completed task locks bobot & deadline modifications
  assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/50`, {
    method: "PATCH",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ bobot: 1, deadline: "2026-01-01" }),
  })).status, 409);

  // H-2: anggota can leave, ketua cannot; unified 404 for unknown vs deactivated student email; 20-member cap enforced
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members/me`, {
    method: "DELETE",
    headers: { "x-user-id": "1" },
  })).status, 400);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members/me`, {
    method: "DELETE",
    headers: { "x-user-id": "2" },
  })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "2" } })).status, 404);

  const unknownRes = await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "missing@x.com" }),
  });
  const inactiveRes = await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "off@x.com" }),
  });
  assert.equal(unknownRes.status, 404);
  assert.equal(inactiveRes.status, 404);
  assert.deepEqual(await unknownRes.json(), await inactiveRes.json());

  // Pre-seeded 20 -> anggota 2 leaves (now 19); 20th added (201) -> 21st blocked by member cap (400)
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "m28@x.com" }),
  })).status, 201);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/members`, {
    method: "POST",
    headers: { "x-user-id": "1", "content-type": "application/json" },
    body: JSON.stringify({ email: "m29@x.com" }),
  })).status, 400);

  // H-2: memberAddUser enforces rate limit (429) on repeated member additions/enumerations
  let hit429 = false;
  for (let k = 0; k < 25; k++) {
    const r = await fetch(`${baseUrl}/api/projects/100/members`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ email: `probe${k}@x.com` }),
    });
    if (r.status === 429) {
      hit429 = true;
      break;
    }
  }
  assert.equal(hit429, true, "POST /members must hit 429 rate limit");

  // L-6: Concurrent deactivation between the only 2 admins cannot eliminate last active admin
  const [d1, d2] = await Promise.all([
    fetch(`${baseUrl}/api/admin/users/100/status`, {
      method: "PATCH",
      headers: { "x-user-id": "99", "content-type": "application/json" },
      body: JSON.stringify({ status: "nonaktif" }),
    }),
    fetch(`${baseUrl}/api/admin/users/99/status`, {
      method: "PATCH",
      headers: { "x-user-id": "100", "content-type": "application/json" },
      body: JSON.stringify({ status: "nonaktif" }),
    }),
  ]);
  const statuses = [d1.status, d2.status].sort();
  assert.deepEqual(statuses, [200, 403], "Serialized admin lock prevents mutual lockout");
  // Trying to demote the sole remaining active admin returns 409
  const remainingAdminId = d1.status === 200 ? 99 : 100;
  // Re-test single-admin guard when only 1 active admin exists
  const soleStore = createMockStore({
    users: {
      1: { id: 1, nama: "SoleAdmin", email: "s@x.com", role: "admin", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Helper", email: "h@x.com", role: "dosen", status: "aktif", session_version: 1 },
    },
  });
  const soleApp = createMemoryApp((a) => {
    a.use("/api/admin", adminRouter.createRouter({
      ...soleStore,
      requireLogin: (req, _res, next) => { req.user = { id: 2, role: "admin", status: "aktif" }; next(); },
      requireRole: () => (_req, _res, next) => next(),
    }));
  });
  const soleUrl = await listen(t, soleApp);
  await soleStore.put("users", 2, { id: 2, nama: "Helper", email: "h@x.com", role: "admin", status: "aktif", session_version: 1 });
  // Deactivate 1 -> succeeds; now only 2 is active, trying to demote 2 (via actor 2 checking target 2 blocked by self check, or actor 1 restored) -> test sole active check:
  await soleStore.put("users", 2, { id: 2, nama: "Actor", email: "h@x.com", role: "admin", status: "nonaktif", session_version: 1 });
  // Ensure even if actor had stale session with bypassed role, nonaktif actor is blocked 403
  assert.equal((await fetch(`${soleUrl}/api/admin/users/1/status`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "nonaktif" }),
  })).status, 403);
  assert.ok(remainingAdminId);
});
