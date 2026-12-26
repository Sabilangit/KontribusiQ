const PDFDocument = require("pdfkit");

const LABEL_STATUS = {
  belum_dimulai: "Belum dimulai",
  sedang_dikerjakan: "Sedang dikerjakan",
  selesai: "Selesai",
};
const LABEL_JENIS = { progres: "Progres", tugas: "Tugas", anggota: "Anggota" };
const LABEL_REVIEW = {
  belum_ditinjau: "Belum ditinjau",
  perlu_revisi: "Perlu revisi",
  disetujui: "Disetujui",
};
const MAKS_PDF = 100;
const MAKS_PDF_TUGAS = 200;

const COLORS = {
  navy: "#0C1526",
  navySoft: "#1A2D57",
  primary: "#1F5EFF",
  primarySoft: "#E9F0FF",
  primaryLight: "#85ABFF",
  primaryMuted: "#B8C7E0",
  success: "#0B6B50",
  successBg: "#E3F4EE",
  warning: "#B45309",
  warningDark: "#7A4B00",
  warningBg: "#FDF0D5",
  error: "#B3261E",
  errorBg: "#FCEBEA",
  surface: "#F4F7FC",
  zebra: "#F8FAFC",
  headerSoft: "#EDF0F6",
  border: "#D3DDEE",
  track: "#E4EBF6",
  text: "#0C1526",
  muted: "#4F5F7A",
  white: "#FFFFFF",
  amber: "#C27803",
};

const bulat1 = (x) => Math.round(x * 10) / 10;

