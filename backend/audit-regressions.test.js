process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const test = require("node:test");
const authRouter = require("./auth");
const projectsRouter = require("./projects");
const tasksRouter = require("./tasks");
const ratingsRouter = require("./ratings");
const dashboardRouter = require("./dashboard");
const cronRouter = require("./cron-routes");
const FirestoreSessionStore = require("./session-store");
const { hitungKontribusi } = require("./skor");
const { resolveAppOrigin, isValidCalendarDate, detectImageFormat, escapeHtml } = require("./security");
const { dateInTimezone } = require("./store");
const { createAppLimiters, createMemoryRateLimitStore } = require("./rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

function makeRequireLogin(store) {
  return async (req, res, next) => {
    const uid = Number(req.header("x-user-id"));
    if (!uid) return res.status(401).json({ error: "Belum login." });
    const u = await store.get("users", uid);
    if (!u || u.status === "nonaktif") return res.status(403).json({ error: "Akun ini tidak aktif." });
    req.user = {
      id: u.id,
      nama: u.nama,
      email: u.email,
      role: u.role,
      email_verified: Boolean(u.email_verified),
    };
    next();
  };
}

test("Audit #1 & #10: cron works with default nowParts and paginates beyond batch limit without starving users", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "U1", email: "u1@kampus.ac.id", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: true },
      2: { id: 2, nama: "U2", email: "u2@kampus.ac.id", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: true },
      3: { id: 3, nama: "U3", email: "u3@kampus.ac.id", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: true },
    },
    projects: {},
    project_members: {},
    tasks: {},
    progress_logs: {},
    individual_tasks: {
      1: { id: 1, user_id: 1, judul: "T1", deadline_tanggal: "2020-01-01", status: "belum_dikerjakan" },
      2: { id: 2, user_id: 2, judul: "T2", deadline_tanggal: "2020-01-01", status: "belum_dikerjakan" },
      3: { id: 3, user_id: 3, judul: "T3", deadline_tanggal: "2020-01-01", status: "belum_dikerjakan" },
    },
    _daily_reminders: {},
  });

  const sentTo = [];
  const mailer = {
    isEmailConfigured: () => true,
    async sendEmail(payload) {
      sentTo.push(payload.to);
      return { sent: true, provider: "smtp" };
    },
  };
  const env = { CRON_SECRET: "cron-secret-123", APP_BASE_URL: "https://kontribusiq.example" };

  // Notice: no nowParts override — exercises real default getNowParts wiring!
  const app = createMemoryApp((a) => {
    a.use("/api/cron", cronRouter.createRouter({ ...store, mailer, env, maxUsers: 2 }));
  });
  const baseUrl = await listen(t, app);

  const run1 = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer cron-secret-123" },
  });
  assert.equal(run1.status, 200);
  const body1 = await run1.json();
  assert.equal(body1.sent, 2);
  assert.equal(body1.has_more, true);

  const run2 = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer cron-secret-123" },
  });
  assert.equal(run2.status, 200);
  const body2 = await run2.json();
  assert.equal(body2.skipped_already_sent, 2);
  assert.equal(body2.sent, 1);
  assert.equal(body2.has_more, false);
  assert.deepEqual(sentTo, ["u1@kampus.ac.id", "u2@kampus.ac.id", "u3@kampus.ac.id"]);
});

test("Audit #2: resolveAppOrigin enforces APP_BASE_URL in production and rejects spoofed Host", () => {
  const fakeReq = { get: (h) => (h === "host" ? 'evil.com"><script>' : ""), protocol: "https" };
  assert.throws(() => resolveAppOrigin(fakeReq, { NODE_ENV: "production" }), /APP_BASE_URL wajib diatur/);
  assert.throws(() => resolveAppOrigin(fakeReq, { NODE_ENV: "production", APP_BASE_URL: "javascript:alert(1)" }), /APP_BASE_URL/);
  assert.equal(
    resolveAppOrigin(fakeReq, { NODE_ENV: "production", APP_BASE_URL: "https://app.kampus.ac.id/" }),
    "https://app.kampus.ac.id"
  );
  // Dev fallback sanitizes malformed Host to localhost:3000
  assert.equal(resolveAppOrigin(fakeReq, { NODE_ENV: "development" }), "https://localhost:3000");
  assert.equal(escapeHtml('<a href="x">&'), "&lt;a href=&quot;x&quot;&gt;&amp;");
});

