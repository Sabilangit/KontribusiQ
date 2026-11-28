const express = require("express");
const store = require("./store");
const { createRequireLogin } = require("./auth-middleware");
const { getProjectAccess, isStudentRole } = require("./access");
const { readString, readIntInRange } = require("./security");
const { createAppLimiters } = require("./rate-limit");

const MAX_PROJECT_TASKS = 200;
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
  limiters = createAppLimiters(),
} = {}) {
  const deps = { get, list, validId, getMember };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  function validasi(body, parsial) {
    const src = body || {};
    const hasil = {};
    if (!parsial || src.judul !== undefined) {
      const judulRes = readString(src.judul);
      if (!judulRes.ok) return { error: "Format judul tugas tidak valid." };
      const judul = judulRes.value.trim();
      if (!judul) return { error: "Judul tugas wajib diisi." };
      if (judul.length > 150) return { error: "Judul maksimal 150 karakter." };
      hasil.judul = judul;
    }
    if (!parsial || src.deskripsi !== undefined) {
      const deskRes = readString(src.deskripsi);
      if (!deskRes.ok) return { error: "Format deskripsi tugas tidak valid." };
      const deskripsi = deskRes.value.trim();
      if (deskripsi.length > 2000) return { error: "Deskripsi tugas maksimal 2000 karakter." };
      hasil.deskripsi = deskripsi;
    }
    if (!parsial || src.pic_id !== undefined) {
      const picId = validId(src.pic_id);
      if (!picId) return { error: "PIC harus anggota proyek ini." };
      hasil.pic_id = picId;
    }
    if (!parsial || src.bobot !== undefined) {
      const bobot = readIntInRange(src.bobot, 1, 10);
      if (bobot === null) {
        return { error: "Bobot harus bilangan bulat 1 sampai 10." };
      }
      hasil.bobot = bobot;
    }
    if (!parsial || src.deadline !== undefined) {
      const dlRes = readString(src.deadline);
      if (!dlRes.ok) return { error: "Format deadline tidak valid." };
      const deadline = dlRes.value.trim() ? dlRes.value.trim() : null;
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

  router.post("/", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa membuat tugas." });
    }

    const v = validasi(req.body, false);
    if (v.error) return res.status(400).json({ error: v.error });
    const values = v.hasil;

    try {
      const task = await transaction(async (tx) => {
        const projectId = akses.project.id;
        const [
          actorSnap,
          actorMemberSnap,
          picMemberSnap,
          picUserSnap,
          projTasksSnap,
          taskCounterSnap,
          histCounterSnap,
        ] = await Promise.all([
          tx.get(ref("users", req.user.id)),
          tx.get(ref("project_members", memberKey(projectId, req.user.id))),
          tx.get(ref("project_members", memberKey(projectId, values.pic_id))),
          tx.get(ref("users", values.pic_id)),
          tx.get(collection("tasks").where("project_id", "==", projectId)),
          tx.get(ref("_meta", "counter_tasks")),
          tx.get(ref("_meta", "counter_task_history")),
        ]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa membuat tugas.");
        }
        if (projTasksSnap.docs.length >= MAX_PROJECT_TASKS) {
          throw httpError(400, `Jumlah tugas proyek sudah mencapai batas maksimal (${MAX_PROJECT_TASKS} tugas).`);
        }
        if (!picMemberSnap.exists) {
          throw httpError(400, "PIC harus anggota proyek ini.");
        }
        const picUser = picUserSnap.exists ? picUserSnap.data() : null;
        if (!picUser || picUser.role !== "mahasiswa" || picUser.status === "nonaktif") {
          throw httpError(400, "PIC harus akun mahasiswa aktif.");
        }

        const id = (taskCounterSnap.exists ? taskCounterSnap.data().value : 0) + 1;
        const histId = (histCounterSnap.exists ? histCounterSnap.data().value : 0) + 1;
        const created_at = now();
        const taskData = {
          id,
          project_id: projectId,
          ...values,
          status: "belum_dimulai",
          created_by: req.user.id,
          created_at,
        };
        const detailDibuat = `${values.judul} (PIC: ${picUser.nama || "?"}, bobot ${values.bobot})`;

        tx.set(ref("_meta", "counter_tasks"), { value: id });
        tx.set(ref("_meta", "counter_task_history"), { value: histId });
        tx.create(ref("tasks", id), taskData);
        tx.create(ref("task_history", histId), {
          id: histId,
          task_id: id,
          diubah_oleh: req.user.id,
          field: "dibuat",
          nilai_lama: null,
          nilai_baru: detailDibuat,
          waktu: created_at,
        });
        return { ...taskData, pic_nama: picUser.nama || "?", persen: 0 };
      });
      res.status(201).json({ tugas: task });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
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

  router.patch("/:taskId", limiters.taskMutateUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah tugas." });
    }

    const taskId = validId(req.params.taskId);
    if (!taskId) return res.status(404).json({ error: "Tugas tidak ditemukan." });

    const v = validasi(req.body, true);
    if (v.error) return res.status(400).json({ error: v.error });
    if (Object.keys(v.hasil).length === 0) {
      return res.status(400).json({ error: "Tidak ada perubahan." });
    }

    try {
      await transaction(async (tx) => {
        const taskRef = ref("tasks", taskId);
        const counterRef = ref("_meta", "counter_task_history");
        const actorRef = ref("users", req.user.id);
        const actorMemberRef = ref("project_members", memberKey(akses.project.id, req.user.id));
        const [taskSnap, counterSnap, actorSnap, actorMemberSnap] = await Promise.all([
          tx.get(taskRef),
          tx.get(counterRef),
          tx.get(actorRef),
          tx.get(actorMemberRef),
        ]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa mengubah tugas.");
        }
        if (!taskSnap.exists || taskSnap.data().project_id !== akses.project.id) {
          throw httpError(404, "Tugas tidak ditemukan.");
        }
        const lama = taskSnap.data();
        const perubahan = Object.entries(v.hasil).filter(([key, value]) => lama[key] !== value);
        if (!perubahan.length) throw httpError(400, "Tidak ada perubahan.");
        if (lama.status === "selesai" && perubahan.some(([key]) => key === "bobot" || key === "deadline")) {
          throw httpError(409, "Bobot dan deadline tidak dapat diubah karena tugas sudah selesai.");
        }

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
