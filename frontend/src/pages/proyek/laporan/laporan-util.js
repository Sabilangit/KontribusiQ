// Konstanta, aturan akses, dan fungsi hitung untuk tab Penilaian, Kontribusi, dan Aktivitas.
// Dipakai komponen Svelte di folder ini dan shell.svelte.js (aturan tampil tab).

export const TAB_LAPORAN = ["penilaian", "kontribusi", "aktivitas"];

const anggotaProyek = (ctx) =>
  Boolean(ctx.project && ["ketua", "anggota"].includes(ctx.project.peran_proyek));
const bolehLaporan = (ctx) =>
  Boolean(ctx.project && ctx.project.peran_proyek === "ketua") || ctx.user.role === "dosen" || ctx.user.role === "admin";

export const bolehTabLaporan = {
  penilaian: anggotaProyek,
  kontribusi: (ctx) => anggotaProyek(ctx) || ctx.user.role === "dosen" || ctx.user.role === "admin",
  aktivitas: bolehLaporan,
};

export const LABEL_SKOR = ["", "Sangat kurang", "Kurang", "Cukup", "Baik", "Sangat baik"];
export const KRITERIA_RUBRIK = [
  { key: "kualitas", label: "Kualitas hasil", desc: "Ketelitian, kerapian, dan kualitas output tugas" },
  { key: "komunikasi", label: "Komunikasi & kerja sama", desc: "Responsif berdiskusi dan membantu koordinasi tim" },
  { key: "tanggung_jawab", label: "Tanggung jawab & inisiatif", desc: "Komitmen menuntaskan tugas sesuai kesepakatan" },
];
export const JUMLAH_AKTIVITAS = 30;
export const LABEL_JENIS = { progres: "Progres", tugas: "Tugas", anggota: "Anggota" };

export function teksSkor(s) {
  if (s === null || s === undefined) return "Belum dinilai";
  const rounded = Math.max(1, Math.min(5, Math.round(Number(s))));
  const angka = Number.isInteger(Number(s)) ? String(s) : Number(s).toFixed(2);
  return `Rata-rata ${angka}/5 (${LABEL_SKOR[rounded]})`;
}

// Skor awal tiap kriteria rubrik: nilai rubrik tersimpan, bila tidak ada pakai skor umum.
export function nilaiRubrikAwal(r) {
  const defaultSkor =
    r.skor !== null && r.skor !== undefined ? Math.max(1, Math.min(5, Math.round(Number(r.skor)))) : null;
  return {
    kualitas: r.rubrik && r.rubrik.kualitas ? Number(r.rubrik.kualitas) : defaultSkor,
    komunikasi: r.rubrik && r.rubrik.komunikasi ? Number(r.rubrik.komunikasi) : defaultSkor,
    tanggung_jawab: r.rubrik && r.rubrik.tanggung_jawab ? Number(r.rubrik.tanggung_jawab) : defaultSkor,
  };
}

// Rata-rata tiga kriteria dibulatkan dua desimal. Null bila ada kriteria yang belum dipilih.
export function rataRubrik(nilai) {
  const vals = KRITERIA_RUBRIK.map((k) => nilai[k.key]);
  if (vals.some((v) => !v)) return null;
  return Math.round(((vals[0] + vals[1] + vals[2]) / 3) * 100) / 100;
}

export function rataRata(angka) {
  const valid = angka.filter((n) => typeof n === "number" && Number.isFinite(n));
  if (!valid.length) return null;
  return Math.round((valid.reduce((s, n) => s + n, 0) / valid.length) * 10) / 10;
}

export function hitungSegmenAnggota(a, b) {
  const komponen = [
    { kunci: "tugas", label: "Tugas", kelas: "weight-tugas", bobot: Number(b.tugas) || 0, skor: a.tugas.skor },
    { kunci: "waktu", label: "Ketepatan waktu", kelas: "weight-waktu", bobot: Number(b.waktu) || 0, skor: a.waktu.skor },
    {
      kunci: "nilai",
      label: "Penilaian rekan",
      kelas: "weight-nilai",
      bobot: Number(b.penilaian) || 0,
      skor: a.penilaian.tersembunyi_anonim ? null : a.penilaian.skor,
    },
  ];
  const tersedia = komponen.filter((k) => typeof k.skor === "number" && k.bobot > 0);
  const totalBobot = tersedia.reduce((s, k) => s + k.bobot, 0);
  if (!totalBobot) return [];
  return tersedia.map((k) => {
    const porsi = Math.round(((k.skor * k.bobot) / totalBobot) * 10) / 10;
    return { ...k, porsi };
  });
}

export const klampPersen = (nilai) => Math.max(0, Math.min(100, Number(nilai) || 0));

export function formatWaktu(s) {
  return new Date(s.replace(" ", "T") + "Z").toLocaleString("id-ID");
}

export function teksAktivitas(a) {
  return a.jenis === "anggota" ? a.ringkas : `${a.oleh}${a.tugas ? " · " + a.tugas : ""}: ${a.ringkas}`;
}
