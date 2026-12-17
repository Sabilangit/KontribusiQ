const express = require("express");
const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getProjectAccess, canViewReport } = require("../lib/access");
const { hitungKontribusi: defaultHitungKontribusi } = require("../lib/skor");
const { sanitizeExcelCell } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");

const LABEL_STATUS = {
  belum_dimulai: "Belum dimulai",
  sedang_dikerjakan: "Sedang dikerjakan",
  selesai: "Selesai",
};
const LABEL_JENIS = { progres: "Progres", tugas: "Tugas", anggota: "Anggota" };
const MAKS_PDF = 100;
const MAKS_PDF_TUGAS = 200;
const MAKS_EXCEL_AKTIVITAS = 5000;

async function susunLaporan(project, { viewer = null, deps = store, hitungKontribusi = defaultHitungKontribusi } = {}) {
  const projectId = project.id;
  // Proyeksi field: laporan memuat seluruh aktivitas proyek (perilaku
  // dipertahankan), tetapi hanya field yang dipakai perhitungan/respons.
  const [allTasks, memberships, ratings] = await Promise.all([
    deps.list("tasks", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "judul", "deskripsi", "bobot", "deadline", "status", "pic_id", "persen", "completed_at", "aktivitas_terakhir", "created_at"],
    }),
    deps.list("project_members", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "user_id", "peran_proyek", "joined_at"],
    }),
    deps.list("peer_ratings", [["project_id", "==", projectId]], [], {
      select: ["id", "project_id", "rater_id", "ratee_id", "skor", "rubrik", "catatan"],
    }),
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
    aktivitas.push({ waktu: l.waktu, jenis: "progres", oleh: l.oleh, tugas: l.tugas, ringkas });
  }
  for (const h of perubahan) {
    const ringkas =
      h.field === "dibuat"
        ? `membuat tugas: ${h.nilai_baru}`
        : `mengubah ${h.field} dari "${h.nilai_lama || "(kosong)"}" menjadi "${h.nilai_baru || "(kosong)"}"`;
    aktivitas.push({ waktu: h.waktu, jenis: "tugas", oleh: h.oleh, tugas: h.tugas, ringkas });
  }
  for (const m of anggotaYangBergabung) {
    aktivitas.push({
      waktu: m.waktu,
      jenis: "anggota",
      oleh: null,
      tugas: null,
      ringkas: `${m.nama} bergabung sebagai ${m.peran_proyek}`,
    });
  }
  aktivitas.sort((x, y) => String(y.waktu || "").localeCompare(String(x.waktu || "")));

  return {
    proyek: {
      id: project.id,
      nama: project.nama,
      deskripsi: project.deskripsi,
      deadline: project.deadline,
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

// PDFKit memakai font bawaan: ganti karakter di luar Latin-1 dengan "?".
function pdfTeks(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}
const angka = (x) => (x === null || x === undefined ? "-" : String(x));

function tulisPdf(res, lap, { docFactory } = {}) {
  const doc = docFactory
    ? docFactory()
    : new PDFDocument({
        size: "A4",
        margin: 40,
        info: { Title: pdfTeks("Laporan Kontribusi - " + lap.proyek.nama), Author: "KontribusiQ" },
      });

  doc.on("error", (err) => {
    console.error("Gagal membuat stream PDF:", err);
    if (!res.headersSent) res.status(500).json({ error: "Gagal membuat PDF." });
    else if (!res.writableEnded) res.end();
  });

  doc.pipe(res);

  const bagian = (judul) => {
    doc.moveDown(0.9);
    doc.font("Helvetica-Bold").fontSize(12).fillColor("#0b1f4d").text(judul);
    doc.moveDown(0.3);
    doc.fillColor("#000000").font("Helvetica").fontSize(10);
  };

  doc.font("Helvetica-Bold").fontSize(18).text("Laporan Kontribusi Proyek");
  doc.moveDown(0.3);
  doc.fontSize(14).text(pdfTeks(lap.proyek.nama));
  doc.font("Helvetica").fontSize(10).fillColor("#555555");
  doc.text(
    `Dicetak: ${lap.dicetak}   |   Deadline proyek: ${lap.proyek.deadline || "-"}   |   Anggota: ${lap.proyek.jumlah_anggota}`
  );
  if (lap.proyek.deskripsi) doc.text(pdfTeks(lap.proyek.deskripsi));
  doc.moveDown(0.6);
  doc.font("Helvetica-Oblique").fontSize(9).fillColor("#000000").text(pdfTeks(lap.kontribusi.catatan));

  bagian("Skor Kontribusi (bobot: tugas 40%, ketepatan waktu 20%, penilaian rekan 40%)");
  lap.kontribusi.anggota.forEach((a, i) => {
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text(`${i + 1}. ${pdfTeks(a.nama)} (${a.peran_proyek})  -  Skor total: ${angka(a.skor_total)}`);
    doc.font("Helvetica").fontSize(9);
    const ketNilai = a.penilaian.tersembunyi_anonim
      ? "disembunyikan untuk menjaga anonimitas"
      : a.penilaian.rata_rata === null
        ? `${a.penilaian.jumlah_penilai} penilai, belum cukup`
        : `rata-rata ${a.penilaian.rata_rata} dari 5, ${a.penilaian.jumlah_penilai} penilai`;
    doc.text(
      `    Tugas: ${angka(a.tugas.skor)} (${a.tugas.jumlah} tugas)   |   Ketepatan waktu: ${angka(a.waktu.skor)} (${a.waktu.tepat} tepat, ${a.waktu.terlambat} terlambat)   |   Penilaian rekan: ${angka(a.penilaian.skor)} (${ketNilai})`
    );
    if (a.penilaian.rubrik_rata_rata) {
      const rb = a.penilaian.rubrik_rata_rata;
      doc.fillColor("#334155").text(
        `    Rubrik rekan: Kualitas ${angka(rb.kualitas)}/5  |  Komunikasi ${angka(rb.komunikasi)}/5  |  Tanggung jawab ${angka(rb.tanggung_jawab)}/5`
      ).fillColor("#000000");
    }
    if (Array.isArray(a.penilaian.catatan_anonim) && a.penilaian.catatan_anonim.length) {
      doc.fillColor("#334155").text(
        `    Catatan rekan (anonim): ${a.penilaian.catatan_anonim.map((c) => `"${pdfTeks(c)}"`).join(" ; ")}`
      ).fillColor("#000000");
    }
    if (a.penilaian.perlu_diperiksa) {
      doc.fillColor("#b9770e").text("    PERLU DIPERIKSA: penilaian rekan sangat berbeda satu sama lain.").fillColor("#000000");
    }
    if (a.tugas.jumlah === 0) {
      doc.fillColor("#555555").text("    Belum punya tugas sebagai PIC.").fillColor("#000000");
    }
    if (!a.lengkap) {
      doc.fillColor("#555555").text("    Data belum lengkap: skor dihitung dari komponen yang tersedia.").fillColor("#000000");
    }
    doc.moveDown(0.4);
  });

  bagian("Daftar Tugas");
  if (!lap.tugas.length) doc.text("Belum ada tugas.");
  for (const t of lap.tugas.slice(0, MAKS_PDF_TUGAS)) {
    doc.text(
      `- ${pdfTeks(t.judul)}  |  PIC: ${pdfTeks(t.pic_nama)}  |  bobot ${t.bobot}  |  deadline ${t.deadline || "-"}  |  ${LABEL_STATUS[t.status] || t.status}  |  ${t.persen}%`
    );
  }
  if (lap.tugas.length > MAKS_PDF_TUGAS) {
    doc.moveDown(0.3);
    doc.fillColor("#555555").text(
      `Menampilkan ${MAKS_PDF_TUGAS} dari ${lap.tugas.length} tugas. Laporan Excel memuat semuanya.`
    ).fillColor("#000000");
  }

  bagian("Riwayat Aktivitas");
  if (!lap.aktivitas.length) doc.text("Belum ada aktivitas.");
  const tampil = lap.aktivitas.slice(0, MAKS_PDF);
  doc.fontSize(9);
  for (const a of tampil) {
    doc.text(
      `${String(a.waktu || "").slice(0, 16)} | ${LABEL_JENIS[a.jenis]} | ${pdfTeks(a.oleh || "-")} | ${a.tugas ? pdfTeks(a.tugas) + ": " : ""}${pdfTeks(a.ringkas)}`
    );
    doc.moveDown(0.15);
  }
  if (lap.aktivitas.length > MAKS_PDF) {
    doc.moveDown(0.4);
    doc.fillColor("#555555").text(
      `Menampilkan ${MAKS_PDF} dari ${lap.aktivitas.length} aktivitas terbaru. Laporan Excel memuat semuanya.`
    );
  }

  doc.end();
}

async function bangunWorkbook(lap) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KontribusiQ";
  wb.created = new Date();
  const kepalaGaya = (row) => {
    row.font = { bold: true };
    row.eachCell((c) => {
      c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDF0F6" } };
    });
  };
  const lebar = (sheet, daftar) => daftar.forEach((w, i) => (sheet.getColumn(i + 1).width = w));
  const sel = sanitizeExcelCell;

  // Sheet 1: Kontribusi
  const s1 = wb.addWorksheet("Kontribusi");
  s1.addRow([sel(`Laporan Kontribusi: ${lap.proyek.nama}`)]).font = { bold: true, size: 14 };
  s1.addRow([sel(`Dicetak: ${lap.dicetak} | Deadline proyek: ${lap.proyek.deadline || "-"}`)]);
  s1.addRow([sel(lap.kontribusi.catatan)]);
  s1.addRow([]);
  kepalaGaya(
    s1.addRow([
      "Nama", "Peran", "Skor Tugas (40%)", "Jumlah Tugas", "Skor Ketepatan Waktu (20%)",
      "Tugas Tepat Waktu", "Tugas Terlambat", "Skor Penilaian Rekan (40%)",
      "Rata-rata Penilaian (1-5)", "Jumlah Penilai", "Skor Total", "Data Lengkap", "Perlu Diperiksa",
      "Keterangan Penilaian",
    ])
  );
  for (const a of lap.kontribusi.anggota) {
    const ketPenilaian = a.penilaian.tersembunyi_anonim
      ? "Disembunyikan untuk menjaga anonimitas"
      : a.penilaian.rata_rata === null
        ? "Penilai belum mencukupi"
        : "Lengkap";
    s1.addRow([
      sel(a.nama), sel(a.peran_proyek), a.tugas.skor, a.tugas.jumlah, a.waktu.skor, a.waktu.tepat,
      a.waktu.terlambat, a.penilaian.skor, a.penilaian.rata_rata, a.penilaian.jumlah_penilai,
      a.skor_total, a.lengkap ? "Ya" : "Tidak", a.penilaian.perlu_diperiksa ? "Ya" : "Tidak",
      sel(ketPenilaian),
    ]);
  }
  lebar(s1, [26, 12, 16, 13, 24, 18, 16, 24, 22, 14, 12, 14, 16, 36]);

  // Sheet 2: Tugas
  const s2 = wb.addWorksheet("Tugas");
  kepalaGaya(s2.addRow(["Judul", "PIC", "Bobot", "Deadline", "Status", "Persen (%)", "Deskripsi"]));
  for (const t of lap.tugas) {
    s2.addRow([
      sel(t.judul), sel(t.pic_nama), t.bobot, sel(t.deadline || ""),
      sel(LABEL_STATUS[t.status] || t.status), t.persen, sel(t.deskripsi),
    ]);
  }
  s2.views = [{ state: "frozen", ySplit: 1 }];
  lebar(s2, [34, 24, 8, 14, 20, 12, 50]);

  // Sheet 3: Riwayat Aktivitas
  const s3 = wb.addWorksheet("Riwayat Aktivitas");
  kepalaGaya(s3.addRow(["Waktu (UTC)", "Jenis", "Oleh", "Tugas", "Keterangan"]));
  for (const a of lap.aktivitas.slice(0, MAKS_EXCEL_AKTIVITAS)) {
    s3.addRow([sel(a.waktu), sel(LABEL_JENIS[a.jenis]), sel(a.oleh || ""), sel(a.tugas || ""), sel(a.ringkas)]);
  }
  if (lap.aktivitas.length > MAKS_EXCEL_AKTIVITAS) {
    s3.addRow(["", "INFO", "", "", `Dibatasi hingga ${MAKS_EXCEL_AKTIVITAS} dari ${lap.aktivitas.length} aktivitas terbaru.`]);
  }
  s3.views = [{ state: "frozen", ySplit: 1 }];
  lebar(s3, [20, 12, 24, 30, 90]);
  return wb;
}

async function tulisExcel(res, lap) {
  const wb = await bangunWorkbook(lap);
  await wb.xlsx.write(res);
  res.end();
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