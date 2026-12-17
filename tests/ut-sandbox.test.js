process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const test = require("node:test");
const bcrypt = require("bcryptjs");

const {
  UT_DEFAULT_PASSWORD,
  UT_SCOPES,
  createUtSandbox,
} = require("../lib/ut-sandbox");
const { createRequireLogin } = require("../lib/auth-middleware");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const authRouter = require("../routes/auth");
const projectsRouter = require("../routes/projects");
const tasksRouter = require("../routes/tasks");
const progressRouter = require("../routes/progress");
const ratingsRouter = require("../routes/ratings");
const individualTasksRouter = require("../routes/individual-tasks");
const notificationsRouter = require("../routes/notifications");
const adminRouter = require("../routes/admin-routes");
const searchRouter = require("../routes/search-routes");
const courseReportsRouter = require("../routes/course-reports");
const { createMockStore, createMemoryApp, listen, createAgent } = require("./mock-store.helper");

function setupTestContext({ storage } = {}) {
  const store = createMockStore({});
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const sandbox = createUtSandbox({ store, storage });
  const requireLogin = createRequireLogin({ get: store.get });
  const mailer = { isEmailConfigured: () => false, async sendEmail() { return { sent: false }; } };

  const app = createMemoryApp((a) => {
    a.use(
      "/api",
      authRouter.createRouter({
        ...store,
        mailer,
        requireLogin,
        limiters,
        resetUtSandboxScope: sandbox.resetUtSandboxScope,
      })
    );
    a.use("/api/projects/:projectId/tasks/:taskId/progress", progressRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/ratings", ratingsRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/individual-tasks", individualTasksRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/notifications", notificationsRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/admin", adminRouter.createRouter({ ...store, requireLogin }));
    a.use("/api/search", searchRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/courses", courseReportsRouter.createRouter({ ...store, requireLogin, limiters }));
  });

  return { store, sandbox, app };
}

test("seed 4 scope UT menciptakan baseline sesuai peran masing-masing", async () => {
  const { store, sandbox } = setupTestContext();
  const seeded = await sandbox.resetUtSandbox({ scope: "all" });
  assert.equal(seeded.ok, true);
  assert.deepEqual(Object.keys(seeded.baseline).sort(), [...UT_SCOPES].sort());

  const users = await store.list("users");
  const anggota = users.find((u) => u.email === "ut.anggota@ut.kq.id");
  const ketua = users.find((u) => u.email === "ut.ketua@ut.kq.id");
  const kandidat = users.find((u) => u.email === "ut.kandidat@ut.kq.id");
  const dosen = users.find((u) => u.email === "ut.dosen@ut.kq.id");
  const admin = users.find((u) => u.email === "ut.admin@ut.kq.id");
  const target = users.find((u) => u.email === "ut.target@ut.kq.id");

  assert.ok(anggota && ketua && kandidat && dosen && admin && target);
  assert.equal(anggota.role, "mahasiswa");
  assert.equal(ketua.role, "mahasiswa");
  assert.equal(dosen.role, "dosen");
  assert.equal(admin.role, "admin");

  // ut.anggota wajib murni anggota (bukan ketua di proyek mana pun)
  const anggotaMemberships = await store.list("project_members", [["user_id", "==", anggota.id]]);
  assert.equal(anggotaMemberships.length, 1);
  assert.equal(anggotaMemberships[0].peran_proyek, "anggota");

  // ut.kandidat belum bergabung ke proyek mana pun
  const kandidatMemberships = await store.list("project_members", [["user_id", "==", kandidat.id]]);
  assert.equal(kandidatMemberships.length, 0);

  // ut.ketua punya 1 tugas 0% tanpa progres
  const ketuaProjects = await store.list("projects", [["ut_sandbox_scope", "==", "ketua"]]);
  assert.equal(ketuaProjects.length, 1);
  const ketuaTasks = await store.list("tasks", [["project_id", "==", ketuaProjects[0].id]]);
  assert.equal(ketuaTasks.some((t) => t.persen === 0), true);

  // ut.dosen punya 2 proyek (1 telat, 1 sehat)
  const dosenProjects = await store.list("projects", [["ut_sandbox_scope", "==", "dosen"]]);
  assert.equal(dosenProjects.length, 2);

  // ut.admin punya 1 proyek belum dipetakan (course_id: null)
  const adminProjects = await store.list("projects", [["ut_sandbox_scope", "==", "admin"]]);
  assert.equal(adminProjects.some((p) => p.course_id === null), true);
});

test("auto-reset saat logout hanya mereset scope akun yang logout tanpa mengganggu scope lain", async (t) => {
  const destroyedAssets = [];
  const storage = {
    async destroy(publicId, opts) {
      destroyedAssets.push({ publicId, opts });
    },
  };
  const { store, sandbox, app } = setupTestContext({ storage });
  await sandbox.resetUtSandbox({ scope: "all" });
  const baseUrl = await listen(t, app);

  const anggotaAgent = createAgent(baseUrl);
  const ketuaAgent = createAgent(baseUrl);

  // Login bersamaan: ut.anggota dan ut.ketua
  const loginAnggota = await anggotaAgent("/api/login", {
    method: "POST",
    body: { email: "ut.anggota@ut.kq.id", password: UT_DEFAULT_PASSWORD },
  });
  assert.equal(loginAnggota.status, 200);
  const anggotaUser = (await loginAnggota.json()).user;

  const loginKetua = await ketuaAgent("/api/login", {
    method: "POST",
    body: { email: "ut.ketua@ut.kq.id", password: UT_DEFAULT_PASSWORD },
  });
  assert.equal(loginKetua.status, 200);
  const ketuaUser = (await loginKetua.json()).user;

  // Pastikan peran_navigasi anggota adalah "mahasiswa", bukan "ketua"
  const meAnggota = await (await anggotaAgent("/api/me")).json();
  assert.equal(meAnggota.user.peran_navigasi, "mahasiswa");
  const meKetua = await (await ketuaAgent("/api/me")).json();
  assert.equal(meKetua.user.peran_navigasi, "ketua");

  // Simpan jejak _sessions untuk kedua user guna memverifikasi cleanup _sessions
  await store.put("_sessions", "sid-anggota-extra", { id: "sid-anggota-extra", userId: anggotaUser.id });
  await store.put("_sessions", "sid-ketua-active", { id: "sid-ketua-active", userId: ketuaUser.id });

  // Mutasi di scope anggota: gabung UTJOIN, update progres, kirim komentar, beri rating, tambah tugas individu, ubah profil
  const joinRes = await anggotaAgent("/api/projects/join", {
    method: "POST",
    body: { kode: "UTJOIN" },
  });
  assert.equal(joinRes.status, 201);

  const anggotaProjects = (await (await anggotaAgent("/api/projects")).json()).projects;
  assert.equal(anggotaProjects.length, 2);
  const mainProject = anggotaProjects.find((p) => p.nama.includes("Sistem Peminjaman Lab"));
  assert.ok(mainProject);

  const tasksBody = await (await anggotaAgent(`/api/projects/${mainProject.id}/tasks`)).json();
  const targetTask = tasksBody.tugas.find((item) => item.pic_id === anggotaUser.id && item.persen === 60);
  assert.ok(targetTask);

  const progRes = await anggotaAgent(`/api/projects/${mainProject.id}/tasks/${targetTask.id}/progress`, {
    method: "POST",
    body: { persen: 100, catatan: "Sudah selesai semua", bukti_url: "https://github.com/contoh/bukti" },
  });
  assert.equal(progRes.status, 201);

  // Simulasikan lampiran bukti Cloudinary pada salah satu log di scope anggota
  await store.create("progress_logs", {
    task_id: targetTask.id,
    user_id: anggotaUser.id,
    persen: 100,
    status: "selesai",
    catatan: "Bukti gambar",
    bukti_file: "kontribusiq/ut-proof-sample",
    bukti_format: "png",
    bukti_resource_type: "image",
    created_at: store.now(),
  });

  const commentRes = await anggotaAgent(`/api/projects/${mainProject.id}/tasks/${targetTask.id}/comments`, {
    method: "POST",
    body: { isi: "Mohon dicek ya" },
  });
  assert.equal(commentRes.status, 201);

  const detailBody = await (await anggotaAgent(`/api/projects/${mainProject.id}`)).json();
  const rekan = detailBody.anggota.find((m) => m.id !== anggotaUser.id);
  const rateRes = await anggotaAgent(`/api/projects/${mainProject.id}/ratings/${rekan.id}`, {
    method: "PUT",
    body: { rubrik: { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 }, catatan: "Mantap" },
  });
  assert.equal(rateRes.status, 200);

  const indRes = await anggotaAgent("/api/individual-tasks", {
    method: "POST",
    body: {
      judul: "Tugas Individu Baru UTest",
      mata_kuliah: "RPL",
      deadline_tanggal: store.todayDate(),
      prioritas: "tinggi",
    },
  });
  assert.equal(indRes.status, 201);

  const notifPut = await anggotaAgent("/api/notifications/read", {
    method: "PUT",
    body: { keys: ["proj:1:task:1:terlambat"] },
  });
  assert.equal(notifPut.status, 200);

  await anggotaAgent("/api/profile", {
    method: "PATCH",
    body: { nama: "Nama Diubah Responden", bio: "Bio baru" },
  });

  // Mutasi di scope ketua secara bersamaan (buat proyek baru)
  const ketuaCreateProj = await ketuaAgent("/api/projects", {
    method: "POST",
    body: { nama: "Proyek Baru Ketua Saat UTest", deskripsi: "Harus tetap aman saat anggota logout" },
  });
  assert.equal(ketuaCreateProj.status, 201);

  // Logout akun anggota -> auto-reset scope anggota saja!
  const logoutRes = await anggotaAgent("/api/logout", { method: "POST" });
  assert.equal(logoutRes.status, 200);
  const logoutData = await logoutRes.json();
  assert.equal(logoutData.ok, true);
  assert.equal(logoutData.ut_reset, true);
  assert.equal(logoutData.ut_scope, "anggota");

  // Verifikasi aset Cloudinary scope anggota ikut dibersihkan
  assert.equal(destroyedAssets.some((a) => a.publicId === "kontribusiq/ut-proof-sample"), true);

  // Verifikasi _sessions anggota terhapus, tapi _sessions ketua tetap utuh
  assert.equal(await store.get("_sessions", "sid-anggota-extra"), null);
  assert.ok(await store.get("_sessions", "sid-ketua-active"));

  // Verifikasi sesi & data ketua tetap utuh dan tidak terpengaruh
  const meKetuaAfter = await ketuaAgent("/api/me");
  assert.equal(meKetuaAfter.status, 200);
  const ketuaProjsAfter = await (await ketuaAgent("/api/projects")).json();
  assert.equal(ketuaProjsAfter.projects.some((p) => p.nama === "Proyek Baru Ketua Saat UTest"), true);

  // Login ulang sebagai responden anggota berikutnya dan cek semuanya bersih ke baseline
  const nextAnggota = createAgent(baseUrl);
  const relogin = await nextAnggota("/api/login", {
    method: "POST",
    body: { email: "ut.anggota@ut.kq.id", password: UT_DEFAULT_PASSWORD },
  });
  assert.equal(relogin.status, 200);
  const reloginUser = (await relogin.json()).user;
  assert.equal(reloginUser.nama, "Siti Rahma (Anggota UT)");

  const projsAfter = (await (await nextAnggota("/api/projects")).json()).projects;
  assert.equal(projsAfter.length, 1);
  assert.equal(projsAfter[0].nama, "Sistem Peminjaman Lab Kampus (UT)");

  const tasksAfter = (await (await nextAnggota(`/api/projects/${projsAfter[0].id}/tasks`)).json()).tugas;
  const resetTask = tasksAfter.find((item) => item.judul === "Implementasi form pengajuan & validasi jadwal lab");
  assert.equal(resetTask.persen, 60);
  assert.equal(resetTask.status, "sedang_dikerjakan");

  const commentsAfter = (await (await nextAnggota(`/api/projects/${projsAfter[0].id}/tasks/${resetTask.id}/comments`)).json()).komentar;
  assert.equal(commentsAfter.length, 0);

  const ratingsAfter = (await (await nextAnggota(`/api/projects/${projsAfter[0].id}/ratings/mine`)).json()).rekan;
  assert.equal(ratingsAfter.every((r) => r.skor === null), true);

  const indAfter = (await (await nextAnggota("/api/individual-tasks")).json()).tugas;
  assert.equal(indAfter.length, 2);
  assert.equal(indAfter.some((x) => x.judul === "Tugas Individu Baru UTest"), false);

  const notifStateAfter = await (await nextAnggota("/api/notifications/state")).json();
  assert.deepEqual(notifStateAfter.read_keys, []);
});

test("isolasi sandbox admin & pembersihan user/MK baru + audit log saat logout", async (t) => {
  const { store, sandbox, app } = setupTestContext();

  // Tanam data produksi sebelum seed UT
  const prodPassHash = await bcrypt.hash("ProdPass123!", 10);
  const prodStudent = await store.createUnique(
    "users",
    { nama: "Mahasiswa Produksi", email: "mhs.prod@kampus.ac.id", password_hash: prodPassHash, role: "mahasiswa", status: "aktif", session_version: 1, created_at: store.now() },
    "email"
  );
  const prodDosen = await store.createUnique(
    "users",
    { nama: "Dosen Produksi", email: "dosen.prod@kampus.ac.id", password_hash: prodPassHash, role: "dosen", status: "aktif", session_version: 1, created_at: store.now() },
    "email"
  );
  const prodCourseId = await store.nextId("courses");
  await store.put("courses", prodCourseId, {
    id: prodCourseId,
    kode: "PROD101",
    nama: "Mata Kuliah Produksi",
    dosen_id: prodDosen.id,
    aktif: true,
    created_at: store.now(),
  });
  await store.put("_unique_courses", Buffer.from("PROD101").toString("base64url"), { id: prodCourseId });
  const prodProject = await store.create("projects", {
    nama: "Proyek Produksi Asli",
    deskripsi: "Tidak boleh terlihat atau diubah oleh ut.admin",
    course_id: prodCourseId,
    created_by: prodStudent.id,
    created_at: store.now(),
  });
  await store.put("project_members", store.memberKey(prodProject.id, prodStudent.id), {
    project_id: prodProject.id,
    user_id: prodStudent.id,
    peran_proyek: "ketua",
    joined_at: store.now(),
  });

  await sandbox.resetUtSandbox({ scope: "all" });
  const baseUrl = await listen(t, app);

  // Mahasiswa produksi tidak boleh melihat mata kuliah sandbox di dropdown /api/projects/courses
  const prodAgent = createAgent(baseUrl);
  assert.equal(
    (await prodAgent("/api/login", { method: "POST", body: { email: "mhs.prod@kampus.ac.id", password: "ProdPass123!" } })).status,
    200
  );
  const prodVisibleCourses = (await (await prodAgent("/api/projects/courses")).json()).courses;
  assert.equal(prodVisibleCourses.some((c) => c.kode === "PROD101"), true);
  assert.equal(prodVisibleCourses.some((c) => String(c.kode).startsWith("UT-S-")), false);

  // Sedangkan ut.ketua melihat mata kuliah scope ketua saja
  const ketuaAgent = createAgent(baseUrl);
  assert.equal(
    (await ketuaAgent("/api/login", { method: "POST", body: { email: "ut.ketua@ut.kq.id", password: UT_DEFAULT_PASSWORD } })).status,
    200
  );
  const ketuaVisibleCourses = (await (await ketuaAgent("/api/projects/courses")).json()).courses;
  assert.deepEqual(ketuaVisibleCourses.map((c) => c.kode).sort(), ["UT-S-K-IMK", "UT-S-K-RPL"]);

  // Login ut.admin
  const adminAgent = createAgent(baseUrl);
  assert.equal(
    (await adminAgent("/api/login", { method: "POST", body: { email: "ut.admin@ut.kq.id", password: UT_DEFAULT_PASSWORD } })).status,
    200
  );

  // ut.admin tidak melihat data produksi di semua listing & search
  const adminUsers = (await (await adminAgent("/api/admin/users")).json()).users;
  assert.equal(adminUsers.some((u) => u.email === "mhs.prod@kampus.ac.id"), false);
  assert.equal(adminUsers.some((u) => u.email === "ut.target@ut.kq.id"), true);

  const adminCourses = (await (await adminAgent("/api/admin/courses")).json()).courses;
  assert.equal(adminCourses.some((c) => c.kode === "PROD101"), false);
  assert.equal(adminCourses.some((c) => c.kode === "UT-S-ADM-RPL"), true);

  const adminProjects = (await (await adminAgent("/api/projects")).json()).projects;
  assert.equal(adminProjects.some((p) => p.id === prodProject.id), false);

  const searchRes = (await (await adminAgent("/api/search?q=produksi")).json()).results;
  assert.equal(searchRes.length, 0);

  // ut.admin ditolak 403/404 jika mencoba memodifikasi entitas produksi secara langsung
  assert.equal((await adminAgent(`/api/admin/users/${prodStudent.id}/status`, { method: "PATCH", body: { status: "nonaktif" } })).status, 403);
  assert.equal((await adminAgent(`/api/admin/courses/${prodCourseId}`, { method: "DELETE" })).status, 403);
  assert.equal((await adminAgent(`/api/admin/projects/${prodProject.id}/course`, { method: "PATCH", body: { course_id: null } })).status, 403);
  assert.equal((await adminAgent(`/api/courses/${prodCourseId}/report`)).status, 404);

  // Mutasi sandbox oleh ut.admin (membuat dosen email bebas, menonaktifkan ut.target, membuat MK baru, memetakan proyek)
  const createDosenRes = await adminAgent("/api/admin/users", {
    method: "POST",
    body: { nama: "Dosen Bebas", email: "dosen.bebas@example.com", password: "Password123!" },
  });
  assert.equal(createDosenRes.status, 201);
  const newDosen = (await createDosenRes.json()).user;

  const targetUser = adminUsers.find((u) => u.email === "ut.target@ut.kq.id");
  assert.equal((await adminAgent(`/api/admin/users/${targetUser.id}/status`, { method: "PATCH", body: { status: "nonaktif" } })).status, 200);

  const createCourseRes = await adminAgent("/api/admin/courses", {
    method: "POST",
    body: { kode: "FREE99", nama: "MK Baru Bebas", dosen_id: newDosen.id },
  });
  assert.equal(createCourseRes.status, 201);
  const newCourse = (await createCourseRes.json()).course;

  const unmappedProj = adminProjects.find((p) => p.course_id === null);
  assert.equal((await adminAgent(`/api/admin/projects/${unmappedProj.id}/course`, { method: "PATCH", body: { course_id: newCourse.id } })).status, 200);

  const auditBeforeLogout = (await (await adminAgent("/api/admin/audit-logs")).json()).logs;
  assert.ok(auditBeforeLogout.length >= 4);

  // Logout ut.admin -> seluruh perubahan sandbox ter-reset, data produksi tetap utuh
  const adminLogout = await adminAgent("/api/logout", { method: "POST" });
  assert.equal(adminLogout.status, 200);
  const adminLogoutBody = await adminLogout.json();
  assert.equal(adminLogoutBody.ut_reset, true);
  assert.equal(adminLogoutBody.ut_scope, "admin");

  assert.equal(await store.find("users", [["email", "==", "dosen.bebas@example.com"]]), null);
  assert.equal(await store.get("_unique_users", Buffer.from("dosen.bebas@example.com").toString("base64url")), null);
  assert.equal(await store.find("courses", [["kode", "==", "FREE99"]]), null);
  assert.equal(await store.get("_unique_courses", Buffer.from("FREE99").toString("base64url")), null);

  const targetAfter = await store.find("users", [["email", "==", "ut.target@ut.kq.id"]]);
  assert.equal(targetAfter.status, "aktif");

  const adminProjectsAfter = await store.list("projects", [["ut_sandbox_scope", "==", "admin"]]);
  assert.equal(adminProjectsAfter.some((p) => p.nama === "Proyek Belum Dipetakan (UT Admin)" && p.course_id === null), true);

  const auditLogsAfter = (await store.list("admin_audit_logs")).filter((l) => l.ut_sandbox_scope === "admin");
  assert.equal(auditLogsAfter.length, 0);

  // Data produksi masih 100% utuh
  assert.ok(await store.get("users", prodStudent.id));
  assert.ok(await store.get("courses", prodCourseId));
  assert.ok(await store.get("projects", prodProject.id));
});
