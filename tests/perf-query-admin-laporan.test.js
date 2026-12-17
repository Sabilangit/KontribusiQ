const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

const { createMockStore, listen } = require("./mock-store.helper");
const adminModule = require("../routes/admin-routes");
const laporanModule = require("../routes/laporan");
const courseReportsModule = require("../routes/course-reports");
const { hitungKontribusi } = require("../lib/skor");

const noop = (req, res, next) => next();
const passLimiters = () => new Proxy({}, { get: () => noop });

// Bungkus store untuk mencatat bentuk query (filter/order/opsi) yang dikirim
// handler, sambil tetap menjalankan perilaku mock yang sama.
function catatQuery(store, catatan) {
  const bungkus = { ...store };
  for (const nama of ["list", "listIn", "getMany"]) {
    const asli = store[nama].bind(store);
    bungkus[nama] = async (...args) => {
      catatan.push({ nama, args: JSON.parse(JSON.stringify(args)) });
      return asli(...args);
    };
  }
  return bungkus;
}

async function buatData() {
  const store = createMockStore();
  const admin = await store.create("users", { nama: "Admin", email: "admin@kampus.ac.id", role: "admin", status: "aktif", password_hash: "rahasia", created_at: "2026-12-01 08:00:00" });
  const dosen = await store.create("users", { nama: "Dr. Sari", email: "sari@kampus.ac.id", role: "dosen", status: "aktif", password_hash: "rahasia", created_at: "2026-12-02 08:00:00" });
  const ketua = await store.create("users", { nama: "Raka Ketua", email: "raka@kampus.ac.id", role: "mahasiswa", status: "aktif", nim: "2301", password_hash: "rahasia", created_at: "2026-12-03 08:00:00" });
  const anggota = await store.create("users", { nama: "Budi Anggota", email: "budi@kampus.ac.id", role: "mahasiswa", status: "aktif", nim: "2302", password_hash: "rahasia", created_at: "2026-12-04 08:00:00" });
  const citra = await store.create("users", { nama: "Citra", email: "citra@kampus.ac.id", role: "mahasiswa", status: "nonaktif", nim: "2303", password_hash: "rahasia", created_at: "2026-12-05 08:00:00" });
  const course = await store.create("courses", { kode: "IF301", nama: "RPL", dosen_id: dosen.id, semester: "Ganjil", tahun: "2026/2027", aktif: true, created_at: "2026-12-01 08:00:00" });
  const proyek = await store.create("projects", { nama: "Proyek Alpha", deskripsi: "Deskripsi", deadline: "2026-12-31", status: "aktif", course_id: course.id, created_by: ketua.id });
  for (const [u, peran] of [[ketua, "ketua"], [anggota, "anggota"], [citra, "anggota"]]) {
    await store.put("project_members", store.memberKey(proyek.id, u.id), {
      project_id: proyek.id, user_id: u.id, peran_proyek: peran, joined_at: "2026-12-05 08:00:00",
    });
  }
  const t1 = await store.create("tasks", { project_id: proyek.id, judul: "Tugas Satu", deskripsi: "D1", pic_id: anggota.id, bobot: 6, deadline: "2026-12-20", status: "selesai", persen: 100, completed_at: "2026-12-19 08:00:00", aktivitas_terakhir: "2026-12-19 08:00:00", created_at: "2026-12-05 08:00:00", subtasks: [{ teks: "x" }] });
  const t2 = await store.create("tasks", { project_id: proyek.id, judul: "Tugas Dua", deskripsi: "D2", pic_id: ketua.id, bobot: 4, deadline: "2026-12-28", status: "sedang_dikerjakan", created_at: "2026-12-05 08:00:00" });
  await store.create("progress_logs", { task_id: t1.id, user_id: anggota.id, persen: 100, catatan: "selesai", bukti_url: "https://contoh.id/bukti", bukti_file: "f.png", created_at: "2026-12-19 08:00:00" });
  await store.create("progress_logs", { task_id: t2.id, user_id: ketua.id, persen: 50, catatan: "setengah", created_at: "2026-12-16 08:00:00" });
  await store.create("task_history", { task_id: t1.id, waktu: "2026-12-06 08:00:00", diubah_oleh: ketua.id, field: "judul", nilai_lama: "Lama", nilai_baru: "Tugas Satu" });
  for (const [rater, ratee, skor] of [[ketua, anggota, 5], [citra, anggota, 4], [anggota, ketua, 4], [citra, ketua, 5], [ketua, citra, 3], [anggota, citra, 3]]) {
    await store.create("peer_ratings", { project_id: proyek.id, rater_id: rater.id, ratee_id: ratee.id, skor });
  }
  await store.create("admin_audit_logs", { actor_id: admin.id, actor_nama: "Admin", action: "user_role_changed", target_type: "user", target_id: anggota.id, summary: "Mengubah peran", details: { role: "mahasiswa" }, created_at: "2026-12-10 08:00:00" });
  await store.create("admin_audit_logs", { actor_id: admin.id, actor_nama: "Admin", action: "course_created", target_type: "course", target_id: course.id, summary: "Menambahkan mata kuliah", details: null, created_at: "2026-12-11 08:00:00" });
  return { store, admin, dosen, ketua, anggota, citra, course, proyek };
}

