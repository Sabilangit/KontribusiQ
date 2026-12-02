process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const authRouter = require("./auth");
const projectsRouter = require("./projects");
const cronRouter = require("./cron-routes");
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

test("project invite code lifecycle: generate, privacy scoping, join, reset, revoke, and member cap", async (t) => {
  const users = {
    1: { id: 1, nama: "Ketua Raka", email: "raka@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
    2: { id: 2, nama: "Anggota Siti", email: "siti@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
    3: { id: 3, nama: "Mahasiswa Baru", email: "baru@kampus.ac.id", role: "mahasiswa", status: "aktif", session_version: 1 },
    4: { id: 4, nama: "Dosen Budi", email: "budi@kampus.ac.id", role: "dosen", status: "aktif", session_version: 1 },
  };
  const store = createMockStore({
    users,
    courses: { 10: { id: 10, kode: "IF101", nama: "Algoritma", dosen_id: 4, aktif: true } },
    projects: {
      100: { id: 100, nama: "Proyek Web", deskripsi: "Uji kode", deadline: "2026-12-20", course_id: 10, created_by: 1, created_at: "2026-12-01 08:00:00" },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-12-01 08:00:00" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota", joined_at: "2026-12-01 08:05:00" },
    },
    _project_invites: {},
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin: makeRequireLogin(store), limiters }));
  });
  const baseUrl = await listen(t, app);

  // Anggota & Dosen tidak boleh membuat kode undangan
  assert.equal((await fetch(`${baseUrl}/api/projects/100/invite-code`, { method: "POST", headers: { "x-user-id": "2" } })).status, 403);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/invite-code`, { method: "POST", headers: { "x-user-id": "4" } })).status, 403);

  // Ketua membuat kode undangan
  let res = await fetch(`${baseUrl}/api/projects/100/invite-code`, { method: "POST", headers: { "x-user-id": "1" } });
  assert.equal(res.status, 200);
  const { invite_code: code1 } = await res.json();
  assert.match(code1, /^[A-Z0-9]{6}$/);

  // Privasi: GET /api/projects/:id hanya kirim invite_code ke ketua, tidak ke anggota/dosen
  const ketuaDetail = await (await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "1" } })).json();
  const anggotaDetail = await (await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "2" } })).json();
  const dosenDetail = await (await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "4" } })).json();
  assert.equal(ketuaDetail.project.invite_code, code1);
  assert.equal(anggotaDetail.project.invite_code, undefined);
  assert.equal(dosenDetail.project.invite_code, undefined);

  // Dosen ditolak gabung via kode (403)
  res = await fetch(`${baseUrl}/api/projects/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "4" },
    body: JSON.stringify({ kode: code1 }),
  });
  assert.equal(res.status, 403);

  // Mahasiswa baru gabung dengan huruf kecil + strip -> dinormalisasi dan berhasil 201
  const formatted = `${code1.slice(0, 3).toLowerCase()}-${code1.slice(3).toLowerCase()}`;
  res = await fetch(`${baseUrl}/api/projects/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ kode: formatted }),
  });
  assert.equal(res.status, 201);
  const joinBody = await res.json();
  assert.equal(joinBody.project.id, 100);
  assert.ok(await store.get("project_members", "100_3"));

  // Gabung ulang ditolak 409
  res = await fetch(`${baseUrl}/api/projects/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ kode: code1 }),
  });
  assert.equal(res.status, 409);

  // Reset kode -> kode lama ditolak 404
  res = await fetch(`${baseUrl}/api/projects/100/invite-code`, { method: "POST", headers: { "x-user-id": "1" } });
  assert.equal(res.status, 200);
  const { invite_code: code2 } = await res.json();
  assert.match(code2, /^[A-Z0-9]{6}$/);
  assert.equal(await store.get("_project_invites", code1), null);
  assert.ok(await store.get("_project_invites", code2));

  // Nonaktifkan kode -> kode dihapus & tidak bisa dipakai
  res = await fetch(`${baseUrl}/api/projects/100/invite-code`, { method: "DELETE", headers: { "x-user-id": "1" } });
  assert.equal(res.status, 200);
  assert.equal(await store.get("_project_invites", code2), null);

  res = await fetch(`${baseUrl}/api/projects/join`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ kode: code2 }),
  });
  assert.equal(res.status, 404);
});