// PDFKit memakai font bawaan Helvetica (WinAnsi/Latin-1): ganti karakter di luar Latin-1 dengan "?".
function pdfTeks(s) {
  return String(s === null || s === undefined ? "" : s)
    .replace(/\u2014|\u2013/g, "-")
    .replace(/\u2192/g, "->")
    .replace(/\s+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

const angka = (x) => (x === null || x === undefined ? "-" : String(x));
const angka1 = (x) => (typeof x === "number" && Number.isFinite(x) ? x.toFixed(1) : "-");

function kategoriSkor(skor) {
  if (typeof skor !== "number" || !Number.isFinite(skor)) {
    return { label: "Belum ada", color: COLORS.muted, bg: COLORS.headerSoft, excelBg: "FFEDF0F6", excelFg: "FF4F5F7A" };
  }
  if (skor >= 80) {
    return { label: "Kuat", color: COLORS.success, bg: COLORS.successBg, excelBg: "FFE3F4EE", excelFg: "FF0B6B50" };
  }
  if (skor >= 60) {
    return { label: "Cukup", color: COLORS.primary, bg: COLORS.primarySoft, excelBg: "FFE9F0FF", excelFg: "FF1F5EFF" };
  }
  return { label: "Perhatian", color: COLORS.error, bg: COLORS.errorBg, excelBg: "FFFCEBEA", excelFg: "FFB3261E" };
}

function hitungSegmenPdf(a, bobot = { tugas: 40, waktu: 20, penilaian: 40 }) {
  const penilaianTerbuka = a.penilaian && !a.penilaian.tersembunyi_anonim ? a.penilaian.skor : null;
  const komponen = [
    { key: "tugas", color: COLORS.primary, bobot: Number(bobot.tugas) || 40, skor: a.tugas ? a.tugas.skor : null },
    { key: "waktu", color: COLORS.success, bobot: Number(bobot.waktu) || 20, skor: a.waktu ? a.waktu.skor : null },
    { key: "nilai", color: COLORS.amber, bobot: Number(bobot.penilaian) || 40, skor: penilaianTerbuka },
  ];
  const tersedia = komponen.filter((k) => typeof k.skor === "number" && Number.isFinite(k.skor) && k.bobot > 0);
  const totalBobot = tersedia.reduce((s, k) => s + k.bobot, 0);
  if (!totalBobot) return [];
  return tersedia.map((k) => ({
    ...k,
    porsi: Math.max(0, Math.min(100, (k.skor * k.bobot) / totalBobot)),
  }));
}

function hitungRingkasanLaporan(lap) {
  const anggota = Array.isArray(lap?.kontribusi?.anggota) ? lap.kontribusi.anggota : [];
  const tugas = Array.isArray(lap?.tugas) ? lap.tugas : [];
  const aktivitas = Array.isArray(lap?.aktivitas) ? lap.aktivitas : [];
  const hariIni = lap?.dicetak || new Date().toISOString().slice(0, 10);

  const skorValid = anggota.map((a) => a.skor_total).filter((v) => typeof v === "number" && Number.isFinite(v));
  const rataSkor = skorValid.length ? bulat1(skorValid.reduce((s, v) => s + v, 0) / skorValid.length) : null;
  const minSkor = skorValid.length ? Math.min(...skorValid) : null;
  const maxSkor = skorValid.length ? Math.max(...skorValid) : null;
  const rentang = skorValid.length >= 2 ? bulat1(maxSkor - minSkor) : null;

  let keseimbangan = { label: "Belum cukup data", color: COLORS.muted };
  if (rentang !== null) {
    if (rentang < 20) keseimbangan = { label: "Seimbang", color: COLORS.success };
    else if (rentang < 35) keseimbangan = { label: "Sedang", color: COLORS.warning };
    else keseimbangan = { label: "Ketimpangan Tinggi", color: COLORS.error };
  }

  let totalBobot = 0;
  let weightedSum = 0;
  let tugasSelesai = 0;
  let tugasTerlambat = 0;
  let tugasBerjalan = 0;
  let tugasBelum = 0;
  for (const t of tugas) {
    const b = Number(t.bobot) || 0;
    const p = Math.max(0, Math.min(100, Number(t.persen) || 0));
    totalBobot += b;
    weightedSum += b * p;
    const selesai = t.status === "selesai" || p >= 100;
    if (selesai) {
      tugasSelesai++;
    } else if (t.deadline && t.deadline < hariIni) {
      tugasTerlambat++;
    } else if (t.status === "sedang_dikerjakan" || p > 0) {
      tugasBerjalan++;
    } else {
      tugasBelum++;
    }
  }
  const progresProyek = totalBobot > 0 ? bulat1(weightedSum / totalBobot) : null;

  const lengkapCount = anggota.filter((a) => Boolean(a.lengkap)).length;
  const perluDiperiksaCount = anggota.filter((a) => {
    const flagNilai = Boolean(a.penilaian && !a.penilaian.tersembunyi_anonim && a.penilaian.perlu_diperiksa);
    const skorRendah = typeof a.skor_total === "number" && a.skor_total < 60;
    return flagNilai || skorRendah;
  }).length;

  const aktivitasPerJenis = { progres: 0, tugas: 0, anggota: 0 };
  for (const a of aktivitas) {
    if (a.jenis in aktivitasPerJenis) aktivitasPerJenis[a.jenis]++;
  }

  return {
    hariIni,
    rataSkor,
    minSkor,
    maxSkor,
    rentang,
    keseimbangan,
    progresProyek,
    tugasSelesai,
    tugasTerlambat,
    tugasBerjalan,
    tugasBelum,
    lengkapCount,
    perluDiperiksaCount,
    aktivitasPerJenis,
  };
}

function ketNilaiPdf(a) {
  if (a.penilaian && a.penilaian.tersembunyi_anonim) return "disembunyikan untuk menjaga anonimitas";
  if (!a.penilaian || a.penilaian.rata_rata === null || a.penilaian.rata_rata === undefined) {
    return `${a.penilaian ? a.penilaian.jumlah_penilai || 0 : 0} penilai, belum cukup`;
  }
  return `rata-rata ${a.penilaian.rata_rata} dari 5, ${a.penilaian.jumlah_penilai} penilai`;
}

function tulisPdfTeksFallback(doc, lap) {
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
  (lap.kontribusi.anggota || []).forEach((a, i) => {
    doc.font("Helvetica-Bold").fontSize(10).fillColor("#000000");
    doc.text(`${i + 1}. ${pdfTeks(a.nama)} (${a.peran_proyek})  -  Skor total: ${angka(a.skor_total)}`);
    doc.font("Helvetica").fontSize(9);
    const skorPenilaian = a.penilaian && a.penilaian.tersembunyi_anonim ? null : a.penilaian?.skor;
    doc.text(
      `    Tugas: ${angka(a.tugas?.skor)} (${a.tugas?.jumlah || 0} tugas)   |   Ketepatan waktu: ${angka(a.waktu?.skor)} (${a.waktu?.tepat || 0} tepat, ${a.waktu?.terlambat || 0} terlambat)   |   Penilaian rekan: ${angka(skorPenilaian)} (${ketNilaiPdf(a)})`
    );
    if (a.penilaian && !a.penilaian.tersembunyi_anonim && a.penilaian.rubrik_rata_rata) {
      const rb = a.penilaian.rubrik_rata_rata;
      doc.fillColor("#334155").text(
        `    Rubrik rekan: Kualitas ${angka(rb.kualitas)}/5  |  Komunikasi ${angka(rb.komunikasi)}/5  |  Tanggung jawab ${angka(rb.tanggung_jawab)}/5`
      ).fillColor("#000000");
    }
    if (a.penilaian && !a.penilaian.tersembunyi_anonim && Array.isArray(a.penilaian.catatan_anonim) && a.penilaian.catatan_anonim.length) {
      doc.fillColor("#334155").text(
        `    Catatan rekan (anonim): ${a.penilaian.catatan_anonim.map((c) => `"${pdfTeks(c)}"`).join(" ; ")}`
      ).fillColor("#000000");
    }
    if (a.penilaian && !a.penilaian.tersembunyi_anonim && a.penilaian.perlu_diperiksa) {
      doc.fillColor("#b9770e").text("    PERLU DIPERIKSA: penilaian rekan sangat berbeda satu sama lain.").fillColor("#000000");
    }
    if (a.tugas && a.tugas.jumlah === 0) {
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
  doc.fontSize(9);
  for (const a of lap.aktivitas.slice(0, MAKS_PDF)) {
    doc.text(
      `${String(a.waktu || "").slice(0, 16)} | ${LABEL_JENIS[a.jenis] || a.jenis} | ${pdfTeks(a.oleh || "-")} | ${a.tugas ? pdfTeks(a.tugas) + ": " : ""}${pdfTeks(a.ringkas)}`
    );
    doc.moveDown(0.15);
  }
  if (lap.aktivitas.length > MAKS_PDF) {
    doc.moveDown(0.4);
    doc.fillColor("#555555").text(
      `Menampilkan ${MAKS_PDF} dari ${lap.aktivitas.length} aktivitas terbaru. Laporan Excel memuat semuanya.`
    );
  }
}

function tulisPdfVisual(doc, lap) {
  const PAGE_W = doc.page.width || 595.28;
  const PAGE_H = doc.page.height || 841.89;
  const M = 36;
  const W = PAGE_W - M * 2;
  const BOTTOM = PAGE_H - 52;

  const stat = hitungRingkasanLaporan(lap);
  const bobot = lap.kontribusi?.bobot || { tugas: 40, waktu: 20, penilaian: 40 };
  const anggota = Array.isArray(lap.kontribusi?.anggota) ? lap.kontribusi.anggota : [];
  const tugas = Array.isArray(lap.tugas) ? lap.tugas : [];
  const aktivitas = Array.isArray(lap.aktivitas) ? lap.aktivitas : [];

  let cursorY = M;

  function drawContinuationHeader() {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.navy)
      .text(pdfTeks(`${lap.proyek.nama} - Laporan Proyek KontribusiQ`), M, 22, { width: W - 90, lineBreak: false });
    doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted)
      .text(pdfTeks(lap.dicetak), PAGE_W - M - 85, 22, { width: 85, align: "right", lineBreak: false });
    doc.moveTo(M, 36).lineTo(PAGE_W - M, 36).lineWidth(0.75).strokeColor(COLORS.border).stroke();
    cursorY = 46;
  }

  function ensureSpace(needH, onNewPage) {
    if (cursorY + needH <= BOTTOM) return false;
    doc.addPage();
    drawContinuationHeader();
    if (typeof onNewPage === "function") onNewPage();
    return true;
  }

  function drawPill(x, y, text, bg, fg, maxW = 72) {
    const label = pdfTeks(text);
    doc.font("Helvetica-Bold").fontSize(7.5);
    const tw = Math.min(maxW - 10, doc.widthOfString(label));
    const pw = Math.min(maxW, Math.max(38, tw + 12));
    doc.roundedRect(x, y, pw, 14, 7).fill(bg);
    doc.fillColor(fg).text(label, x + 4, y + 3.2, { width: pw - 8, align: "center", lineBreak: false });
    return pw;
  }

  function drawSectionTitle(title, rightNote) {
    ensureSpace(30);
    doc.rect(M, cursorY + 2, 3, 12).fill(COLORS.primary);
    doc.font("Helvetica-Bold").fontSize(11).fillColor(COLORS.navy)
      .text(pdfTeks(title), M + 9, cursorY, { width: rightNote ? W - 180 : W - 9, lineBreak: false });
    if (rightNote) {
      doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted)
        .text(pdfTeks(rightNote), PAGE_W - M - 175, cursorY + 2, { width: 175, align: "right", lineBreak: false });
    }
    cursorY += 20;
  }

  // ---------- 1. HEADER BANNER (Editorial Blueprint) ----------
  const bannerH = 90;
  doc.rect(0, 0, PAGE_W, bannerH).fill(COLORS.navy);
  doc.rect(0, bannerH, PAGE_W, 4).fill(COLORS.primary);

  doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.primaryLight)
    .text("KONTRIBUSIQ \u00B7 LAPORAN PROYEK", M, 18, { width: W - 150, lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(16).fillColor(COLORS.white)
    .text(pdfTeks(lap.proyek.nama), M, 31, { width: W - 155, height: 22, ellipsis: true });

  const metaParts = [];
  if (lap.proyek.mata_kuliah) metaParts.push(`MK: ${lap.proyek.mata_kuliah}`);
  metaParts.push(`Deadline: ${lap.proyek.deadline || "Tanpa deadline"}`);
  if (lap.proyek.review_status && lap.proyek.review_status !== "belum_ditinjau") {
    metaParts.push(`Tinjauan: ${LABEL_REVIEW[lap.proyek.review_status] || lap.proyek.review_status}`);
  }
  doc.font("Helvetica").fontSize(8.5).fillColor(COLORS.primaryMuted)
    .text(pdfTeks(metaParts.join("  \u00B7  ")), M, 58, { width: W - 155, ellipsis: true, lineBreak: false });

  // Right metadata badge
  const badgeW = 136;
  const badgeX = PAGE_W - M - badgeW;
  doc.roundedRect(badgeX, 20, badgeW, 20, 10).fill(COLORS.navySoft);
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#93C5FD")
    .text(pdfTeks(`Dicetak: ${lap.dicetak}`), badgeX + 6, 26, { width: badgeW - 12, align: "center", lineBreak: false });
  doc.font("Helvetica").fontSize(8.5).fillColor(COLORS.primaryMuted)
    .text(pdfTeks(`${anggota.length} Anggota \u00B7 ${tugas.length} Tugas`), badgeX, 48, { width: badgeW, align: "right", lineBreak: false });
  doc.font("Helvetica").fontSize(8).fillColor(COLORS.primaryLight)
    .text(pdfTeks(`ID Proyek #${lap.proyek.id}`), badgeX, 62, { width: badgeW, align: "right", lineBreak: false });

  cursorY = bannerH + 16;

  // Deskripsi proyek jika ada
  if (lap.proyek.deskripsi) {
    const descText = pdfTeks(lap.proyek.deskripsi);
    doc.font("Helvetica").fontSize(8.5);
    const descH = Math.min(34, doc.heightOfString(descText, { width: W }));
    doc.fillColor(COLORS.muted).text(descText, M, cursorY, { width: W, height: descH + 2, ellipsis: true });
    cursorY += descH + 8;
  }

  // Catatan rekomendasi & anonimitas
  const noteText = pdfTeks(lap.kontribusi?.catatan || "Skor ini hanya rekomendasi, bukan nilai akhir.");
  doc.font("Helvetica").fontSize(8);
  const noteH = Math.max(22, doc.heightOfString(noteText, { width: W - 20 }) + 12);
  doc.roundedRect(M, cursorY, W, noteH, 5).fill(COLORS.primarySoft);
  doc.rect(M, cursorY, 3, noteH).fill(COLORS.primary);
  doc.fillColor("#1B5A9E").text(noteText, M + 10, cursorY + 6, { width: W - 18 });
  cursorY += noteH + 12;

  // ---------- 2. STRIP 4 KARTU KPI ----------
  const gap = 8;
  const kpiW = (W - gap * 3) / 4;
  const kpiH = 54;
  const kpiCards = [
    {
      label: "Rata-rata Skor",
      val: stat.rataSkor === null ? "-" : `${stat.rataSkor.toFixed(1)} / 100`,
      color: COLORS.primary,
      sub: `Bobot ${bobot.tugas} / ${bobot.waktu} / ${bobot.penilaian}`,
    },
    {
      label: "Progres Proyek",
      val: stat.progresProyek === null ? "-" : `${stat.progresProyek.toFixed(1)}%`,
      color: COLORS.success,
      sub: `${stat.tugasSelesai} dari ${tugas.length} tugas selesai`,
    },
    {
      label: "Keseimbangan Tim",
      val: stat.keseimbangan.label,
      color: stat.keseimbangan.color,
      sub: stat.rentang !== null ? `Rentang ${stat.minSkor.toFixed(1)} - ${stat.maxSkor.toFixed(1)}` : `${stat.lengkapCount}/${anggota.length} data lengkap`,
      smallVal: true,
    },
    {
      label: "Tugas Terlambat",
      val: String(stat.tugasTerlambat),
      color: stat.tugasTerlambat > 0 ? COLORS.error : COLORS.success,
      sub: stat.perluDiperiksaCount > 0 ? `${stat.perluDiperiksaCount} anggota perlu dicek` : "Tidak ada sorotan",
    },
  ];
  kpiCards.forEach((card, idx) => {
    const cx = M + idx * (kpiW + gap);
    doc.roundedRect(cx, cursorY, kpiW, kpiH, 6).fillAndStroke(COLORS.surface, COLORS.border);
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.muted)
      .text(pdfTeks(card.label), cx + 9, cursorY + 8, { width: kpiW - 18, lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(card.smallVal ? 10.5 : 13.5).fillColor(card.color)
      .text(pdfTeks(card.val), cx + 9, cursorY + (card.smallVal ? 22 : 19), { width: kpiW - 18, lineBreak: false });
    doc.font("Helvetica").fontSize(7.2).fillColor(COLORS.muted)
      .text(pdfTeks(card.sub), cx + 9, cursorY + 39, { width: kpiW - 18, ellipsis: true, lineBreak: false });
  });
  cursorY += kpiH + 14;

  // ---------- 3. GRAFIK BATANG HORIZONTAL KONTRIBUSI (40/20/40) ----------
  if (anggota.length > 0) {
    const urut = [...anggota].sort((x, y) => {
      if (x.skor_total === null && y.skor_total === null) return String(x.nama || "").localeCompare(String(y.nama || ""), "id");
      if (x.skor_total === null) return 1;
      if (y.skor_total === null) return -1;
      return y.skor_total - x.skor_total || String(x.nama || "").localeCompare(String(y.nama || ""), "id");
    });

    const rowStep = 19;
    const chartBoxH = 38 + urut.length * rowStep + 10;
    if (chartBoxH <= 260) ensureSpace(chartBoxH);
    else ensureSpace(80);

    const boxTop = cursorY;
    const drawChartCardFrame = (startY, endY) => {
      doc.roundedRect(M, startY, W, endY - startY, 6).lineWidth(0.75).strokeColor(COLORS.border).stroke();
    };

    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(COLORS.navy)
      .text("Grafik Perbandingan Kontribusi Anggota (40/20/40)", M + 12, cursorY + 10, { width: 280, lineBreak: false });

    // Legend kanan
    const legItems = [
      { label: `Tugas (${bobot.tugas}%)`, color: COLORS.primary, x: PAGE_W - M - 205 },
      { label: `Waktu (${bobot.waktu}%)`, color: COLORS.success, x: PAGE_W - M - 135 },
      { label: `Rekan (${bobot.penilaian}%)`, color: COLORS.amber, x: PAGE_W - M - 68 },
    ];
    for (const lg of legItems) {
      doc.roundedRect(lg.x, cursorY + 12, 7, 7, 1.5).fill(lg.color);
      doc.font("Helvetica").fontSize(7.5).fillColor(COLORS.muted)
        .text(lg.label, lg.x + 10, cursorY + 11.5, { width: 60, lineBreak: false });
    }

    cursorY += 32;
    let segStartY = boxTop;
    const nameW = 126;
    const scoreW = 38;
    const barX = M + 12 + nameW + 8;
    const barW = W - 24 - nameW - 8 - scoreW - 8;

    urut.forEach((a) => {
      if (cursorY + rowStep + 10 > BOTTOM) {
        drawChartCardFrame(segStartY, cursorY + 6);
        doc.addPage();
        drawContinuationHeader();
        segStartY = cursorY;
        cursorY += 10;
      }
      const labelNama = a.peran_proyek === "ketua" ? `${a.nama} (K)` : a.nama;
      const tier = kategoriSkor(a.skor_total);
      doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.text)
        .text(pdfTeks(labelNama), M + 12, cursorY + 1.5, { width: nameW, height: 12, ellipsis: true, lineBreak: false });

      doc.roundedRect(barX, cursorY + 1, barW, 10, 5).fill(COLORS.track);
      const segs = hitungSegmenPdf(a, bobot);
      if (segs.length) {
        doc.save();
        doc.roundedRect(barX, cursorY + 1, barW, 10, 5).clip();
        let sx = barX;
        segs.forEach((seg) => {
          const sw = Math.max(0, Math.min(barW - (sx - barX), (seg.porsi / 100) * barW));
          if (sw > 0.6) {
            doc.rect(sx, cursorY + 1, sw, 10).fill(seg.color);
            sx += sw;
          }
        });
        doc.restore();
      }

      // Garis rata-rata tim
      if (stat.rataSkor !== null) {
        const avgX = barX + (Math.max(0, Math.min(100, stat.rataSkor)) / 100) * barW;
        doc.save();
        doc.moveTo(avgX, cursorY - 1).lineTo(avgX, cursorY + 13)
          .lineWidth(1).dash(2, { space: 2 }).strokeColor(COLORS.navy).stroke();
        doc.restore();
      }

      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(tier.color)
        .text(angka1(a.skor_total), barX + barW + 8, cursorY + 1, { width: scoreW, align: "right", lineBreak: false });

      cursorY += rowStep;
    });
    drawChartCardFrame(segStartY, cursorY + 6);
    cursorY += 16;
  }

  // ---------- 4. TABEL RINCIAN SKOR KONTRIBUSI ----------
  const cCols = [
    { label: "Anggota", w: 155, align: "left" },
    { label: `Tugas (${bobot.tugas}%)`, w: 72, align: "center" },
    { label: `Waktu (${bobot.waktu}%)`, w: 78, align: "center" },
    { label: `Rekan (${bobot.penilaian}%)`, w: 94, align: "center" },
    { label: "Total", w: 50, align: "center" },
    { label: "Status", w: 74, align: "center" },
  ];

  function drawContribHeader() {
    doc.rect(M, cursorY, W, 22).fill(COLORS.navy);
    let x = M;
    cCols.forEach((col) => {
      doc.font("Helvetica-Bold").fontSize(7.8).fillColor(COLORS.white)
        .text(col.label, x + 5, cursorY + 7, { width: col.w - 10, align: col.align, lineBreak: false });
      x += col.w;
    });
    cursorY += 22;
  }

  drawSectionTitle("Tabel Rincian Skor Kontribusi", `${anggota.length} anggota terdaftar`);
  if (!anggota.length) {
    doc.font("Helvetica").fontSize(9).fillColor(COLORS.muted).text("Belum ada anggota tercatat.", M, cursorY);
    cursorY += 18;
  } else {
    ensureSpace(58);
    drawContribHeader();
    anggota.forEach((a, idx) => {
      const subLines = [];
      const hidden = Boolean(a.penilaian && a.penilaian.tersembunyi_anonim);
      if (!hidden && a.penilaian && a.penilaian.rubrik_rata_rata) {
        const rb = a.penilaian.rubrik_rata_rata;
        subLines.push({
          text: `Rubrik: K ${angka(rb.kualitas)} \u00B7 Kom ${angka(rb.komunikasi)} \u00B7 TJ ${angka(rb.tanggung_jawab)}`,
          color: COLORS.muted,
        });
      }
      if (!hidden && a.penilaian && a.penilaian.perlu_diperiksa) {
        subLines.push({ text: "Perlu diperiksa: selisih penilaian >= 3", color: COLORS.warning });
      }
      if (!hidden && a.penilaian && Array.isArray(a.penilaian.catatan_anonim) && a.penilaian.catatan_anonim.length) {
        const joined = a.penilaian.catatan_anonim.map((c) => `"${pdfTeks(c)}"`).join(" ; ");
        subLines.push({ text: `Catatan anonim: ${joined}`, color: COLORS.muted });
      }
      if (a.tugas && a.tugas.jumlah === 0) {
        subLines.push({ text: "Belum punya tugas sebagai PIC.", color: COLORS.muted });
      }
      if (!a.lengkap) {
        subLines.push({ text: "Data belum lengkap (bobot dinormalisasi).", color: COLORS.muted });
      }

      doc.font("Helvetica-Bold").fontSize(8.3);
      const nameStr = pdfTeks(a.peran_proyek === "ketua" ? `${a.nama} (Ketua)` : a.nama);
      let leftH = doc.heightOfString(nameStr, { width: cCols[0].w - 10 }) + 4;
      doc.font("Helvetica").fontSize(7);
      for (const sl of subLines) {
        leftH += doc.heightOfString(pdfTeks(sl.text), { width: cCols[0].w - 10 }) + 2;
      }

      const ketNilaiShort = hidden
        ? "disembunyikan untuk menjaga anonimitas"
        : a.penilaian?.rata_rata === null || a.penilaian?.rata_rata === undefined
          ? `${a.penilaian?.jumlah_penilai || 0} penilai (kurang)`
          : `${a.penilaian.rata_rata}/5 (${a.penilaian.jumlah_penilai} penilai)`;
      doc.font("Helvetica").fontSize(7);
      const nilaiSubH = doc.heightOfString(pdfTeks(ketNilaiShort), { width: cCols[3].w - 8 }) + 16;

      const rowH = Math.max(30, leftH + 10, nilaiSubH + 10);
      ensureSpace(rowH, drawContribHeader);

      const ry = cursorY;
      if (idx % 2 === 1) doc.rect(M, ry, W, rowH).fill(COLORS.zebra);
      doc.rect(M, ry, W, rowH).lineWidth(0.5).strokeColor(COLORS.border).stroke();

      let x = M;
      // Col 0: Nama & sublines
      let ty = ry + 6;
      doc.font("Helvetica-Bold").fontSize(8.3).fillColor(COLORS.text)
        .text(nameStr, x + 5, ty, { width: cCols[0].w - 10 });
      ty += doc.heightOfString(nameStr, { width: cCols[0].w - 10 }) + 2;
      doc.font("Helvetica").fontSize(7);
      for (const sl of subLines) {
        const st = pdfTeks(sl.text);
        doc.fillColor(sl.color).text(st, x + 5, ty, { width: cCols[0].w - 10 });
        ty += doc.heightOfString(st, { width: cCols[0].w - 10 }) + 2;
      }
      x += cCols[0].w;

      // Col 1: Tugas
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.text)
        .text(angka(a.tugas?.skor), x + 4, ry + 6, { width: cCols[1].w - 8, align: "center", lineBreak: false });
      doc.font("Helvetica").fontSize(7).fillColor(COLORS.muted)
        .text(`${a.tugas?.jumlah || 0} tugas`, x + 4, ry + 18, { width: cCols[1].w - 8, align: "center", lineBreak: false });
      x += cCols[1].w;

      // Col 2: Waktu
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.text)
        .text(angka(a.waktu?.skor), x + 4, ry + 6, { width: cCols[2].w - 8, align: "center", lineBreak: false });
      doc.font("Helvetica").fontSize(7).fillColor(COLORS.muted)
        .text(`${a.waktu?.tepat || 0} tepat, ${a.waktu?.terlambat || 0} telat`, x + 4, ry + 18, { width: cCols[2].w - 8, align: "center", lineBreak: false });
      x += cCols[2].w;

      // Col 3: Rekan
      const skorRekan = hidden ? null : a.penilaian?.skor;
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.text)
        .text(angka(skorRekan), x + 4, ry + 6, { width: cCols[3].w - 8, align: "center", lineBreak: false });
      doc.font("Helvetica").fontSize(7).fillColor(COLORS.muted)
        .text(pdfTeks(ketNilaiShort), x + 4, ry + 18, { width: cCols[3].w - 8, align: "center" });
      x += cCols[3].w;

      // Col 4: Total
      const tier = kategoriSkor(a.skor_total);
      doc.font("Helvetica-Bold").fontSize(9.5).fillColor(tier.color)
        .text(angka1(a.skor_total), x + 4, ry + 10, { width: cCols[4].w - 8, align: "center", lineBreak: false });
      x += cCols[4].w;

      // Col 5: Status Pill
      const pillW = Math.min(64, cCols[5].w - 10);
      drawPill(x + (cCols[5].w - pillW) / 2, ry + 8, tier.label, tier.bg, tier.color, pillW);

      cursorY += rowH;
    });
    cursorY += 14;
  }

  // ---------- 5. TABEL DAFTAR TUGAS ----------
  const tCols = [
    { label: "Judul Tugas", w: 175, align: "left" },
    { label: "PIC", w: 90, align: "left" },
    { label: "Bobot", w: 36, align: "center" },
    { label: "Deadline", w: 66, align: "center" },
    { label: "Status", w: 76, align: "center" },
    { label: "Progres", w: 80, align: "left" },
  ];

  function drawTaskHeader() {
    doc.rect(M, cursorY, W, 21).fill(COLORS.navy);
    let x = M;
    tCols.forEach((col) => {
      doc.font("Helvetica-Bold").fontSize(7.8).fillColor(COLORS.white)
        .text(col.label, x + 5, cursorY + 6.5, { width: col.w - 10, align: col.align, lineBreak: false });
      x += col.w;
    });
    cursorY += 21;
  }

  drawSectionTitle(`Daftar Tugas Proyek (${tugas.length} Tugas)`, `${stat.tugasSelesai} selesai \u00B7 ${stat.tugasTerlambat} terlambat`);
  if (!tugas.length) {
    doc.font("Helvetica").fontSize(9).fillColor(COLORS.muted).text("Belum ada tugas.", M, cursorY);
    cursorY += 18;
  } else {
    ensureSpace(50);
    drawTaskHeader();
    tugas.slice(0, MAKS_PDF_TUGAS).forEach((t, idx) => {
      const p = Math.max(0, Math.min(100, Number(t.persen) || 0));
      const isDone = t.status === "selesai" || p >= 100;
      const isLate = !isDone && Boolean(t.deadline && t.deadline < stat.hariIni);
      const statusMeta = isDone
        ? { label: "Selesai", bg: COLORS.successBg, fg: COLORS.success }
        : isLate
          ? { label: "Terlambat", bg: COLORS.errorBg, fg: COLORS.error }
          : t.status === "sedang_dikerjakan" || p > 0
            ? { label: "Berjalan", bg: COLORS.primarySoft, fg: COLORS.primary }
            : { label: "Belum", bg: COLORS.headerSoft, fg: COLORS.muted };

      const titleStr = pdfTeks(t.judul);
      doc.font("Helvetica-Bold").fontSize(8);
      const titleH = doc.heightOfString(titleStr, { width: tCols[0].w - 10 });
      const rowH = Math.max(24, titleH + 12);
      ensureSpace(rowH, drawTaskHeader);

      const ry = cursorY;
      if (idx % 2 === 1) doc.rect(M, ry, W, rowH).fill(COLORS.zebra);
      doc.rect(M, ry, W, rowH).lineWidth(0.5).strokeColor(COLORS.border).stroke();

      let x = M;
      doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.text)
        .text(titleStr, x + 5, ry + 6, { width: tCols[0].w - 10 });
      x += tCols[0].w;

      doc.font("Helvetica").fontSize(7.8).fillColor(COLORS.text)
        .text(pdfTeks(t.pic_nama || "-"), x + 5, ry + 6.5, { width: tCols[1].w - 10, height: 12, ellipsis: true, lineBreak: false });
      x += tCols[1].w;

      doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.muted)
        .text(String(t.bobot ?? "-"), x + 3, ry + 6.5, { width: tCols[2].w - 6, align: "center", lineBreak: false });
      x += tCols[2].w;

      doc.font(isLate ? "Helvetica-Bold" : "Helvetica").fontSize(7.8).fillColor(isLate ? COLORS.error : COLORS.muted)
        .text(pdfTeks(t.deadline || "-"), x + 3, ry + 6.5, { width: tCols[3].w - 6, align: "center", lineBreak: false });
      x += tCols[3].w;

      const pw = Math.min(64, tCols[4].w - 10);
      drawPill(x + (tCols[4].w - pw) / 2, ry + 5, statusMeta.label, statusMeta.bg, statusMeta.fg, pw);
      x += tCols[4].w;

      // Mini progress bar
      const trackX = x + 5;
      const trackW = 42;
      const trackY = ry + 9;
      doc.roundedRect(trackX, trackY, trackW, 6, 3).fill(COLORS.track);
      if (p > 0) {
        doc.roundedRect(trackX, trackY, Math.max(4, (p / 100) * trackW), 6, 3).fill(statusMeta.fg);
      }
      doc.font("Helvetica-Bold").fontSize(7.8).fillColor(COLORS.text)
        .text(`${p}%`, trackX + trackW + 4, ry + 6.5, { width: 26, align: "right", lineBreak: false });

      cursorY += rowH;
    });
    if (tugas.length > MAKS_PDF_TUGAS) {
      cursorY += 4;
      doc.font("Helvetica-Oblique").fontSize(7.8).fillColor(COLORS.muted)
        .text(`Menampilkan ${MAKS_PDF_TUGAS} dari ${tugas.length} tugas. Laporan Excel memuat semuanya.`, M, cursorY);
      cursorY += 14;
    }
    cursorY += 12;
  }

  // ---------- 6. RINGKASAN & RIWAYAT AKTIVITAS ----------
  const actRight = `Progres: ${stat.aktivitasPerJenis.progres} \u00B7 Tugas: ${stat.aktivitasPerJenis.tugas} \u00B7 Anggota: ${stat.aktivitasPerJenis.anggota}`;
  if (aktivitas.length > 0) ensureSpace(96);
  drawSectionTitle(`Riwayat Aktivitas Terbaru (${aktivitas.length})`, actRight);

  if (!aktivitas.length) {
    doc.font("Helvetica").fontSize(9).fillColor(COLORS.muted).text("Belum ada aktivitas.", M, cursorY);
    cursorY += 18;
  } else {
    // Bar proporsi jenis aktivitas (dengan sudut membulat rapi lewat clip)
    doc.roundedRect(M, cursorY, W, 8, 4).fill(COLORS.track);
    const totalAct = aktivitas.length || 1;
    doc.save();
    doc.roundedRect(M, cursorY, W, 8, 4).clip();
    let ax = M;
    const actSegs = [
      { count: stat.aktivitasPerJenis.progres, color: COLORS.primary },
      { count: stat.aktivitasPerJenis.tugas, color: COLORS.success },
      { count: stat.aktivitasPerJenis.anggota, color: COLORS.amber },
    ];
    actSegs.forEach((s) => {
      const sw = (s.count / totalAct) * W;
      if (sw > 0.5) {
        doc.rect(ax, cursorY, sw, 8).fill(s.color);
        ax += sw;
      }
    });
    doc.restore();
    cursorY += 15;

    const aCols = [
      { label: "Waktu", w: 80, align: "left" },
      { label: "Jenis", w: 58, align: "center" },
      { label: "Oleh", w: 94, align: "left" },
      { label: "Tugas & Keterangan", w: W - 80 - 58 - 94, align: "left" },
    ];

    function drawActHeader() {
      doc.rect(M, cursorY, W, 20).fill(COLORS.headerSoft);
      doc.rect(M, cursorY, W, 20).lineWidth(0.5).strokeColor(COLORS.border).stroke();
      let x = M;
      aCols.forEach((col) => {
        doc.font("Helvetica-Bold").fontSize(7.6).fillColor(COLORS.navy)
          .text(col.label, x + 5, cursorY + 6, { width: col.w - 10, align: col.align, lineBreak: false });
        x += col.w;
      });
      cursorY += 20;
    }

    ensureSpace(46);
    drawActHeader();

    const jenisStyle = {
      progres: { bg: COLORS.primarySoft, fg: COLORS.primary },
      tugas: { bg: COLORS.successBg, fg: COLORS.success },
      anggota: { bg: COLORS.warningBg, fg: COLORS.warningDark },
    };

    aktivitas.slice(0, MAKS_PDF).forEach((a, idx) => {
      const desc = pdfTeks(`${a.tugas ? a.tugas + " - " : ""}${a.ringkas || ""}`);
      doc.font("Helvetica").fontSize(7.6);
      const descH = doc.heightOfString(desc, { width: aCols[3].w - 10 });
      const rowH = Math.max(22, descH + 10);
      ensureSpace(rowH, drawActHeader);

      const ry = cursorY;
      if (idx % 2 === 1) doc.rect(M, ry, W, rowH).fill(COLORS.zebra);
      doc.rect(M, ry, W, rowH).lineWidth(0.4).strokeColor(COLORS.border).stroke();

      let x = M;
      doc.font("Helvetica").fontSize(7.4).fillColor(COLORS.muted)
        .text(pdfTeks(String(a.waktu || "").slice(0, 16)), x + 5, ry + 6, { width: aCols[0].w - 8, lineBreak: false });
      x += aCols[0].w;

      const js = jenisStyle[a.jenis] || { bg: COLORS.headerSoft, fg: COLORS.muted };
      const jw = Math.min(48, aCols[1].w - 8);
      drawPill(x + (aCols[1].w - jw) / 2, ry + 4, LABEL_JENIS[a.jenis] || a.jenis, js.bg, js.fg, jw);
      x += aCols[1].w;

      doc.font("Helvetica-Bold").fontSize(7.6).fillColor(a.oleh ? COLORS.text : COLORS.muted)
        .text(pdfTeks(a.oleh || "Sistem"), x + 5, ry + 6, { width: aCols[2].w - 10, height: 12, ellipsis: true, lineBreak: false });
      x += aCols[2].w;

      doc.font("Helvetica").fontSize(7.6).fillColor(COLORS.text)
        .text(desc, x + 5, ry + 5.5, { width: aCols[3].w - 10 });

      cursorY += rowH;
    });

    if (aktivitas.length > MAKS_PDF) {
      cursorY += 4;
      doc.font("Helvetica-Oblique").fontSize(7.8).fillColor(COLORS.muted)
        .text(`Menampilkan ${MAKS_PDF} dari ${aktivitas.length} aktivitas terbaru. Laporan Excel memuat semuanya.`, M, cursorY);
    }
  }

  // ---------- 7. FOOTER HALAMAN (Hal. X / Y) ----------
  if (typeof doc.bufferedPageRange === "function" && typeof doc.switchToPage === "function") {
    const range = doc.bufferedPageRange();
    const total = range.count;
    for (let i = 0; i < total; i++) {
      doc.switchToPage(range.start + i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const fy = PAGE_H - 28;
      doc.moveTo(M, fy - 7).lineTo(PAGE_W - M, fy - 7).lineWidth(0.5).strokeColor(COLORS.border).stroke();
      doc.font("Helvetica").fontSize(7.5).fillColor(COLORS.muted)
        .text("KontribusiQ \u00B7 Skor hanya rekomendasi, bukan nilai akhir.", M, fy, { width: W - 90, lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.muted)
        .text(`Hal. ${i + 1} / ${total}`, PAGE_W - M - 80, fy, { width: 80, align: "right", lineBreak: false });
      doc.page.margins.bottom = prevBottom;
    }
  }
}

function tulisPdf(res, lap, { docFactory } = {}) {
  const doc = docFactory
    ? docFactory()
    : new PDFDocument({
        size: "A4",
        margin: 36,
        bufferPages: true,
        info: { Title: pdfTeks("Laporan Kontribusi - " + lap.proyek.nama), Author: "KontribusiQ" },
      });

  doc.on("error", (err) => {
    console.error("Gagal membuat stream PDF:", err);
    if (!res.headersSent) res.status(500).json({ error: "Gagal membuat PDF." });
    else if (!res.writableEnded) res.end();
  });

  doc.pipe(res);

  const canDraw =
    typeof doc.rect === "function" &&
    typeof doc.roundedRect === "function" &&
    typeof doc.fill === "function" &&
    typeof doc.addPage === "function" &&
    doc.page &&
    typeof doc.y === "number";

  if (canDraw) {
    tulisPdfVisual(doc, lap);
  } else {
    tulisPdfTeksFallback(doc, lap);
  }

  doc.end();
}

function tulisPdfRekapMataKuliah(rekap, res, { docFactory } = {}) {
  const safeSlug =
    String(rekap.course.kode || `mk-${rekap.course.id}`)
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40) || `mk-${rekap.course.id}`;
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader("Content-Disposition", `attachment; filename="rekap-mk-${safeSlug}.pdf"`);

  const doc = docFactory
    ? docFactory()
    : new PDFDocument({
        size: "A4",
        margin: 36,
        bufferPages: true,
        info: {
          Title: pdfTeks(`Rekap Mata Kuliah - ${rekap.course.kode || ""} ${rekap.course.nama || ""}`.trim()),
          Author: "KontribusiQ",
        },
      });

  doc.on("error", (err) => {
    console.error("Gagal membuat stream PDF rekap MK:", err);
    if (!res.headersSent) res.status(500).json({ error: "Gagal membuat PDF rekap mata kuliah." });
    else if (!res.writableEnded) res.end();
  });
  doc.pipe(res);

  const PAGE_W = doc.page?.width || 595.28;
  const PAGE_H = doc.page?.height || 841.89;
  const M = 36;
  const W = PAGE_W - M * 2;
  const BOTTOM = PAGE_H - 52;
  let cursorY = M;

  function drawContHead() {
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor(COLORS.navy)
      .text(pdfTeks(`Rekap MK ${rekap.course.kode || ""} - ${rekap.course.nama || ""}`), M, 22, { width: W - 90, lineBreak: false });
    doc.font("Helvetica").fontSize(8).fillColor(COLORS.muted)
      .text(pdfTeks(rekap.hari_ini), PAGE_W - M - 85, 22, { width: 85, align: "right", lineBreak: false });
    doc.moveTo(M, 36).lineTo(PAGE_W - M, 36).lineWidth(0.75).strokeColor(COLORS.border).stroke();
    cursorY = 46;
  }

  function ensureSpace(needH, onNew) {
    if (cursorY + needH <= BOTTOM) return;
    doc.addPage();
    drawContHead();
    if (typeof onNew === "function") onNew();
  }

  // Banner
  doc.rect(0, 0, PAGE_W, 88).fill(COLORS.navy);
  doc.rect(0, 88, PAGE_W, 4).fill(COLORS.primary);
  doc.font("Helvetica-Bold").fontSize(8).fillColor(COLORS.primaryLight)
    .text("KONTRIBUSIQ \u00B7 REKAP MATA KULIAH", M, 18, { width: W - 150, lineBreak: false });
  doc.font("Helvetica-Bold").fontSize(15).fillColor(COLORS.white)
    .text(pdfTeks(`${rekap.course.kode ? rekap.course.kode + " - " : ""}${rekap.course.nama || "Mata Kuliah"}`), M, 31, { width: W - 155, height: 22, ellipsis: true });
  const semStr = [rekap.course.semester, rekap.course.tahun].filter(Boolean).join(" ") || "-";
  doc.font("Helvetica").fontSize(8.5).fillColor(COLORS.primaryMuted)
    .text(pdfTeks(`Dosen: ${rekap.course.dosen_nama || "-"}  \u00B7  Periode: ${semStr}`), M, 57, { width: W - 155, lineBreak: false });

  doc.roundedRect(PAGE_W - M - 132, 20, 132, 20, 10).fill(COLORS.navySoft);
  doc.font("Helvetica-Bold").fontSize(8).fillColor("#93C5FD")
    .text(pdfTeks(`Rekap: ${rekap.hari_ini}`), PAGE_W - M - 126, 26, { width: 120, align: "center", lineBreak: false });
  doc.font("Helvetica").fontSize(8.5).fillColor(COLORS.primaryMuted)
    .text(pdfTeks(`${rekap.ringkasan.jumlah_proyek} Kelompok \u00B7 ${rekap.ringkasan.jumlah_mahasiswa} Mahasiswa`), PAGE_W - M - 150, 48, { width: 150, align: "right", lineBreak: false });

  cursorY = 106;

  // 4 KPI cards
  const gap = 8;
  const kpiW = (W - gap * 3) / 4;
  const kpiH = 52;
  const kpis = [
    { label: "Total Kelompok", val: String(rekap.ringkasan.jumlah_proyek), color: COLORS.navy, sub: `${rekap.ringkasan.jumlah_mahasiswa} mahasiswa unik` },
    { label: "Rata-rata Progres", val: rekap.ringkasan.rata_progres === null ? "-" : `${rekap.ringkasan.rata_progres}%`, color: COLORS.primary, sub: "Seluruh proyek aktif" },
    { label: "Disetujui Dosen", val: String(rekap.ringkasan.jumlah_disetujui), color: COLORS.success, sub: "Status tinjauan selesai" },
    { label: "Perlu Revisi", val: String(rekap.ringkasan.jumlah_perlu_revisi), color: rekap.ringkasan.jumlah_perlu_revisi > 0 ? COLORS.warning : COLORS.success, sub: "Menunggu perbaikan" },
  ];
  kpis.forEach((c, idx) => {
    const cx = M + idx * (kpiW + gap);
    doc.roundedRect(cx, cursorY, kpiW, kpiH, 6).fillAndStroke(COLORS.surface, COLORS.border);
    doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.muted).text(c.label, cx + 9, cursorY + 8, { width: kpiW - 18, lineBreak: false });
    doc.font("Helvetica-Bold").fontSize(13.5).fillColor(c.color).text(c.val, cx + 9, cursorY + 19, { width: kpiW - 18, lineBreak: false });
    doc.font("Helvetica").fontSize(7.2).fillColor(COLORS.muted).text(c.sub, cx + 9, cursorY + 37, { width: kpiW - 18, lineBreak: false });
  });
  cursorY += kpiH + 16;

  // Tabel Rekap Kelompok
  doc.rect(M, cursorY + 2, 3, 12).fill(COLORS.primary);
  doc.font("Helvetica-Bold").fontSize(11).fillColor(COLORS.navy).text("Rekap Progres per Kelompok", M + 9, cursorY);
  cursorY += 20;

  const pCols = [
    { label: "Nama Proyek", w: 175, align: "left" },
    { label: "Anggota", w: 50, align: "center" },
    { label: "Tugas", w: 54, align: "center" },
    { label: "Terlambat", w: 56, align: "center" },
    { label: "Progres", w: 72, align: "center" },
    { label: "Tinjauan", w: W - 175 - 50 - 54 - 56 - 72, align: "center" },
  ];
  const drawProjHead = () => {
    doc.rect(M, cursorY, W, 20).fill(COLORS.navy);
    let x = M;
    pCols.forEach((col) => {
      doc.font("Helvetica-Bold").fontSize(7.6).fillColor(COLORS.white)
        .text(col.label, x + 4, cursorY + 6, { width: col.w - 8, align: col.align, lineBreak: false });
      x += col.w;
    });
    cursorY += 20;
  };
  if (!rekap.proyek.length) {
    doc.font("Helvetica").fontSize(9).fillColor(COLORS.muted).text("Belum ada proyek di mata kuliah ini.", M, cursorY);
    cursorY += 18;
  } else {
    drawProjHead();
    rekap.proyek.forEach((p, idx) => {
      const rowH = 22;
      ensureSpace(rowH, drawProjHead);
      const ry = cursorY;
      if (idx % 2 === 1) doc.rect(M, ry, W, rowH).fill(COLORS.zebra);
      doc.rect(M, ry, W, rowH).lineWidth(0.5).strokeColor(COLORS.border).stroke();
      let x = M;
      doc.font("Helvetica-Bold").fontSize(7.8).fillColor(COLORS.text)
        .text(pdfTeks(p.nama), x + 5, ry + 6.5, { width: pCols[0].w - 10, height: 11, ellipsis: true, lineBreak: false });
      x += pCols[0].w;
      doc.font("Helvetica").fontSize(7.8).fillColor(COLORS.muted)
        .text(String(p.jumlah_anggota), x + 3, ry + 6.5, { width: pCols[1].w - 6, align: "center", lineBreak: false });
      x += pCols[1].w;
      doc.text(`${p.tugas_selesai}/${p.jumlah_tugas}`, x + 3, ry + 6.5, { width: pCols[2].w - 6, align: "center", lineBreak: false });
      x += pCols[2].w;
      doc.font(p.tugas_terlambat > 0 ? "Helvetica-Bold" : "Helvetica").fillColor(p.tugas_terlambat > 0 ? COLORS.error : COLORS.muted)
        .text(String(p.tugas_terlambat), x + 3, ry + 6.5, { width: pCols[3].w - 6, align: "center", lineBreak: false });
      x += pCols[3].w;
      doc.font("Helvetica-Bold").fillColor(COLORS.primary)
        .text(p.progres_persen === null ? "-" : `${p.progres_persen}%`, x + 3, ry + 6.5, { width: pCols[4].w - 6, align: "center", lineBreak: false });
      x += pCols[4].w;
      doc.font("Helvetica").fillColor(COLORS.text)
        .text(pdfTeks(LABEL_REVIEW[p.review_status] || "Belum ditinjau"), x + 4, ry + 6.5, { width: pCols[5].w - 8, align: "center", lineBreak: false });
      cursorY += rowH;
    });
    cursorY += 14;
  }

  // Tabel Kontribusi Mahasiswa
  ensureSpace(48);
  doc.rect(M, cursorY + 2, 3, 12).fill(COLORS.primary);
  doc.font("Helvetica-Bold").fontSize(11).fillColor(COLORS.navy).text(`Kontribusi Mahasiswa (${rekap.mahasiswa.length})`, M + 9, cursorY);
  cursorY += 20;

  const mCols = [
    { label: "Mahasiswa", w: 135, align: "left" },
    { label: "Proyek", w: 120, align: "left" },
    { label: "Tugas", w: 48, align: "center" },
    { label: "Waktu", w: 48, align: "center" },
    { label: "Rekan", w: 54, align: "center" },
    { label: "Total", w: 52, align: "center" },
    { label: "Kategori", w: W - 135 - 120 - 48 - 48 - 54 - 52, align: "center" },
  ];
  const drawMhsHead = () => {
    doc.rect(M, cursorY, W, 20).fill(COLORS.navy);
    let x = M;
    mCols.forEach((col) => {
      doc.font("Helvetica-Bold").fontSize(7.6).fillColor(COLORS.white)
        .text(col.label, x + 4, cursorY + 6, { width: col.w - 8, align: col.align, lineBreak: false });
      x += col.w;
    });
    cursorY += 20;
  };
  if (rekap.mahasiswa.length) {
    drawMhsHead();
    rekap.mahasiswa.forEach((m, idx) => {
      const rowH = 22;
      ensureSpace(rowH, drawMhsHead);
      const ry = cursorY;
      if (idx % 2 === 1) doc.rect(M, ry, W, rowH).fill(COLORS.zebra);
      doc.rect(M, ry, W, rowH).lineWidth(0.4).strokeColor(COLORS.border).stroke();
      const tier = kategoriSkor(m.skor_akhir);
      let x = M;
      doc.font("Helvetica-Bold").fontSize(7.6).fillColor(COLORS.text)
        .text(pdfTeks(`${m.nama}${m.peran_proyek === "ketua" ? " (K)" : ""}`), x + 5, ry + 6.5, { width: mCols[0].w - 10, height: 11, ellipsis: true, lineBreak: false });
      x += mCols[0].w;
      doc.font("Helvetica").fontSize(7.4).fillColor(COLORS.muted)
        .text(pdfTeks(m.project_nama), x + 4, ry + 6.5, { width: mCols[1].w - 8, height: 11, ellipsis: true, lineBreak: false });
      x += mCols[1].w;
      doc.text(angka(m.skor_tugas), x + 3, ry + 6.5, { width: mCols[2].w - 6, align: "center", lineBreak: false });
      x += mCols[2].w;
      doc.text(angka(m.skor_ketepatan), x + 3, ry + 6.5, { width: mCols[3].w - 6, align: "center", lineBreak: false });
      x += mCols[3].w;
      doc.text(m.tersembunyi_anonim ? "Anonim" : angka(m.skor_rekan), x + 3, ry + 6.5, { width: mCols[4].w - 6, align: "center", lineBreak: false });
      x += mCols[4].w;
      doc.font("Helvetica-Bold").fillColor(tier.color)
        .text(angka1(m.skor_akhir), x + 3, ry + 6.5, { width: mCols[5].w - 6, align: "center", lineBreak: false });
      x += mCols[5].w;
      doc.font("Helvetica-Bold").fontSize(7.2).fillColor(tier.color)
        .text(tier.label, x + 3, ry + 6.5, { width: mCols[6].w - 6, align: "center", lineBreak: false });
      cursorY += rowH;
    });
  }

  if (typeof doc.bufferedPageRange === "function" && typeof doc.switchToPage === "function") {
    const range = doc.bufferedPageRange();
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i);
      const prevBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const fy = PAGE_H - 28;
      doc.moveTo(M, fy - 7).lineTo(PAGE_W - M, fy - 7).lineWidth(0.5).strokeColor(COLORS.border).stroke();
      doc.font("Helvetica").fontSize(7.5).fillColor(COLORS.muted)
        .text("KontribusiQ \u00B7 Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen.", M, fy, { width: W - 90, lineBreak: false });
      doc.font("Helvetica-Bold").fontSize(7.5).fillColor(COLORS.muted)
        .text(`Hal. ${i + 1} / ${range.count}`, PAGE_W - M - 80, fy, { width: 80, align: "right", lineBreak: false });
      doc.page.margins.bottom = prevBottom;
    }
  }

  doc.end();
}

module.exports = {
  LABEL_STATUS,
  LABEL_JENIS,
  LABEL_REVIEW,
  MAKS_PDF,
  MAKS_PDF_TUGAS,
  pdfTeks,
  kategoriSkor,
  hitungRingkasanLaporan,
  tulisPdf,
  tulisPdfRekapMataKuliah,
};
