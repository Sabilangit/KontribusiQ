process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const { PassThrough } = require("node:stream");
const test = require("node:test");
const ExcelJS = require("exceljs");
const laporanRouter = require("../routes/laporan");
const dashboardRouter = require("../routes/dashboard");
const searchRouter = require("../routes/search-routes");
const { validateMigrationData, buildMetaWrites } = require("../scripts/migrate-to-firebase");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");

test("Excel export sanitizes formula injection across all sheets while keeping numeric columns numeric", async () => {
  const lap = {
    proyek: { id: 1, nama: "=HYPERLINK(\"http://evil\",\"Proyek\")", deskripsi: "", deadline: "2026-12-01", jumlah_anggota: 1 },
    dicetak: "2026-11-24",
    kontribusi: {
      catatan: "=SUM(1,1)",
      anggota: [{
        id: 1, nama: "+cmd|' /C calc'!A0", peran_proyek: "ketua",
        tugas: { jumlah: 1, skor: 100 },
        waktu: { tepat: 1, terlambat: 0, skor: 100 },
        penilaian: { jumlah_penilai: 2, rata_rata: 4.5, skor: 90, perlu_diperiksa: false },
        skor_total: 96, lengkap: true,
      }],
    },
    tugas: [{ judul: "@SUM(1+1)", pic_nama: "-1+1", bobot: 5, deadline: "2026-12-01", status: "selesai", persen: 100, deskripsi: "\t=2+2" }],
    aktivitas: [{ waktu: "2026-11-24 00:00:00", jenis: "progres", oleh: "=bad", tugas: "@task", ringkas: "=1+1" }],
  };

  const wb = await laporanRouter.bangunWorkbook(lap);
  const buffer = await wb.xlsx.writeBuffer();
  const parsed = new ExcelJS.Workbook();
  await parsed.xlsx.load(buffer);

  const s1 = parsed.getWorksheet("Kontribusi");
  assert.equal(s1.getRow(1).getCell(1).value, 'Laporan Kontribusi: =HYPERLINK("http://evil","Proyek")');
  assert.equal(s1.getRow(3).getCell(1).value, "'=SUM(1,1)");
  assert.equal(s1.getRow(6).getCell(1).value, "'+cmd|' /C calc'!A0");
  assert.equal(s1.getRow(6).getCell(3).value, 100);
  assert.equal(typeof s1.getRow(6).getCell(11).value, "number");

  const s2 = parsed.getWorksheet("Tugas");
  assert.equal(s2.getRow(2).getCell(1).value, "'@SUM(1+1)");
  assert.equal(s2.getRow(2).getCell(2).value, "'-1+1");
  assert.equal(s2.getRow(2).getCell(7).value, "'\t=2+2");
  assert.equal(s2.getRow(2).getCell(3).value, 5);

  const s3 = parsed.getWorksheet("Riwayat Aktivitas");
  assert.equal(s3.getRow(2).getCell(3).value, "'=bad");
  assert.equal(s3.getRow(2).getCell(4).value, "'@task");
  assert.equal(s3.getRow(2).getCell(5).value, "'=1+1");

  const { sanitizeExcelCell } = require("../lib/security");
  assert.equal(sanitizeExcelCell("\x00=1+1"), "'=1+1");
  assert.equal(sanitizeExcelCell("\n@cmd"), "'\n@cmd");
  assert.equal(sanitizeExcelCell("Teks\x00Biasa\x07"), "TeksBiasa");
});

test("PDF export attaches error listener on PDFDocument stream without crashing process", () => {
  const events = new PassThrough();
  events.end = () => {};
  const res = new PassThrough();
  res.headersSent = false;
  res.status = (code) => {
    res.statusCode = code;
    return { json: (body) => { res.jsonBody = body; } };
  };

  let onErrorAttached = false;
  const fakeDoc = {
    on(evt, fn) {
      if (evt === "error") onErrorAttached = true;
      events.on(evt, fn);
      return fakeDoc;
    },
    pipe: () => fakeDoc,
    font: () => fakeDoc,
    fontSize: () => fakeDoc,
    fillColor: () => fakeDoc,
    text: () => fakeDoc,
    moveDown: () => fakeDoc,
    end: () => {},
  };

  laporanRouter.tulisPdf(res, {
    proyek: { id: 1, nama: "P", deskripsi: "", deadline: null, jumlah_anggota: 0 },
    dicetak: "2026-11-24",
    kontribusi: { catatan: "ok", anggota: [] },
    tugas: [],
    aktivitas: [],
  }, { docFactory: () => fakeDoc });

  assert.equal(onErrorAttached, true);
  events.emit("error", new Error("font error"));
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.jsonBody, { error: "Gagal membuat PDF." });
});