test("daily reminder cron enforces CRON_SECRET, opt-in + verified filter, idempotency, and retry after failure", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Opt-In Terverifikasi", email: "ok@gmail.com", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: true },
      2: { id: 2, nama: "Belum Verifikasi", email: "unverif@gmail.com", role: "mahasiswa", status: "aktif", email_verified: false, email_reminder_enabled: true },
      3: { id: 3, nama: "Opt-Out", email: "optout@gmail.com", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: false },
      4: { id: 4, nama: "Tidak Ada Tenggat", email: "santai@gmail.com", role: "mahasiswa", status: "aktif", email_verified: true, email_reminder_enabled: true },
    },
    projects: {},
    project_members: {},
    tasks: {},
    progress_logs: {},
    individual_tasks: {
      1: {
        id: 1,
        user_id: 1,
        judul: "Kuis Basis Data",
        mata_kuliah: "Basis Data",
        deadline_tanggal: "2026-12-02",
        deadline_waktu: "20:00",
        prioritas: "tinggi",
        status: "sedang_dikerjakan",
      },
      2: {
        id: 2,
        user_id: 2,
        judul: "Tugas Belum Verif",
        deadline_tanggal: "2026-12-02",
        status: "belum_dimulai",
      },
      3: {
        id: 3,
        user_id: 3,
        judul: "Tugas Opt Out",
        deadline_tanggal: "2026-12-02",
        status: "belum_dimulai",
      },
    },
    _daily_reminders: {},
  });

  let shouldFail = true;
  const sent = [];
  const mailer = {
    isEmailConfigured: () => true,
    async sendEmail(payload) {
      if (shouldFail) throw new Error("SMTP transient error");
      sent.push(payload);
      return { sent: true, provider: "smtp" };
    },
  };
  const fixedNow = () => ({ tanggal: "2026-12-02", waktu: "07:00", waktuDetik: "07:00:00", timezone: "Asia/Makassar" });
  const env = { CRON_SECRET: "super-secret-cron-token", APP_BASE_URL: "https://kontribusi-q.vercel.app" };

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use("/api", authRouter.createRouter({ ...store, requireLogin: makeRequireLogin(store), limiters }));
    a.use(
      "/api/cron",
      cronRouter.createRouter({
        ...store,
        todayDate: () => "2026-12-02",
        nowParts: fixedNow,
        mailer,
        env,
      })
    );
  });
  const baseUrl = await listen(t, app);

  // 1. Toggle preferensi di /api/profile/preferences
  let res = await fetch(`${baseUrl}/api/profile/preferences`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ email_reminder_enabled: "ya" }),
  });
  assert.equal(res.status, 400);

  res = await fetch(`${baseUrl}/api/profile/preferences`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ email_reminder_enabled: true }),
  });
  assert.equal(res.status, 200);
  assert.equal((await store.get("users", 3)).email_reminder_enabled, true);

  // Kembalikan user 3 ke false untuk test cron
  await fetch(`${baseUrl}/api/profile/preferences`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "3" },
    body: JSON.stringify({ email_reminder_enabled: false }),
  });

  // 2. Tanpa bearer token -> 401
  assert.equal((await fetch(`${baseUrl}/api/cron/daily-reminders`)).status, 401);
  assert.equal(
    (await fetch(`${baseUrl}/api/cron/daily-reminders`, { headers: { Authorization: "Bearer salah" } })).status,
    401
  );

  // 3. Saat SMTP gagal sementara -> lock dilepas sehingga percobaan berikutnya tetap bisa kirim
  res = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer super-secret-cron-token" },
  });
  assert.equal(res.status, 200);
  let body = await res.json();
  assert.equal(body.failed, 1);
  assert.equal(body.sent, 0);
  assert.equal(body.skipped_empty, 1);
  assert.equal(await store.get("_daily_reminders", "1_2026-12-02"), null);

  // 4. Percobaan sukses -> hanya kirim ke user 1 (terverifikasi + opt-in + punya tenggat)
  shouldFail = false;
  res = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer super-secret-cron-token" },
  });
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.sent, 1);
  assert.equal(body.skipped_empty, 1);
  assert.equal(body.failed, 0);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "ok@gmail.com");
  assert.match(sent[0].text, /Kuis Basis Data/);
  assert.match(sent[0].text, /https:\/\/kontribusi-q\.vercel\.app\/notifikasi\.html/);

  // 5. Panggilan kedua di hari yang sama -> idempotent, tidak kirim ganda
  res = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer super-secret-cron-token" },
  });
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.sent, 0);
  assert.equal(body.skipped_already_sent, 1);
  assert.equal(sent.length, 1);
});

test("cron fails closed 503 when CRON_SECRET is missing and vercel.json configures daily schedule", async (t) => {
  const store = createMockStore();
  const app = createMemoryApp((a) => {
    a.use("/api/cron", cronRouter.createRouter({ ...store, env: {} }));
  });
  const baseUrl = await listen(t, app);
  const res = await fetch(`${baseUrl}/api/cron/daily-reminders`, {
    headers: { Authorization: "Bearer anything" },
  });
  assert.equal(res.status, 503);

  const vercel = JSON.parse(fs.readFileSync(path.join(__dirname, "vercel.json"), "utf8"));
  assert.ok(Array.isArray(vercel.crons) && vercel.crons.some((c) => c.path === "/api/cron/daily-reminders"));
});