test("admin users: filter role + pagination cursor/limit dan pencarian hasil sama, query terproyeksi", async (t) => {
  const { store, admin, ketua, anggota, citra } = await buatData();
  const catatan = [];
  const deps = catatQuery(store, catatan);
  const requireLogin = (req, res, next) => { req.user = admin; next(); };
  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminModule.createRouter({ ...deps, requireLogin }));
  const base = await listen(t, app);

  // Semua mahasiswa tanpa limit (perilaku lama, mis. dropdown).
  let data = await (await fetch(`${base}/api/admin/users?role=mahasiswa`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [ketua.id, anggota.id, citra.id]);
  assert.ok(data.users.every((u) => !("password_hash" in u)));

  // Pagination role: halaman pertama + cursor berikutnya.
  data = await (await fetch(`${base}/api/admin/users?role=mahasiswa&limit=2`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [ketua.id, anggota.id]);
  assert.equal(data.has_more, true);
  assert.equal(data.next_cursor, anggota.id);
  const queryRole = catatan.filter((c) => c.nama === "list" && c.args[0] === "users" && c.args[1]?.[0]?.[0] === "role").at(-1);
  assert.equal(queryRole.args[3].limit, 3, "limit diterapkan di query (limit+1), bukan potong di memori");
  assert.ok(queryRole.args[3].select.includes("nama") && !queryRole.args[3].select.includes("password_hash"));

  data = await (await fetch(`${base}/api/admin/users?role=mahasiswa&limit=2&cursor=${anggota.id}`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [citra.id]);
  assert.equal(data.has_more, false);
  assert.equal(data.next_cursor, null);
  const queryCursor = catatan.filter((c) => c.nama === "list" && c.args[0] === "users").at(-1);
  assert.equal(queryCursor.args[3].startAfter, anggota.id);

  // Pencarian nama/email tetap menemukan hasil yang sama.
  data = await (await fetch(`${base}/api/admin/users?q=budi`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [anggota.id]);
  data = await (await fetch(`${base}/api/admin/users?role=dosen&q=sari`)).json();
  assert.equal(data.users.length, 1);
  assert.equal(data.users[0].nama, "Dr. Sari");

  // Tanpa parameter: semua pengguna terurut id (perilaku lama).
  data = await (await fetch(`${base}/api/admin/users`)).json();
  assert.equal(data.users.length, 5);
  assert.deepEqual(data.users.map((u) => u.id), [...data.users.map((u) => u.id)].sort((a, b) => a - b));

  // Courses + nama dosen; audit logs terurut desc + filter action.
  data = await (await fetch(`${base}/api/admin/courses`)).json();
  assert.equal(data.courses.length, 1);
  assert.equal(data.courses[0].dosen_nama, "Dr. Sari");
  assert.equal(data.courses[0].kode, "IF301");
  data = await (await fetch(`${base}/api/admin/audit-logs?limit=1`)).json();
  assert.equal(data.logs.length, 1);
  assert.equal(data.logs[0].action, "course_created");
  data = await (await fetch(`${base}/api/admin/audit-logs?action=user_role_changed`)).json();
  assert.equal(data.logs.length, 1);
  assert.equal(data.logs[0].summary, "Mengubah peran");
});

test("laporan proyek dan rekap mata kuliah hasil sama dengan proyeksi field", async (t) => {
  const { store, dosen, ketua, course, proyek } = await buatData();
  const catatan = [];
  const deps = catatQuery(store, catatan);
  let activeUser = ketua;
  const requireLogin = (req, res, next) => { req.user = activeUser; next(); };
  const app = express();
  app.use(express.json());
  app.use("/api/projects/:projectId/report", laporanModule.createRouter({ ...deps, requireLogin, limiters: passLimiters(), todayDate: () => "2026-12-17" }));
  app.use("/api/courses", courseReportsModule.createRouter({ ...deps, requireLogin, limiters: passLimiters(), todayDate: () => "2026-12-17" }));
  const base = await listen(t, app);

  const lap = await (await fetch(`${base}/api/projects/${proyek.id}/report`)).json();
  assert.equal(lap.proyek.nama, "Proyek Alpha");
  assert.equal(lap.proyek.jumlah_anggota, 3);
  assert.deepEqual(lap.tugas.map((x) => [x.judul, x.pic_nama, x.persen]), [
    ["Tugas Satu", "Budi Anggota", 100],
    ["Tugas Dua", "Raka Ketua", 50],
  ]);
  assert.equal(lap.kontribusi.anggota.length, 3);
  const budi = lap.kontribusi.anggota.find((a) => a.nama === "Budi Anggota");
  assert.equal(budi.tugas.skor, 100);
  // Ketua adalah penilai Budi dan penilai lain hanya satu: rata-rata
  // disembunyikan aturan anonimitas yang sudah ada.
  assert.equal(budi.penilaian.rata_rata, null);
  assert.equal(budi.penilaian.tersembunyi_anonim, true);
  assert.ok(lap.aktivitas.some((a) => a.jenis === "progres" && a.ringkas.includes("100%")));
  assert.ok(lap.aktivitas.some((a) => a.jenis === "tugas" && a.ringkas.includes("Tugas Satu")));
  assert.ok(lap.aktivitas.some((a) => a.jenis === "anggota"));

  // Semua query koleksi laporan memakai proyeksi.
  const queryLaporan = catatan.filter((c) => ["tasks", "project_members", "peer_ratings", "progress_logs", "task_history"].includes(c.args[0]));
  assert.ok(queryLaporan.length >= 5);
  for (const q of queryLaporan) {
    const opsi = q.nama === "list" ? q.args[3] : q.args[3];
    assert.ok(Array.isArray(opsi?.select) && opsi.select.length > 0, `${q.nama} ${q.args[0]} terproyeksi`);
  }

  activeUser = dosen;
  const rekap = await (await fetch(`${base}/api/courses/${course.id}/report`)).json();
  assert.equal(rekap.course.kode, "IF301");
  assert.equal(rekap.ringkasan.jumlah_proyek, 1);
  assert.equal(rekap.ringkasan.jumlah_mahasiswa, 3);
  assert.equal(rekap.proyek[0].jumlah_tugas, 2);
  assert.equal(rekap.proyek[0].tugas_selesai, 1);
  assert.equal(rekap.mahasiswa.length, 3);
  assert.ok(rekap.mahasiswa.every((m) => m.email && m.nim));
  assert.equal(rekap.mahasiswa.find((m) => m.nama === "Budi Anggota").skor_rekan, 90);

  const mine = await (await fetch(`${base}/api/courses/mine`)).json();
  assert.deepEqual(mine.courses.map((c) => [c.kode, c.jumlah_proyek]), [["IF301", 1]]);

  // Jalur kontribusi langsung (tanpa preloaded) juga sama hasilnya.
  const kontribusi = await hitungKontribusi(proyek.id, { deps: catatQuery(store, []) });
  assert.equal(kontribusi.anggota.length, 3);
  assert.equal(kontribusi.anggota.find((a) => a.nama === "Budi Anggota").tugas.skor, 100);
});

// Indeks komposit role+id belum ter-deploy di produksi -> query terindeks
// gagal FAILED_PRECONDITION. Filter role admin wajib fallback ke query tanpa
// orderBy komposit dengan hasil terlihat identik, bukan 500.
test("admin users filter role: fallback tanpa orderBy saat indeks role+id belum ada", async (t) => {
  const { store, admin, ketua, anggota, citra } = await buatData();
  const catatan = [];
  const deps = catatQuery(store, catatan);
  const listAsli = deps.list;
  let gagalIndeks = true;
  let galatLain = false;
  deps.list = async (nama, filters = [], order = [], opsi = {}) => {
    if (galatLain) throw new Error("Firestore tidak terjangkau");
    const queryTerindeks =
      nama === "users" && filters[0]?.[0] === "role" && order.length > 0;
    if (gagalIndeks && queryTerindeks) {
      const err = new Error("9 FAILED_PRECONDITION: The query requires an index.");
      err.code = 9;
      throw err;
    }
    return listAsli(nama, filters, order, opsi);
  };
  const requireLogin = (req, res, next) => { req.user = admin; next(); };
  const app = express();
  app.use(express.json());
  app.use("/api/admin", adminModule.createRouter({ ...deps, requireLogin }));
  app.use((err, req, res, next) => res.status(500).json({ error: err.message }));
  const base = await listen(t, app);

  // Tanpa limit, halaman pertama, dan cursor berikutnya: identik jalur terindeks.
  let res = await fetch(`${base}/api/admin/users?role=mahasiswa`);
  assert.equal(res.status, 200);
  assert.deepEqual((await res.json()).users.map((u) => u.id), [ketua.id, anggota.id, citra.id]);

  let data = await (await fetch(`${base}/api/admin/users?role=mahasiswa&limit=2`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [ketua.id, anggota.id]);
  assert.equal(data.has_more, true);
  assert.equal(data.next_cursor, anggota.id);

  data = await (await fetch(`${base}/api/admin/users?role=mahasiswa&limit=2&cursor=${anggota.id}`)).json();
  assert.deepEqual(data.users.map((u) => u.id), [citra.id]);
  assert.equal(data.has_more, false);
  assert.equal(data.next_cursor, null);

  // Query fallback benar-benar tanpa orderBy komposit dan tetap terproyeksi.
  const queryFallback = catatan.filter(
    (c) => c.nama === "list" && c.args[0] === "users" && c.args[1]?.[0]?.[0] === "role"
  );
  assert.ok(queryFallback.length >= 3);
  for (const q of queryFallback) {
    assert.deepEqual(q.args[2], [], "fallback tanpa orderBy");
    assert.ok(q.args[3].select.includes("nama") && !q.args[3].select.includes("password_hash"));
  }

  // Galat selain FAILED_PRECONDITION tidak ditelan fallback.
  galatLain = true;
  res = await fetch(`${base}/api/admin/users?role=mahasiswa`);
  assert.equal(res.status, 500);
});
