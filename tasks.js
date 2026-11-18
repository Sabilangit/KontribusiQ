const express = require("express");
const { get, list, nextId, createMany, transaction, ref, now, getMember } = require("./store");
const { requireLogin } = require("./auth-middleware");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

const LABEL = { judul: "judul", deskripsi: "deskripsi", pic_id: "PIC", bobot: "bobot", deadline: "deadline" };

async function ambilAkses(projectId, user) {
  const project = await get("projects", projectId);
  if (!project) return null;
  const anggota = await getMember(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

async function namaUser(id) {
  const user = await get("users", id);
  return user ? user.nama : "?";
}

async function tampil(field, nilai) {
  if (nilai === null || nilai === undefined) return "";
  return field === "pic_id" ? namaUser(nilai) : String(nilai);
}

async function validasi(body, projectId, parsial) {
  const hasil = {};
  if (!parsial || body.judul !== undefined) {
    const judul = String(body.judul || "").trim();
    if (!judul) return { error: "Judul tugas wajib diisi." };
    if (judul.length > 150) return { error: "Judul maksimal 150 karakter." };
    hasil.judul = judul;
  }
  if (!parsial || body.deskripsi !== undefined) {
    hasil.deskripsi = String(body.deskripsi || "").trim();
  }
  if (!parsial || body.pic_id !== undefined) {
    const picId = Number(body.pic_id);
    const anggota = Number.isInteger(picId) && (await getMember(projectId, picId));
    if (!anggota) return { error: "PIC harus anggota proyek ini." };
    hasil.pic_id = picId;
  }
  if (!parsial || body.bobot !== undefined) {
    const bobot = Number(body.bobot);
    if (!Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
      return { error: "Bobot harus bilangan bulat 1 sampai 10." };
    }
    hasil.bobot = bobot;
  }
  if (!parsial || body.deadline !== undefined) {
    const deadline = body.deadline ? String(body.deadline).trim() : null;
    if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || isNaN(Date.parse(deadline)))) {
      return { error: "Deadline harus berformat YYYY-MM-DD." };
    }
    hasil.deadline = deadline;
  }
  return { hasil };
}

async function tampilkanTugas(task) {
  const [pic, logs] = await Promise.all([
    get("users", task.pic_id),
    list("progress_logs", [["task_id", "==", task.id]]),
  ]);
  logs.sort((a, b) => b.id - a.id);
  return { ...task, pic_nama: pic ? pic.nama : "?", persen: logs.length ? logs[0].persen : 0 };
}

router.post("/", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa membuat tugas." });
  }

  const v = await validasi(req.body, akses.project.id, false);
  if (v.error) return res.status(400).json({ error: v.error });
  const values = v.hasil;
  const id = await nextId("tasks");
  const created_at = now();
  const detailDibuat = `${values.judul} (PIC: ${await namaUser(values.pic_id)}, bobot ${values.bobot})`;
  const [task] = await createMany([
    {
      name: "tasks",
      id,
      data: {
        project_id: akses.project.id,
        ...values,
        status: "belum_dimulai",
        created_by: req.user.id,
        created_at,
      },
    },
    {
      name: "task_history",
      data: {
        task_id: id,
        diubah_oleh: req.user.id,
        field: "dibuat",
        nilai_lama: null,
        nilai_baru: detailDibuat,
        waktu: created_at,
      },
    },
  ]);

  res.status(201).json({ tugas: await tampilkanTugas(task) });
});

router.get("/", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const tasks = await list("tasks", [["project_id", "==", akses.project.id]]);
  const tugas = await Promise.all(tasks.map(tampilkanTugas));
  tugas.sort(
    (a, b) =>
      Number(a.deadline === null) - Number(b.deadline === null) ||
      String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
      a.id - b.id
  );
  res.json({ tugas });
});

router.patch("/:taskId", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah tugas." });
  }

  const lama = await get("tasks", Number(req.params.taskId));
  if (!lama || lama.project_id !== akses.project.id) {
    return res.status(404).json({ error: "Tugas tidak ditemukan." });
  }
  const v = await validasi(req.body, akses.project.id, true);
  if (v.error) return res.status(400).json({ error: v.error });

  const perubahan = Object.entries(v.hasil).filter(([key, value]) => lama[key] !== value);
  if (!perubahan.length) return res.status(400).json({ error: "Tidak ada perubahan." });

  const changes = Object.fromEntries(perubahan);
  const timestamp = now();
  const historyIds = await Promise.all(perubahan.map(() => nextId("task_history")));
  const entries = await Promise.all(
    perubahan.map(async ([key, value], index) => ({
      ref: ref("task_history", historyIds[index]),
      value: {
        id: historyIds[index],
        task_id: lama.id,
        diubah_oleh: req.user.id,
        field: LABEL[key],
        nilai_lama: await tampil(key, lama[key]),
        nilai_baru: await tampil(key, value),
        waktu: timestamp,
      },
    }))
  );
  await transaction((tx) => {
    tx.update(ref("tasks", lama.id), changes);
    for (const entry of entries) tx.create(entry.ref, entry.value);
  });
  res.json({ tugas: await tampilkanTugas(await get("tasks", lama.id)) });
});

router.get("/:taskId/history", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  const task = await get("tasks", Number(req.params.taskId));
  if (!task || task.project_id !== akses.project.id) {
    return res.status(404).json({ error: "Tugas tidak ditemukan." });
  }

  const history = await list("task_history", [["task_id", "==", task.id]]);
  const riwayat = await Promise.all(
    history
      .sort((a, b) => a.id - b.id)
      .map(async (item) => ({
        field: item.field,
        nilai_lama: item.nilai_lama,
        nilai_baru: item.nilai_baru,
        waktu: item.waktu,
        diubah_oleh: await namaUser(item.diubah_oleh),
      }))
  );
  res.json({ riwayat });
});

module.exports = router;
