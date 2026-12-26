const ExcelJS = require("exceljs");
const { sanitizeExcelCell } = require("./security");
const { LABEL_STATUS, LABEL_JENIS, LABEL_REVIEW, kategoriSkor, hitungRingkasanLaporan } = require("./laporan-pdf");

const MAKS_EXCEL_AKTIVITAS = 5000;

const BORDER_THIN = {
  top: { style: "thin", color: { argb: "FFD3DDEE" } },
  left: { style: "thin", color: { argb: "FFD3DDEE" } },
  bottom: { style: "thin", color: { argb: "FFD3DDEE" } },
  right: { style: "thin", color: { argb: "FFD3DDEE" } },
};

const FILL_NAVY = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0C1526" } };
const FILL_ZEBRA = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } };
const FILL_SOFT = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDF0F6" } };
const FILL_PRIMARY_SOFT = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE9F0FF" } };
const FILL_SUCCESS = { type: "pattern", pattern: "solid", fgColor: { argb: "FFE3F4EE" } };
const FILL_WARNING = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFDF0D5" } };
const FILL_ERROR = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFCEBEA" } };

function gayaHeaderNavy(row) {
  row.height = 24;
  row.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 10 };
  row.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  row.eachCell((cell) => {
    cell.fill = FILL_NAVY;
    cell.border = BORDER_THIN;
  });
}

function gayaBarisData(row, idx, { wrapCols = [] } = {}) {
  const isOdd = idx % 2 === 1;
  row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
    cell.border = BORDER_THIN;
    if (isOdd && !cell.fill) cell.fill = FILL_ZEBRA;
    cell.alignment = {
      vertical: "middle",
      horizontal: cell.alignment?.horizontal || "left",
      wrapText: wrapCols.includes(colNumber),
    };
  });
}

function visualBarExcel(skor) {
  if (typeof skor !== "number" || !Number.isFinite(skor)) return "-";
  const filled = Math.max(0, Math.min(10, Math.round(skor / 10)));
  return "\u2588".repeat(filled) + "\u2591".repeat(10 - filled);
}

function rataValid(vals) {
  const nums = vals.filter((v) => typeof v === "number" && Number.isFinite(v));
  if (!nums.length) return null;
  return Math.round((nums.reduce((s, v) => s + v, 0) / nums.length) * 10) / 10;
}

