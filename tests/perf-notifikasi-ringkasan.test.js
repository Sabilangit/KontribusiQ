const assert = require("node:assert/strict");
const test = require("node:test");
const express = require("express");

const { createMockStore, listen } = require("./mock-store.helper");
const dashboardModule = require("../routes/dashboard");
const notificationsModule = require("../routes/notifications");

const noop = (req, res, next) => next();
const passLimiters = () => new Proxy({}, { get: () => noop });
const HARI_INI = "2026-12-17";
const nowParts = () => ({ tanggal: HARI_INI, waktu: "09:00", waktuDetik: "09:00:00", timezone: "UTC" });

// Data contoh: proyek aktif + arsip, tugas terlambat/segera/diam/selesai/legacy,
// tugas individu, dan event tersimpan untuk tiap peran.
async function buatStore() {
  const store = createMockStore();
  const ketua = await store.create("users", { nama: "Raka Ketua", email: "raka@kampus.ac.id", role: "mahasiswa", status: "aktif" });
  const anggota = await store.create("users", { nama: "Budi Anggota", email: "budi@kampus.ac.id", role: "mahasiswa", status: "aktif" });
  const dosen = await store.create("users", { nama: "Dr. Sari", email: "sari@kampus.ac.id", role: "dosen", status: "aktif" });
  const admin = await store.create("users", { nama: "Admin", email: "admin@kampus.ac.id", role: "admin", status: "aktif" });
  const course = await store.create("courses", { kode: "IF301", nama: "RPL", dosen_id: dosen.id, aktif: true });
  const proyek = await store.create("projects", { nama: "Proyek Alpha", deadline: "2026-12-31", status: "aktif", course_id: course.id, created_by: ketua.id });
  const arsip = await store.create("projects", { nama: "Proyek Arsip", deadline: "2026-11-30", status: "arsip", course_id: course.id, created_by: ketua.id });
  for (const p of [proyek, arsip]) {
    await store.put("project_members", store.memberKey(p.id, ketua.id), { project_id: p.id, user_id: ketua.id, peran_proyek: "ketua" });
    await store.put("project_members", store.memberKey(p.id, anggota.id), { project_id: p.id, user_id: anggota.id, peran_proyek: "anggota" });
  }
  const tugas = async (data) => store.create("tasks", { project_id: proyek.id, bobot: 5, status: "sedang_dikerjakan", ...data });
  await tugas({ judul: "Terlambat Budi", pic_id: anggota.id, deadline: "2026-12-15", persen: 40, aktivitas_terakhir: "2026-12-16 08:00:00", created_at: "2026-12-01 08:00:00" });
  await tugas({ judul: "Segera Raka", pic_id: ketua.id, deadline: "2026-12-18", persen: 10, aktivitas_terakhir: "2026-12-17 08:00:00", created_at: "2026-12-01 08:00:00" });
  await tugas({ judul: "Diam Budi", pic_id: anggota.id, deadline: "2027-01-20", persen: 20, aktivitas_terakhir: "2026-12-10 08:00:00", created_at: "2026-12-01 08:00:00" });
  await tugas({ judul: "Selesai Budi", pic_id: anggota.id, deadline: "2026-12-10", persen: 100, aktivitas_terakhir: "2026-12-09 08:00:00", created_at: "2026-12-01 08:00:00" });
  const legacy = await tugas({ judul: "Legacy Raka", pic_id: ketua.id, deadline: "2026-12-16", created_at: "2026-12-01 08:00:00" });
  await store.create("progress_logs", { task_id: legacy.id, user_id: ketua.id, persen: 30, catatan: "jalan", created_at: "2026-12-16 08:00:00" });
  await store.create("tasks", { project_id: arsip.id, judul: "Arsip Terlambat", pic_id: anggota.id, bobot: 5, status: "sedang_dikerjakan", deadline: "2026-12-01", persen: 0, aktivitas_terakhir: "2026-12-01 08:00:00", created_at: "2026-11-01 08:00:00" });

  await store.create("individual_tasks", { user_id: anggota.id, judul: "Individu Terlambat", mata_kuliah: "RPL", status: "belum_dikerjakan", deadline_tanggal: "2026-12-16", deadline_waktu: null });
  await store.create("individual_tasks", { user_id: anggota.id, judul: "Individu Segera", mata_kuliah: "", status: "belum_dikerjakan", deadline_tanggal: "2026-12-17", deadline_waktu: "15:00" });
  await store.create("individual_tasks", { user_id: anggota.id, judul: "Individu Selesai", status: "selesai", deadline_tanggal: "2026-12-16", deadline_waktu: null });

  for (const u of [ketua, anggota, dosen, admin]) {
    await store.create("notification_events", {
      user_id: u.id, project_id: proyek.id, task_id: null, jenis: "anggota_baru",
      pesan: "Anggota baru bergabung.", href: `/proyek/${proyek.id}#anggota`, created_at: "2026-12-17 07:00:00",
    });
    await store.create("notification_events", {
      user_id: u.id, project_id: arsip.id, task_id: null, jenis: "komentar",
      pesan: "Komentar di proyek arsip.", href: `/proyek/${arsip.id}#tugas`, created_at: "2026-12-17 07:30:00",
    });
  }
  await store.put("notification_states", String(anggota.id), {
    user_id: anggota.id,
    read_keys: [`proj:${proyek.id}:task:1:terlambat`],
    updated_at: "2026-12-17 08:00:00",
  });
  return { store, ketua, anggota, dosen, admin };
}

