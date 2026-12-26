const express = require("express");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getProjectAccess, canViewReport } = require("../lib/access");
const { hitungKontribusi: defaultHitungKontribusi } = require("../lib/skor");
const { createAppLimiters } = require("../lib/rate-limit");
const { tulisPdf } = require("../lib/laporan-pdf");
const { bangunWorkbook, tulisExcel } = require("../lib/laporan-excel");

async function susunLaporan(project, { viewer = null, deps = store, hitungKontribusi = defaultHitungKontribusi } = {}) {
  const projectId = project.id;
  // Proyeksi field: laporan memuat seluruh aktivitas proyek (perilaku
  // dipertahankan), tetapi hanya field yang dipakai perhitungan/respons.
  const [allTasks, memberships, ratings, course] = await Promise.all([
    deps.list("tasks", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "judul", "deskripsi", "bobot", "deadline", "status", "pic_id", "persen", "completed_at", "aktivitas_terakhir", "created_at"],
    }),
    deps.list("project_members", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "user_id", "peran_proyek", "joined_at"],
    }),
    deps.list("peer_ratings", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "rater_id", "ratee_id", "skor", "rubrik", "catatan"],
    }),
    project.course_id ? deps.get("courses", project.course_id) : Promise.resolve(null),
  ]);
  const hariIni = (deps.todayDate || store.todayDate)();
  allTasks.sort(
    (a, b) =>
      Number(a.deadline === null) - Number(b.deadline === null) ||
      String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
      a.id - b.id
  );
  const taskIds = allTasks.map((t) => t.id);
  const [allLogs, allHistory] = await Promise.all([
    taskIds.length
      ? deps.listIn("progress_logs", "task_id", taskIds, {
          select: ["id", "task_id", "user_id", "persen", "catatan", "bukti_url", "bukti_file", "created_at"],
        })
      : Promise.resolve([]),
    taskIds.length
      ? deps.listIn("task_history", "task_id", taskIds, {
          select: ["id", "task_id", "waktu", "diubah_oleh", "field", "nilai_lama", "nilai_baru"],
        })
      : Promise.resolve([]),
  ]);

  const userIds = [
    ...memberships.map((m) => m.user_id),
    ...allTasks.map((t) => t.pic_id),
    ...allLogs.map((l) => l.user_id),
    ...allHistory.map((h) => h.diubah_oleh),
  ];
  const userMap = await deps.getMany("users", userIds, { select: ["id", "nama"] });

  const progressByTask = new Map();
  for (const log of allLogs) {
    if (!progressByTask.has(log.task_id)) progressByTask.set(log.task_id, []);
    progressByTask.get(log.task_id).push(log);
  }
  for (const logs of progressByTask.values()) logs.sort((a, b) => a.id - b.id);

  const historyByTask = new Map();
  for (const item of allHistory) {
    if (!historyByTask.has(item.task_id)) historyByTask.set(item.task_id, []);
    historyByTask.get(item.task_id).push(item);
  }

  const kontribusi = await hitungKontribusi(projectId, {
    viewer,
    deps,
    preloaded: { memberships, tasks: allTasks, ratings, progressByTask, userMap, hariIni },
  });

  const tugas = allTasks.map((task) => {
    const logs = progressByTask.get(task.id) || [];
    const latest = logs.length ? logs[logs.length - 1] : null;
    return {
      judul: task.judul,
      deskripsi: task.deskripsi,
      bobot: task.bobot,
      deadline: task.deadline,
      status: task.status,
      pic_nama: userMap.get(task.pic_id)?.nama || "?",
      persen: latest ? latest.persen : 0,
    };
  });

  const progres = allTasks.flatMap((task) =>
    (progressByTask.get(task.id) || []).map((log) => ({
      waktu: log.created_at,
      oleh: userMap.get(log.user_id)?.nama || "?",
      tugas: task.judul,
      persen: log.persen,
      catatan: log.catatan,
      bukti_url: log.bukti_url,
      ada_screenshot: Boolean(log.bukti_file),
    }))
  );

  const perubahan = allTasks.flatMap((task) =>
    (historyByTask.get(task.id) || []).map((item) => ({
      waktu: item.waktu,
      oleh: userMap.get(item.diubah_oleh)?.nama || "?",
      tugas: task.judul,
      field: item.field,
      nilai_lama: item.nilai_lama,
      nilai_baru: item.nilai_baru,
    }))
  );

  const anggotaYangBergabung = memberships
    .map((membership) => {
      const user = userMap.get(membership.user_id);
      return user
        ? { waktu: membership.joined_at, nama: user.nama, peran_proyek: membership.peran_proyek }
        : null;
    })
    .filter(Boolean);

  // Riwayat aktivitas. Penilaian rekan sengaja tidak dimasukkan (anonim).
  const aktivitas = [];
  for (const l of progres) {
    let ringkas = `${l.persen}% - ${l.catatan}`;
    if (l.bukti_url) ringkas += ` (bukti: ${l.bukti_url})`;
    if (l.ada_screenshot) ringkas += " [ada screenshot]";
    aktivitas.push({
      waktu: l.waktu,
      jenis: "progres",
      oleh: l.oleh,
      tugas: l.tugas,
      ringkas,
      persen: l.persen,
      catatan: l.catatan || "",
      bukti_url: l.bukti_url || null,
      ada_screenshot: Boolean(l.ada_screenshot),
    });
  }
  for (const h of perubahan) {
    const ringkas =
      h.field === "dibuat"
        ? `membuat tugas: ${h.nilai_baru}`
        : `mengubah ${h.field} dari "${h.nilai_lama || "(kosong)"}" menjadi "${h.nilai_baru || "(kosong)"}"`;
    aktivitas.push({
      waktu: h.waktu,
      jenis: "tugas",
      oleh: h.oleh,
      tugas: h.tugas,
      ringkas,
      field: h.field,
      nilai_lama: h.nilai_lama ?? null,
      nilai_baru: h.nilai_baru ?? null,
    });
  }
  for (const m of anggotaYangBergabung) {
    aktivitas.push({
      waktu: m.waktu,
      jenis: "anggota",
      oleh: null,
      tugas: null,
      ringkas: `${m.nama} bergabung sebagai ${m.peran_proyek}`,
      anggota_nama: m.nama,
      peran_proyek: m.peran_proyek,
    });
  }
  aktivitas.sort((x, y) => String(y.waktu || "").localeCompare(String(x.waktu || "")));

  const mataKuliahLabel = course ? [course.kode, course.nama].filter(Boolean).join(" - ") || null : null;

  return {
    proyek: {
      id: project.id,
      nama: project.nama,
      deskripsi: project.deskripsi,
      deadline: project.deadline,
      mata_kuliah: mataKuliahLabel,
      review_status: project.review_status || "belum_ditinjau",
      review_note: project.review_note || null,
      reviewed_at: project.reviewed_at || null,
      reviewed_by_nama: project.reviewed_by_nama || null,
      jumlah_anggota: kontribusi.anggota.length,
    },
    dicetak: hariIni,
    kontribusi,
    tugas,
    aktivitas,
  };
}