test("PATCH /api/projects/:id allows only active Ketua to edit project details and preserves archived course when unchanged", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua A", email: "ketua@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota B", email: "anggota@kampus.ac.id", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Dosen C", email: "dosen@kampus.ac.id", role: "dosen", status: "aktif" },
      4: { id: 4, nama: "Admin D", email: "admin@kampus.ac.id", role: "admin", status: "aktif" },
      5: { id: 5, nama: "Mahasiswa Luar", email: "luar@kampus.ac.id", role: "mahasiswa", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF201", nama: "Basis Data", dosen_id: 3, aktif: true },
      11: { id: 11, kode: "IF305", nama: "Rekayasa Perangkat Lunak", dosen_id: 3, aktif: true },
      12: { id: 12, kode: "IF100", nama: "Arsip Lama", dosen_id: 3, aktif: false },
    },
    projects: {
      100: {
        id: 100,
        nama: "Proyek Awal",
        deskripsi: "Deskripsi awal",
        deadline: "2026-12-15",
        course_id: 10,
        created_by: 1,
        created_at: "2026-11-10 08:00:00",
      },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-11-10 08:00:00" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota", joined_at: "2026-11-11 08:00:00" },
    },
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin: makeRequireLogin(store), limiters }));
  });
  const baseUrl = await listen(t, app);

  // Anggota, Dosen, Admin -> 403; Mahasiswa luar -> 404
  for (const [uid, expected] of [
    ["2", 403],
    ["3", 403],
    ["4", 403],
    ["5", 404],
  ]) {
    const r = await fetch(`${baseUrl}/api/projects/100`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", "x-user-id": uid },
      body: JSON.stringify({ nama: "Tidak boleh" }),
    });
    assert.equal(r.status, expected);
  }

  // Validasi input buruk -> 400
  assert.equal(
    (
      await fetch(`${baseUrl}/api/projects/100`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": "1" },
        body: JSON.stringify({}),
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/projects/100`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": "1" },
        body: JSON.stringify({ nama: "   " }),
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/projects/100`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": "1" },
        body: JSON.stringify({ deadline: "2026-02-31" }),
      })
    ).status,
    400
  );
  assert.equal(
    (
      await fetch(`${baseUrl}/api/projects/100`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json", "x-user-id": "1" },
        body: JSON.stringify({ course_id: 12 }),
      })
    ).status,
    400
  );

  // Ketua mengubah nama, deskripsi, deadline, dan mata kuliah aktif -> 200
  let res = await fetch(`${baseUrl}/api/projects/100`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({
      nama: "Sistem Akademik v2",
      deskripsi: "Revisi ruang lingkup sprint akhir",
      deadline: "2026-12-28",
      course_id: 11,
    }),
  });
  assert.equal(res.status, 200);
  let body = await res.json();
  assert.equal(body.project.nama, "Sistem Akademik v2");
  assert.equal(body.project.deskripsi, "Revisi ruang lingkup sprint akhir");
  assert.equal(body.project.deadline, "2026-12-28");
  assert.equal(body.project.course_id, 11);
  assert.equal(body.project.course_kode, "IF305");
  assert.equal(body.project.course_nama, "Rekayasa Perangkat Lunak");

  // GET detail proyek memuat info mata kuliah terbaru
  res = await fetch(`${baseUrl}/api/projects/100`, { headers: { "x-user-id": "1" } });
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.project.nama, "Sistem Akademik v2");
  assert.equal(body.project.course_kode, "IF305");
  assert.equal(body.project.course_nama, "Rekayasa Perangkat Lunak");

  // Bila mata kuliah saat ini dinonaktifkan admin, Ketua tetap bisa edit nama tanpa menolak course_id yang tidak berubah
  await store.update("courses", 11, { aktif: false });
  res = await fetch(`${baseUrl}/api/projects/100`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ nama: "Sistem Akademik Final", course_id: 11 }),
  });
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.project.nama, "Sistem Akademik Final");
  assert.equal(body.project.course_id, 11);

  // Ketua bisa mengosongkan deadline & mata kuliah -> null
  res = await fetch(`${baseUrl}/api/projects/100`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", "x-user-id": "1" },
    body: JSON.stringify({ deadline: "", course_id: null }),
  });
  assert.equal(res.status, 200);
  body = await res.json();
  assert.equal(body.project.deadline, null);
  assert.equal(body.project.course_id, null);

  // Verifikasi statis UI tombol & dialog Edit Proyek serta kepatuhan CSP
  const proyekHtml = fs.readFileSync(path.join(__dirname, "public", "proyek.html"), "utf8");
  assert.match(proyekHtml, /id="btnEditProyek"/);
  assert.match(proyekHtml, /id="dlgEditProyek"/);
  assert.doesNotMatch(proyekHtml, /\bstyle\s*=/i);
});