test("report reads progress_logs once, dashboard and search enforce lecturer scoping and search limits", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Dosen A", email: "da@x.com", role: "dosen", status: "aktif" },
    },
    courses: {
      10: { id: 10, kode: "IF101", nama: "RPL", dosen_id: 2, aktif: true },
      11: { id: 11, kode: "IF102", nama: "Lain", dosen_id: 99, aktif: true },
    },
    projects: {
      100: { id: 100, nama: "Proyek Alpha", deskripsi: "", deadline: null, course_id: 10, created_at: "2026-01-01 00:00:00" },
      101: { id: 101, nama: "Proyek Rahasia", deskripsi: "", deadline: null, course_id: 11, created_at: "2026-01-01 00:00:00" },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
    },
    tasks: {
      50: { id: 50, project_id: 100, judul: "T1", deskripsi: "", pic_id: 1, bobot: 5, deadline: null, status: "sedang_dikerjakan", created_at: "2026-01-01 00:00:00" },
      51: { id: 51, project_id: 101, judul: "T2", deskripsi: "", pic_id: 1, bobot: 5, deadline: null, status: "belum_dimulai", created_at: "2026-01-01 00:00:00" },
    },
    progress_logs: {
      1: { id: 1, task_id: 50, user_id: 1, persen: 50, catatan: "mid", created_at: "2026-01-02 00:00:00" },
    },
  });

  const lap = await laporanRouter.susunLaporan({ id: 100, nama: "Proyek Alpha", deskripsi: "", deadline: null }, { deps: store });
  assert.equal(lap.tugas.length, 1);
  assert.equal(store.reads.progress_logs, 1);

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    req.user = await store.get("users", Number(req.header("x-user-id")));
    next();
  };
  const app = createMemoryApp((a) => {
    a.use("/api/dashboard", dashboardRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/search", searchRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  const dashA = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "2" } })).json();
  assert.deepEqual(dashA.proyek.map((p) => p.id), [100]);

  const shortSearch = await (await fetch(`${baseUrl}/api/search?q=p`, { headers: { "x-user-id": "2" } })).json();
  assert.deepEqual(shortSearch.results, []);

  const validSearch = await (await fetch(`${baseUrl}/api/search?q=proyek`, { headers: { "x-user-id": "2" } })).json();
  assert.deepEqual(validSearch.results.map((r) => r.label), ["Proyek Alpha"]);
});

test("migration validates unsafe bukti_url, normalizes user defaults, and builds counter_peer_ratings", () => {
  assert.throws(
    () => validateMigrationData({ users: [], progress_logs: [{ id: 9, bukti_url: "javascript:alert(1)" }] }),
    /Tautan bukti tidak aman pada progress_logs id: 9/
  );

  const clean = validateMigrationData({
    users: [{ id: 1, email: "Admin@Example.com" }],
    projects: [{ id: 2 }],
    tasks: [{ id: 3 }],
    task_history: [{ id: 4 }],
    progress_logs: [{ id: 5, bukti_url: "https://example.com/proof" }],
    peer_ratings: [{ id: 7 }],
  });
  assert.equal(clean.users[0].status, "aktif");
  assert.equal(clean.users[0].session_version, 1);

  const fakeDb = {
    collection: (name) => ({ doc: (id) => ({ collection: name, id }) }),
  };
  const writes = buildMetaWrites(clean, fakeDb);
  const peerCounter = writes.find((w) => w.ref.collection === "_meta" && w.ref.id === "counter_peer_ratings");
  assert.deepEqual(peerCounter.value, { value: 7 });
  const uniqueUser = writes.find((w) => w.ref.collection === "_unique_users");
  assert.equal(uniqueUser.ref.id, Buffer.from("admin@example.com").toString("base64url"));
});

test("HTTP /report/pdf and /report/excel endpoints stream valid PDF and sanitized XLSX", async (t) => {
  const store = createMockStore({
    users: { 1: { id: 1, nama: "=Evil", email: "k@x.com", role: "mahasiswa", status: "aktif" } },
    projects: { 100: { id: 100, nama: "Proyek Uji", deskripsi: "@desc", deadline: "2026-12-01", course_id: null } },
    project_members: { "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" } },
    tasks: { 10: { id: 10, project_id: 100, judul: "+cmd", deskripsi: "", pic_id: 1, bobot: 4, deadline: "2026-12-01", status: "selesai" } },
    progress_logs: { 1: { id: 1, task_id: 10, user_id: 1, persen: 100, catatan: "=1+1", created_at: "2026-11-24 00:00:00" } },
  });
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    req.user = await store.get("users", 1);
    next();
  };
  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/report", laporanRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  const pdfRes = await fetch(`${baseUrl}/api/projects/100/report/pdf`);
  assert.equal(pdfRes.status, 200);
  assert.equal(pdfRes.headers.get("content-type"), "application/pdf");
  const pdfBuf = Buffer.from(await pdfRes.arrayBuffer());
  assert.equal(pdfBuf.subarray(0, 5).toString("ascii"), "%PDF-");

  const xlsRes = await fetch(`${baseUrl}/api/projects/100/report/excel`);
  assert.equal(xlsRes.status, 200);
  const parsed = new ExcelJS.Workbook();
  await parsed.xlsx.load(Buffer.from(await xlsRes.arrayBuffer()));
  assert.equal(parsed.getWorksheet("Kontribusi").getRow(6).getCell(1).value, "'=Evil");
  assert.equal(parsed.getWorksheet("Tugas").getRow(2).getCell(1).value, "'+cmd");
});

