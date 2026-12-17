const express = require("express");
const ExcelJS = require("exceljs");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { isProjectArchived } = require("../lib/access");
const { isUtAdminUser, isAdminSandboxEntity } = require("../lib/ut-sandbox");
const { hitungKontribusi: defaultHitungKontribusi, hasCompleteTaskProgress } = require("../lib/skor");
const { sanitizeExcelCell } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");

const LABEL_REVIEW = {
  belum_ditinjau: "Belum ditinjau",
  perlu_revisi: "Perlu revisi",
  disetujui: "Disetujui",
};
const bulat1 = (x) => Math.round(x * 10) / 10;

async function susunRekapMataKuliah(
  course,
  { viewer = null, deps = store, hitungKontribusi = defaultHitungKontribusi } = {}
) {
  const hariIni = (deps.todayDate || store.todayDate)();
  const [projects, dosen] = await Promise.all([
    deps.list("projects", [["course_id", "==", course.id]], [], {
      select: ["id", "nama", "status", "deadline", "review_status", "review_note", "reviewed_at", "course_id"],
    }),
    course.dosen_id ? deps.get("users", course.dosen_id) : Promise.resolve(null),
  ]);
  projects.sort((a, b) => String(a.nama || "").localeCompare(String(b.nama || "")) || a.id - b.id);
  const projectIds = projects.map((p) => p.id);

  const [allTasks, allMemberships, allRatings] = projectIds.length
    ? await Promise.all([
        deps.listIn("tasks", "project_id", projectIds, {
          select: ["id", "project_id", "pic_id", "bobot", "deadline", "status", "persen", "completed_at", "aktivitas_terakhir", "created_at"],
        }),
        deps.listIn("project_members", "project_id", projectIds, {
          select: ["id", "project_id", "user_id", "peran_proyek", "joined_at"],
        }),
        deps.listIn("peer_ratings", "project_id", projectIds, {
          select: ["id", "project_id", "rater_id", "ratee_id", "skor", "rubrik", "catatan"],
        }),
      ])
    : [[], [], []];

  const legacyTaskIds = allTasks.filter((t) => !hasCompleteTaskProgress(t)).map((t) => t.id);
  const [allLogs, userMap] = await Promise.all([
    legacyTaskIds.length
      ? deps.listIn("progress_logs", "task_id", legacyTaskIds, {
          select: ["id", "task_id", "persen", "created_at"],
        })
      : Promise.resolve([]),
    deps.getMany(
      "users",
      [...allMemberships.map((m) => m.user_id), ...allTasks.map((t) => t.pic_id)],
      { select: ["id", "nama", "email", "nim"] }
    ),
  ]);

  const progressByTask = new Map();
  for (const log of allLogs) {
    if (!progressByTask.has(log.task_id)) progressByTask.set(log.task_id, []);
    progressByTask.get(log.task_id).push(log);
  }
  for (const logs of progressByTask.values()) logs.sort((a, b) => a.id - b.id);

  const tasksByProject = new Map();
  for (const t of allTasks) {
    if (!tasksByProject.has(t.project_id)) tasksByProject.set(t.project_id, []);
    tasksByProject.get(t.project_id).push(t);
  }
  const membersByProject = new Map();
  for (const m of allMemberships) {
    if (!membersByProject.has(m.project_id)) membersByProject.set(m.project_id, []);
    membersByProject.get(m.project_id).push(m);
  }
  const ratingsByProject = new Map();
  for (const r of allRatings) {
    if (!ratingsByProject.has(r.project_id)) ratingsByProject.set(r.project_id, []);
    ratingsByProject.get(r.project_id).push(r);
  }

  const rekapProyek = [];
  const rekapMahasiswa = [];
  const uniqueStudentIds = new Set();

  for (const project of projects) {
    const pTasks = tasksByProject.get(project.id) || [];
    const pMembers = membersByProject.get(project.id) || [];
    const pRatings = ratingsByProject.get(project.id) || [];

    const totalBobot = pTasks.reduce((s, t) => s + (Number(t.bobot) || 0), 0);
    let weightedSum = 0;
    let tugasSelesai = 0;
    let tugasTerlambat = 0;
    for (const t of pTasks) {
      const logs = progressByTask.get(t.id) || [];
      const latest = logs.length ? logs[logs.length - 1] : null;
      const persen = typeof t.persen === "number" ? t.persen : latest ? latest.persen : 0;
      weightedSum += (Number(t.bobot) || 0) * persen;
      if (persen >= 100) tugasSelesai++;
      else if (t.deadline && t.deadline < hariIni) tugasTerlambat++;
    }
    const progresPersen = totalBobot > 0 ? bulat1(weightedSum / totalBobot) : null;
    const reviewStatus = LABEL_REVIEW[project.review_status] ? project.review_status : "belum_ditinjau";

    rekapProyek.push({
      id: project.id,
      nama: project.nama,
      status: isProjectArchived(project) ? "arsip" : "aktif",
      deadline: project.deadline || null,
      review_status: reviewStatus,
      review_note: project.review_note || null,
      reviewed_at: project.reviewed_at || null,
      jumlah_anggota: pMembers.length,
      jumlah_tugas: pTasks.length,
      tugas_selesai: tugasSelesai,
      tugas_terlambat: tugasTerlambat,
      progres_persen: progresPersen,
    });

    const kontribusi = await hitungKontribusi(project.id, {
      viewer,
      deps,
      preloaded: {
        memberships: pMembers,
        tasks: pTasks,
        ratings: pRatings,
        progressByTask,
        userMap,
        hariIni,
      },
    });

    for (const row of kontribusi.anggota || []) {
      const studentId = row.id ?? row.user_id;
      if (studentId !== undefined && studentId !== null) uniqueStudentIds.add(studentId);
      const u = userMap.get(studentId);
      const penilaian = row.penilaian || {};
      const skorTugas = row.tugas && row.tugas.skor !== undefined ? row.tugas.skor : (row.skor_tugas ?? null);
      const skorKetepatan = row.waktu && row.waktu.skor !== undefined ? row.waktu.skor : (row.skor_ketepatan ?? null);
      const skorRekan = penilaian.skor !== undefined ? penilaian.skor : (row.skor_rekan ?? null);
      const jumlahPenilai = penilaian.jumlah_penilai !== undefined ? penilaian.jumlah_penilai : (row.jumlah_penilai ?? null);
      const tersembunyiAnonim = Boolean(penilaian.tersembunyi_anonim ?? row.tersembunyi_anonim);
      const perluDiperiksa = Boolean(penilaian.perlu_diperiksa ?? row.perlu_diperiksa);
      const skorAkhir = row.skor_total !== undefined ? row.skor_total : (row.skor_akhir ?? null);
      const label = row.label || (row.lengkap ? "Lengkap" : "Data belum lengkap");
      rekapMahasiswa.push({
        project_id: project.id,
        project_nama: project.nama,
        review_status: reviewStatus,
        user_id: studentId,
        nama: row.nama,
        email: u ? u.email : "",
        nim: u && u.nim ? u.nim : "",
        peran_proyek: row.peran_proyek,
        skor_akhir: skorAkhir,
        skor_tugas: skorTugas,
        skor_ketepatan: skorKetepatan,
        skor_rekan: skorRekan,
        jumlah_penilai: jumlahPenilai,
        tersembunyi_anonim: tersembunyiAnonim,
        perlu_diperiksa: perluDiperiksa,
        label,
      });
    }
  }

  const proyekBerprogres = rekapProyek.filter((p) => typeof p.progres_persen === "number");
  const rataProgres = proyekBerprogres.length
    ? bulat1(proyekBerprogres.reduce((s, p) => s + p.progres_persen, 0) / proyekBerprogres.length)
    : null;

  return {
    course: {
      id: course.id,
      kode: course.kode || "",
      nama: course.nama || "",
      semester: course.semester || null,
      tahun: course.tahun || null,
      dosen_nama: dosen ? dosen.nama : null,
    },
    hari_ini: hariIni,
    ringkasan: {
      jumlah_proyek: rekapProyek.length,
      jumlah_mahasiswa: uniqueStudentIds.size,
      rata_progres: rataProgres,
      jumlah_disetujui: rekapProyek.filter((p) => p.review_status === "disetujui").length,
      jumlah_perlu_revisi: rekapProyek.filter((p) => p.review_status === "perlu_revisi").length,
    },
    proyek: rekapProyek,
    mahasiswa: rekapMahasiswa,
  };
}