test("Audit #3 & #9: /api/me sets peran_navigasi=ketua from peran_proyek and student can load course dosen avatar", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
      2: {
        id: 2,
        nama: "Dosen Pengampu",
        email: "d1@kampus.ac.id",
        role: "dosen",
        status: "aktif",
        avatar_cloudinary_id: "kontribusiq/avatars/u_2_abc",
        avatar_format: "png",
        avatar_version: 1,
      },
      3: {
        id: 3,
        nama: "Dosen Lain",
        email: "d2@kampus.ac.id",
        role: "dosen",
        status: "aktif",
        avatar_cloudinary_id: "kontribusiq/avatars/u_3_xyz",
        avatar_format: "png",
        avatar_version: 1,
      },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "Algo", dosen_id: 2, aktif: true },
      20: { id: 20, kode: "IF202", nama: "Lain", dosen_id: 3, aktif: true },
    },
    projects: {
      100: { id: 100, nama: "Proyek 1", course_id: 10, created_by: 1 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
    },
  });

  const storage = {
    async download() {
      return { stream: Readable.from([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])]) };
    },
  };
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use((req, _res, next) => {
      const uid = Number(req.header("x-user-id"));
      if (uid) {
        req.session.userId = uid;
        req.session.sessionVersion = 1;
      }
      next();
    });
    a.use("/api", authRouter.createRouter({ ...store, storage, requireLogin: makeRequireLogin(store), limiters }));
  });
  const baseUrl = await listen(t, app);

  // /api/me must detect peran_proyek === "ketua"
  const meRes = await fetch(`${baseUrl}/api/me`, { headers: { "x-user-id": "1" } });
  assert.equal(meRes.status, 200);
  const meBody = await meRes.json();
  assert.equal(meBody.user.peran_navigasi, "ketua");

  // Student can view their course dosen's avatar (200), but NOT another unrelated dosen's avatar (404)
  const okAvatar = await fetch(`${baseUrl}/api/users/2/avatar`, { headers: { "x-user-id": "1" } });
  assert.equal(okAvatar.status, 200);
  const blockedAvatar = await fetch(`${baseUrl}/api/users/3/avatar`, { headers: { "x-user-id": "1" } });
  assert.equal(blockedAvatar.status, 404);
});

test("Audit #5: POST /api/dashboard/email-reminder rejects unverified email with 403", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Belum Verif", email: "unverif@kampus.ac.id", role: "mahasiswa", status: "aktif", email_verified: false },
      2: { id: 2, nama: "Sudah Verif", email: "verif@kampus.ac.id", role: "mahasiswa", status: "aktif", email_verified: true },
    },
    projects: {},
    project_members: {},
    tasks: {},
    progress_logs: {},
    individual_tasks: {
      1: { id: 1, user_id: 1, judul: "T1", deadline_tanggal: "2020-01-01", status: "belum_dikerjakan" },
      2: { id: 2, user_id: 2, judul: "T2", deadline_tanggal: "2020-01-01", status: "belum_dikerjakan" },
    },
  });

  const sent = [];
  const mailer = {
    isEmailConfigured: () => true,
    async sendEmail(p) {
      sent.push(p);
      return { sent: true };
    },
  };
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use("/api/dashboard", dashboardRouter.createRouter({ ...store, mailer, requireLogin: makeRequireLogin(store), limiters }));
  });
  const baseUrl = await listen(t, app);

  const resBlocked = await fetch(`${baseUrl}/api/dashboard/email-reminder`, {
    method: "POST",
    headers: { "x-user-id": "1" },
  });
  assert.equal(resBlocked.status, 403);
  assert.equal(sent.length, 0);

  const resOk = await fetch(`${baseUrl}/api/dashboard/email-reminder`, {
    method: "POST",
    headers: { "x-user-id": "2" },
  });
  assert.equal(resOk.status, 200);
  assert.equal(sent.length, 1);
});