test("endpoint ringkasan notifikasi identik dengan dashboard untuk mahasiswa/ketua/dosen/admin", async (t) => {
  const { store, ketua, anggota, dosen, admin } = await buatStore();
  let activeUser = anggota;
  const requireLogin = (req, res, next) => { req.user = activeUser; next(); };
  const deps = { ...store, todayDate: () => HARI_INI, nowParts, requireLogin, limiters: passLimiters() };
  const app = express();
  app.use(express.json());
  app.use("/api/dashboard", dashboardModule.createRouter(deps));
  app.use("/api/notifications", notificationsModule.createRouter(deps));
  const base = await listen(t, app);

  for (const [label, user] of [["anggota", anggota], ["ketua", ketua], ["dosen", dosen], ["admin", admin]]) {
    activeUser = user;
    const dash = await (await fetch(`${base}/api/dashboard`)).json();
    const ringkas = await (await fetch(`${base}/api/notifications/ringkasan`)).json();
    assert.deepEqual(ringkas.notifikasi, dash.notifikasi, `notifikasi ${label} identik`);
    assert.deepEqual(ringkas.notifikasi_dibaca, dash.notifikasi_dibaca, `status dibaca ${label} identik`);
    const dibaca = new Set(ringkas.notifikasi_dibaca);
    const belum = ringkas.notifikasi.filter((n) => !dibaca.has(notificationsModule.kunciNotifikasi(n))).length;
    assert.equal(ringkas.jumlah_belum_dibaca, belum, `jumlah belum dibaca ${label}`);
    assert.ok(ringkas.notifikasi.length > 0, `${label} punya notifikasi contoh`);
    // Muatan ringkasan tidak membawa data dashboard lain.
    assert.deepEqual(Object.keys(ringkas).sort(), ["jumlah_belum_dibaca", "notifikasi", "notifikasi_dibaca"]);
  }

  // Admin ikut menerima notifikasi tugas (perilaku PR #14 dipertahankan).
  activeUser = admin;
  const ringkasAdmin = await (await fetch(`${base}/api/notifications/ringkasan`)).json();
  assert.ok(ringkasAdmin.notifikasi.some((n) => n.jenis === "terlambat" && n.pesan.includes("Budi Anggota")));
  // Anggota tidak melihat tugas milik ketua; ketua melihat tugas anggotanya.
  activeUser = anggota;
  const ringkasAnggota = await (await fetch(`${base}/api/notifications/ringkasan`)).json();
  assert.ok(!ringkasAnggota.notifikasi.some((n) => n.pesan.includes("Segera Raka")));
  assert.ok(ringkasAnggota.notifikasi.some((n) => n.sumber === "tugas_individu"));
  activeUser = ketua;
  const ringkasKetua = await (await fetch(`${base}/api/notifications/ringkasan`)).json();
  assert.ok(ringkasKetua.notifikasi.some((n) => n.pesan.includes("Terlambat Budi")));
});

test("jalur ringkasan tidak membaca daftar anggota proyek dan muatannya lebih kecil dari dashboard", async (t) => {
  const { store, anggota } = await buatStore();
  const requireLogin = (req, res, next) => { req.user = anggota; next(); };
  const deps = { ...store, todayDate: () => HARI_INI, nowParts, requireLogin, limiters: passLimiters() };
  const app = express();
  app.use(express.json());
  app.use("/api/dashboard", dashboardModule.createRouter(deps));
  app.use("/api/notifications", notificationsModule.createRouter(deps));
  const base = await listen(t, app);

  const sebelumDash = { ...store.reads };
  const dashTeks = await (await fetch(`${base}/api/dashboard`)).text();
  const bacaDash = Object.fromEntries(
    Object.entries(store.reads).map(([k, v]) => [k, v - (sebelumDash[k] || 0)])
  );

  const sebelumRingkas = { ...store.reads };
  const ringkasTeks = await (await fetch(`${base}/api/notifications/ringkasan`)).text();
  const bacaRingkas = Object.fromEntries(
    Object.entries(store.reads).map(([k, v]) => [k, v - (sebelumRingkas[k] || 0)])
  );

  // Dashboard membaca project_members dua kali (akses + jumlah anggota);
  // ringkasan hanya sekali (akses mahasiswa).
  assert.ok((bacaDash.project_members || 0) > (bacaRingkas.project_members || 0),
    `project_members dashboard=${bacaDash.project_members} ringkasan=${bacaRingkas.project_members}`);
  t.diagnostic(`muatan dashboard=${dashTeks.length}B ringkasan=${ringkasTeks.length}B; bacaan dashboard=${JSON.stringify(bacaDash)} ringkasan=${JSON.stringify(bacaRingkas)}`);
  assert.ok(ringkasTeks.length < dashTeks.length,
    `muatan ringkasan ${ringkasTeks.length}B < dashboard ${dashTeks.length}B`);
});
