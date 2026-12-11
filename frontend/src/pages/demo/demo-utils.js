// Logika murni mode demo: tanpa DOM dan tanpa state global, sehingga mudah dibaca dan diuji.

const BOBOT = { tugas: 0.4, waktu: 0.2, penilaian: 0.4 };
const MIN_PENILAI = 2;
const MIN_PENILAI_LAIN_KETUA = 2;
const SELISIH_TANDAI = 3;

const bulat1 = (x) => Math.round(x * 10) / 10;
const bulat2 = (x) => Math.round(x * 100) / 100;

// Penilai yang dipakai untuk menghitung skor sesuai peran yang sedang dilihat.
export function viewerFor(role) {
  if (role === "ketua") return { id: 1, role: "mahasiswa", peranProyek: "ketua" };
  if (role === "anggota") return { id: 2, role: "mahasiswa", peranProyek: "anggota" };
  return { id: 99, role: "dosen", peranProyek: null };
}

// Perhitungan kontribusi identik dengan rumus 40/20/40 di skor.js.
export function hitungKontribusi(members, tasks, ratings, viewer) {
  const isKetuaViewer = viewer.role === "mahasiswa" && viewer.peranProyek === "ketua";

  const hasil = members.map((member) => {
    const milik = tasks.filter((t) => t.pic_id === member.id);
    const totalBobot = milik.reduce((sum, t) => sum + t.bobot, 0);
    const skorTugas =
      totalBobot > 0 ? bulat1(milik.reduce((sum, t) => sum + t.bobot * t.persen, 0) / totalBobot) : null;

    let tepat = 0;
    let terlambat = 0;
    for (const task of milik) {
      if (!task.deadline) continue;
      if (task.persen >= 100) {
        if (task.tepat_waktu) tepat++;
        else terlambat++;
      } else if (!task.tepat_waktu) {
        terlambat++;
      }
    }
    const skorWaktu = tepat + terlambat > 0 ? bulat1((tepat / (tepat + terlambat)) * 100) : null;

    const memberRatings = ratings.filter((r) => r.ratee_id === member.id);
    const skors = memberRatings.map((r) => r.skor);
    const hasViewerRated = memberRatings.some((r) => r.rater_id === viewer.id);
    const needsAnonymityGuard = isKetuaViewer || hasViewerRated;
    const otherRatings = needsAnonymityGuard
      ? memberRatings.filter((r) => r.rater_id !== viewer.id)
      : memberRatings;

    const tersembunyiAnonim = needsAnonymityGuard && otherRatings.length < MIN_PENILAI_LAIN_KETUA;
    const cukup = !tersembunyiAnonim && skors.length >= MIN_PENILAI;
    const rata = cukup ? skors.reduce((sum, s) => sum + s, 0) / skors.length : null;
    const skorPenilaian = rata === null ? null : bulat1((rata / 5) * 100);
    const perluDiperiksa =
      cukup && !needsAnonymityGuard && Math.max(...skors) - Math.min(...skors) >= SELISIH_TANDAI;

    const komponen = [
      ["tugas", skorTugas],
      ["waktu", skorWaktu],
      ["penilaian", skorPenilaian],
    ].filter(([, s]) => s !== null);
    const jumlahBobot = komponen.reduce((sum, [k]) => sum + BOBOT[k], 0);
    const total = komponen.length
      ? bulat1(komponen.reduce((sum, [k, v]) => sum + BOBOT[k] * v, 0) / jumlahBobot)
      : null;

    return {
      id: member.id,
      nama: member.nama,
      peran_proyek: member.peran_proyek,
      tugas: { jumlah: milik.length, skor: skorTugas },
      waktu: { tepat, terlambat, skor: skorWaktu },
      penilaian: {
        jumlah_penilai: tersembunyiAnonim ? null : skors.length,
        rata_rata: rata === null ? null : bulat2(rata),
        skor: skorPenilaian,
        perlu_diperiksa: perluDiperiksa,
        tersembunyi_anonim: tersembunyiAnonim,
      },
      skor_total: total,
      lengkap: komponen.length === 3,
    };
  });

  if (viewer.role === "mahasiswa" && viewer.peranProyek !== "ketua") {
    return hasil.filter((m) => m.id === viewer.id);
  }
  return hasil.sort((a, b) => a.nama.localeCompare(b.nama));
}

// Progres proyek = rata-rata tertimbang progres tiap tugas.
export function hitungProgresProyek(tasks) {
  const totalBobot = tasks.reduce((s, t) => s + t.bobot, 0);
  const progres =
    totalBobot > 0 ? bulat1(tasks.reduce((s, t) => s + t.bobot * t.persen, 0) / totalBobot) : 0;
  return { totalBobot, progres };
}

export function statusDariPersen(p) {
  if (p >= 100) return { label: "Selesai", kelas: "badge-success" };
  if (p > 0) return { label: "Sedang dikerjakan", kelas: "badge-info" };
  return { label: "Belum dimulai", kelas: "" };
}

// Kelas lebar bilah progres (w-0..w-100), dibatasi 0–100 dan dibulatkan ke persen
// terdekat. Dipakai sebagai class agar lebar bilah tidak memakai atribut style inline.
export function lebarBar(pct) {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  return `w-${Math.round(clamped)}`;
}

export function formatTanggal(s) {
  if (!s) return "Tanpa deadline";
  const [y, m, d] = s.split("-");
  return `${d}/${m}/${y}`;
}

export function inisial(nama) {
  const bagian = String(nama || "").trim().split(/\s+/).filter(Boolean);
  return ((bagian[0] || "?").charAt(0) + (bagian[1] || "").charAt(0)).toUpperCase();
}

// Isi berkas CSV rekap skor dengan format yang sama seperti versi sebelumnya.
export function avatarTone(nama) {
  const str = String(nama || "").trim().toLowerCase();
  let hash = 0;
  for (let index = 0; index < str.length; index += 1) hash = (hash * 31 + str.charCodeAt(index)) >>> 0;
  return "av-" + (hash % 6);
}

export function buildCsv(rows) {
  const header = [
    "Nama",
    "Peran",
    "Skor Tugas (40%)",
    "Skor Waktu (20%)",
    "Skor Penilaian Rekan (40%)",
    "Skor Total",
    "Perlu Diperiksa",
  ];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = [
    header.map(esc).join(","),
    ...rows.map((a) =>
      [
        a.nama,
        a.peran_proyek,
        a.tugas.skor ?? "-",
        a.waktu.skor ?? "-",
        a.penilaian.tersembunyi_anonim ? "Anonim" : (a.penilaian.skor ?? "-"),
        a.skor_total ?? "-",
        a.penilaian.perlu_diperiksa ? "Ya" : "Tidak",
      ]
        .map(esc)
        .join(",")
    ),
  ];
  return lines.join("\r\n") + "\r\n";
}
