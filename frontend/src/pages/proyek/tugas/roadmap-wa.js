// Teks roadmap untuk disalin ke WhatsApp. Dipakai roadmap live di tab Tugas dan dialog Bantu Bagi Tugas (draft).
import {
  STATUS_TAHAP_META,
  formatRentangTanggal,
  formatTanggalPendek,
  kelompokkanTahapRoadmap,
  parsePanduanTugas,
} from "./tugas-util.js";

export function formatRingkasanWhatsapp(
  terpilih,
  { project, anggota, user, hariIni, ringkasanAlur = "", modeLive = false }
) {
  const anggotaList = anggota.length ? anggota : [{ id: user.id, nama: user.nama }];
  const namaMap = new Map(anggotaList.map((a) => [a.id, a.nama]));
  const model = kelompokkanTahapRoadmap(terpilih, { hariIni, namaMap });
  const alur = String(ringkasanAlur || "").trim();

  const lines = [
    "*ROADMAP & PEMBAGIAN TUGAS*",
    `Proyek: ${project.nama}`,
  ];
  if (model.minDate && model.maxDate) {
    lines.push(`Periode: ${formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true })}`);
  } else if (project.deadline) {
    lines.push(`Deadline proyek: ${formatTanggalPendek(project.deadline)}`);
  }
  if (alur) {
    lines.push("");
    lines.push("*Alur Kerja:*");
    lines.push(alur);
  }

  for (const st of model.stages) {
    lines.push("");
    lines.push("────────────────────");
    const judulTahap = st.urutan
      ? `*TAHAP ${st.urutan} — ${st.nama}*`
      : `*${st.nama.toUpperCase()}*`;
    const ketAlur = [];
    if (st.prasyarat.length) ketAlur.push(`Setelah Tahap ${st.prasyarat.join(" & ")}`);
    if (st.paralelDengan.length) ketAlur.push(`Paralel dgn Tahap ${st.paralelDengan.join(", ")}`);
    lines.push(ketAlur.length ? `${judulTahap}\n_(${ketAlur.join(" · ")})_` : judulTahap);

    if (st.mulai || st.selesai) {
      lines.push(`Jadwal: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`);
    }
    if (st.pics.length) {
      lines.push(`PIC: ${st.pics.map((p) => p.nama).join(", ")}`);
    }
    if (modeLive) {
      const meta = STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
      lines.push(`Progres tahap: ${st.persen}% (${meta.label})`);
    }
    lines.push("");

    st.tasks.forEach((item, idx) => {
      const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
      const parsedGuide = (!item.target_selesai && !item.saran_bukti && item.deskripsi)
        ? parsePanduanTugas(item.deskripsi)
        : null;
      const targetTeks = item.target_selesai || (parsedGuide && parsedGuide.targetSelesai) || "";
      const buktiTeks = item.saran_bukti || (parsedGuide && parsedGuide.saranBukti) || "";
      const statusLive = modeLive ? ` · Progres ${Number(item.persen) || 0}%` : "";

      lines.push(`${idx + 1}. ${item.judul}`);
      lines.push(`   • PIC: ${picNama} · Bobot ${item.bobot}${statusLive}`);
      const rentangItem = formatRentangTanggal(item.tanggal_mulai, item.deadline);
      const rentangStage = formatRentangTanggal(st.mulai, st.selesai);
      if ((item.tanggal_mulai || item.deadline) && (st.tasks.length > 1 || rentangItem !== rentangStage)) {
        lines.push(`   • Jadwal: ${rentangItem}`);
      }
      if (targetTeks) lines.push(`   • Target: ${targetTeks}`);
      if (buktiTeks) lines.push(`   • Bukti: ${buktiTeks}`);
    });
  }

  // Ringkasan beban per anggota di akhir pesan agar mudah dipindai
  const bebanOrang = new Map();
  for (const item of terpilih) {
    const picNama = item.pic_nama || namaMap.get(Number(item.pic_id)) || "Anggota";
    const cur = bebanOrang.get(picNama) || { tugas: 0, bobot: 0 };
    cur.tugas += 1;
    cur.bobot += Number(item.bobot) || 0;
    bebanOrang.set(picNama, cur);
  }
  if (bebanOrang.size) {
    lines.push("");
    lines.push("────────────────────");
    lines.push("*RINGKASAN BEBAN TIM*");
    for (const [nama, stat] of bebanOrang) {
      lines.push(`• ${nama}: ${stat.tugas} tugas (Bobot ${stat.bobot})`);
    }
  }

  return lines.join("\n").trim();
}
