const db = require("./db");

const BOBOT = { tugas: 0.4, waktu: 0.2, penilaian: 0.4 };
const MIN_PENILAI = 2;
const SELISIH_TANDAI = 3;

const bulat1 = (x) => Math.round(x * 10) / 10;
const bulat2 = (x) => Math.round(x * 100) / 100;

function hitungKontribusi(projectId) {
  const anggota = db
    .prepare(
      `SELECT u.id, u.nama, m.peran_proyek
       FROM project_members m JOIN users u ON u.id = m.user_id
       WHERE m.project_id = ? ORDER BY u.nama`
    )
    .all(projectId);

  const semuaTugas = db
    .prepare(
      `SELECT t.id, t.pic_id, t.bobot, t.deadline,
              COALESCE((SELECT persen FROM progress_logs WHERE task_id = t.id ORDER BY id DESC LIMIT 1), 0) AS persen
       FROM tasks t WHERE t.project_id = ?`
    )
    .all(projectId);

  const hariIni = db.prepare("SELECT date('now') AS d").get().d;

  // Waktu tugas mencapai 100% (tanpa dikoreksi turun lagi sesudahnya).
  const selesaiPada = db.prepare(
    `SELECT MIN(created_at) AS waktu FROM progress_logs
     WHERE task_id = ? AND persen = 100
       AND id > COALESCE((SELECT MAX(id) FROM progress_logs WHERE task_id = ? AND persen < 100), 0)`
  );

  const semuaNilai = db
    .prepare("SELECT ratee_id, skor FROM peer_ratings WHERE project_id = ?")
    .all(projectId);

  const hasil = anggota.map((a) => {
    const milik = semuaTugas.filter((t) => t.pic_id === a.id);

    // 1) Penyelesaian tugas berbobot
    const totalBobot = milik.reduce((s, t) => s + t.bobot, 0);
    const skorTugas =
      totalBobot > 0 ? bulat1(milik.reduce((s, t) => s + t.bobot * t.persen, 0) / totalBobot) : null;

    // 2) Ketepatan waktu
    let tepat = 0;
    let terlambat = 0;
    for (const t of milik) {
      if (!t.deadline) continue;
      if (t.persen >= 100) {
        const w = selesaiPada.get(t.id, t.id).waktu;
        const tanggal = w ? w.slice(0, 10) : null;
        if (tanggal && tanggal <= t.deadline) tepat++;
        else terlambat++;
      } else if (hariIni > t.deadline) {
        terlambat++;
      }
    }
    const skorWaktu =
      tepat + terlambat > 0 ? bulat1((tepat / (tepat + terlambat)) * 100) : null;

    // 3) Penilaian rekan (anonim, minimal MIN_PENILAI orang)
    const skors = semuaNilai.filter((r) => r.ratee_id === a.id).map((r) => r.skor);
    const cukup = skors.length >= MIN_PENILAI;
    const rata = cukup ? skors.reduce((s, x) => s + x, 0) / skors.length : null;
    const skorPenilaian = rata === null ? null : bulat1((rata / 5) * 100);
    const perluDiperiksa = cukup && Math.max(...skors) - Math.min(...skors) >= SELISIH_TANDAI;

    // Total: bobot dihitung ulang dari komponen yang punya data.
    const komponen = [
      ["tugas", skorTugas],
      ["waktu", skorWaktu],
      ["penilaian", skorPenilaian],
    ].filter(([, s]) => s !== null);
    const jumlahBobot = komponen.reduce((s, [k]) => s + BOBOT[k], 0);
    const total = komponen.length
      ? bulat1(komponen.reduce((s, [k, v]) => s + BOBOT[k] * v, 0) / jumlahBobot)
      : null;

    return {
      id: a.id,
      nama: a.nama,
      peran_proyek: a.peran_proyek,
      tugas: { jumlah: milik.length, skor: skorTugas },
      waktu: { tepat, terlambat, skor: skorWaktu },
      penilaian: {
        jumlah_penilai: skors.length,
        rata_rata: rata === null ? null : bulat2(rata),
        skor: skorPenilaian,
        perlu_diperiksa: perluDiperiksa,
      },
      skor_total: total,
      lengkap: komponen.length === 3,
    };
  });

  return {
    bobot: { tugas: 40, waktu: 20, penilaian: 40 },
    min_penilai: MIN_PENILAI,
    catatan: "Skor ini hanya rekomendasi, bukan nilai akhir. Dosen yang menentukan nilai akhir.",
    anggota: hasil,
  };
}

module.exports = { hitungKontribusi };