test("anonymity transparency and Excel export explain hidden ratings without leaking hidden values or formulas", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Anggota Due", email: "a2@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Anggota Tiga", email: "a3@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Anggota Empat", email: "a4@x.com", role: "mahasiswa", status: "aktif" },
      9: { id: 9, nama: "Dosen", email: "d@x.com", role: "dosen", status: "aktif" },
    },
    courses: { 10: { id: 10, kode: "IF1", nama: "MK", dosen_id: 9, aktif: true } },
    projects: {
      100: { id: 100, nama: "Tim3", deskripsi: "", deadline: null, course_id: 10 },
      200: { id: 200, nama: "Tim4", deskripsi: "", deadline: null, course_id: 10 },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
      "200_1": { project_id: 200, user_id: 1, peran_proyek: "ketua", joined_at: "2026-01-01 00:00:00" },
      "200_2": { project_id: 200, user_id: 2, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
      "200_3": { project_id: 200, user_id: 3, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
      "200_4": { project_id: 200, user_id: 4, peran_proyek: "anggota", joined_at: "2026-01-01 00:00:00" },
    },
    tasks: {
      10: { id: 10, project_id: 100, judul: "T3", deskripsi: "", pic_id: 2, bobot: 5, deadline: "2026-12-01", status: "selesai" },
      20: { id: 20, project_id: 200, judul: "T4", deskripsi: "", pic_id: 2, bobot: 5, deadline: "2026-12-01", status: "selesai" },
    },
    progress_logs: {
      1: { id: 1, task_id: 10, user_id: 2, persen: 100, catatan: "ok", created_at: "2026-11-24 00:00:00" },
      2: { id: 2, task_id: 20, user_id: 2, persen: 100, catatan: "ok", created_at: "2026-11-24 00:00:00" },
    },
    peer_ratings: {
      // On Tim3, Ketua (5) + Anggota Tiga (1) rate Anggota Due -> true avg=3 (60), perlu_diperiksa=true, dosen skor_total=80
      "100_1_2": { id: 1, project_id: 100, rater_id: 1, ratee_id: 2, skor: 5 },
      "100_3_2": { id: 2, project_id: 100, rater_id: 3, ratee_id: 2, skor: 1 },
      // On Tim4, Ketua (5) + Anggota Tiga (4) + Anggota Empat (3) rate Anggota Due -> avg=4 (80), 2 other raters visible to Ketua
      "200_1_2": { id: 3, project_id: 200, rater_id: 1, ratee_id: 2, skor: 5 },
      "200_3_2": { id: 4, project_id: 200, rater_id: 3, ratee_id: 2, skor: 4 },
      "200_4_2": { id: 5, project_id: 200, rater_id: 4, ratee_id: 2, skor: 3 },
    },
  });

  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = async (req, res, next) => {
    req.user = await store.get("users", Number(req.header("x-user-id")));
    next();
  };
  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/report", laporanRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  // 1. Ketua on Tim3 sees anonymity explanation in JSON report & Excel without leaking 60, 3, or count 2
  const kRep = await (await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "1" } })).json();
  assert.match(kRep.kontribusi.catatan, /Disembunyikan|disembunyikan/i);
  assert.match(kRep.kontribusi.catatan, /berbeda dari perhitungan penuh dosen/);

  const kXls = await fetch(`${baseUrl}/api/projects/100/report/excel`, { headers: { "x-user-id": "1" } });
  assert.equal(kXls.status, 200);
  const kWb = new ExcelJS.Workbook();
  await kWb.xlsx.load(Buffer.from(await kXls.arrayBuffer()));
  const kSheet = kWb.getWorksheet("Kontribusi");
  assert.match(String(kSheet.getRow(3).getCell(1).value), /berbeda dari perhitungan penuh dosen/);
  // Row 6 is Anggota Due (sorted first alphabetically)
  assert.equal(kSheet.getRow(6).getCell(1).value, "Anggota Due");
  assert.equal(kSheet.getRow(6).getCell(8).value, null);
  assert.equal(kSheet.getRow(6).getCell(9).value, null);
  assert.equal(kSheet.getRow(6).getCell(10).value, null);
  assert.equal(kSheet.getRow(6).getCell(11).value, 100);
  assert.equal(kSheet.getRow(6).getCell(14).value, "Disembunyikan untuk menjaga anonimitas");
  // Ensure hidden numeric score/average (60, 84) do NOT appear in any cell of Ketua's workbook
  const allCells = [];
  kWb.eachSheet((ws) => ws.eachRow((r) => r.eachCell((c) => allCells.push(c.value))));
  assert.equal(allCells.includes(60), false);
  assert.equal(allCells.includes(84), false);

  // PDF captures masked text cleanly for Ketua
  const pdfTexts = [];
  const fakeDoc = {
    on: () => fakeDoc,
    pipe: () => fakeDoc,
    font: () => fakeDoc,
    fontSize: () => fakeDoc,
    fillColor: () => fakeDoc,
    text: (txt) => { pdfTexts.push(String(txt)); return fakeDoc; },
    moveDown: () => fakeDoc,
    end: () => {},
  };
  laporanRouter.tulisPdf(new PassThrough(), kRep, { docFactory: () => fakeDoc });
  const joinedPdfText = pdfTexts.join("\n");
  assert.match(joinedPdfText, /disembunyikan untuk menjaga anonimitas/);
  assert.doesNotMatch(joinedPdfText, /rata-rata 3/);

  // Real PDF HTTP endpoint for Ketua streams valid %PDF-
  const kPdf = await fetch(`${baseUrl}/api/projects/100/report/pdf`, { headers: { "x-user-id": "1" } });
  assert.equal(kPdf.status, 200);
  assert.equal(Buffer.from(await kPdf.arrayBuffer()).subarray(0, 5).toString("ascii"), "%PDF-");

  // 2. Dosen on Tim3 sees base note + full numeric columns & "Lengkap"
  const dRep = await (await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "9" } })).json();
  assert.doesNotMatch(dRep.kontribusi.catatan, /berbeda dari perhitungan penuh dosen/);
  const dXls = await fetch(`${baseUrl}/api/projects/100/report/excel`, { headers: { "x-user-id": "9" } });
  const dWb = new ExcelJS.Workbook();
  await dWb.xlsx.load(Buffer.from(await dXls.arrayBuffer()));
  const dSheet = dWb.getWorksheet("Kontribusi");
  assert.equal(typeof dSheet.getRow(6).getCell(8).value, "number");
  assert.equal(dSheet.getRow(6).getCell(8).value, 60);
  assert.equal(dSheet.getRow(6).getCell(9).value, 3);
  assert.equal(dSheet.getRow(6).getCell(10).value, 2);
  assert.equal(dSheet.getRow(6).getCell(11).value, 84);
  assert.equal(dSheet.getRow(6).getCell(14).value, "Lengkap");

  // 3. Ketua on Tim4 (2 other raters besides Ketua) sees numeric rating columns & "Lengkap"
  const k4Xls = await fetch(`${baseUrl}/api/projects/200/report/excel`, { headers: { "x-user-id": "1" } });
  const k4Wb = new ExcelJS.Workbook();
  await k4Wb.xlsx.load(Buffer.from(await k4Xls.arrayBuffer()));
  const k4Sheet = k4Wb.getWorksheet("Kontribusi");
  assert.equal(k4Sheet.getRow(6).getCell(8).value, 80);
  assert.equal(k4Sheet.getRow(6).getCell(9).value, 4);
  assert.equal(k4Sheet.getRow(6).getCell(10).value, 3);
  assert.equal(k4Sheet.getRow(6).getCell(14).value, "Lengkap");
});

