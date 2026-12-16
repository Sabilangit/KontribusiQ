process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const authRouter = require("../routes/auth");
const projectsRouter = require("../routes/projects");
const tasksRouter = require("../routes/tasks");
const progressRouter = require("../routes/progress");
const ratingsRouter = require("../routes/ratings");
const dashboardRouter = require("../routes/dashboard");
const individualTasksRouter = require("../routes/individual-tasks");
const { createRequireLogin } = require("../lib/auth-middleware");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
const { readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  return setCookie ? setCookie.split(";")[0] : "";
}

test("E2E workflow: register, email verify, project/task/comments/progress/rating, recurring Tugas Individu, email reminder, and password reset revoking sessions", async (t) => {
  const store = createMockStore({});
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const sentEmails = [];
  const mailer = {
    isEmailConfigured: () => true,
    async sendEmail(payload) {
      sentEmails.push(payload);
      return { sent: true };
    },
  };
  const fixedNow = () => ({
    tanggal: "2026-12-01",
    waktu: "10:00",
    waktuDetik: "10:00:00",
    timezone: "Asia/Makassar",
  });

  const requireLogin = createRequireLogin({ get: store.get });
  const app = createMemoryApp((a) => {
    a.use("/api", authRouter.createRouter({ ...store, mailer, requireLogin, limiters }));
    a.use("/api/dashboard", dashboardRouter.createRouter({ ...store, mailer, nowParts: fixedNow, requireLogin, limiters }));
    a.use("/api/individual-tasks", individualTasksRouter.createRouter({ ...store, nowParts: fixedNow, requireLogin, limiters }));
    a.use("/api/projects/:projectId/tasks/:taskId/progress", progressRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/tasks", tasksRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects/:projectId/ratings", ratingsRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/projects", projectsRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  // 1. Register Ketua & Anggota
  const regKetua = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nama: "Rina Ketua", email: "rina@kampus.ac.id", password: "Password123!" }),
  });
  assert.equal(regKetua.status, 201);
  const cookieKetua = extractCookie(regKetua);
  const ketuaUser = (await regKetua.json()).user;

  const regAnggota = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nama: "Deni Anggota", email: "deni@kampus.ac.id", password: "Password123!" }),
  });
  assert.equal(regAnggota.status, 201);
  const cookieAnggota = extractCookie(regAnggota);
  const anggotaUser = (await regAnggota.json()).user;

  // 2. Email verification request + confirm
  const meBefore = await (await fetch(`${baseUrl}/api/me`, { headers: { cookie: cookieKetua } })).json();
  assert.equal(meBefore.user.email_verified, false);

  const reqVerif = await fetch(`${baseUrl}/api/verify-email/request`, {
    method: "POST",
    headers: { cookie: cookieKetua },
  });
  assert.equal(reqVerif.status, 200);
  const verifyMail = sentEmails.find((m) => m.to === "rina@kampus.ac.id" && m.subject.includes("Verifikasi"));
  assert.ok(verifyMail);
  const verifyTokenMatch = verifyMail.text.match(/verify_token=([a-f0-9]{64})/i);
  assert.ok(verifyTokenMatch);

  const confirmVerif = await fetch(`${baseUrl}/api/verify-email/confirm`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: verifyTokenMatch[1] }),
  });
  assert.equal(confirmVerif.status, 200);
  const meAfter = await (await fetch(`${baseUrl}/api/me`, { headers: { cookie: cookieKetua } })).json();
  assert.equal(meAfter.user.email_verified, true);

  // 3. Project -> Member -> Task -> Comments -> Progress -> Rating
  const projRes = await fetch(`${baseUrl}/api/projects`, {
    method: "POST",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ nama: "Proyek E2E", deskripsi: "Uji alur penuh", deadline: "2026-12-20" }),
  });
  assert.equal(projRes.status, 201);
  const project = (await projRes.json()).project;

  const addMem = await fetch(`${baseUrl}/api/projects/${project.id}/members`, {
    method: "POST",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ email: "deni@kampus.ac.id" }),
  });
  assert.equal(addMem.status, 201);

  const taskRes = await fetch(`${baseUrl}/api/projects/${project.id}/tasks`, {
    method: "POST",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ judul: "Implementasi API", pic_id: anggotaUser.id, bobot: 5, deadline: "2026-12-10" }),
  });
  assert.equal(taskRes.status, 201);
  const task = (await taskRes.json()).tugas;

  // Task comments: Anggota posts, Ketua reads, Ketua cannot delete Anggota's comment, Anggota deletes own
  const cPost = await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${task.id}/comments`, {
    method: "POST",
    headers: { cookie: cookieAnggota, "content-type": "application/json" },
    body: JSON.stringify({ isi: "Endpoint login sudah selesai, lanjut ke testing." }),
  });
  assert.equal(cPost.status, 201);
  const comment = (await cPost.json()).komentar;
  assert.equal(comment.author_id, anggotaUser.id);

  const cList = await (await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${task.id}/comments`, {
    headers: { cookie: cookieKetua },
  })).json();
  assert.equal(cList.komentar.length, 1);

  const cDelForbidden = await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${task.id}/comments/${comment.id}`, {
    method: "DELETE",
    headers: { cookie: cookieKetua },
  });
  assert.equal(cDelForbidden.status, 403);

  const cDelOk = await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${task.id}/comments/${comment.id}`, {
    method: "DELETE",
    headers: { cookie: cookieAnggota },
  });
  assert.equal(cDelOk.status, 200);

  // Progress submission + peer rating
  const progForm = new FormData();
  progForm.append("persen", "100");
  progForm.append("catatan", "Semua endpoint sudah selesai dan diuji.");
  const progRes = await fetch(`${baseUrl}/api/projects/${project.id}/tasks/${task.id}/progress`, {
    method: "POST",
    headers: { cookie: cookieAnggota },
    body: progForm,
  });
  assert.equal(progRes.status, 201);

  const rateRes = await fetch(`${baseUrl}/api/projects/${project.id}/ratings/${anggotaUser.id}`, {
    method: "PUT",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ skor: 5 }),
  });
  assert.equal(rateRes.status, 200);

  // 4. Recurring Tugas Individu (weekly) + auto-spawn next occurrence + no duplicate on reopen/recomplete
  const recCreate = await fetch(`${baseUrl}/api/individual-tasks`, {
    method: "POST",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({
      judul: "Kuis Mingguan Basdat",
      deadline_tanggal: "2026-12-02",
      deadline_waktu: "20:00",
      prioritas: "tinggi",
      pengulangan: "mingguan",
      subtugas: [{ id: "s1", teks: "Baca slide", selesai: true }],
    }),
  });
  assert.equal(recCreate.status, 201);
  const recTask = (await recCreate.json()).tugas;
  assert.equal(recTask.pengulangan, "mingguan");

  // Email digest reminder picks up imminent individual task (due tomorrow 2026-12-02)
  const digestRes = await fetch(`${baseUrl}/api/dashboard/email-reminder`, {
    method: "POST",
    headers: { cookie: cookieKetua },
  });
  assert.equal(digestRes.status, 200);
  const digestBody = await digestRes.json();
  assert.equal(digestBody.sent, true);
  assert.equal(digestBody.count, 1);

  // Complete recurring task -> spawns next week's occurrence (2026-12-09) with reset subtasks
  const recDone = await fetch(`${baseUrl}/api/individual-tasks/${recTask.id}`, {
    method: "PATCH",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ status: "selesai" }),
  });
  assert.equal(recDone.status, 200);
  const recDoneBody = await recDone.json();
  assert.ok(recDoneBody.tugas_berikutnya);
  assert.equal(recDoneBody.tugas_berikutnya.deadline_tanggal, "2026-12-09");
  assert.equal(recDoneBody.tugas_berikutnya.status, "belum_dikerjakan");
  assert.equal(recDoneBody.tugas_berikutnya.subtugas[0].selesai, false);

  // Reopen & complete again -> must NOT spawn duplicate
  await fetch(`${baseUrl}/api/individual-tasks/${recTask.id}`, {
    method: "PATCH",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ status: "sedang_dikerjakan" }),
  });
  const recDoneAgain = await fetch(`${baseUrl}/api/individual-tasks/${recTask.id}`, {
    method: "PATCH",
    headers: { cookie: cookieKetua, "content-type": "application/json" },
    body: JSON.stringify({ status: "selesai" }),
  });
  const recDoneAgainBody = await recDoneAgain.json();
  assert.equal(recDoneAgainBody.tugas_berikutnya, undefined);

  // 5. Forgot Password -> Reset Password -> Old session revoked -> Login with new password
  const forgotRes = await fetch(`${baseUrl}/api/forgot-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "rina@kampus.ac.id" }),
  });
  assert.equal(forgotRes.status, 200);
  const resetMail = sentEmails.find((m) => m.to === "rina@kampus.ac.id" && m.subject.includes("Reset Password"));
  assert.ok(resetMail);
  const resetTokenMatch = resetMail.text.match(/token=([a-f0-9]{64})/i);
  assert.ok(resetTokenMatch);

  const resetRes = await fetch(`${baseUrl}/api/reset-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: resetTokenMatch[1], password_baru: "NewSecurePass99!" }),
  });
  assert.equal(resetRes.status, 200);

  // Reusing same token must fail 400
  const reuseRes = await fetch(`${baseUrl}/api/reset-password`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ token: resetTokenMatch[1], password_baru: "AnotherPass99!" }),
  });
  assert.equal(reuseRes.status, 400);

  // Old session cookie is now revoked (401)
  const revokedMe = await fetch(`${baseUrl}/api/me`, { headers: { cookie: cookieKetua } });
  assert.equal(revokedMe.status, 401);

  // Old password fails, new password succeeds
  const oldLogin = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "rina@kampus.ac.id", password: "Password123!" }),
  });
  assert.equal(oldLogin.status, 401);

  const newLogin = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "rina@kampus.ac.id", password: "NewSecurePass99!" }),
  });
  assert.equal(newLogin.status, 200);
});