async function bangunWorkbook(lap) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KontribusiQ";
  wb.created = new Date();
  const sel = sanitizeExcelCell;
  const stat = hitungRingkasanLaporan(lap);
  const lebar = (sheet, daftar) => daftar.forEach((w, i) => (sheet.getColumn(i + 1).width = w));

  // ---------- Sheet 0 (Baru): Ringkasan Eksekutif ----------
  const sExec = wb.addWorksheet("Ringkasan Eksekutif");
  const titleRow = sExec.addRow([sel(`RINGKASAN EKSEKUTIF - ${lap.proyek.nama}`), "", "", ""]);
  titleRow.height = 28;
  sExec.mergeCells("A1:D1");
  titleRow.getCell(1).font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  titleRow.getCell(1).fill = FILL_NAVY;
  titleRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  const metaRows = [
    ["Tanggal Cetak", sel(lap.dicetak), "Rata-rata Skor Tim", stat.rataSkor === null ? "-" : stat.rataSkor],
    [
      "Deadline Proyek",
      sel(lap.proyek.deadline || "-"),
      "Progres Proyek (%)",
      stat.progresProyek === null ? "-" : stat.progresProyek,
    ],
    [
      "Jumlah Anggota",
      lap.proyek.jumlah_anggota,
      "Keseimbangan Tim",
      sel(
        stat.rentang !== null
          ? `${stat.keseimbangan.label} (${stat.minSkor.toFixed(1)} - ${stat.maxSkor.toFixed(1)})`
          : stat.keseimbangan.label
      ),
    ],
    [
      "Distribusi Tugas",
      sel(`${stat.tugasSelesai} selesai, ${stat.tugasBerjalan} berjalan, ${stat.tugasBelum} belum mulai`),
      "Tugas Terlambat",
      stat.tugasTerlambat,
    ],
    [
      "Total Aktivitas",
      sel(
        `${lap.aktivitas.length} (${stat.aktivitasPerJenis.progres} progres, ${stat.aktivitasPerJenis.tugas} tugas, ${stat.aktivitasPerJenis.anggota} anggota)`
      ),
      "Data Lengkap (3/3)",
      sel(`${stat.lengkapCount} dari ${lap.kontribusi.anggota.length} anggota`),
    ],
  ];
  if (lap.proyek.mata_kuliah) {
    metaRows.push(["Mata Kuliah", sel(lap.proyek.mata_kuliah), "Perlu Diperiksa", stat.perluDiperiksaCount]);
  }
  sExec.addRow([]);
  for (const r of metaRows) {
    const row = sExec.addRow(r);
    row.height = 22;
    [1, 3].forEach((ci) => {
      const c = row.getCell(ci);
      c.font = { bold: true, color: { argb: "FF0C1526" } };
      c.fill = FILL_SOFT;
      c.border = BORDER_THIN;
      c.alignment = { vertical: "middle", horizontal: "left" };
    });
    [2, 4].forEach((ci) => {
      const c = row.getCell(ci);
      c.border = BORDER_THIN;
      c.alignment = { vertical: "middle", horizontal: typeof c.value === "number" ? "right" : "left", wrapText: true };
      if (typeof c.value === "number" && (ci === 4 && row.number <= 4)) c.numFmt = "0.0";
    });
  }
  sExec.addRow([]);
  const catRow = sExec.addRow(["Catatan Rekomendasi", sel(lap.kontribusi.catatan), "", ""]);
  sExec.mergeCells(`B${catRow.number}:D${catRow.number}`);
  catRow.getCell(1).font = { bold: true, color: { argb: "FF1B5A9E" } };
  catRow.getCell(1).fill = FILL_PRIMARY_SOFT;
  catRow.getCell(1).border = BORDER_THIN;
  catRow.getCell(2).fill = FILL_PRIMARY_SOFT;
  catRow.getCell(2).border = BORDER_THIN;
  catRow.getCell(2).font = { italic: true, color: { argb: "FF1B5A9E" } };
  catRow.getCell(2).alignment = { vertical: "middle", wrapText: true };
  catRow.height = 30;
  lebar(sExec, [24, 38, 24, 34]);

  // ---------- Sheet 1: Kontribusi (posisi baris 1, 3, 5, 6+ & kolom 1..14 dijaga 100%) ----------
  const s1 = wb.addWorksheet("Kontribusi");
  const r1 = s1.addRow([sel(`Laporan Kontribusi: ${lap.proyek.nama}`)]);
  r1.font = { bold: true, size: 14, color: { argb: "FF0C1526" } };
  r1.height = 24;
  s1.addRow([sel(`Dicetak: ${lap.dicetak} | Deadline proyek: ${lap.proyek.deadline || "-"}`)]).font = {
    color: { argb: "FF4F5F7A" },
  };
  const r3 = s1.addRow([sel(lap.kontribusi.catatan)]);
  r3.font = { italic: true, color: { argb: "FF1B5A9E" } };
  s1.addRow([]);
  gayaHeaderNavy(
    s1.addRow([
      "Nama",
      "Peran",
      "Skor Tugas (40%)",
      "Jumlah Tugas",
      "Skor Ketepatan Waktu (20%)",
      "Tugas Tepat Waktu",
      "Tugas Terlambat",
      "Skor Penilaian Rekan (40%)",
      "Rata-rata Penilaian (1-5)",
      "Jumlah Penilai",
      "Skor Total",
      "Data Lengkap",
      "Perlu Diperiksa",
      "Keterangan Penilaian",
      "Visual Skor",
      "Kategori",
    ])
  );

  lap.kontribusi.anggota.forEach((a, idx) => {
    const hidden = Boolean(a.penilaian && a.penilaian.tersembunyi_anonim);
    const ketPenilaian = hidden
      ? "Disembunyikan untuk menjaga anonimitas"
      : a.penilaian.rata_rata === null
        ? "Penilai belum mencukupi"
        : "Lengkap";
    const tier = kategoriSkor(a.skor_total);
    const row = s1.addRow([
      sel(a.nama),
      sel(a.peran_proyek),
      a.tugas.skor,
      a.tugas.jumlah,
      a.waktu.skor,
      a.waktu.tepat,
      a.waktu.terlambat,
      hidden ? null : a.penilaian.skor,
      hidden ? null : a.penilaian.rata_rata,
      hidden ? null : a.penilaian.jumlah_penilai,
      a.skor_total,
      a.lengkap ? "Ya" : "Tidak",
      !hidden && a.penilaian.perlu_diperiksa ? "Ya" : "Tidak",
      sel(ketPenilaian),
      sel(visualBarExcel(a.skor_total)),
      sel(tier.label),
    ]);
    gayaBarisData(row, idx, { wrapCols: [1, 14] });
    [3, 5, 8, 9, 11].forEach((ci) => {
      const c = row.getCell(ci);
      if (typeof c.value === "number") {
        c.numFmt = ci === 9 ? "0.00" : "0.0";
        c.alignment = { vertical: "middle", horizontal: "right" };
      }
    });
    [4, 6, 7, 10].forEach((ci) => {
      row.getCell(ci).alignment = { vertical: "middle", horizontal: "center" };
    });
    // Pewarnaan kondisional skor total & kategori
    if (typeof a.skor_total === "number") {
      const cTotal = row.getCell(11);
      cTotal.font = { bold: true, color: { argb: tier.excelFg } };
      cTotal.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tier.excelBg } };
      const cBar = row.getCell(15);
      cBar.font = { name: "Consolas", color: { argb: tier.excelFg } };
      const cKat = row.getCell(16);
      cKat.font = { bold: true, color: { argb: tier.excelFg } };
      cKat.fill = { type: "pattern", pattern: "solid", fgColor: { argb: tier.excelBg } };
      cKat.alignment = { vertical: "middle", horizontal: "center" };
    }
    if (!hidden && a.penilaian.perlu_diperiksa) {
      const cWarn = row.getCell(13);
      cWarn.font = { bold: true, color: { argb: "FF7A4B00" } };
      cWarn.fill = FILL_WARNING;
      cWarn.alignment = { vertical: "middle", horizontal: "center" };
    }
  });

  if (lap.kontribusi.anggota.length > 0) {
    const avgTugas = rataValid(lap.kontribusi.anggota.map((a) => a.tugas.skor));
    const avgWaktu = rataValid(lap.kontribusi.anggota.map((a) => a.waktu.skor));
    const avgRekan = rataValid(
      lap.kontribusi.anggota.map((a) => (a.penilaian && a.penilaian.tersembunyi_anonim ? null : a.penilaian?.skor))
    );
    const avgTotal = rataValid(lap.kontribusi.anggota.map((a) => a.skor_total));
    const avgRow = s1.addRow([
      "RATA-RATA TIM",
      "",
      avgTugas,
      "",
      avgWaktu,
      "",
      "",
      avgRekan,
      "",
      "",
      avgTotal,
      "",
      "",
      "",
      sel(visualBarExcel(avgTotal)),
      sel(kategoriSkor(avgTotal).label),
    ]);
    avgRow.font = { bold: true, color: { argb: "FF0C1526" } };
    avgRow.eachCell({ includeEmpty: true }, (cell, ci) => {
      cell.fill = FILL_SOFT;
      cell.border = BORDER_THIN;
      if ([3, 5, 8, 11].includes(ci) && typeof cell.value === "number") {
        cell.numFmt = "0.0";
        cell.alignment = { vertical: "middle", horizontal: "right" };
      }
    });
  }
  s1.views = [{ state: "frozen", ySplit: 5 }];
  s1.autoFilter = { from: "A5", to: "P5" };
  lebar(s1, [26, 12, 16, 13, 24, 17, 15, 24, 22, 14, 13, 13, 15, 36, 15, 16]);

  // ---------- Sheet 2: Tugas (Row 1 header, Row 2+ data, kolom 1..7 tetap utuh) ----------
  const s2 = wb.addWorksheet("Tugas");
  gayaHeaderNavy(s2.addRow(["Judul", "PIC", "Bobot", "Deadline", "Status", "Persen (%)", "Deskripsi"]));
  lap.tugas.forEach((t, idx) => {
    const p = Math.max(0, Math.min(100, Number(t.persen) || 0));
    const isDone = t.status === "selesai" || p >= 100;
    const isLate = !isDone && Boolean(t.deadline && t.deadline < stat.hariIni);
    const row = s2.addRow([
      sel(t.judul),
      sel(t.pic_nama),
      t.bobot,
      sel(t.deadline || ""),
      sel(LABEL_STATUS[t.status] || t.status),
      t.persen,
      sel(t.deskripsi),
    ]);
    gayaBarisData(row, idx, { wrapCols: [1, 7] });
    row.getCell(3).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(4).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(6).alignment = { vertical: "middle", horizontal: "right" };
    const statusCell = row.getCell(5);
    statusCell.alignment = { vertical: "middle", horizontal: "center" };
    if (isDone) {
      statusCell.fill = FILL_SUCCESS;
      statusCell.font = { bold: true, color: { argb: "FF0B6B50" } };
    } else if (isLate) {
      statusCell.fill = FILL_ERROR;
      statusCell.font = { bold: true, color: { argb: "FFB3261E" } };
      row.getCell(4).font = { bold: true, color: { argb: "FFB3261E" } };
    } else if (t.status === "sedang_dikerjakan") {
      statusCell.fill = FILL_PRIMARY_SOFT;
      statusCell.font = { bold: true, color: { argb: "FF1F5EFF" } };
    }
  });
  s2.views = [{ state: "frozen", ySplit: 1 }];
  s2.autoFilter = { from: "A1", to: "G1" };
  lebar(s2, [34, 24, 9, 14, 20, 12, 50]);

  // ---------- Sheet 3: Riwayat Aktivitas (Row 1 header, Row 2+ data, kolom 1..5 tetap utuh) ----------
  const s3 = wb.addWorksheet("Riwayat Aktivitas");
  gayaHeaderNavy(s3.addRow(["Waktu (UTC)", "Jenis", "Oleh", "Tugas", "Keterangan"]));
  const jenisFill = {
    progres: { fill: FILL_PRIMARY_SOFT, fg: "FF1F5EFF" },
    tugas: { fill: FILL_SUCCESS, fg: "FF0B6B50" },
    anggota: { fill: FILL_WARNING, fg: "FF7A4B00" },
  };
  lap.aktivitas.slice(0, MAKS_EXCEL_AKTIVITAS).forEach((a, idx) => {
    const row = s3.addRow([
      sel(a.waktu),
      sel(LABEL_JENIS[a.jenis] || a.jenis),
      sel(a.oleh || ""),
      sel(a.tugas || ""),
      sel(a.ringkas),
    ]);
    gayaBarisData(row, idx, { wrapCols: [4, 5] });
    const jc = row.getCell(2);
    jc.alignment = { vertical: "middle", horizontal: "center" };
    const st = jenisFill[a.jenis];
    if (st) {
      jc.fill = st.fill;
      jc.font = { bold: true, color: { argb: st.fg } };
    }
  });
  if (lap.aktivitas.length > MAKS_EXCEL_AKTIVITAS) {
    const infoRow = s3.addRow([
      "",
      "INFO",
      "",
      "",
      `Dibatasi hingga ${MAKS_EXCEL_AKTIVITAS} dari ${lap.aktivitas.length} aktivitas terbaru.`,
    ]);
    infoRow.font = { italic: true, color: { argb: "FF4F5F7A" } };
  }
  s3.views = [{ state: "frozen", ySplit: 1 }];
  s3.autoFilter = { from: "A1", to: "E1" };
  lebar(s3, [20, 13, 24, 30, 90]);
  return wb;
}