test("Audit #6: FirestoreSessionStore defaults to cacheTtlMs=0 for multi-instance logout safety", () => {
  const fakeDb = { collection: () => ({ doc: () => ({}) }) };
  const store = new FirestoreSessionStore(fakeDb);
  assert.equal(store.cacheTtlMs, 0);
});

test("Audit #7, #11, #13, #18: calendar validation rejects 2026-02-31, task creation checks project existence in tx, ratings/mine avoids N+1", async (t) => {
  assert.equal(isValidCalendarDate("2026-02-31"), false);
  assert.equal(isValidCalendarDate("2026-02-28"), true);
  assert.equal(detectImageFormat(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])), "png");
  assert.equal(detectImageFormat(Buffer.from("not an image")), null);

  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota", email: "a@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    projects: {
      100: { id: 100, nama: "Proyek", created_by: 1 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
    },
    tasks: {},
    peer_ratings: {
      "100_1_2": { id: 1, project_id: 100, rater_id: 1, ratee_id: 2, skor: 4 },
    },
  });

  let peerRatingGetCalls = 0;
  const wrappedGet = async (col, id) => {
    if (col === "peer_ratings") peerRatingGetCalls++;
    return store.get(col, id);
  };

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, requireLogin: makeRequireLogin(store), limiters }));
    a.use(
      "/api/projects/:projectId/ratings",
      ratingsRouter.createRouter({ ...store, get: wrappedGet, requireLogin: makeRequireLogin(store), limiters })
    );
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin: makeRequireLogin(store), limiters }));
  });
  const baseUrl = await listen(t, app);

  // Impossible calendar dates rejected on POST /projects and POST /tasks
  const badProj = await fetch(`${baseUrl}/api/projects`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ nama: "Proyek Invalid", deadline: "2026-02-31" }),
  });
  assert.equal(badProj.status, 400);

  const badTask = await fetch(`${baseUrl}/api/projects/100/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ judul: "Tugas Invalid", pic_id: 2, bobot: 5, deadline: "2026-02-31" }),
  });
  assert.equal(badTask.status, 400);

  // GET /ratings/mine uses single list query instead of per-member get
  const mineRes = await fetch(`${baseUrl}/api/projects/100/ratings/mine`, { headers: { "x-user-id": "1" } });
  assert.equal(mineRes.status, 200);
  const mineBody = await mineRes.json();
  assert.equal(mineBody.rekan.length, 1);
  assert.equal(mineBody.rekan[0].skor, 4);
  assert.equal(peerRatingGetCalls, 0);
});

test("Audit #8: skor.js evaluates completion date in APP_TIMEZONE instead of raw UTC slice", async () => {
  assert.equal(dateInTimezone("2026-12-02 19:00:00", "Asia/Jakarta"), "2026-12-03");
  assert.equal(dateInTimezone("2026-12-02 16:30:00", "Asia/Jakarta"), "2026-12-02");

  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mahasiswa WIB", email: "wib@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    project_members: {
      "10_1": { project_id: 10, user_id: 1, peran_proyek: "ketua" },
    },
    tasks: {
      1: { id: 1, project_id: 10, judul: "T1", pic_id: 1, bobot: 5, deadline: "2026-12-02", status: "selesai" },
    },
    progress_logs: {
      // 19:00 UTC on Dec 2 = 02:00 WIB on Dec 3 (late in Asia/Jakarta!)
      1: { id: 1, task_id: 1, user_id: 1, persen: 100, catatan: "Done", created_at: "2026-12-02 19:00:00" },
    },
    peer_ratings: {},
  });

  const wibReport = await hitungKontribusi(10, {
    deps: {
      ...store,
      todayDate: () => "2026-12-03",
      dateInTimezone: (ts) => dateInTimezone(ts, "Asia/Jakarta"),
    },
  });
  assert.equal(wibReport.anggota[0].waktu.tepat, 0);
  assert.equal(wibReport.anggota[0].waktu.terlambat, 1);
  assert.equal(wibReport.anggota[0].waktu.skor, 0);
});