test("Stage 5: scalable admin user pagination, summary, email-prefix search, and UI callers", async (t) => {
  const fs = require("fs");
  const path = require("path");
  const vm = require("vm");
  const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
  const adminRoutes = require("../routes/admin-routes");
  const searchRoutes = require("../routes/search-routes");

  const memStore = createMockStore();
  await memStore.put("users", 1, {
    id: 1,
    nama: "Admin Root",
    email: "admin@test.com",
    role: "admin",
    is_active: true,
    created_at: "2026-01-01T00:00:00Z",
  });
  for (let i = 2; i <= 210; i++) {
    const pad = String(i).padStart(3, "0");
    await memStore.put("users", i, {
      id: i,
      nama: i === 205 ? "Zara User 205" : `User ${pad}`,
      email: i === 205 ? "zara205@test.com" : `user${pad}@test.com`,
      role: i % 10 === 0 ? "dosen" : "mahasiswa",
      is_active: i % 15 !== 0,
      created_at: `2026-01-${String((i % 28) + 1).padStart(2, "0")}T00:00:${String(i % 60).padStart(2, "0")}Z`,
    });
  }

  const fakeAuth = (req, _res, next) => {
    req.user = { id: 1, role: "admin", nama: "Admin Root", is_active: true };
    next();
  };
  const fakeRole = () => (_req, _res, next) => next();
  const limiters = { searchUser: (_req, _res, next) => next() };

  const app = createMemoryApp((a) => {
    a.use("/api/admin", adminRoutes.createRouter({ ...memStore, requireLogin: fakeAuth, requireRole: fakeRole }));
    a.use("/api/search", searchRoutes.createRouter({ ...memStore, requireLogin: fakeAuth, getMember: async () => null, limiters }));
    a.get("/api/dashboard", fakeAuth, async (_req, res) => {
      res.json({ projects: [], ringkasan: { total_proyek: 0, tugas_saya: 0, rata_kontribusi: 0, pengingat: 0 } });
    });
  });
  const baseUrl = await listen(t, app);

  // 1. /api/search email prefix outside first 200 + truncated notice for bounded name scan
  const searchEmail = await (await fetch(`${baseUrl}/api/search?q=zara205`)).json();
  assert.equal(searchEmail.results.length, 1);
  assert.equal(searchEmail.results[0].detail, "zara205@test.com");
  assert.equal(searchEmail.truncated, true);
  assert.match(searchEmail.notice || "", /200 pengguna pertama/i);

  const searchMissing = await (await fetch(`${baseUrl}/api/search?q=zznone`)).json();
  assert.equal(searchMissing.results.length, 0);
  assert.equal(searchMissing.truncated, true);
  assert.match(searchMissing.notice || "", /200 pengguna pertama/i);

  // 2. /api/admin/users?role=dosen returns only the 21 dosen accounts
  const dosenOnly = await (await fetch(`${baseUrl}/api/admin/users?role=dosen`)).json();
  assert.equal(dosenOnly.users.length, 21);
  assert.ok(dosenOnly.users.every((u) => u.role === "dosen"));

  // 3. Cursor pagination covers all 210 users across pages (50+50+50+50+10) without duplicates
  let cursor = null;
  const pagedIds = [];
  const pageSizes = [];
  do {
    const pageUrl = `${baseUrl}/api/admin/users?limit=50${cursor ? `&cursor=${cursor}` : ""}`;
    const page = await (await fetch(pageUrl)).json();
    pageSizes.push(page.users.length);
    pagedIds.push(...page.users.map((u) => u.id));
    if (page.has_more) {
      assert.ok(page.next_cursor !== null && page.next_cursor !== undefined);
      cursor = page.next_cursor;
    } else {
      assert.equal(page.next_cursor, null);
      cursor = null;
    }
  } while (cursor);
  assert.deepEqual(pageSizes, [50, 50, 50, 50, 10]);
  assert.equal(pagedIds.length, 210);
  assert.equal(new Set(pagedIds).size, 210);

  // 4. Legacy no-param GET /api/admin/users retains full { users } shape
  const legacyAll = await (await fetch(`${baseUrl}/api/admin/users`)).json();
  assert.equal(legacyAll.users.length, 210);
  assert.equal(legacyAll.has_more, undefined);
  assert.equal(legacyAll.next_cursor, undefined);

  // 5. /api/admin/users?q=zara205&limit=50 finds email outside first 200 with truncation notice
  const adminSearch = await (await fetch(`${baseUrl}/api/admin/users?q=zara205&limit=50`)).json();
  assert.equal(adminSearch.users.length, 1);
  assert.equal(adminSearch.users[0].id, 205);
  assert.equal(adminSearch.truncated, true);
  assert.match(adminSearch.notice || "", /200 pengguna pertama/i);

  // 6. /api/admin/users/summary returns exact role counts and 5 newest users
  const summary = await (await fetch(`${baseUrl}/api/admin/users/summary`)).json();
  assert.equal(summary.counts.total, 210);
  assert.equal(summary.counts.mahasiswa, 188);
  assert.equal(summary.counts.dosen, 21);
  assert.equal(summary.counts.admin, 1);
  assert.equal(summary.terbaru.length, 5);

  // Shared minimal DOM harness for UI scripts
  function makeDomHarness() {
    const byId = new Map();
    function matchSelector(node, sel) {
      if (sel.startsWith(".")) {
        const cls = sel.slice(1);
        return String(node.className || "").split(/\s+/).includes(cls);
      }
      if (sel.startsWith("#")) return node.id === sel.slice(1);
      if (sel.includes("[")) {
        const [tag, attr] = sel.split("[");
        if (tag && node.tagName !== tag.toUpperCase()) return false;
        const [k, v] = attr.replace("]", "").split("=");
        return String(node[k] || node.getAttribute?.(k) || "") === String(v || "");
      }
      return node.tagName === sel.toUpperCase();
    }
    function walk(node, sel, acc = []) {
      const parts = sel.trim().split(/\s+/);
      if (parts.length === 1) {
        for (const ch of node.children) {
          if (matchSelector(ch, parts[0])) acc.push(ch);
          walk(ch, sel, acc);
        }
      } else {
        const parents = walk(node, parts.slice(0, -1).join(" "), []);
        for (const p of parents) walk(p, parts[parts.length - 1], acc);
      }
      return acc;
    }
    function makeNode(tag = "div", id = "") {
      const attrs = {};
      const node = {
        tagName: String(tag).toUpperCase(),
        id,
        className: "",
        children: [],
        parentNode: null,
        listeners: {},
        style: {},
        value: "",
        disabled: false,
        checked: false,
        dataset: {},
        _text: "",
        set textContent(v) { this._text = String(v ?? ""); this.children = []; },
        get textContent() { return this._text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); },
        set innerHTML(v) { this._text = String(v ?? ""); this.children = []; },
        get innerHTML() { return this._text; },
        get classList() {
          const self = this;
          return {
            toggle(c, force) {
              const set = new Set(String(self.className || "").split(/\s+/).filter(Boolean));
              const add = force !== undefined ? Boolean(force) : !set.has(c);
              if (add) set.add(c); else set.delete(c);
              self.className = [...set].join(" ");
            },
            add(c) { this.toggle(c, true); },
            remove(c) { this.toggle(c, false); },
            contains(c) { return String(self.className || "").split(/\s+/).includes(c); },
          };
        },
        setAttribute(k, v) { attrs[k] = String(v); if (k === "id") { this.id = String(v); byId.set(this.id, this); } },
        getAttribute(k) { return attrs[k]; },
        removeAttribute(k) { delete attrs[k]; },
        replaceWith(...items) {
          if (!this.parentNode) return;
          const idx = this.parentNode.children.indexOf(this);
          const wrapped = items.map((ch) => (typeof ch === "string" ? { textContent: ch, children: [] } : (ch.parentNode = this.parentNode, ch)));
          if (idx >= 0) this.parentNode.children.splice(idx, 1, ...wrapped);
        },
        appendChild(ch) {
          if (typeof ch === "string") this.children.push({ textContent: ch, children: [] });
          else { ch.parentNode = this; this.children.push(ch); }
          return ch;
        },
        append(...items) {
          for (const it of items) this.appendChild(typeof it === "string" ? { textContent: it, children: [] } : it);
        },
        replaceChildren(...items) { this.children = []; this._text = ""; this.append(...items); },
        addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
        removeEventListener(ev, fn) { this.listeners[ev] = (this.listeners[ev] || []).filter((f) => f !== fn); },
        async click() { for (const fn of (this.listeners.click || [])) await fn({ target: this, currentTarget: this, preventDefault() {} }); },
        async dispatchEvent(ev) { for (const fn of (this.listeners[ev.type] || [])) await fn({ target: this, currentTarget: this, preventDefault() {}, ...ev }); },
        querySelector(sel) { return walk(this, sel, [])[0] || null; },
        querySelectorAll(sel) { return walk(this, sel, []); },
        closest() { return null; },
        showModal() {},
        close() {},
        focus() {},
        blur() {},
        reset() {},
        reportValidity() { return true; },
      };
      if (id) byId.set(id, node);
      return node;
    }
    const body = makeNode("body");
    const el = (tag, attrs = {}, ...children) => {
      const n = makeNode(tag);
      for (const [k, v] of Object.entries(attrs || {})) {
        if (k === "class") n.className = v;
        else if (k === "text") n.textContent = v;
        else if (k === "dataset" && v && typeof v === "object") Object.assign(n.dataset, v);
        else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
        else if (v !== false && v !== null && v !== undefined) n[k] = v;
      }
      n.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
      return n;
    };
    return { byId, body, makeNode, el };
  }

  // 7. UI test: public/mata-kuliah.js requests ?role=dosen, never bare /api/admin/users
  {
    const { byId, makeNode, el } = makeDomHarness();
    for (const id of [
      "statusMuat", "daftar", "dosen", "cari", "dialogCourse", "formCourse",
      "pesanCourse", "judulCourse", "kode", "nama", "semester", "tahun", "aktif",
      "tambahCourse", "tutupCourse", "batalCourse",
    ]) makeNode("div", id);
    const apiCalls = [];
    const ctx = {
      document: {
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search: "", hash: "", href: "" },
      URLSearchParams,
      el,
      UI: { ikon: () => "", sibuk() {}, toast() {}, konfirmasi: async () => true, pasangDialog() {}, bersihkanGalat() {}, tampilGalat() {} },
      Topbar: { async pasang() { return { id: 1, nama: "Admin Root", role: "admin" }; } },
      async api(url) {
        apiCalls.push(url);
        if (url === "/api/admin/courses") return { courses: [] };
        const res = await fetch(`${baseUrl}${url}`);
        return res.json();
      },
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8"), ctx);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "mata-kuliah.js"), "utf8"), ctx);
    await new Promise((r) => setTimeout(r, 30));

    assert.ok(apiCalls.includes("/api/admin/users?role=dosen"));
    assert.ok(!apiCalls.includes("/api/admin/users"));
    assert.equal(byId.get("dosen").children.length, 22);
  }

  // 8. UI test: public/dashboard-admin.js loads /api/admin/users/summary & renders totals
  {
    const { byId, makeNode, el } = makeDomHarness();
    makeNode("div", "konten");
    const apiCalls = [];
    const ctx = {
      document: {
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search: "", hash: "", href: "" },
      URLSearchParams,
      el,
      UI: { ikon: () => "" },
      Topbar: {
        async dashboard() {
          return { proyek: [], ringkasan: { proyek: 0, tugas: 0, tugas_selesai: 0, tugas_terlambat: 0 } };
        },
        roleLabel: (r) => r,
        tanggalPendek: (v) => String(v || "").slice(0, 10),
        statusChip: (s) => el("span", {}, String(s)),
        kosongCard: (t) => el("div", {}, t),
      },
      async api(url) {
        apiCalls.push(url);
        const res = await fetch(`${baseUrl}${url}`);
        return res.json();
      },
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8"), ctx);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "dashboard-admin.js"), "utf8"), ctx);
    await ctx.window.DashboardAdmin({ id: 1, nama: "Admin Root", role: "admin" });
    await new Promise((r) => setTimeout(r, 40));

    assert.ok(apiCalls.includes("/api/admin/users/summary"));
    assert.ok(!apiCalls.includes("/api/admin/users"));
    const rendered = byId.get("konten").textContent;
    assert.match(rendered, /210/);
    assert.match(rendered, /188/);
    assert.match(rendered, /21/);
  }

  // 9. UI test: public/admin.js paginates 50 rows and appends next page on "Muat lebih banyak"
  {
    const { byId, makeNode, el } = makeDomHarness();
    for (const id of [
      "statusMuat", "daftarPengguna", "hasil", "cari", "pillsPeran",
      "btnBuatDosen", "formDosen", "pesanDosen", "dosenNama", "dosenEmail", "dosenPassword",
    ]) makeNode("div", id);
    const apiCalls = [];
    const ctx = {
      document: {
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search: "", hash: "", href: "" },
      URLSearchParams,
      FormData: class { constructor() {} entries() { return []; } },
      el,
      UI: { ikon: () => "", sibuk() {}, toast() {}, bersihkanGalat() {}, tampilGalat() {} },
      Topbar: { async pasang() { return { id: 1, nama: "Admin Root", role: "admin" }; } },
      async api(url) {
        apiCalls.push(url);
        const res = await fetch(`${baseUrl}${url}`);
        return res.json();
      },
      setTimeout,
      clearTimeout,
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8"), ctx);
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "admin.js"), "utf8"), ctx);
    await new Promise((r) => setTimeout(r, 40));

    assert.ok(apiCalls.includes("/api/admin/users/summary"));
    assert.ok(apiCalls.some((u) => u.startsWith("/api/admin/users?limit=50")));
    assert.equal(byId.get("daftarPengguna").querySelectorAll("tbody tr").length, 50);
    const loadMoreBtn = byId.get("daftarPengguna").querySelectorAll("button")
      .find((b) => b.textContent.includes("Muat lebih banyak"));
    assert.ok(loadMoreBtn);

    await loadMoreBtn.click();
    await new Promise((r) => setTimeout(r, 40));
    assert.ok(apiCalls.some((u) => u.includes("cursor=50")));
    assert.equal(byId.get("daftarPengguna").querySelectorAll("tbody tr").length, 100);
  }

  // 10. UI test: public/topbar.js surfaces truncated search notice inside .app-search-results
  {
    const { byId, body, makeNode } = makeDomHarness();
    body.appendChild(makeNode("header", "topbar"));
    const ctx = {
      document: {
        body,
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
        addEventListener() {},
        querySelector: (sel) => body.querySelector(sel),
      },
      location: { origin: "http://127.0.0.1", pathname: "/admin.html", search: "", hash: "", href: "http://127.0.0.1/admin.html" },
      history: { replaceState() {} },
      localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
      sessionStorage: { getItem: () => null, setItem() {} },
      UI: { ikon: () => "", sibuk() {}, toast() {} },
      matchMedia: () => ({ matches: false, addEventListener() {} }),
      addEventListener() {},
      removeEventListener() {},
      fetch: async (url) => {
        if (url === "/api/me") {
          return {
            ok: true,
            status: 200,
            headers: { get: () => "application/json" },
            async json() { return { user: { id: 1, nama: "Admin Root", role: "admin" } }; },
          };
        }
        if (String(url).startsWith("/api/search")) return fetch(`${baseUrl}${url}`);
        return { ok: true, status: 200, headers: { get: () => "application/json" }, async json() { return {}; } };
      },
      setTimeout,
      clearTimeout,
      URL,
      URLSearchParams,
      encodeURIComponent,
      decodeURIComponent,
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "topbar.js"), "utf8"), ctx);
    await ctx.Topbar.pasang({ aktif: "admin" });

    const searchInput = body.querySelector("input");
    const searchResults = body.querySelector(".app-search-results");
    assert.ok(searchInput && searchResults);
    searchInput.value = "zznone";
    await searchInput.dispatchEvent({ type: "input" });
    await new Promise((r) => setTimeout(r, 450));
    assert.match(searchResults.textContent, /200 pengguna pertama/i);
  }
});

