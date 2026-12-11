// Konstanta dan fungsi bantu untuk halaman Tugas Individu.
import { getRuntimeApi } from "../../lib/runtime-api.js";

export const FILTER = [
  { key: "semua", label: "Semua", uji: () => true },
  { key: "belum_dikerjakan", label: "Belum Dikerjakan", uji: (t) => t.status === "belum_dikerjakan" },
  { key: "sedang_dikerjakan", label: "Sedang Dikerjakan", uji: (t) => t.status === "sedang_dikerjakan" },
  { key: "selesai", label: "Selesai", uji: (t) => t.status === "selesai" },
  { key: "terlambat", label: "Terlambat", uji: (t) => Boolean(t.is_terlambat) },
];

export const LABEL_PRIORITAS = {
  rendah: { label: "Rendah", kelas: "" },
  sedang: { label: "Sedang", kelas: "badge-warning" },
  tinggi: { label: "Tinggi", kelas: "badge-error" },
};

export const LABEL_STATUS = {
  belum_dikerjakan: { label: "Belum dikerjakan", kelas: "", ikon: null },
  sedang_dikerjakan: { label: "Sedang dikerjakan", kelas: "badge-info", ikon: null },
  selesai: { label: "Selesai", kelas: "badge-success", ikon: "check" },
  terlambat: { label: "Terlambat", kelas: "badge-error", ikon: "alert-triangle" },
};

export const LABEL_PENGULANGAN = {
  harian: "Harian",
  mingguan: "Mingguan",
  bulanan: "Bulanan",
};

export const KOLOM_KANBAN = [
  { kunci: "belum_dikerjakan", judul: "Belum dikerjakan", next: "sedang_dikerjakan", nextLabel: "Mulai" },
  { kunci: "sedang_dikerjakan", judul: "Sedang dikerjakan", next: "selesai", nextLabel: "Selesaikan" },
  { kunci: "selesai", judul: "Selesai", next: "belum_dikerjakan", nextLabel: "Buka lagi" },
];

// Pesan galat dari server dipetakan ke kolom form yang bersangkutan.
export const PETA_GALAT = {
  "Judul tugas wajib diisi.": "judul",
  "Judul tugas maksimal 150 karakter.": "judul",
  "Format judul tugas tidak valid.": "judul",
  "Nama mata kuliah maksimal 100 karakter.": "mata_kuliah",
  "Format nama mata kuliah tidak valid.": "mata_kuliah",
  "Tanggal deadline wajib diisi.": "deadline_tanggal",
  "Tanggal deadline harus berformat YYYY-MM-DD yang valid.": "deadline_tanggal",
  "Format tanggal deadline tidak valid.": "deadline_tanggal",
  "Waktu deadline harus berformat HH:mm (00:00 sampai 23:59).": "deadline_waktu",
  "Format waktu deadline tidak valid.": "deadline_waktu",
  "Prioritas harus rendah, sedang, atau tinggi.": "prioritas",
  "Status harus belum_dikerjakan, sedang_dikerjakan, atau selesai.": "status",
  "Deskripsi tugas maksimal 2000 karakter.": "deskripsi",
  "Tautan referensi harus diawali http:// atau https:// (maksimal 500 karakter).": "tautan_url",
  "Format tautan referensi tidak valid.": "tautan_url",
};

export const VIEW_KEY = "kontribusiq-individu-view";

export function tgl(s) {
  return getRuntimeApi("K").tgl(s);
}

export function tautanAman(t) {
  return typeof t.tautan_url === "string" && /^https?:\/\//i.test(t.tautan_url);
}

// Hitung sisa waktu dan gaya label deadline untuk satu tugas.
export function formatCountdown(t) {
  if (t.status === "selesai") {
    return { teks: "Selesai", kelas: "done", ikon: "check" };
  }
  if (t.is_terlambat) {
    if (t.sisa_hari < 0) {
      return { teks: `Terlambat ${-t.sisa_hari} hari`, kelas: "late", ikon: "alert-triangle" };
    }
    const lewatMenit = Math.max(1, -Number(t.sisa_menit || 0));
    if (lewatMenit >= 60) {
      const jam = Math.floor(lewatMenit / 60);
      const mnt = lewatMenit % 60;
      return {
        teks: mnt > 0 ? `Terlambat ${jam} jam ${mnt} mnt` : `Terlambat ${jam} jam`,
        kelas: "late",
        ikon: "alert-triangle",
      };
    }
    return { teks: `Terlambat ${lewatMenit} menit`, kelas: "late", ikon: "alert-triangle" };
  }
  if (t.is_hari_ini) {
    if (t.deadline_waktu && typeof t.sisa_menit === "number" && t.sisa_menit > 0) {
      const jam = Math.floor(t.sisa_menit / 60);
      const mnt = t.sisa_menit % 60;
      const sisa = jam > 0 ? (mnt > 0 ? `${jam} jam ${mnt} mnt lagi` : `${jam} jam lagi`) : `${mnt} menit lagi`;
      return { teks: `Hari ini · ${sisa}`, kelas: "soon", ikon: "clock" };
    }
    return { teks: "Hari ini", kelas: "soon", ikon: "clock" };
  }
  if (t.sisa_hari === 1) {
    return { teks: "Besok", kelas: "soon", ikon: "clock" };
  }
  if (t.sisa_hari <= 3) {
    return { teks: `${t.sisa_hari} hari lagi`, kelas: "soon", ikon: "clock" };
  }
  return { teks: `${t.sisa_hari} hari lagi`, kelas: "", ikon: "clock" };
}

