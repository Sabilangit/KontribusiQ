const { get, list } = require("./store");

const BOBOT = { tugas: 0.4, waktu: 0.2, penilaian: 0.4 };
const MIN_PENILAI = 2;
const SELISIH_TANDAI = 3;

const bulat1 = (x) => Math.round(x * 10) / 10;
const bulat2 = (x) => Math.round(x * 100) / 100;

async function hitungKontribusi(projectId) {
  const [memberships, tasks, ratings] = await Promise.all([
    list("project_members", [["project_id", "==", projectId]]),
    list("tasks", [["project_id", "==", projectId]]),
    list("peer_ratings", [["project_id", "==", projectId]]),
  ]);
  const anggota = (
    await Promise.all(
      memberships.map(async (membership) => {
        const user = await get("users", membership.user_id);
        return user ? { id: user.id, nama: user.nama, peran_proyek: membership.peran_proyek } : null;
      })
    )
  ).filter(Boolean);

  const hariIni = new Date().toISOString().slice(0, 10);
  const progressByTask = new Map();
  await Promise.all(
    tasks.map(async (task) => {
      const logs = await list("progress_logs", [["task_id", "==", task.id]]);
      progressByTask.set(task.id, logs.sort((a, b) => a.id - b.id));
    })
  );
  const semuaTugas = tasks.map((task) => {
    const logs = progressByTask.get(task.id) || [];
    return { ...task, persen: logs.length ? logs[logs.length - 1].persen : 0, logs };
  });

  const hasil = await Promise.all(
    anggota.map(async (member) => {
      const milik = semuaTugas.filter((task) => task.pic_id === member.id);

      const totalBobot = milik.reduce((sum, task) => sum + task.bobot, 0);
      const skorTugas =
        totalBobot > 0
          ? bulat1(milik.reduce((sum, task) => sum + task.bobot * task.persen, 0) / totalBobot)
          : null;

      let tepat = 0;
      let terlambat = 0;
      for (const task of milik) {
        if (!task.deadline) continue;
        if (task.persen >= 100) {
          const lastIncomplete = task.logs.reduce(
            (last, log, index) => (log.persen < 100 ? index : last),
            -1
          );
          const completion = task.logs.find(
            (log, index) => log.persen === 100 && index > lastIncomplete
          );
          const completedDate = completion ? completion.created_at.slice(0, 10) : null;
          if (completedDate && completedDate <= task.deadline) tepat++;
          else terlambat++;
        } else if (hariIni > task.deadline) {
          terlambat++;
        }
      }
      const skorWaktu =
        tepat + terlambat > 0 ? bulat1((tepat / (tepat + terlambat)) * 100) : null;

      const skors = ratings.filter((rating) => rating.ratee_id === member.id).map((rating) => rating.skor);
      const cukup = skors.length >= MIN_PENILAI;
      const rata = cukup ? skors.reduce((sum, score) => sum + score, 0) / skors.length : null;
      const skorPenilaian = rata === null ? null : bulat1((rata / 5) * 100);
      const perluDiperiksa = cukup && Math.max(...skors) - Math.min(...skors) >= SELISIH_TANDAI;

      const komponen = [
        ["tugas", skorTugas],
        ["waktu", skorWaktu],
        ["penilaian", skorPenilaian],
      ].filter(([, score]) => score !== null);
      const jumlahBobot = komponen.reduce((sum, [key]) => sum + BOBOT[key], 0);
      const total = komponen.length
        ? bulat1(komponen.reduce((sum, [key, value]) => sum + BOBOT[key] * value, 0) / jumlahBobot)
        : null;

      return {
        id: member.id,
        nama: member.nama,
        peran_proyek: member.peran_proyek,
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
    })
  );

  hasil.sort((a, b) => a.nama.localeCompare(b.nama));
  return {
    bobot: { tugas: 40, waktu: 20, penilaian: 40 },
    min_penilai: MIN_PENILAI,
    catatan: "Skor ini hanya rekomendasi, bukan nilai akhir. Dosen yang menentukan nilai akhir.",
    anggota: hasil,
  };
}

module.exports = { hitungKontribusi };
