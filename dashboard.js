const express = require("express");
const { get, list } = require("./store");
const { requireLogin } = require("./auth-middleware");

const router = express.Router();
router.use(requireLogin);

const BATAS_SEGERA = 3;
const BATAS_DIAM = 3;
const bulat1 = (x) => Math.round(x * 10) / 10;

function hariSelisih(a, b) {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}

router.get("/", async (req, res) => {
  const user = req.user;
  const lihatSemua = user.role === "dosen" || user.role === "admin";
  const hariIni = new Date().toISOString().slice(0, 10);
  const memberships = lihatSemua
    ? null
    : await list("project_members", [["user_id", "==", user.id]]);
  const projects = lihatSemua
    ? await list("projects")
    : (
        await Promise.all(
          memberships.map(async (membership) => {
            const project = await get("projects", membership.project_id);
            return project ? { ...project, peran_proyek: membership.peran_proyek } : null;
          })
        )
      ).filter(Boolean);

  const [memberLists, taskLists] = await Promise.all([
    Promise.all(projects.map((project) => list("project_members", [["project_id", "==", project.id]]))),
    Promise.all(projects.map((project) => list("tasks", [["project_id", "==", project.id]]))),
  ]);
  const allMemberships = memberLists.flat();
  const jumlahAnggota = new Map();
  for (const membership of allMemberships) {
    jumlahAnggota.set(membership.project_id, (jumlahAnggota.get(membership.project_id) || 0) + 1);
  }

  const projectTasks = taskLists.flat();
  const tasks = await Promise.all(
    projectTasks.map(async (task) => {
      const [pic, logs] = await Promise.all([
        get("users", task.pic_id),
        list("progress_logs", [["task_id", "==", task.id]]),
      ]);
      logs.sort((a, b) => b.id - a.id);
      return {
        ...task,
        pic_nama: pic ? pic.nama : "?",
        persen: logs.length ? logs[0].persen : 0,
        aktivitas_terakhir: logs.length ? logs[0].created_at : task.created_at,
      };
    })
  );

  const namaProyek = new Map(projects.map((project) => [project.id, project.nama]));
  const ketuaDi = new Set(projects.filter((project) => project.peran_proyek === "ketua").map((project) => project.id));
  const terlambat = (task) => task.persen < 100 && task.deadline && task.deadline < hariIni;

  const daftarProyek = projects.map((project) => {
    const projectItems = tasks.filter((task) => task.project_id === project.id);
    const totalBobot = projectItems.reduce((sum, task) => sum + task.bobot, 0);
    return {
      id: project.id,
      nama: project.nama,
      deadline: project.deadline,
      peran_proyek: project.peran_proyek || null,
      jumlah_anggota: jumlahAnggota.get(project.id) || 0,
      jumlah_tugas: projectItems.length,
      tugas_selesai: projectItems.filter((task) => task.persen >= 100).length,
      tugas_terlambat: projectItems.filter(terlambat).length,
      progres_persen:
        totalBobot > 0
          ? bulat1(projectItems.reduce((sum, task) => sum + task.bobot * task.persen, 0) / totalBobot)
          : null,
    };
  });

  const tugasSaya = lihatSemua
    ? []
    : tasks
        .filter((task) => task.pic_id === user.id)
        .map((task) => ({
          id: task.id,
          project_id: task.project_id,
          project_nama: namaProyek.get(task.project_id),
          judul: task.judul,
          bobot: task.bobot,
          deadline: task.deadline,
          status: task.status,
          persen: task.persen,
          sisa_hari: task.deadline ? hariSelisih(task.deadline, hariIni) : null,
        }))
        .sort(
          (a, b) =>
            Number(a.persen >= 100) - Number(b.persen >= 100) ||
            Number(a.deadline === null) - Number(b.deadline === null) ||
            String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
            a.id - b.id
        );

  const notifikasi = [];
  if (!lihatSemua) {
    for (const task of tasks) {
      if (task.persen >= 100) continue;
      const milik = task.pic_id === user.id;
      if (!milik && !ketuaDi.has(task.project_id)) continue;

      const projectName = namaProyek.get(task.project_id);
      const sebut = milik
        ? `Tugas "${task.judul}" di proyek "${projectName}"`
        : `Tugas "${task.judul}" milik ${task.pic_nama} di proyek "${projectName}"`;
      const sisa = task.deadline ? hariSelisih(task.deadline, hariIni) : null;
      const diam = hariSelisih(hariIni, task.aktivitas_terakhir.slice(0, 10));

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
      if (jenis) notifikasi.push({ jenis, project_id: task.project_id, task_id: task.id, pesan });
    }
    const urutan = { terlambat: 0, segera: 1, tanpa_pembaruan: 2 };
    notifikasi.sort((a, b) => urutan[a.jenis] - urutan[b.jenis]);
  }

  res.json({
    hari_ini: hariIni,
    peran: user.role,
    ringkasan: {
      proyek: daftarProyek.length,
      tugas: tasks.length,
      tugas_selesai: tasks.filter((task) => task.persen >= 100).length,
      tugas_terlambat: tasks.filter(terlambat).length,
    },
    proyek: daftarProyek,
    tugas_saya: tugasSaya,
    notifikasi,
  });
});

module.exports = router;