test("WCAG 2.2 AA accessibility invariants across public pages and design tokens", () => {
  const pages = [
    "masuk.html",
    "daftar.html",
    "lupa-password.html",
    "reset-password.html",
    "profil.html",
    "tugas-individu.html",
    "tugas-saya.html",
    "notifikasi.html",
  ];
  for (const page of pages) {
    const html = readFrontend(page);
    assert.match(html, /<html lang="id">/, `${page} must declare lang="id"`);
    assert.match(html, /class="skip-link"/, `${page} must include skip-link`);
    assert.match(html, /<main\b/, `${page} must include <main> landmark`);
    assert.match(html, /<h1\b/, `${page} must include <h1> heading`);
  }

  const designCss = readFrontend("design.css");
  assert.match(designCss, /--on-primary:\s*#ffffff/);
  assert.match(designCss, /\[data-accent="teal"\][\s\S]*?--primary:\s*#0f766e/);
  assert.match(designCss, /\[data-theme="dark"\]\[data-accent="teal"\][\s\S]*?--on-primary:\s*#06201e/);
});

test("PWA manifest, icons, service worker safety rules, and HTML links are valid", () => {
  const manifest = JSON.parse(readFrontend("manifest.webmanifest"));
  assert.equal(manifest.display, "standalone");
  assert.equal(manifest.start_url, "/dashboard.html");
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length >= 3);

  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const expectedPngSizes = [
    ["icon-192.png", 192, 192],
    ["icon-512.png", 512, 512],
    ["icon-maskable-512.png", 512, 512],
    ["apple-touch-icon.png", 180, 180],
    ["og-image.png", 1200, 630],
  ];
  for (const [iconFile, expectedWidth, expectedHeight] of expectedPngSizes) {
    const buf = readFrontendBuffer(iconFile);
    assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `${iconFile} must be a valid PNG`);
    assert.equal(buf.readUInt32BE(16), expectedWidth, `${iconFile} width must be ${expectedWidth}`);
    assert.equal(buf.readUInt32BE(20), expectedHeight, `${iconFile} height must be ${expectedHeight}`);
  }

  for (const svgFile of ["logo.svg", "favicon.svg"]) {
    const svg = readFrontend(svgFile);
    assert.match(svg, /#2563eb/i, `${svgFile} must use official brand blue #2563eb`);
    assert.match(svg, /#60e9d6/i, `${svgFile} must use official brand mint #60e9d6`);
    assert.doesNotMatch(svg, /#4b7bff/i, `${svgFile} must not use legacy placeholder blue`);
  }

  const sw = readFrontend("sw.js");
  assert.match(sw, /url\.pathname\.startsWith\("\/api\/"\)/, "sw.js must never cache /api/ routes");
  assert.match(sw, /caches\.match\("\/offline\.html"\)/, "sw.js must provide offline.html fallback");

  const offlineHtml = readFrontend("offline.html");
  assert.doesNotMatch(offlineHtml, /\bstyle=/, "offline.html must not use inline styles under strict CSP");

  for (const page of ["index.html", "dashboard.html", "tugas-individu.html", "profil.html", "masuk.html"]) {
    const html = readFrontend(page);
    assert.match(html, /rel="manifest"\s+href="\/manifest\.webmanifest"/, `${page} must link manifest.webmanifest`);
  }
});
