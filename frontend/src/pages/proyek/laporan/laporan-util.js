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

export function kategoriSkor(skor) {
  if (typeof skor !== "number" || !Number.isFinite(skor)) {
    return { kunci: "kosong", label: "Belum ada", badgeClass: "", barClass: "" };
  }
  if (skor >= 80) {
    return { kunci: "kuat", label: "Kuat", badgeClass: "badge-success", barClass: "tier-kuat" };
  }
  if (skor >= 60) {
    return { kunci: "cukup", label: "Cukup", badgeClass: "badge-primary", barClass: "tier-cukup" };
  }
  return { kunci: "perhatian", label: "Perlu Perhatian", badgeClass: "badge-error", barClass: "tier-perhatian" };
}

export function hitungKeseimbanganTim(anggota = []) {
  const skorValid = anggota.map((a) => a.skor_total).filter((v) => typeof v === "number" && Number.isFinite(v));
  const rata = rataRata(skorValid);
  const min = skorValid.length ? Math.min(...skorValid) : null;
  const max = skorValid.length ? Math.max(...skorValid) : null;
  const rentang = skorValid.length >= 2 ? Math.round((max - min) * 10) / 10 : null;

  let label = "Belum cukup data";
  let tone = "neutral";
  if (rentang !== null) {
    if (rentang < 20) {
      label = "Seimbang";
      tone = "success";
    } else if (rentang < 35) {
      label = "Sedang";
      tone = "warning";
    } else {
      label = "Ketimpangan Tinggi";
      tone = "error";
    }
  }

  const lengkapCount = anggota.filter((a) => Boolean(a.lengkap)).length;
  const perluList = anggota.filter((a) => {
    const flagNilai = Boolean(a.penilaian && !a.penilaian.tersembunyi_anonim && a.penilaian.perlu_diperiksa);
    const skorRendah = typeof a.skor_total === "number" && a.skor_total < 60;
    return flagNilai || skorRendah;
  });

  return {
    rata,
    min,
    max,
    rentang,
    label,
    tone,
    lengkapCount,
    totalAnggota: anggota.length,
    perluCount: perluList.length,
    perluNama: perluList.map((a) => a.nama).slice(0, 2),
  };
}