// Warna titik kalender: selesai, terlambat, mepet (≤3 hari), atau terjadwal.
export function statusKalender(t) {
  if (t.status === "selesai") return "done";
  if (t.is_terlambat) return "late";
  if (t.is_segera) return "soon";
  return "ok";
}

export function urutkan(items, urut) {
  const salinan = [...items];
  if (urut === "created_desc") {
    return salinan.sort(
      (a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || b.id - a.id
    );
  }
  if (urut === "created_asc") {
    return salinan.sort(
      (a, b) => String(a.created_at || "").localeCompare(String(b.created_at || "")) || a.id - b.id
    );
  }
  return salinan.sort((a, b) => {
    const doneDiff = Number(a.status === "selesai") - Number(b.status === "selesai");
    if (doneDiff !== 0) return doneDiff;
    const dateDiff = String(a.deadline_tanggal || "").localeCompare(String(b.deadline_tanggal || ""));
    if (dateDiff !== 0) return dateDiff;
    const timeDiff = String(a.deadline_waktu || "23:59").localeCompare(String(b.deadline_waktu || "23:59"));
    if (timeDiff !== 0) return timeDiff;
    return a.id - b.id;
  });
}

// Validasi lokal form. Mengembalikan objek { kolom: pesan }; objek kosong berarti valid.
// Urutan kunci mengikuti urutan kolom di form, dipakai untuk fokus ke galat pertama.
export function hitungErrorForm(form) {
  const galat = {};
  const judul = String(form.judul || "").trim();
  const mataKuliah = String(form.mata_kuliah || "").trim();
  const deadlineTanggal = String(form.deadline_tanggal || "").trim();
  const deadlineWaktu = String(form.deadline_waktu || "").trim();
  const deskripsi = String(form.deskripsi || "").trim();
  const tautanUrl = String(form.tautan_url || "").trim();

  if (!judul) galat.judul = "Judul tugas wajib diisi.";
  else if (judul.length > 150) galat.judul = "Judul tugas maksimal 150 karakter.";

  if (mataKuliah.length > 100) galat.mata_kuliah = "Nama mata kuliah maksimal 100 karakter.";

  if (!deadlineTanggal) galat.deadline_tanggal = "Tanggal deadline wajib diisi.";
  else if (!/^\d{4}-\d{2}-\d{2}$/.test(deadlineTanggal)) {
    galat.deadline_tanggal = "Tanggal deadline harus berformat YYYY-MM-DD yang valid.";
  }

  if (deadlineWaktu && !/^([01]\d|2[0-3]):[0-5]\d$/.test(deadlineWaktu)) {
    galat.deadline_waktu = "Waktu deadline harus berformat HH:mm.";
  }

  if (deskripsi.length > 2000) galat.deskripsi = "Deskripsi tugas maksimal 2000 karakter.";

  if (tautanUrl && (tautanUrl.length > 500 || !/^https?:\/\/\S+$/i.test(tautanUrl))) {
    galat.tautan_url = "Tautan referensi harus diawali http:// atau https://.";
  }

  return galat;
}

export function bangunPayload(form, subtugas) {
  return {
    judul: String(form.judul || "").trim(),
    mata_kuliah: String(form.mata_kuliah || "").trim(),
    deadline_tanggal: String(form.deadline_tanggal || "").trim(),
    deadline_waktu: String(form.deadline_waktu || "").trim() || null,
    prioritas: form.prioritas,
    status: form.status,
    pengulangan: form.pengulangan || "tidak",
    deskripsi: String(form.deskripsi || "").trim(),
    tautan_url: String(form.tautan_url || "").trim() || null,
    subtugas: subtugas.map((s) => ({ id: s.id, teks: s.teks, selesai: Boolean(s.selesai) })),
  };
}

export function bangunEventIcs(tasks) {
  return tasks.map((t) => ({
    uid: `ind-${t.id}`,
    judul: t.mata_kuliah ? `[${t.mata_kuliah}] ${t.judul}` : t.judul,
    tanggal: t.deadline_tanggal,
    waktu: t.deadline_waktu || null,
    deskripsi: [t.deskripsi, t.tautan_url ? `Tautan: ${t.tautan_url}` : ""].filter(Boolean).join("\n"),
  }));
}
