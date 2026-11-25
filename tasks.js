const express = require("express");
const store = require("./store");
const { createRequireLogin } = require("./auth-middleware");
const { getProjectAccess, isStudentRole } = require("./access");

const LABEL = { judul: "judul", deskripsi: "deskripsi", pic_id: "PIC", bobot: "bobot", deadline: "deadline" };

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  nextId = store.nextId,
  createMany = store.createMany,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  collection = store.collection,
  requireLogin = createRequireLogin({ get }),
} = {}) {
  const deps = { get, list, validId, getMember };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  async function namaUser(id) {
    const user = await get("users", id);
    return user ? user.nama : "?";
  }

  async function validasi(body, projectId, parsial) {
    const src = body || {};
    const hasil = {};
    if (!parsial || src.judul !== undefined) {
      const judul = String(src.judul || "").trim();
      if (!judul) return { error: "Judul tugas wajib diisi." };
      if (judul.length > 150) return { error: "Judul maksimal 150 karakter." };
      hasil.judul = judul;
    }
    if (!parsial || src.deskripsi !== undefined) {
      const deskripsi = String(src.deskripsi || "").trim();
      if (deskripsi.length > 2000) return { error: "Deskripsi tugas maksimal 2000 karakter." };
      hasil.deskripsi = deskripsi;
    }
    if (!parsial || src.pic_id !== undefined) {
      const picId = validId(src.pic_id);
      if (!picId) return { error: "PIC harus anggota proyek ini." };
      if (!parsial) {
        const anggota = await getMember(projectId, picId);
        if (!anggota) return { error: "PIC harus anggota proyek ini." };
        const picUser = await get("users", picId);
        if (!picUser || picUser.role !== "mahasiswa" || picUser.status === "nonaktif") {
          return { error: "PIC harus akun mahasiswa aktif." };
        }
      }
      hasil.pic_id = picId;
    }
    if (!parsial || src.bobot !== undefined) {
      const bobot = Number(src.bobot);
      if (src.bobot === undefined || src.bobot === null || String(src.bobot).trim() === "" || !Number.isInteger(bobot) || bobot < 1 || bobot > 10) {
        return { error: "Bobot harus bilangan bulat 1 sampai 10." };
      }
      hasil.bobot = bobot;
    }
    if (!parsial || src.deadline !== undefined) {
      const deadline = src.deadline ? String(src.deadline).trim() : null;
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
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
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
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const tasks = await list("tasks", [["project_id", "==", akses.project.id]]);
    const taskIds = tasks.map((t) => t.id);
    const [userMap, allLogs] = await Promise.all([
      getMany("users", tasks.map((t) => t.pic_id)),
      taskIds.length ? listIn("progress_logs", "task_id", taskIds) : Promise.resolve([]),
    ]);
    const latestPersen = new Map();
    for (const log of allLogs) {
      const prev = latestPersen.get(log.task_id);
      if (!prev || log.id > prev.id) latestPersen.set(log.task_id, log);
    }
    const tugas = tasks
      .map((task) => ({
        ...task,
        pic_nama: userMap.get(task.pic_id)?.nama || "?",
        persen: latestPersen.get(task.id)?.persen || 0,
      }))
      .sort(
        (a, b) =>
          Number(a.deadline === null) - Number(b.deadline === null) ||
          String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
          a.id - b.id
      );
    res.json({ tugas });
  });

  router.patch("/:taskId", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah tugas." });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    const v = await validasi(req.body, akses.project.id, true);
    if (v.error) return res.status(400).json({ error: v.error });
    if (Object.keys(v.hasil).length === 0) {
      return res.status(400).json({ error: "Tidak ada perubahan." });
    }

    try {
      await transaction(async (tx) => {
        const taskRef = ref("tasks", taskId);
        const counterRef = ref("_meta", "counter_task_history");
        const [taskSnap, counterSnap] = await Promise.all([tx.get(taskRef), tx.get(counterRef)]);

        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        const lama = taskSnap.data();
        const perubahan = Object.entries(v.hasil).filter(([key, value]) => lama[key] !== value);
        if (!perubahan.length) throw httpError(400, "Tidak ada perubahan.");

        const picChanged = perubahan.some(([key]) => key === "pic_id");
        const userNames = new Map();
        if (picChanged) {
          if (lama.status === "selesai") {
            throw httpError(409, "PIC tidak dapat diubah karena tugas sudah selesai.");
          }
          const [oldUserSnap, newUserSnap, newMemberSnap, logsSnap] = await Promise.all([
            lama.pic_id ? tx.get(ref("users", lama.pic_id)) : Promise.resolve({ exists: false, data: () => undefined }),
            tx.get(ref("users", v.hasil.pic_id)),
            tx.get(ref("project_members", memberKey(akses.project.id, v.hasil.pic_id))),
            tx.get(collection("progress_logs").where("task_id", "==", taskId).limit(1)),
          ]);
          if (!newMemberSnap.exists) {
            throw httpError(400, "PIC harus anggota proyek ini.");
          }
          const newPicUser = newUserSnap.exists ? newUserSnap.data() : null;
          if (!newPicUser || newPicUser.role !== "mahasiswa" || newPicUser.status === "nonaktif") {
            throw httpError(400, "PIC harus akun mahasiswa aktif.");
          }
          const oldPicUser = oldUserSnap.exists ? oldUserSnap.data() : null;
          const oldPicActiveStudent = Boolean(
            oldPicUser && oldPicUser.role === "mahasiswa" && oldPicUser.status !== "nonaktif"
          );
          const hasProgress = !logsSnap.empty || lama.status !== "belum_dimulai";
          if (hasProgress && oldPicActiveStudent) {
            throw httpError(409, "PIC tidak dapat diubah karena tugas sudah memiliki catatan progres.");
          }
          userNames.set(lama.pic_id, oldPicUser ? oldPicUser.nama : "?");
          userNames.set(v.hasil.pic_id, newPicUser.nama || "?");
        }

        const formatNilai = (field, val) => {
          if (val === null || val === undefined) return "";
          return field === "pic_id" ? userNames.get(val) || "?" : String(val);
        };

        const changes = Object.fromEntries(perubahan);
        const timestamp = now();
        let nextCounter = counterSnap.exists ? counterSnap.data().value : 0;

        tx.update(taskRef, changes);
        for (const [key, value] of perubahan) {
          nextCounter += 1;
          tx.create(ref("task_history", nextCounter), {
            id: nextCounter,
            task_id: lama.id,
            diubah_oleh: req.user.id,
            field: LABEL[key],
            nilai_lama: formatNilai(key, lama[key]),
            nilai_baru: formatNilai(key, value),
            waktu: timestamp,
          });
        }
        tx.set(counterRef, { value: nextCounter });
      });
      res.json({ tugas: await tampilkanTugas(await get("tasks", taskId)) });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/:taskId/history", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const taskId = validId(req.params.taskId);
    const task = taskId ? await get("tasks", taskId) : null;
    if (!task || task.project_id !== akses.project.id) {
      return res.status(404).json({ error: "Tugas tidak ditemukan." });
    }

    const history = await list("task_history", [["task_id", "==", task.id]]);
    const userMap = await getMany("users", history.map((item) => item.diubah_oleh));
    const riwayat = history
      .sort((a, b) => a.id - b.id)
      .map((item) => ({
        field: item.field,
        nilai_lama: item.nilai_lama,
        nilai_baru: item.nilai_baru,
        waktu: item.waktu,
        diubah_oleh: userMap.get(item.diubah_oleh)?.nama || "?",
      }));
    res.json({ riwayat });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