export function hitungProfilRubrik(anggota = []) {
  const valid = anggota
    .filter((a) => a.penilaian && !a.penilaian.tersembunyi_anonim && a.penilaian.rubrik_rata_rata)
    .map((a) => a.penilaian.rubrik_rata_rata);
  if (!valid.length) return null;
  const avg2 = (key) => {
    const nums = valid.map((r) => Number(r[key])).filter((n) => Number.isFinite(n));
    if (!nums.length) return null;
    return Math.round((nums.reduce((s, n) => s + n, 0) / nums.length) * 100) / 100;
  };
  return {
    kualitas: avg2("kualitas"),
    komunikasi: avg2("komunikasi"),
    tanggung_jawab: avg2("tanggung_jawab"),
    count: valid.length,
  };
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

export function inisialNama(nama) {
  const bagian = String(nama || "").trim().split(/\s+/).filter(Boolean);
  if (!bagian.length) return "?";
  return ((bagian[0]?.[0] || "") + (bagian[1]?.[0] || bagian[0]?.[1] || "")).toUpperCase();
}

export function parseWaktuUtc(s) {
  if (!s) return null;
  const raw = String(s).trim();
  const iso = raw.includes("T") ? raw : raw.replace(" ", "T");
  const d = new Date(/(Z|[+-]\d{2}:?\d{2})$/.test(iso) ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function formatWaktu(s) {
  const d = parseWaktuUtc(s);
  return d ? d.toLocaleString("id-ID") : String(s || "");
}

function localDateKey(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function formatHariAktivitas(s) {
  const d = parseWaktuUtc(s);
  if (!d) return { key: "lainnya", label: "Tanggal tidak tercatat", jam: "" };
  const key = localDateKey(d);
  const now = new Date();
  const todayKey = localDateKey(now);
  const yest = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  const yestKey = localDateKey(yest);

  const tanggalStr = d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  const jam = d.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (key === todayKey) return { key, label: `Hari ini · ${tanggalStr}`, jam };
  if (key === yestKey) return { key, label: `Kemarin · ${tanggalStr}`, jam };
  return { key, label: tanggalStr, jam };
}

export function tautanBuktiAman(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^https?:\/\//i.test(trimmed)) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const short = `${u.hostname}${u.pathname === "/" ? "" : u.pathname}`.replace(/\/$/, "");
    return { href: u.href, label: short.length > 42 ? `${short.slice(0, 39)}...` : short };
  } catch {
    return null;
  }
}

export function hitungStatAktivitas(aktivitas = [], anggotaProyek = []) {
  const now = new Date();
  const tujuhHariLalu = now.getTime() - 7 * 24 * 60 * 60 * 1000;

  let mingguIni = 0;
  let progresCount = 0;
  let denganBuktiCount = 0;
  let tugasCount = 0;
  let anggotaCount = 0;
  const byDay = new Map();
  const byActor = new Map();
  let latestDate = null;

  for (const m of anggotaProyek) {
    if (m && m.nama) {
      byActor.set(m.nama, { nama: m.nama, peran: m.peran_proyek || "anggota", total: 0, progres: 0, tugas: 0 });
    }
  }

  for (const a of aktivitas) {
    const d = parseWaktuUtc(a.waktu);
    if (d) {
      if (!latestDate || d > latestDate) latestDate = d;
      if (d.getTime() >= tujuhHariLalu) mingguIni++;
      const dk = localDateKey(d);
      if (!byDay.has(dk)) byDay.set(dk, { key: dk, progres: 0, tugas: 0, anggota: 0, total: 0 });
      const slot = byDay.get(dk);
      if (a.jenis === "progres") slot.progres++;
      else if (a.jenis === "tugas") slot.tugas++;
      else if (a.jenis === "anggota") slot.anggota++;
      slot.total++;
    }

    if (a.jenis === "progres") {
      progresCount++;
      if (a.bukti_url || a.ada_screenshot || (a.ringkas && (a.ringkas.includes("(bukti:") || a.ringkas.includes("[ada screenshot]")))) {
        denganBuktiCount++;
      }
    } else if (a.jenis === "tugas") {
      tugasCount++;
    } else if (a.jenis === "anggota") {
      anggotaCount++;
    }

    const aktor = a.oleh || a.anggota_nama || null;
    if (aktor) {
      if (!byActor.has(aktor)) {
        byActor.set(aktor, { nama: aktor, peran: a.peran_proyek || "anggota", total: 0, progres: 0, tugas: 0 });
      }
      const entry = byActor.get(aktor);
      entry.total++;
      if (a.jenis === "progres") entry.progres++;
      else if (a.jenis === "tugas") entry.tugas++;
    }
  }

  // Bangun 7 hari terakhir (bila semua aktivitas historis >7 hari lalu, jangkar ke tanggal aktivitas terakhir agar grafik tetap bermakna).
  const anchor = latestDate && latestDate.getTime() < tujuhHariLalu ? latestDate : now;
  const trenHarian = [];
  for (let i = 6; i >= 0; i--) {
    const day = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate() - i);
    const key = localDateKey(day);
    const label = day.toLocaleDateString("id-ID", { day: "numeric", month: "short" });
    const data = byDay.get(key) || { key, progres: 0, tugas: 0, anggota: 0, total: 0 };
    trenHarian.push({ ...data, label, isLatest: i === 0 });
  }

  const perAnggota = [...byActor.values()].sort((x, y) => y.total - x.total || x.nama.localeCompare(y.nama, "id"));
  const totalAnggota = perAnggota.length;
  const aktifCount = perAnggota.filter((x) => x.total > 0).length;
  const pasifCount = Math.max(0, totalAnggota - aktifCount);

  return {
    total: aktivitas.length,
    mingguIni,
    progresCount,
    denganBuktiCount,
    tugasCount,
    anggotaCount,
    trenHarian,
    perAnggota,
    aktifCount,
    totalAnggota,
    pasifCount,
  };
}

export function teksAktivitas(a) {
  return a.jenis === "anggota" ? a.ringkas : `${a.oleh}${a.tugas ? " · " + a.tugas : ""}: ${a.ringkas}`;
}
