// Data awal mode demo (simulasi lokal, tanpa API). Setiap reset memakai salinan baru dari data ini.

export const DEMO_MEMBERS = [
  { id: 1, nama: "Raka Pratama", peran_proyek: "ketua" },
  { id: 2, nama: "Siti Rahma", peran_proyek: "anggota" },
  { id: 3, nama: "Deni Kurniawan", peran_proyek: "anggota" },
  { id: 4, nama: "Nadia Putri", peran_proyek: "anggota" },
];

export const INITIAL_TASKS = [
  {
    id: 101,
    judul: "Perancangan skema data & kontrak API",
    pic_id: 1,
    bobot: 8,
    deadline: "2026-12-06",
    persen: 100,
    tepat_waktu: true,
    bukti: "ERD & spesifikasi endpoint",
  },
  {
    id: 102,
    judul: "Implementasi modul peminjaman & pengembalian",
    pic_id: 2,
    bobot: 9,
    deadline: "2026-12-08",
    persen: 100,
    tepat_waktu: true,
    bukti: "Commit GitHub + screenshot uji API",
  },
  {
    id: 103,
    judul: "Antarmuka katalog & pencarian responsif",
    pic_id: 2,
    bobot: 7,
    deadline: "2026-12-10",
    persen: 80,
    tepat_waktu: true,
    bukti: "Pratinjau tampilan desktop & mobile",
  },
  {
    id: 104,
    judul: "Pengujian skenario pengguna & perbaikan bug",
    pic_id: 3,
    bobot: 7,
    deadline: "2026-12-05",
    persen: 45,
    tepat_waktu: false,
    bukti: "Belum ada pembaruan 4 hari",
  },
  {
    id: 105,
    judul: "Laporan akhir & slide presentasi demo",
    pic_id: 4,
    bobot: 6,
    deadline: "2026-12-12",
    persen: 100,
    tepat_waktu: true,
    bukti: "Tautan Google Slides & draf PDF",
  },
];

// Rating awal: Deni sengaja memiliki selisih skor >= 3 (5 vs 2) untuk memperlihatkan indikator "Perlu Diperiksa" di tampilan Dosen.
export const INITIAL_RATINGS = [
  { rater_id: 1, ratee_id: 2, skor: 5 },
  { rater_id: 3, ratee_id: 2, skor: 5 },
  { rater_id: 4, ratee_id: 2, skor: 4 },

  { rater_id: 2, ratee_id: 1, skor: 5 },
  { rater_id: 3, ratee_id: 1, skor: 4 },
  { rater_id: 4, ratee_id: 1, skor: 5 },

  { rater_id: 1, ratee_id: 3, skor: 2 },
  { rater_id: 2, ratee_id: 3, skor: 5 },
  { rater_id: 4, ratee_id: 3, skor: 2 },

  { rater_id: 1, ratee_id: 4, skor: 4 },
  { rater_id: 2, ratee_id: 4, skor: 5 },
];

export const INITIAL_INDIVIDUAL = [
  {
    id: 1,
    judul: "Resume Bab 5 Normalisasi Basis Data",
    mata_kuliah: "Basis Data",
    deadline_tanggal: "2026-12-07",
    deadline_waktu: "20:00",
    status: "sedang_dikerjakan",
    subtugas: [
      { id: "a1", teks: "Ringkas bentuk normal 1NF–3NF", selesai: true },
      { id: "a2", teks: "Tambahkan contoh tabel studi kasus", selesai: true },
      { id: "a3", teks: "Unggah PDF ke LMS kampus", selesai: false },
    ],
  },
  {
    id: 2,
    judul: "Latihan Soal Analisis Kompleksitas",
    mata_kuliah: "Struktur Data",
    deadline_tanggal: "2026-12-09",
    deadline_waktu: "23:59",
    status: "belum_dikerjakan",
    subtugas: [
      { id: "b1", teks: "Kerjakan soal rekursi 1–5", selesai: false },
      { id: "b2", teks: "Cek ulang notasi Big-O", selesai: false },
    ],
  },
  {
    id: 3,
    judul: "Review Makalah Interaksi Manusia-Komputer",
    mata_kuliah: "IMK",
    deadline_tanggal: "2026-12-05",
    deadline_waktu: "17:00",
    status: "selesai",
    subtugas: [
      { id: "c1", teks: "Analisis heuristik Nielsen", selesai: true },
      { id: "c2", teks: "Susun slide 5 menit", selesai: true },
    ],
  },
];

export const ROLE_HINTS = {
  dosen:
    "Mode Dosen Pengampu (Dr. Budi Santoso): melihat rekap penuh seluruh anggota, skor rekomendasi 40/20/40, serta peringatan 'Perlu Diperiksa' bila selisih penilaian rekan >= 3.",
  ketua:
    "Mode Ketua Kelompok (Raka Pratama): dapat melihat skor tim dan menambah tugas berbobot. Perhatikan bagaimana penilaian rekan Nadia disembunyikan otomatis karena penilai lain di luar Ketua kurang dari 2 (proteksi anonimitas).",
  anggota:
    "Mode Anggota Mahasiswa (Siti Rahma): fokus pada tugas sendiri dan hanya melihat skor kontribusi pribadinya sendiri demi menjaga privasi rekan tim.",
};

export const LABEL_TEMA = { light: "Terang", warm: "Warm", dark: "Gelap" };

export const STATUS_INDIVIDU = {
  belum_dikerjakan: { teks: "Belum dikerjakan", kelas: "" },
  sedang_dikerjakan: { teks: "Sedang dikerjakan", kelas: "badge-info" },
  selesai: { teks: "Selesai", kelas: "badge-success" },
};

export const OPSI_STATUS_INDIVIDU = [
  ["belum_dikerjakan", "Belum dikerjakan"],
  ["sedang_dikerjakan", "Sedang dikerjakan"],
  ["selesai", "Selesai"],
];

export const TIP_PENILAIAN =
  "Coba ubah skor Deni Kurniawan hingga seluruh penilainya memberi nilai berdekatan (selisih < 3), lalu cek tab Skor Kontribusi di mode Dosen — peringatan 'Perlu Diperiksa' akan otomatis hilang.";

export const TUGAS_ID_AWAL = 106;

// Salinan dalam (deep copy) agar perubahan state tidak mengubah data awal.
export function salin(val) {
  return JSON.parse(JSON.stringify(val));
}