test("REV-03, REV-05 & REV-06: search pagination without drops, role search isolation, honest search quotas, and UI error recovery", async (t) => {
  const fs = require("fs");
  const path = require("path");
  const vm = require("vm");
  const { createMockStore, createMemoryApp, listen } = require("./mock-store.helper");
  const adminRoutes = require("../routes/admin-routes");
  const searchRoutes = require("../routes/search-routes");

  // --- Dataset A (REV-03 pagination under 200 total, REV-05 quota allocation): 120 users + 6 projects ---
  const storeA = createMockStore();
  await storeA.put("users", 1, { id: 1, nama: "Admin A", email: "adm@a.test", role: "admin", status: "aktif", created_at: "2026-01-01 00:00:00" });
  await storeA.put("users", 2, { id: 2, nama: "Dosen A", email: "da@a.test", role: "dosen", status: "aktif", created_at: "2026-01-01 00:00:00" });
  await storeA.put("courses", 10, { id: 10, kode: "IF1", nama: "MK", dosen_id: 2, aktif: true });
  for (let i = 3; i <= 77; i++) {
    const pad = String(i).padStart(3, "0");
    await storeA.put("users", i, {
      id: i,
      nama: `Mhs Alpha ${pad}`,
      email: `alpha${pad}@a.test`,
      role: "mahasiswa",
      status: "aktif",
      created_at: "2026-01-02 00:00:00",
    });
  }
  for (let i = 78; i <= 120; i++) {
    await storeA.put("users", i, {
      id: i,
      nama: `Other ${i}`,
      email: `other${i}@a.test`,
      role: "mahasiswa",
      status: "aktif",
      created_at: "2026-01-02 00:00:00",
    });
  }
  for (let p = 1; p <= 6; p++) {
    await storeA.put("projects", p, {
      id: p,
      nama: `Alpha Project ${p}`,
      deskripsi: p <= 2 ? "Proyek alpha" : "Normal",
      deadline: null,
      course_id: 10,
    });
  }

  let currentUserA = { id: 1, role: "admin", nama: "Admin A" };
  const authA = (req, _res, next) => { req.user = currentUserA; next(); };
  const roleA = () => (req, res, next) => (req.user.role === "admin" ? next() : res.status(403).json({ error: "Ditolak" }));
  const limiters = { searchUser: (_req, _res, next) => next() };

  const appA = createMemoryApp((a) => {
    a.use("/api/admin", adminRoutes.createRouter({ ...storeA, requireLogin: authA, requireRole: roleA }));
    a.use("/api/search", searchRoutes.createRouter({ ...storeA, requireLogin: authA, getMember: async () => null, limiters }));
  });
  const baseUrlA = await listen(t, appA);

  // REV-03: 75 matches under 200 cap paginate completely (50 + 25), truncated=false, zero drops
  const p1 = await (await fetch(`${baseUrlA}/api/admin/users?q=alpha&limit=50`)).json();
  assert.equal(p1.users.length, 50);
  assert.equal(p1.has_more, true);
  assert.ok(p1.next_cursor);
  assert.equal(p1.truncated, false);
  assert.equal(p1.notice, undefined);

  const p2 = await (await fetch(`${baseUrlA}/api/admin/users?q=alpha&limit=50&cursor=${p1.next_cursor}`)).json();
  assert.equal(p2.users.length, 25);
  assert.equal(p2.has_more, false);
  assert.equal(p2.next_cursor, null);
  assert.equal(p2.truncated, false);
  const allMatchIds = [...p1.users, ...p2.users].map((u) => u.id);
  assert.equal(new Set(allMatchIds).size, 75);
  assert.equal(allMatchIds[0], 3);
  assert.equal(allMatchIds[74], 77);

  // REV-03: 1-char query rejected 400
  const oneCharRes = await fetch(`${baseUrlA}/api/admin/users?q=a`);
  assert.equal(oneCharRes.status, 400);

  // REV-05: Admin search with >12 email matches AND 6 matching projects keeps project quota (4) visible & honest notice
  const gAdmin = await (await fetch(`${baseUrlA}/api/search?q=alpha`)).json();
  assert.equal(gAdmin.results.length, 12);
  const gProjCount = gAdmin.results.filter((r) => r.type === "Proyek").length;
  const gUserCount = gAdmin.results.filter((r) => r.type === "Pengguna").length;
  assert.equal(gProjCount, 4);
  assert.equal(gUserCount, 8);
  assert.equal(gAdmin.truncated, true);
  assert.match(gAdmin.notice || "", /pengguna/i);
  assert.match(gAdmin.notice || "", /proyek/i);
  assert.doesNotMatch(gAdmin.notice || "", /mencakup seluruh pengguna/i);

  // REV-05: Non-admin (dosen) <= 12 projects has no truncated/notice; > 12 projects has project-only notice
  currentUserA = { id: 2, role: "dosen", nama: "Dosen A" };
  const gDosenOk = await (await fetch(`${baseUrlA}/api/search?q=alpha`)).json();
  assert.equal(gDosenOk.results.length, 6);
  assert.equal(gDosenOk.truncated, undefined);
  assert.equal(gDosenOk.notice, undefined);

  for (let p = 7; p <= 16; p++) {
    await storeA.put("projects", p, { id: p, nama: `Alpha Project ${p}`, deskripsi: "", deadline: null, course_id: 10 });
  }
  const gDosenCap = await (await fetch(`${baseUrlA}/api/search?q=alpha`)).json();
  assert.equal(gDosenCap.results.length, 12);
  assert.equal(gDosenCap.truncated, true);
  assert.match(gDosenCap.notice || "", /proyek/i);
  assert.doesNotMatch(gDosenCap.notice || "", /200 pengguna/i);

  // --- Dataset B (REV-03 role=dosen isolation at >200 users) ---
  const storeB = createMockStore();
  await storeB.put("users", 1, { id: 1, nama: "Admin B", email: "adm@b.test", role: "admin", status: "aktif", created_at: "2026-01-01 00:00:00" });
  for (let i = 2; i <= 215; i++) {
    const pad = String(i).padStart(3, "0");
    await storeB.put("users", i, {
      id: i,
      nama: i >= 210 ? `Dosen User ${pad}` : `Mhs User ${pad}`,
      email: `user${pad}@b.test`,
      role: i >= 210 ? "dosen" : "mahasiswa",
      status: "aktif",
      created_at: "2026-01-02 00:00:00",
    });
  }
  const authB = (req, _res, next) => { req.user = { id: 1, role: "admin" }; next(); };
  const roleB = () => (_req, _res, next) => next();
  const appB = createMemoryApp((a) => {
    a.use("/api/admin", adminRoutes.createRouter({ ...storeB, requireLogin: authB, requireRole: roleB }));
  });
  const baseUrlB = await listen(t, appB);

  const dosenSearch = await (await fetch(`${baseUrlB}/api/admin/users?role=dosen&q=user`)).json();
  assert.equal(dosenSearch.users.length, 6);
  assert.deepEqual(dosenSearch.users.map((u) => u.id), [210, 211, 212, 213, 214, 215]);
  assert.equal(dosenSearch.truncated, false);

  const mhsCapSearch = await (await fetch(`${baseUrlB}/api/admin/users?q=user&limit=50`)).json();
  assert.equal(mhsCapSearch.truncated, true);
  assert.match(mhsCapSearch.notice || "", /200/);
  assert.doesNotMatch(mhsCapSearch.notice || "", /mencakup seluruh pengguna/i);

  // --- Dataset C (REV-06 UI: pagination retry recovery, 2-char pagination, and 1-char local indicator) ---
  const byId = new Map();
  function makeNode(tag = "div", id = "") {
    const attrs = {};
    const node = {
      tagName: String(tag).toUpperCase(),
      id,
      className: "",
      children: [],
      listeners: {},
      style: {},
      value: "",
      disabled: false,
      dataset: {},
      _text: "",
      set textContent(v) { this._text = String(v ?? ""); this.children = []; },
      get textContent() { return this._text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join(""); },
      setAttribute(k, v) { attrs[k] = String(v); if (k === "id") { this.id = String(v); byId.set(this.id, this); } },
      removeAttribute(k) { delete attrs[k]; if (k === "disabled") this.disabled = false; },
      getAttribute(k) { return attrs[k] ?? null; },
      appendChild(ch) {
        if (typeof ch === "string") this.children.push({ textContent: ch, children: [] });
        else { ch.parentNode = this; this.children.push(ch); }
        return ch;
      },
      append(...items) { for (const it of items) this.appendChild(typeof it === "string" ? { textContent: it, children: [] } : it); },
      replaceChildren(...items) { this.children = []; this._text = ""; this.append(...items); },
      addEventListener(ev, fn) { (this.listeners[ev] ||= []).push(fn); },
      async click() { for (const fn of (this.listeners.click || [])) await fn({ target: this, currentTarget: this, preventDefault() {} }); },
      async dispatchEvent(ev) { for (const fn of (this.listeners[ev.type] || [])) await fn({ target: this, currentTarget: this, preventDefault() {}, ...ev }); },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          for (const c of n.children || []) {
            if (sel === "tbody tr" ? (c.tagName === "TR" && n.tagName === "TBODY") : c.tagName === sel.toUpperCase()) out.push(c);
            walk(c);
          }
        };
        walk(this);
        return out;
      },
      querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
      focus() {},
      reset() {},
    };
    if (id) byId.set(id, node);
    return node;
  }
  const el = (tag, attrs = {}, ...children) => {
    const n = makeNode(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") n.className = v;
      else if (k.startsWith("on") && typeof v === "function") n.addEventListener(k.slice(2).toLowerCase(), v);
      else if (v !== false && v !== null && v !== undefined) n[k] = v;
    }
    n.append(...children.flat().filter((c) => c !== null && c !== undefined && c !== false));
    return n;
  };
  for (const id of [
    "statusMuat", "daftarPengguna", "hasil", "cari", "pillsPeran",
    "btnBuatDosen", "formDosen", "pesanDosen", "dosenNama", "dosenEmail", "dosenPassword",
  ]) makeNode("div", id);

  currentUserA = { id: 1, role: "admin", nama: "Admin A" };
  let failAppendOnce = true;
  const uiApiCalls = [];
  const uiCtx = {
    document: { createElement: (tName) => makeNode(tName), getElementById: (id) => byId.get(id) || null },
    location: { search: "", hash: "", href: "" },
    URLSearchParams,
    FormData: class { constructor() {} entries() { return []; } },
    el,
    UI: { ikon: () => "", sibuk(btn, on) { btn.disabled = Boolean(on); }, toast() {}, bersihkanGalat() {}, tampilGalat() {} },
    Topbar: { async pasang() { return { id: 1, nama: "Admin A", role: "admin" }; } },
    async api(url) {
      uiApiCalls.push(url);
      if (failAppendOnce && url.includes("cursor=")) {
        failAppendOnce = false;
        throw new Error("Koneksi sementara terputus");
      }
      const res = await fetch(`${baseUrlA}${url}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return data;
    },
    setTimeout,
    clearTimeout,
    console,
  };
  uiCtx.window = uiCtx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8"), uiCtx);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "admin.js"), "utf8"), uiCtx);
  await new Promise((r) => setTimeout(r, 40));

  // 1-char filter while hasMore=true hides "Muat lebih banyak" and shows honest loaded count
  byId.get("cari").value = "x";
  await byId.get("cari").dispatchEvent({ type: "input" });
  assert.equal(
    byId.get("daftarPengguna").querySelectorAll("button").filter((b) => b.textContent.includes("Muat lebih banyak")).length,
    0
  );
  assert.match(byId.get("hasil").textContent, /50 pengguna yang dimuat.*minimal 2 karakter.*120 pengguna/i);

  // Clear filter back to full paginated list (still triggers 300ms reload or restore)
  byId.get("cari").value = "";
  await byId.get("cari").dispatchEvent({ type: "input" });
  await new Promise((r) => setTimeout(r, 380));

  // Simulate failed "Muat lebih banyak", verify button re-enables, then retry succeeds
  let moreBtn = byId.get("daftarPengguna").querySelectorAll("button").find((b) => b.textContent.includes("Muat lebih banyak"));
  assert.ok(moreBtn);
  await moreBtn.click();
  assert.match(byId.get("statusMuat").textContent, /Koneksi sementara terputus/);
  assert.equal(moreBtn.disabled, false, "Button must re-enable after append failure");

  await moreBtn.click();
  assert.equal(byId.get("statusMuat").children.length, 0, "Previous error cleared on retry");
  assert.equal(byId.get("daftarPengguna").querySelectorAll("tbody tr").length, 100);

  // 2-char search with >50 matches supports "Muat lebih banyak" with q & cursor
  byId.get("cari").value = "al";
  await byId.get("cari").dispatchEvent({ type: "input" });
  await new Promise((r) => setTimeout(r, 380));
  assert.equal(byId.get("daftarPengguna").querySelectorAll("tbody tr").length, 50);
  const searchMoreBtn = byId.get("daftarPengguna").querySelectorAll("button").find((b) => b.textContent.includes("Muat lebih banyak"));
  assert.ok(searchMoreBtn);
  await searchMoreBtn.click();
  assert.ok(uiApiCalls.some((u) => u.includes("q=al") && u.includes("cursor=")));
  assert.equal(byId.get("daftarPengguna").querySelectorAll("tbody tr").length, 75);
});

test("Security M-1 & M-3: hides perlu_diperiksa under anonymity guard and rate-limits /report JSON endpoint", async (t) => {
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Ketua", email: "k@x.com", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Target", email: "t@x.com", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Peer1", email: "p1@x.com", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Peer2", email: "p2@x.com", role: "mahasiswa", status: "aktif" },
      9: { id: 9, nama: "Dosen", email: "d@x.com", role: "dosen", status: "aktif" },
    },
    courses: { 10: { id: 10, kode: "IF1", nama: "MK", dosen_id: 9, aktif: true } },
    projects: { 100: { id: 100, nama: "Tim4", deskripsi: "", deadline: null, course_id: 10 } },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota" },
      "100_4": { project_id: 100, user_id: 4, peran_proyek: "anggota" },
    },
    peer_ratings: {
      // Peers 3 and 4 gave scores 4 and 4; Ketua probes with score 1 (diff >= 3)
      "100_1_2": { id: 1, project_id: 100, rater_id: 1, ratee_id: 2, skor: 1 },
      "100_3_2": { id: 2, project_id: 100, rater_id: 3, ratee_id: 2, skor: 4 },
      "100_4_2": { id: 3, project_id: 100, rater_id: 4, ratee_id: 2, skor: 4 },
    },
  });

  const { createRateLimiter } = require("../lib/rate-limit");
  const baseLimiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const limiters = {
    ...baseLimiters,
    reportViewUser: createRateLimiter({
      name: "rv_test",
      windowMs: 60000,
      max: 3,
      keyGenerator: (req) => "u:" + req.user.id,
      store: createMemoryRateLimitStore(),
    }),
  };
  const requireLogin = async (req, _res, next) => {
    req.user = await store.get("users", Number(req.header("x-user-id")));
    next();
  };
  const app = createMemoryApp((a) => {
    a.use("/api/projects/:projectId/report", laporanRouter.createRouter({ ...store, requireLogin, limiters }));
  });
  const baseUrl = await listen(t, app);

  // Ketua sees masked perlu_diperiksa=false even when diff(1,4)=3 (M-1 oracle blocked)
  const kRep = await (await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "1" } })).json();
  const targetForKetua = kRep.kontribusi.anggota.find((a) => a.id === 2);
  assert.equal(targetForKetua.penilaian.perlu_diperiksa, false);

  // Dosen sees true perlu_diperiksa=true
  const dRep = await (await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "9" } })).json();
  const targetForDosen = dRep.kontribusi.anggota.find((a) => a.id === 2);
  assert.equal(targetForDosen.penilaian.perlu_diperiksa, true);

  // /report JSON enforces reportViewUser rate limit (M-3)
  assert.equal((await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "1" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "1" } })).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "1" } })).status, 429);
});