function namaBerkas(proyek, ekstensi) {
  const slug =
    String((proyek && proyek.nama) || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "proyek";
  return `laporan-${proyek.id}-${slug}.${ekstensi}`;
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  validId = store.validId,
  getMember = store.getMember,
  todayDate = store.todayDate,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
  hitungKontribusi = defaultHitungKontribusi,
} = {}) {
  const deps = { get, getMany, list, listIn, validId, getMember, todayDate };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  async function ambilLaporan(req, res) {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) {
      res.status(404).json({ error: "Proyek tidak ditemukan." });
      return null;
    }
    if (!canViewReport(akses, req.user)) {
      res.status(403).json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan." });
      return null;
    }
    const viewer = { id: req.user.id, role: req.user.role, peranProyek: akses.peranProyek };
    return susunLaporan(akses.project, { viewer, deps, hitungKontribusi });
  }

  router.get("/", limiters.reportViewUser, async (req, res) => {
    const lap = await ambilLaporan(req, res);
    if (lap) res.json(lap);
  });

  router.get("/pdf", limiters.reportExportUser, async (req, res) => {
    const lap = await ambilLaporan(req, res);
    if (!lap) return;
    try {
      res.setHeader("Content-Type", "application/pdf");
      res.setHeader("Content-Disposition", `attachment; filename="${namaBerkas(lap.proyek, "pdf")}"`);
      tulisPdf(res, lap);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) {
        res.removeHeader("Content-Disposition");
        res.status(500).json({ error: "Gagal membuat PDF." });
      } else {
        res.end();
      }
    }
  });

  router.get("/excel", limiters.reportExportUser, async (req, res) => {
    const lap = await ambilLaporan(req, res);
    if (!lap) return;
    try {
      res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
      res.setHeader("Content-Disposition", `attachment; filename="${namaBerkas(lap.proyek, "xlsx")}"`);
      await tulisExcel(res, lap);
    } catch (e) {
      console.error(e);
      if (!res.headersSent) {
        res.removeHeader("Content-Disposition");
        res.status(500).json({ error: "Gagal membuat file Excel." });
      } else {
        res.end();
      }
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.susunLaporan = susunLaporan;
router.tulisPdf = tulisPdf;
router.tulisExcel = tulisExcel;
router.bangunWorkbook = bangunWorkbook;
module.exports = router;