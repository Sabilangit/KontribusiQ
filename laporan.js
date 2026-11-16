const express = require("express");
const PDFDocument = require("pdfkit");
const ExcelJS = require("exceljs");
const db = require("./db");
const { requireLogin } = require("./middleware");
const { hitungKontribusi } = require("./skor");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

const LABEL_STATUS = {
  belum_dimulai: "Belum dimulai",
  sedang_dikerjakan: "Sedang dikerjakan",
  selesai: "Selesai",
};
const LABEL_JENIS = { progres: "Progres", tugas: "Tugas", anggota: "Anggota" };
const MAKS_PDF = 100;

function ambilAkses(projectId, user) {
  const project = db.prepare("SELECT * FROM projects WHERE id = ?").get(projectId);
  if (!project) return null;
  const anggota = db
    .prepare("SELECT peran_proyek FROM project_members WHERE project_id = ? AND user_id = ?")
    .get(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

// Cek akses; kalau ditolak, jawaban error langsung dikirim dan hasilnya null.
function ambilLaporan(req, res) {
  const akses = ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) {
    res.status(404).json({ error: "Proyek tidak ditemukan." });
    return null;
  }
  const boleh =
    akses.peranProyek === "ketua" || req.user.role === "dosen" || req.user.role === "admin";
  if (!boleh) {
    res.status(403).json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan." });
    return null;
  }
  return susunLaporan(akses.project);
}

function susunLaporan(project) {
  const projectId = project.id;
  const kontribusi = hitungKontribusi(projectId);
  const hariIni = db.prepare("SELECT date('now') AS d").get().d;

  const tugas = db
    .prepare(
      `SELECT t.judul, t.deskripsi, t.bobot, t.deadline, t.status, u.nama AS pic_nama,
              COALESCE((SELECT persen FROM progress_logs WHERE task_id = t.id ORDER BY id DESC LIMIT 1), 0) AS persen
       FROM tasks t JOIN users u ON u.id = t.pic_id
       WHERE t.project_id = ?
       ORDER BY t.deadline IS NULL, t.deadline, t.id`
    )
    .all(projectId);

  const progres = db
    .prepare(
      `SELECT l.created_at AS waktu, u.nama AS oleh, t.judul AS tugas, l.persen, l.catatan, l.bukti_url,
              (l.bukti_file IS NOT NULL) AS ada_screenshot
       FROM progress_logs l
       JOIN tasks t ON t.id = l.task_id
       JOIN users u ON u.id = l.user_id
       WHERE t.project_id = ?`
    )
    .all(projectId);

  const perubahan = db
    .prepare(
      `SELECT h.waktu, u.nama AS oleh, t.judul AS tugas, h.field, h.nilai_lama, h.nilai_baru
       FROM task_history h
       JOIN tasks t ON t.id = h.task_id
       JOIN users u ON u.id = h.diubah_oleh
       WHERE t.project_id = ?`
    )
    .all(projectId);

  const gabung = db
    .prepare(
      `SELECT m.joined_at AS waktu, u.nama, m.peran_proyek
       FROM project_members m JOIN users u ON u.id = m.user_id
       WHERE m.project_id = ?`
    )
    .all(projectId);

  // Riwayat aktivitas. Penilaian rekan sengaja tidak dimasukkan (anonim).
  const aktivitas = [];
  for (const l of progres) {
    let ringkas = `${l.persen}% - ${l.catatan}`;
    if (l.bukti_url) ringkas += ` (bukti: ${l.bukti_url})`;
    if (Number(l.ada_screenshot) === 1) ringkas += " [ada screenshot]";
    aktivitas.push({ waktu: l.waktu, jenis: "progres", oleh: l.oleh, tugas: l.tugas, ringkas });
  }
  for (const h of perubahan) {
    const ringkas =
      h.field === "dibuat"
        ? `membuat tugas: ${h.nilai_baru}`
        : `mengubah ${h.field} dari "${h.nilai_lama || "(kosong)"}" menjadi "${h.nilai_baru || "(kosong)"}"`;
    aktivitas.push({ waktu: h.waktu, jenis: "tugas", oleh: h.oleh, tugas: h.tugas, ringkas });
  }
  for (const m of gabung) {
    aktivitas.push({
      waktu: m.waktu,
      jenis: "anggota",
      oleh: null,
      tugas: null,
      ringkas: `${m.nama} bergabung sebagai ${m.peran_proyek}`,
    });
  }
  aktivitas.sort((x, y) => (x.waktu < y.waktu ? 1 : x.waktu > y.waktu ? -1 : 0));

  return {
    proyek: {
      id: project.id,
      nama: project.nama,
      deskripsi: project.deskripsi,
      deadline: project.deadline,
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
    proyek.nama.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "proyek";
  return `laporan-${proyek.id}-${slug}.${ekstensi}`;
}

// PDFKit memakai font bawaan: ganti karakter di luar Latin-1 dengan "?".
function pdfTeks(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}
const angka = (x) => (x === null || x === undefined ? "-" : String(x));

function tulisPdf(res, lap) {
  const doc = new PDFDocument({
    size: "A4",
    margin: 40,
    info: { Title: pdfTeks("Laporan Kontribusi - " + lap.proyek.nama), Author: "KontribusiQ" },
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
    `Dicetak: ${lap.dicetak} (UTC)   |   Deadline proyek: ${lap.proyek.deadline || "-"}   |   Anggota: ${lap.proyek.jumlah_anggota}`
  );
  if (lap.proyek.deskripsi) doc.text(pdfTeks(lap.proyek.deskripsi));
  doc.moveDown(0.6);
  doc.font("Helvetica-Oblique").fontSize(9).fillColor("#000000").text(pdfTeks(lap.kontribusi.catatan));

  bagian("Skor Kontribusi (bobot: tugas 40%, ketepatan waktu 20%, penilaian rekan 40%)");
  lap.kontribusi.anggota.forEach((a, i) => {
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text(`${i + 1}. ${pdfTeks(a.nama)} (${a.peran_proyek})  -  Skor total: ${angka(a.skor_total)}`);
    doc.font("Helvetica").fontSize(9);
    const ketNilai =
      a.penilaian.rata_rata === null
        ? `${a.penilaian.jumlah_penilai} penilai, belum cukup`
        : `rata-rata ${a.penilaian.rata_rata} dari 5, ${a.penilaian.jumlah_penilai} penilai`;
    doc.text(
      `    Tugas: ${angka(a.tugas.skor)} (${a.tugas.jumlah} tugas)   |   Ketepatan waktu: ${angka(a.waktu.skor)} (${a.waktu.tepat} tepat, ${a.waktu.terlambat} terlambat)   |   Penilaian rekan: ${angka(a.penilaian.skor)} (${ketNilai})`
    );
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
  for (const t of lap.tugas) {
    doc.text(
      `- ${pdfTeks(t.judul)}  |  PIC: ${pdfTeks(t.pic_nama)}  |  bobot ${t.bobot}  |  deadline ${t.deadline || "-"}  |  ${LABEL_STATUS[t.status] || t.status}  |  ${t.persen}%`
    );
  }

  bagian("Riwayat Aktivitas");
  if (!lap.aktivitas.length) doc.text("Belum ada aktivitas.");
  const tampil = lap.aktivitas.slice(0, MAKS_PDF);
  doc.fontSize(9);
  for (const a of tampil) {
    doc.text(
      `${a.waktu.slice(0, 16)} | ${LABEL_JENIS[a.jenis]} | ${pdfTeks(a.oleh || "-")} | ${a.tugas ? pdfTeks(a.tugas) + ": " : ""}${pdfTeks(a.ringkas)}`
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

async function tulisExcel(res, lap) {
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

  // Sheet 1: Kontribusi
  const s1 = wb.addWorksheet("Kontribusi");
  s1.addRow([`Laporan Kontribusi: ${lap.proyek.nama}`]).font = { bold: true, size: 14 };
  s1.addRow([`Dicetak: ${lap.dicetak} (UTC) | Deadline proyek: ${lap.proyek.deadline || "-"}`]);
  s1.addRow([lap.kontribusi.catatan]);
  s1.addRow([]);
  kepalaGaya(
    s1.addRow([
      "Nama", "Peran", "Skor Tugas (40%)", "Jumlah Tugas", "Skor Ketepatan Waktu (20%)",
      "Tugas Tepat Waktu", "Tugas Terlambat", "Skor Penilaian Rekan (40%)",
      "Rata-rata Penilaian (1-5)", "Jumlah Penilai", "Skor Total", "Data Lengkap", "Perlu Diperiksa",
    ])
  );
  for (const a of lap.kontribusi.anggota) {
    s1.addRow([
      a.nama, a.peran_proyek, a.tugas.skor, a.tugas.jumlah, a.waktu.skor, a.waktu.tepat,
      a.waktu.terlambat, a.penilaian.skor, a.penilaian.rata_rata, a.penilaian.jumlah_penilai,
      a.skor_total, a.lengkap ? "Ya" : "Tidak", a.penilaian.perlu_diperiksa ? "Ya" : "Tidak",
    ]);
  }
  lebar(s1, [26, 12, 16, 13, 24, 18, 16, 24, 22, 14, 12, 14, 16]);

  // Sheet 2: Tugas
  const s2 = wb.addWorksheet("Tugas");
  kepalaGaya(s2.addRow(["Judul", "PIC", "Bobot", "Deadline", "Status", "Persen (%)", "Deskripsi"]));
  for (const t of lap.tugas) {
    s2.addRow([t.judul, t.pic_nama, t.bobot, t.deadline || "", LABEL_STATUS[t.status] || t.status, t.persen, t.deskripsi]);
  }
  s2.views = [{ state: "frozen", ySplit: 1 }];
  lebar(s2, [34, 24, 8, 14, 20, 12, 50]);

  // Sheet 3: Riwayat Aktivitas
  const s3 = wb.addWorksheet("Riwayat Aktivitas");
  kepalaGaya(s3.addRow(["Waktu (UTC)", "Jenis", "Oleh", "Tugas", "Keterangan"]));
  for (const a of lap.aktivitas) {
    s3.addRow([a.waktu, LABEL_JENIS[a.jenis], a.oleh || "", a.tugas || "", a.ringkas]);
  }
  s3.views = [{ state: "frozen", ySplit: 1 }];
  lebar(s3, [20, 12, 24, 30, 90]);

  await wb.xlsx.write(res);
  res.end();
}

router.get("/", (req, res) => {
  const lap = ambilLaporan(req, res);
  if (lap) res.json(lap);
});

router.get("/pdf", (req, res) => {
  const lap = ambilLaporan(req, res);
  if (!lap) return;
  try {
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${namaBerkas(lap.proyek, "pdf")}"`);
    tulisPdf(res, lap);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ error: "Gagal membuat PDF." });
    else res.end();
  }
});

router.get("/excel", async (req, res) => {
  const lap = ambilLaporan(req, res);
  if (!lap) return;
  try {
    res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${namaBerkas(lap.proyek, "xlsx")}"`);
    await tulisExcel(res, lap);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.status(500).json({ error: "Gagal membuat file Excel." });
    else res.end();
  }
});

module.exports = router;