async function tulisExcel(res, lap) {
  const wb = await bangunWorkbook(lap);
  await wb.xlsx.write(res);
  res.end();
}

function bangunWorkbookRekapMataKuliah(rekap) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "KontribusiQ";
  wb.created = new Date();
  const s = (v) => sanitizeExcelCell(v);

  const shInfo = wb.addWorksheet("Ringkasan Mata Kuliah");
  shInfo.columns = [{ width: 30 }, { width: 54 }];
  const tRow = shInfo.addRow([s("Rekap Kontribusi Mata Kuliah - KontribusiQ"), ""]);
  tRow.height = 28;
  shInfo.mergeCells("A1:B1");
  tRow.getCell(1).font = { bold: true, size: 13, color: { argb: "FFFFFFFF" } };
  tRow.getCell(1).fill = FILL_NAVY;
  tRow.getCell(1).alignment = { vertical: "middle", horizontal: "left" };

  const infoRows = [
    ["Kode Mata Kuliah", s(rekap.course.kode || "-")],
    ["Nama Mata Kuliah", s(rekap.course.nama || "-")],
    ["Semester / Tahun", s([rekap.course.semester, rekap.course.tahun].filter(Boolean).join(" ") || "-")],
    ["Dosen Pengampu", s(rekap.course.dosen_nama || "-")],
    ["Tanggal Rekap", s(rekap.hari_ini)],
    null,
    ["Jumlah Kelompok / Proyek", rekap.ringkasan.jumlah_proyek],
    ["Jumlah Mahasiswa Unik", rekap.ringkasan.jumlah_mahasiswa],
    ["Rata-rata Progres Proyek (%)", rekap.ringkasan.rata_progres === null ? "-" : rekap.ringkasan.rata_progres],
    ["Proyek Disetujui", rekap.ringkasan.jumlah_disetujui],
    ["Proyek Perlu Revisi", rekap.ringkasan.jumlah_perlu_revisi],
    null,
    ["Catatan", "Skor 40/20/40 adalah rekomendasi kontribusi; keputusan nilai akhir tetap pada dosen."],
  ];
  for (const item of infoRows) {
    if (!item) {
      shInfo.addRow([]);
      continue;
    }
    const r = shInfo.addRow(item);
    r.height = 21;
    r.getCell(1).font = { bold: true, color: { argb: "FF0C1526" } };
    r.getCell(1).fill = FILL_SOFT;
    r.getCell(1).border = BORDER_THIN;
    r.getCell(2).border = BORDER_THIN;
    if (typeof r.getCell(2).value === "number") {
      r.getCell(2).alignment = { vertical: "middle", horizontal: "right" };
    } else {
      r.getCell(2).alignment = { vertical: "middle", horizontal: "left", wrapText: true };
    }
  }

  const shProyek = wb.addWorksheet("Rekap Kelompok");
  shProyek.columns = [
    { width: 28 },
    { width: 12 },
    { width: 14 },
    { width: 12 },
    { width: 15 },
    { width: 13 },
    { width: 14 },
    { width: 18 },
    { width: 42 },
  ];
  gayaHeaderNavy(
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
  rekap.proyek.forEach((p, idx) => {
    const row = shProyek.addRow([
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
    gayaBarisData(row, idx, { wrapCols: [1, 9] });
    [2, 3, 4, 5, 6, 8].forEach((ci) => (row.getCell(ci).alignment = { vertical: "middle", horizontal: "center" }));
    if (typeof row.getCell(7).value === "number") {
      row.getCell(7).numFmt = "0.0";
      row.getCell(7).alignment = { vertical: "middle", horizontal: "right" };
    }
    if (p.tugas_terlambat > 0) {
      row.getCell(6).fill = FILL_ERROR;
      row.getCell(6).font = { bold: true, color: { argb: "FFB3261E" } };
    }
    if (p.review_status === "disetujui") {
      row.getCell(8).fill = FILL_SUCCESS;
      row.getCell(8).font = { bold: true, color: { argb: "FF0B6B50" } };
    } else if (p.review_status === "perlu_revisi") {
      row.getCell(8).fill = FILL_WARNING;
      row.getCell(8).font = { bold: true, color: { argb: "FF7A4B00" } };
    }
  });
  shProyek.views = [{ state: "frozen", ySplit: 1 }];
  shProyek.autoFilter = { from: "A1", to: "I1" };

  const shMhs = wb.addWorksheet("Kontribusi Mahasiswa");
  shMhs.columns = [
    { width: 26 },
    { width: 24 },
    { width: 16 },
    { width: 28 },
    { width: 12 },
    { width: 13 },
    { width: 13 },
    { width: 16 },
    { width: 14 },
    { width: 13 },
    { width: 24 },
  ];
  gayaHeaderNavy(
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
  rekap.mahasiswa.forEach((m, idx) => {
    const rekanVal = m.tersembunyi_anonim
      ? "Disembunyikan (anonim)"
      : m.skor_rekan !== null && m.skor_rekan !== undefined
        ? m.skor_rekan
        : "-";
    const row = shMhs.addRow([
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
    gayaBarisData(row, idx, { wrapCols: [1, 2, 11] });
    [6, 7, 8, 10].forEach((ci) => {
      if (typeof row.getCell(ci).value === "number") {
        row.getCell(ci).numFmt = "0.0";
        row.getCell(ci).alignment = { vertical: "middle", horizontal: "right" };
      } else {
        row.getCell(ci).alignment = { vertical: "middle", horizontal: "center" };
      }
    });
    row.getCell(5).alignment = { vertical: "middle", horizontal: "center" };
    row.getCell(9).alignment = { vertical: "middle", horizontal: "center" };
    if (typeof m.skor_akhir === "number") {
      const tier = kategoriSkor(m.skor_akhir);
      row.getCell(10).font = { bold: true, color: { argb: tier.excelFg } };
      row.getCell(10).fill = { type: "pattern", pattern: "solid", fgColor: { argb: tier.excelBg } };
    }
  });
  shMhs.views = [{ state: "frozen", ySplit: 1 }];
  shMhs.autoFilter = { from: "A1", to: "K1" };
  return wb;
}

function tulisExcelRekapMataKuliah(rekap, res) {
  const wb = bangunWorkbookRekapMataKuliah(rekap);
  const safeSlug =
    String(rekap.course.kode || `mk-${rekap.course.id}`)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || `mk-${rekap.course.id}`;
  res.setHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
  res.setHeader("Content-Disposition", `attachment; filename="rekap-mk-${safeSlug}.xlsx"`);
  return wb.xlsx.write(res).then(() => res.end());
}

module.exports = {
  MAKS_EXCEL_AKTIVITAS,
  bangunWorkbook,
  tulisExcel,
  bangunWorkbookRekapMataKuliah,
  tulisExcelRekapMataKuliah,
};
