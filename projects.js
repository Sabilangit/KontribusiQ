const express = require("express");
const store = require("./store");
const { createRequireLogin, requireRole: defaultRequireRole } = require("./auth-middleware");
const { getProjectAccess, getAccessibleProjects, isStudentRole } = require("./access");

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
  find = store.find,
  collection = store.collection,
  nextId = store.nextId,
  createMany = store.createMany,
  createIfMissing = store.createIfMissing,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  todayDate = store.todayDate,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  requireLogin = createRequireLogin({ get }),
  requireRole = defaultRequireRole,
} = {}) {
  const deps = { get, getMany, list, listIn, validId, getMember };
  const router = express.Router();
  router.use(requireLogin);

  router.get("/courses", async (req, res) => {
    const rawCourses = await list("courses");
    const courses = rawCourses
      .filter((c) => c.aktif !== false)
      .map((c) => ({ id: c.id, kode: c.kode, nama: c.nama, semester: c.semester || null, tahun: c.tahun || null }))
      .sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    res.json({ courses });
  });

  async function mahasiswaDalamLingkup(user) {
    const projects = await getAccessibleProjects(user, deps);
    const projectsById = new Map(projects.map((project) => [project.id, project]));
    const projectIds = projects.map((project) => project.id);
    const memberships = projectIds.length ? await listIn("project_members", "project_id", projectIds) : [];
    const userMap = await getMany("users", memberships.map((member) => member.user_id));
    const mahasiswa = new Map();

    for (const membership of memberships) {
      const userRecord = userMap.get(membership.user_id);
      const project = projectsById.get(membership.project_id);
      if (!userRecord || userRecord.role !== "mahasiswa" || !project) continue;

      if (!mahasiswa.has(userRecord.id)) {
        mahasiswa.set(userRecord.id, {
          id: userRecord.id,
          nama: userRecord.nama,
          email: userRecord.email,
          status: userRecord.status || "aktif",
          proyek: [],
        });
      }
      mahasiswa.get(userRecord.id).proyek.push({
        id: project.id,
        nama: project.nama,
        peran_proyek: membership.peran_proyek,
      });
    }

    return [...mahasiswa.values()]
      .map((student) => ({
        ...student,
        proyek: student.proyek.sort((a, b) => a.nama.localeCompare(b.nama)),
      }))
      .sort((a, b) => a.nama.localeCompare(b.nama));
  }

  router.get("/students", requireRole("dosen"), async (req, res) => {
    res.json({ mahasiswa: await mahasiswaDalamLingkup(req.user) });
  });

  router.get("/students/:studentId", requireRole("dosen"), async (req, res) => {
    const studentId = validId(req.params.studentId);
    if (!studentId) return res.status(404).json({ error: "Mahasiswa tidak ditemukan dalam lingkup pengampuan." });
    const mahasiswa = await mahasiswaDalamLingkup(req.user);
    const student = mahasiswa.find((item) => item.id === studentId);
    if (!student) return res.status(404).json({ error: "Mahasiswa tidak ditemukan dalam lingkup pengampuan." });
    res.json({ mahasiswa: student });
  });

  router.post("/", requireRole("mahasiswa"), async (req, res) => {
    const body = req.body || {};
    const nama = String(body.nama || "").trim();
    const deskripsi = String(body.deskripsi || "").trim();
    const deadline = body.deadline ? String(body.deadline).trim() : null;
    const hasCourse = body.course_id !== undefined && body.course_id !== null && String(body.course_id).trim() !== "";
    const course_id = hasCourse ? validId(body.course_id) : null;

    if (!nama) return res.status(400).json({ error: "Nama proyek wajib diisi." });
    if (nama.length > 100) return res.status(400).json({ error: "Nama proyek maksimal 100 karakter." });
    if (deskripsi.length > 2000) return res.status(400).json({ error: "Deskripsi proyek maksimal 2000 karakter." });
    if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || isNaN(Date.parse(deadline)))) {
      return res.status(400).json({ error: "Deadline harus berformat YYYY-MM-DD." });
    }
    if (hasCourse && !course_id) {
      return res.status(400).json({ error: "Mata kuliah tidak valid." });
    }

    try {
      const project = await transaction(async (tx) => {
        const creatorRef = ref("users", req.user.id);
        const userLockRef = ref("_meta", `leader_user_${req.user.id}`);
        const counterRef = ref("_meta", "counter_projects");
        const courseRef = course_id ? ref("courses", course_id) : null;

        const reads = [tx.get(creatorRef), tx.get(userLockRef), tx.get(counterRef)];
        if (courseRef) reads.push(tx.get(courseRef));
        const [creatorSnap, userLockSnap, counterSnap, courseSnap] = await Promise.all(reads);

        const creator = creatorSnap.exists ? creatorSnap.data() : null;
        if (!creator || !isStudentRole(creator) || creator.status === "nonaktif") {
          throw httpError(403, "Kamu tidak punya akses untuk ini.");
        }
        if (courseRef && (!courseSnap || !courseSnap.exists || courseSnap.data().aktif === false)) {
          throw httpError(400, "Mata kuliah tidak ditemukan atau tidak aktif.");
        }

        const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
        const created_at = now();
        const projectData = { id, nama, deskripsi, deadline, course_id, created_by: req.user.id, created_at };

        tx.set(counterRef, { value: id });
        tx.set(userLockRef, { v: (userLockSnap.exists ? userLockSnap.data().v : 0) + 1 });
        tx.set(ref("_meta", `leader_proj_${id}`), { v: 1 });
        tx.create(ref("projects", id), projectData);
        tx.create(ref("project_members", memberKey(id, req.user.id)), {
          project_id: id,
          user_id: req.user.id,
          peran_proyek: "ketua",
          joined_at: created_at,
        });
        return projectData;
      });
      res.status(201).json({ project: { ...project, peran_proyek: "ketua" } });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/", async (req, res) => {
    const daftar = await getAccessibleProjects(req.user, deps);
    const projectIds = daftar.map((p) => p.id);
    const allMemberships = projectIds.length ? await listIn("project_members", "project_id", projectIds) : [];
    const memberCount = new Map();
    for (const m of allMemberships) {
      memberCount.set(m.project_id, (memberCount.get(m.project_id) || 0) + 1);
    }

    const sorted = daftar
      .map((project) => ({
        ...project,
        jumlah_anggota: memberCount.get(project.id) || 0,
      }))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || b.id - a.id);

    const limitParam = req.query && req.query.limit !== undefined ? Number(req.query.limit) : null;
    const offsetParam = req.query && req.query.offset !== undefined ? Number(req.query.offset) : 0;
    const projects =
      Number.isInteger(limitParam) && limitParam > 0
        ? sorted.slice(Math.max(0, Number.isInteger(offsetParam) ? offsetParam : 0), Math.max(0, Number.isInteger(offsetParam) ? offsetParam : 0) + limitParam)
        : sorted;

    res.json({ projects, total: sorted.length });
  });

  router.get("/:id", async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

    const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
    const userMap = await getMany("users", memberships.map((m) => m.user_id));
    const anggota = memberships
      .map((membership) => {
        const user = userMap.get(membership.user_id);
        return user
          ? {
              id: user.id,
              nama: user.nama,
              email: user.email,
              peran_proyek: membership.peran_proyek,
            }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.peran_proyek === "ketua" ? -1 : 0) - (b.peran_proyek === "ketua" ? -1 : 0) || a.nama.localeCompare(b.nama));

    res.json({
      project: { ...akses.project, peran_proyek: akses.peranProyek, hari_ini: todayDate() },
      anggota,
    });
  });

  router.post("/:id/members", async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menambah anggota." });
    }

    const email = String((req.body || {}).email || "").trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Email anggota wajib diisi." });
    if (email.length > 254) return res.status(400).json({ error: "Email maksimal 254 karakter." });

    try {
      const anggota = await transaction(async (tx) => {
        const projectId = akses.project.id;
        const [projectSnap, actorSnap, actorMemberSnap, calonQuerySnap] = await Promise.all([
          tx.get(ref("projects", projectId)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("project_members", memberKey(projectId, req.user.id))),
          tx.get(collection("users").where("email", "==", email).limit(1)),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa menambah anggota.");
        }

        const calonHit = calonQuerySnap.empty ? null : calonQuerySnap.docs[0].data();
        if (!calonHit || calonHit.role !== "mahasiswa") {
          throw httpError(404, "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu.");
        }

        const calonRef = ref("users", calonHit.id);
        const newMemberRef = ref("project_members", memberKey(projectId, calonHit.id));
        const [calonSnap, existingMemberSnap] = await Promise.all([tx.get(calonRef), tx.get(newMemberRef)]);

        const calon = calonSnap.exists ? calonSnap.data() : null;
        if (!calon || calon.role !== "mahasiswa") {
          throw httpError(404, "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu.");
        }
        if (calon.status === "nonaktif") {
          throw httpError(400, "Akun mahasiswa tersebut tidak aktif.");
        }
        if (existingMemberSnap.exists) {
          throw httpError(409, "Dia sudah jadi anggota proyek ini.");
        }

        tx.create(newMemberRef, {
          project_id: projectId,
          user_id: calon.id,
          peran_proyek: "anggota",
          joined_at: now(),
        });
        return { id: calon.id, nama: calon.nama, email: calon.email, peran_proyek: "anggota" };
      });
      res.status(201).json({ anggota });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
