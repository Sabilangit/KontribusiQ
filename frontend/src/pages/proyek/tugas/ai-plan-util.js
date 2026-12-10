// Fungsi murni untuk dialog Bantu Bagi Tugas: penyusunan draft dan pembagian PIC dari saran AI atau template.
import { rentangTumpangTindih } from "./tugas-util.js";

export const MAKS_TUGAS_AI = 15;

// Menyusun draft dari daftar tugas. Tugas diurutkan dari bobot terbesar, lalu tiap tugas diberikan ke anggota
// dengan skor terkecil. Skor = total bobot anggota + 3 untuk tiap jadwal atau tahap yang bertumpuk.
export function susunDraft(listTugas, anggotaList) {
  const beban = anggotaList.map((a) => ({ id: a.id, bobot: 0, tugas: 0, intervals: [], stages: new Set() }));

  const normalized = (listTugas || []).map((t, idx) => ({
    idx,
    checked: true,
    urutan_tahap: Number.isInteger(Number(t.urutan_tahap)) && Number(t.urutan_tahap) >= 1 ? Number(t.urutan_tahap) : null,
    tahap: t.tahap || "",
    prasyarat_tahap: Array.isArray(t.prasyarat_tahap) ? t.prasyarat_tahap : [],
    judul: t.judul || "",
    langkah: Array.isArray(t.langkah) ? t.langkah : [],
    target_selesai: t.target_selesai || "",
    saran_bukti: t.saran_bukti || "",
    deskripsi: t.deskripsi || "",
    bobot: Math.min(10, Math.max(1, Math.round(Number(t.bobot) || 5))),
    tanggal_mulai: t.tanggal_mulai || "",
    deadline: t.deadline || "",
    pic_id: anggotaList[0].id,
  }));

  const orderByWeight = [...normalized].sort((a, b) => b.bobot - a.bobot || a.idx - b.idx);
  for (const item of orderByWeight) {
    let best = beban[0];
    let bestScore = Infinity;
    let bestOverlap = Infinity;
    for (const candidate of beban) {
      let overlap = 0;
      for (const iv of candidate.intervals) {
        if (rentangTumpangTindih(item.tanggal_mulai, item.deadline, iv.start, iv.end)) overlap += 1;
      }
      if (item.urutan_tahap && candidate.stages.has(item.urutan_tahap)) overlap += 1;
      const score = candidate.bobot + overlap * 3;
      if (
        score < bestScore ||
        (score === bestScore && overlap < bestOverlap) ||
        (score === bestScore && overlap === bestOverlap && candidate.tugas < best.tugas)
      ) {
        best = candidate;
        bestScore = score;
        bestOverlap = overlap;
      }
    }
    item.pic_id = best.id;
    best.bobot += item.bobot;
    best.tugas += 1;
    if (item.tanggal_mulai || item.deadline) {
      best.intervals.push({ start: item.tanggal_mulai || item.deadline, end: item.deadline || item.tanggal_mulai });
    }
    if (item.urutan_tahap) best.stages.add(item.urutan_tahap);
  }

  return normalized;
}