function tulisExcelRekapMataKuliah(rekap, res) {
  const wb = new ExcelJS.Workbook();
  const s = (v) => sanitizeExcelCell(v);
  const gayaHeader = (row) => {
    row.font = { bold: true };
    row.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE2E8F0" } };
    });
  };

  const shInfo = wb.addWorksheet("Ringkasan Mata Kuliah");
  shInfo.columns = [{ width: 28 }, { width: 52 }];
  shInfo.addRow(["Rekap Kontribusi Mata Kuliah — KontribusiQ"]).font = { bold: true, size: 13 };
  shInfo.addRow(["Kode Mata Kuliah", s(rekap.course.kode || "-")]);
  shInfo.addRow(["Nama Mata Kuliah", s(rekap.course.nama || "-")]);
  shInfo.addRow(["Semester / Tahun", s([rekap.course.semester, rekap.course.tahun].filter(Boolean).join(" ") || "-")]);
  shInfo.addRow(["Dosen Pengampu", s(rekap.course.dosen_nama || "-")]);
  shInfo.addRow(["Tanggal Rekap", s(rekap.hari_ini)]);
  shInfo.addRow([]);
  shInfo.addRow(["Jumlah Kelompok / Proyek", rekap.ringkasan.jumlah_proyek]);
  shInfo.addRow(["Jumlah Mahasiswa Unik", rekap.ringkasan.jumlah_mahasiswa]);
  shInfo.addRow([
    "Rata-rata Progres Proyek (%)",
    rekap.ringkasan.rata_progres === null ? "-" : rekap.ringkasan.rata_progres,
  ]);
  shInfo.addRow(["Proyek Disetujui", rekap.ringkasan.jumlah_disetujui]);
  shInfo.addRow(["Proyek Perlu Revisi", rekap.ringkasan.jumlah_perlu_revisi]);
  shInfo.addRow([]);
  shInfo.addRow(["Catatan", "Skor 40/20/40 adalah rekomendasi kontribusi; keputusan nilai akhir tetap pada dosen."]);

  const shProyek = wb.addWorksheet("Rekap Kelompok");
  shProyek.columns = [
    { width: 28 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 42 },
  ];
  gayaHeader(
    shProyek.addRow([
      "Nama Proyek",
      "Status",
      "Deadline",
      "Anggota",
      "Tugas Selesai",
      "Terlambat",
      "Progres (%)",
      "Status Tinjauan",
      "Catatan Dosen",
    ])
  );
  for (const p of rekap.proyek) {
    shProyek.addRow([
      s(p.nama),
      p.status === "arsip" ? "Arsip" : "Aktif",
      s(p.deadline || "-"),
      p.jumlah_anggota,
      `${p.tugas_selesai}/${p.jumlah_tugas}`,
      p.tugas_terlambat,
      p.progres_persen === null ? "-" : p.progres_persen,
      s(LABEL_REVIEW[p.review_status] || "Belum ditinjau"),
      s(p.review_note || "-"),
    ]);
  }

  const shMhs = wb.addWorksheet("Kontribusi Mahasiswa");
  shMhs.columns = [
    { width: 26 },
    { width: 24 },
    { width: 16 },
    { width: 28 },
    { width: 12 },
    { width: 14 },
    { width: 14 },
    { width: 14 },
    { width: 18 },
    { width: 14 },
    { width: 18 },
  ];
  gayaHeader(
    shMhs.addRow([
      "Proyek",
      "Nama Mahasiswa",
      "NIM",
      "Email",
      "Peran",
      "Skor Tugas",
      "Ketepatan",
      "Rekan",
      "Jumlah Penilai",
      "Skor Akhir",
      "Keterangan",
    ])
  );
  for (const m of rekap.mahasiswa) {
    const rekanVal = m.tersembunyi_anonim
      ? "Disembunyikan (anonim)"
      : m.skor_rekan !== null && m.skor_rekan !== undefined
        ? m.skor_rekan
        : "-";
    shMhs.addRow([
      s(m.project_nama),
      s(m.nama),
      s(m.nim || "-"),
      s(m.email || "-"),
      s(m.peran_proyek === "ketua" ? "Ketua" : "Anggota"),
      m.skor_tugas !== null && m.skor_tugas !== undefined ? m.skor_tugas : "-",
      m.skor_ketepatan !== null && m.skor_ketepatan !== undefined ? m.skor_ketepatan : "-",
      rekanVal,
      m.jumlah_penilai || 0,
      m.skor_akhir !== null && m.skor_akhir !== undefined ? m.skor_akhir : "-",
      s(m.perlu_diperiksa ? `${m.label} (Perlu diperiksa)` : m.label || "-"),
    ]);
  }

  const safeSlug = String(rekap.course.kode || `mk-${rekap.course.id}`)
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || `mk-${rekap.course.id}`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="rekap-mk-${safeSlug}.xlsx"`);
  return wb.xlsx.write(res).then(() => res.end());
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  validId = store.validId,
  todayDate = store.todayDate,
  hitungKontribusi = defaultHitungKontribusi,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const deps = { get, getMany, list, listIn, validId, todayDate };
  const router = express.Router();
  router.use(requireLogin);

  async function resolveCourseAccess(req, res) {
    if (req.user.role !== "dosen" && req.user.role !== "admin") {
      res.status(403).json({ error: "Rekap mata kuliah hanya dapat diakses oleh dosen pengampu atau admin." });
      return null;
    }
    const courseId = validId(req.params.courseId);
    if (!courseId) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return null;
    }
    const course = await get("courses", courseId);
    if (!course) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return null;
    }
    if (req.user.role === "dosen" && course.dosen_id !== req.user.id) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return null;
    }
    if (isUtAdminUser(req.user) && !isAdminSandboxEntity(course)) {
      res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
      return null;
    }
    return course;
  }

  router.get("/mine", limiters.reportViewUser, async (req, res) => {
    if (req.user.role !== "dosen" && req.user.role !== "admin") {
      return res.status(403).json({ error: "Hanya dosen dan admin yang dapat melihat daftar mata kuliah ini." });
    }
    const fieldCourse = ["id", "kode", "nama", "semester", "tahun", "aktif", "ut_sandbox_scope"];
    const rawCourses =
      req.user.role === "admin"
        ? await list("courses", [], [], { select: fieldCourse })
        : await list("courses", [["dosen_id", "==", req.user.id]], [], { select: fieldCourse });
    const courses = isUtAdminUser(req.user) ? rawCourses.filter(isAdminSandboxEntity) : rawCourses;
    const courseIds = courses.map((c) => c.id);
    // Hanya menghitung proyek per mata kuliah: cukup id + course_id.
    const projects = courseIds.length
      ? await listIn("projects", "course_id", courseIds, { select: ["id", "course_id"] })
      : [];
    const countMap = new Map();
    for (const p of projects) {
      countMap.set(p.course_id, (countMap.get(p.course_id) || 0) + 1);
    }
    const items = courses
      .sort((a, b) => String(a.kode || "").localeCompare(String(b.kode || "")) || a.id - b.id)
      .map((c) => ({
        id: c.id,
        kode: c.kode || "",
        nama: c.nama || "",
        semester: c.semester || null,
        tahun: c.tahun || null,
        aktif: c.aktif !== false,
        jumlah_proyek: countMap.get(c.id) || 0,
      }));
    res.json({ courses: items });
  });

  router.get("/:courseId/report", limiters.reportViewUser, async (req, res) => {
    const course = await resolveCourseAccess(req, res);
    if (!course) return;
    const rekap = await susunRekapMataKuliah(course, { viewer: req.user, deps, hitungKontribusi });
    res.json(rekap);
  });

  router.get("/:courseId/report/excel", limiters.reportExportUser, async (req, res) => {
    const course = await resolveCourseAccess(req, res);
    if (!course) return;
    const rekap = await susunRekapMataKuliah(course, { viewer: req.user, deps, hitungKontribusi });
    await tulisExcelRekapMataKuliah(rekap, res);
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.susunRekapMataKuliah = susunRekapMataKuliah;
module.exports = router;
