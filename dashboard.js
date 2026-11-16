const express = require("express");
const db = require("./db");
const { requireLogin } = require("./middleware");

const router = express.Router();
router.use(requireLogin);

const BATAS_SEGERA = 3;
const BATAS_DIAM = 3;
const bulat1 = (x) => Math.round(x * 10) / 10;

function hariSelisih(a, b) {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}

router.get("/", (req, res) => {
  const user = req.user;
  const lihatSemua = user.role === "dosen" || user.role === "admin";
  const hariIni = db.prepare("SELECT date('now') AS d").get().d;

  const proyek = lihatSemua
    ? db.prepare("SELECT p.*, NULL AS peran_proyek FROM projects p ORDER BY p.created_at DESC, p.id DESC").all()
    : db
        .prepare(
          `SELECT p.*, m.peran_proyek FROM projects p
           JOIN project_members m ON m.project_id = p.id AND m.user_id = ?
           ORDER BY p.created_at DESC, p.id DESC`
        )
        .all(user.id);

  const jumlahAnggota = new Map(
    db
      .prepare("SELECT project_id, COUNT(*) AS n FROM project_members GROUP BY project_id")
      .all()
      .map((r) => [r.project_id, r.n])
  );

  let tugasSemua = [];
  if (proyek.length) {
    const tanda = proyek.map(() => "?").join(",");
    tugasSemua = db
      .prepare(
        `SELECT t.id, t.project_id, t.judul, t.pic_id, t.bobot, t.deadline, t.status, t.created_at,
                u.nama AS pic_nama,
                COALESCE((SELECT persen FROM progress_logs WHERE task_id = t.id ORDER BY id DESC LIMIT 1), 0) AS persen,
                COALESCE((SELECT MAX(created_at) FROM progress_logs WHERE task_id = t.id), t.created_at) AS aktivitas_terakhir
         FROM tasks t JOIN users u ON u.id = t.pic_id
         WHERE t.project_id IN (${tanda})
         ORDER BY t.id`
      )
      .all(...proyek.map((p) => p.id));
  }

  const namaProyek = new Map(proyek.map((p) => [p.id, p.nama]));
  const ketuaDi = new Set(proyek.filter((p) => p.peran_proyek === "ketua").map((p) => p.id));
  const terlambat = (t) => t.persen < 100 && t.deadline && t.deadline < hariIni;

  // Ringkasan per proyek
  const daftarProyek = proyek.map((p) => {
    const tugas = tugasSemua.filter((t) => t.project_id === p.id);
    const totalBobot = tugas.reduce((s, t) => s + t.bobot, 0);
    return {
      id: p.id,
      nama: p.nama,
      deadline: p.deadline,
      peran_proyek: p.peran_proyek,
      jumlah_anggota: jumlahAnggota.get(p.id) || 0,
      jumlah_tugas: tugas.length,
      tugas_selesai: tugas.filter((t) => t.persen >= 100).length,
      tugas_terlambat: tugas.filter(terlambat).length,
      progres_persen:
        totalBobot > 0 ? bulat1(tugas.reduce((s, t) => s + t.bobot * t.persen, 0) / totalBobot) : null,
    };
  });

  // Tugas saya (hanya untuk mahasiswa/ketua)
  const tugasSaya = lihatSemua
    ? []
    : tugasSemua
        .filter((t) => t.pic_id === user.id)
        .map((t) => ({
          id: t.id,
          project_id: t.project_id,
          project_nama: namaProyek.get(t.project_id),
          judul: t.judul,
          bobot: t.bobot,
          deadline: t.deadline,
          status: t.status,
          persen: t.persen,
          sisa_hari: t.deadline ? hariSelisih(t.deadline, hariIni) : null,
        }))
        .sort(
          (x, y) =>
            (x.persen >= 100) - (y.persen >= 100) ||
            (x.deadline === null) - (y.deadline === null) ||
            String(x.deadline).localeCompare(String(y.deadline)) ||
            x.id - y.id
        );

  // Notifikasi (dihitung saat dibuka; satu per tugas)
  const notifikasi = [];
  if (!lihatSemua) {
    for (const t of tugasSemua) {
      if (t.persen >= 100) continue;
      const milik = t.pic_id === user.id;
      if (!milik && !ketuaDi.has(t.project_id)) continue;

      const proyekNama = namaProyek.get(t.project_id);
      const sebut = milik
        ? `Tugas "${t.judul}" di proyek "${proyekNama}"`
        : `Tugas "${t.judul}" milik ${t.pic_nama} di proyek "${proyekNama}"`;
      const sisa = t.deadline ? hariSelisih(t.deadline, hariIni) : null;
      const diam = hariSelisih(hariIni, t.aktivitas_terakhir.slice(0, 10));

      let jenis = null;
      let pesan = "";
      if (sisa !== null && sisa < 0) {
        jenis = "terlambat";
        pesan = `${sebut} sudah lewat deadline ${-sisa} hari.`;
      } else if (sisa !== null && sisa <= BATAS_SEGERA) {
        jenis = "segera";
        const frase = sisa === 0 ? "deadline hari ini" : sisa === 1 ? "deadline besok" : `deadline ${sisa} hari lagi`;
        pesan = `${sebut}: ${frase}.`;
      } else if (diam >= BATAS_DIAM) {
        jenis = "tanpa_pembaruan";
        pesan = `${sebut} belum ada pembaruan selama ${diam} hari.`;
      }
      if (jenis) notifikasi.push({ jenis, project_id: t.project_id, task_id: t.id, pesan });
    }
    const urutan = { terlambat: 0, segera: 1, tanpa_pembaruan: 2 };
    notifikasi.sort((a, b) => urutan[a.jenis] - urutan[b.jenis]);
  }

  res.json({
    hari_ini: hariIni,
    peran: user.role,
    ringkasan: {
      proyek: daftarProyek.length,
      tugas: tugasSemua.length,
      tugas_selesai: tugasSemua.filter((t) => t.persen >= 100).length,
      tugas_terlambat: tugasSemua.filter(terlambat).length,
    },
    proyek: daftarProyek,
    tugas_saya: tugasSaya,
    notifikasi,
  });
});

module.exports = router;