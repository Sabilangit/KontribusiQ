const crypto = require("crypto");
const express = require("express");
const store = require("./store");
const { createRequireLogin, requireRole: defaultRequireRole } = require("./auth-middleware");
const { getProjectAccess, getAccessibleProjects, isStudentRole } = require("./access");
const { readString } = require("./security");
const { createAppLimiters } = require("./rate-limit");
const cloudinaryStorage = require("./cloudinary-storage");

const MAX_PROJECT_MEMBERS = 20;
const MAX_PAGE_LIMIT = 200;
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const INVITE_LENGTH = 6;

function generateInviteCode() {
  const bytes = crypto.randomBytes(INVITE_LENGTH);
  let out = "";
  for (let i = 0; i < INVITE_LENGTH; i++) {
    out += INVITE_ALPHABET[bytes[i] % INVITE_ALPHABET.length];
  }
  return out;
}

function normalizeInviteCode(raw) {
  const cleaned = String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, "");
  return /^[A-Z0-9]{6}$/.test(cleaned) ? cleaned : null;
}

function sanitizeProjectPublic(project, includeInviteCode = false) {
  if (!project) return project;
  const copy = { ...project };
  if (!includeInviteCode) {
    delete copy.invite_code;
    delete copy.invite_code_updated_at;
  }
  return copy;
}

function buildUserAvatarUrl(user) {
  if (!user || !user.avatar_cloudinary_id) return null;
  return `/api/users/${user.id}/avatar?v=${user.avatar_version || 1}`;
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function isValidCalendarDate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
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
  remove = store.remove,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  todayDate = store.todayDate,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  storage = cloudinaryStorage,
  requireLogin = createRequireLogin({ get }),
  requireRole = defaultRequireRole,
  limiters = createAppLimiters(),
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
          avatar_url: buildUserAvatarUrl(userRecord),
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

  router.post("/", requireRole("mahasiswa"), limiters.projectCreateUser, async (req, res) => {
    const body = req.body || {};
    const namaRes = readString(body.nama);
    const deskRes = readString(body.deskripsi);
    const dlRes = readString(body.deadline);
    if (!namaRes.ok || !deskRes.ok || !dlRes.ok) {
      return res.status(400).json({ error: "Format data proyek tidak valid." });
    }
    const nama = namaRes.value.trim();
    const deskripsi = deskRes.value.trim();
    const deadline = dlRes.value.trim() ? dlRes.value.trim() : null;
    const hasCourse =
      body.course_id !== undefined &&
      body.course_id !== null &&
      (typeof body.course_id !== "string" || body.course_id.trim() !== "");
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
        ...sanitizeProjectPublic(project, false),
        jumlah_anggota: memberCount.get(project.id) || 0,
      }))
      .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || b.id - a.id);

    const limitParam = req.query && req.query.limit !== undefined ? Number(req.query.limit) : null;
    const offsetParam = req.query && req.query.offset !== undefined ? Number(req.query.offset) : 0;
    const cappedLimit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, MAX_PAGE_LIMIT) : null;
    const safeOffset = Math.max(0, Number.isInteger(offsetParam) ? offsetParam : 0);
    const projects =
      cappedLimit !== null ? sorted.slice(safeOffset, safeOffset + cappedLimit) : sorted;

    res.json({ projects, total: sorted.length });
  });

  router.post("/join", limiters.memberAddUser, async (req, res) => {
    if (!isStudentRole(req.user)) {
      return res.status(403).json({ error: "Hanya mahasiswa yang dapat bergabung ke proyek menggunakan kode undangan." });
    }
    const kodeRes = readString((req.body || {}).kode);
    if (!kodeRes.ok) {
      return res.status(400).json({ error: "Format kode undangan tidak valid." });
    }
    const kode = normalizeInviteCode(kodeRes.value);
    if (!kode) {
      return res.status(400).json({ error: "Kode undangan harus 6 karakter huruf atau angka." });
    }

    try {
      const joined = await transaction(async (tx) => {
        const inviteRef = ref("_project_invites", kode);
        const actorRef = ref("users", req.user.id);
        const [inviteSnap, actorSnap] = await Promise.all([tx.get(inviteRef), tx.get(actorRef)]);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Hanya akun mahasiswa aktif yang dapat bergabung ke proyek.");
        }
        const invite = inviteSnap.exists ? inviteSnap.data() : null;
        if (!invite || !invite.project_id) {
          throw httpError(404, "Kode undangan tidak ditemukan atau sudah dinonaktifkan.");
        }

        const projectId = invite.project_id;
        const projectRef = ref("projects", projectId);
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const [projectSnap, existingMemberSnap, projectMembersSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(memberRef),
          tx.get(collection("project_members").where("project_id", "==", projectId)),
        ]);

        const project = projectSnap.exists ? projectSnap.data() : null;
        if (!project || project.invite_code !== kode) {
          throw httpError(404, "Kode undangan tidak ditemukan atau sudah dinonaktifkan.");
        }
        if (existingMemberSnap.exists) {
          throw httpError(409, "Kamu sudah menjadi anggota proyek ini.");
        }
        if (projectMembersSnap.docs.length >= MAX_PROJECT_MEMBERS) {
          throw httpError(400, `Jumlah anggota proyek sudah mencapai batas maksimal (${MAX_PROJECT_MEMBERS} orang).`);
        }

        tx.create(memberRef, {
          project_id: projectId,
          user_id: req.user.id,
          peran_proyek: "anggota",
          joined_at: now(),
        });

        return {
          id: project.id,
          nama: project.nama,
          deadline: project.deadline || null,
        };
      });

      res.status(201).json({
        ok: true,
        project: joined,
        message: `Berhasil bergabung ke proyek "${joined.nama}".`,
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/:id", async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

    const [memberships, course] = await Promise.all([
      list("project_members", [["project_id", "==", akses.project.id]]),
      akses.project.course_id ? get("courses", akses.project.course_id) : Promise.resolve(null),
    ]);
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
              avatar_url: buildUserAvatarUrl(user),
            }
          : null;
      })
      .filter(Boolean)
      .sort((a, b) => (a.peran_proyek === "ketua" ? -1 : 0) - (b.peran_proyek === "ketua" ? -1 : 0) || a.nama.localeCompare(b.nama));

    const isKetua = isStudentRole(req.user) && akses.peranProyek === "ketua";
    res.json({
      project: {
        ...sanitizeProjectPublic(akses.project, isKetua),
        course_kode: course ? course.kode || null : null,
        course_nama: course ? course.nama || null : null,
        peran_proyek: akses.peranProyek,
        hari_ini: todayDate(),
      },
      anggota,
    });
  });

  const projectEditLimiter = limiters.taskMutateUser || limiters.projectCreateUser;
  router.patch("/:id", projectEditLimiter, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengubah informasi proyek." });
    }

    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return res.status(400).json({ error: "Format data proyek tidak valid." });
    }

    const hasNama = Object.prototype.hasOwnProperty.call(body, "nama");
    const hasDeskripsi = Object.prototype.hasOwnProperty.call(body, "deskripsi");
    const hasDeadline = Object.prototype.hasOwnProperty.call(body, "deadline");
    const hasCourseField = Object.prototype.hasOwnProperty.call(body, "course_id");
    if (!hasNama && !hasDeskripsi && !hasDeadline && !hasCourseField) {
      return res.status(400).json({ error: "Tidak ada perubahan proyek yang dikirim." });
    }

    const updates = {};

    if (hasNama) {
      const namaRes = readString(body.nama);
      if (!namaRes.ok) return res.status(400).json({ error: "Format data proyek tidak valid." });
      const nama = namaRes.value.trim();
      if (!nama) return res.status(400).json({ error: "Nama proyek wajib diisi." });
      if (nama.length > 100) return res.status(400).json({ error: "Nama proyek maksimal 100 karakter." });
      updates.nama = nama;
    }

    if (hasDeskripsi) {
      const deskRes = readString(body.deskripsi);
      if (!deskRes.ok) return res.status(400).json({ error: "Format data proyek tidak valid." });
      const deskripsi = deskRes.value.trim();
      if (deskripsi.length > 2000) return res.status(400).json({ error: "Deskripsi proyek maksimal 2000 karakter." });
      updates.deskripsi = deskripsi;
    }

    if (hasDeadline) {
      const dlRes = readString(body.deadline);
      if (!dlRes.ok) return res.status(400).json({ error: "Format data proyek tidak valid." });
      const deadline = dlRes.value.trim() ? dlRes.value.trim() : null;
      if (deadline && !isValidCalendarDate(deadline)) {
        return res.status(400).json({ error: "Deadline harus berformat YYYY-MM-DD." });
      }
      updates.deadline = deadline;
    }

    let nextCourseId = undefined;
    if (hasCourseField) {
      const nonEmptyCourse =
        body.course_id !== undefined &&
        body.course_id !== null &&
        (typeof body.course_id !== "string" || body.course_id.trim() !== "");
      nextCourseId = nonEmptyCourse ? validId(body.course_id) : null;
      if (nonEmptyCourse && !nextCourseId) {
        return res.status(400).json({ error: "Mata kuliah tidak valid." });
      }
      updates.course_id = nextCourseId;
    }

    const projectId = akses.project.id;
    try {
      const updated = await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const reads = [tx.get(projectRef), tx.get(actorRef), tx.get(memberRef)];
        if (hasCourseField && nextCourseId) {
          reads.push(tx.get(ref("courses", nextCourseId)));
        }
        const [projectSnap, actorSnap, memberSnap, courseSnap] = await Promise.all(reads);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        const member = memberSnap.exists ? memberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !member || member.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa mengubah informasi proyek.");
        }

        const currentProject = projectSnap.data();
        const courseChanged = hasCourseField && nextCourseId !== (currentProject.course_id ?? null);
        if (courseChanged && nextCourseId && (!courseSnap || !courseSnap.exists || courseSnap.data().aktif === false)) {
          throw httpError(400, "Mata kuliah tidak ditemukan atau tidak aktif.");
        }

        const finalCourseId = hasCourseField ? nextCourseId : (currentProject.course_id ?? null);
        let finalCourse = null;
        if (hasCourseField && nextCourseId && courseSnap && courseSnap.exists) {
          finalCourse = courseSnap.data();
        } else if (!hasCourseField && finalCourseId) {
          const existingCourseSnap = await tx.get(ref("courses", finalCourseId));
          if (existingCourseSnap.exists) finalCourse = existingCourseSnap.data();
        }

        const payload = { ...updates, updated_at: now() };
        tx.update(projectRef, payload);
        return {
          ...sanitizeProjectPublic({ ...currentProject, ...payload }, true),
          course_kode: finalCourse ? finalCourse.kode || null : null,
          course_nama: finalCourse ? finalCourse.nama || null : null,
          peran_proyek: "ketua",
          hari_ini: todayDate(),
        };
      });

      res.json({ project: updated });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  async function deleteKeysInChunks(colName, keys, chunkSize = 25) {
    const uniqueKeys = [...new Set(keys.map((k) => String(k || "").trim()).filter(Boolean))];
    for (let i = 0; i < uniqueKeys.length; i += chunkSize) {
      await Promise.all(uniqueKeys.slice(i, i + chunkSize).map((key) => remove(colName, key)));
    }
  }

  router.delete("/:id", projectEditLimiter, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menghapus proyek." });
    }

    const projectId = akses.project.id;
    try {
      const deletedProject = await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const projLockRef = ref("_meta", `leader_proj_${projectId}`);
        const userLockRef = ref("_meta", `leader_user_${req.user.id}`);

        const [projectSnap, actorSnap, memberSnap, projLockSnap, userLockSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(actorRef),
          tx.get(memberRef),
          tx.get(projLockRef),
          tx.get(userLockRef),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        const member = memberSnap.exists ? memberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !member || member.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa menghapus proyek.");
        }

        const currentProject = projectSnap.data();
        const inviteCode = currentProject.invite_code ? String(currentProject.invite_code) : null;
        const inviteRef = inviteCode ? ref("_project_invites", inviteCode) : null;
        const inviteSnap = inviteRef ? await tx.get(inviteRef) : null;

        tx.delete(projectRef);
        if (projLockSnap.exists) tx.delete(projLockRef);
        tx.set(userLockRef, { v: (userLockSnap.exists ? userLockSnap.data().v : 0) + 1 });
        if (inviteRef && inviteSnap && inviteSnap.exists && inviteSnap.data().project_id === projectId) {
          tx.delete(inviteRef);
        }

        return { id: projectId, nama: currentProject.nama || "" };
      });

      // Pembersihan cascade data anak setelah proyek resmi terhapus secara atomik.
      const [members, tasks, ratings, projectComments] = await Promise.all([
        list("project_members", [["project_id", "==", projectId]]),
        list("tasks", [["project_id", "==", projectId]]),
        list("peer_ratings", [["project_id", "==", projectId]]),
        list("task_comments", [["project_id", "==", projectId]]),
      ]);
      const taskIds = tasks.map((t) => t.id).filter(Boolean);
      const [logs, histories, taskComments] = taskIds.length
        ? await Promise.all([
            listIn("progress_logs", "task_id", taskIds),
            listIn("task_history", "task_id", taskIds),
            listIn("task_comments", "task_id", taskIds),
          ])
        : [[], [], []];

      const commentIds = [...projectComments, ...taskComments].map((c) => c && c.id).filter(Boolean);
      const screenshotIds = [
        ...new Set(
          logs
            .map((l) => (l && typeof l.bukti_cloudinary_id === "string" ? l.bukti_cloudinary_id.trim() : ""))
            .filter(Boolean)
        ),
      ];

      await Promise.all([
        deleteKeysInChunks("project_members", members.map((m) => memberKey(projectId, m.user_id))),
        deleteKeysInChunks("tasks", taskIds),
        deleteKeysInChunks("progress_logs", logs.map((l) => l && l.id)),
        deleteKeysInChunks("task_history", histories.map((h) => h && h.id)),
        deleteKeysInChunks("task_comments", commentIds),
        deleteKeysInChunks("peer_ratings", ratings.map((r) => `${projectId}_${r.rater_id}_${r.ratee_id}`)),
      ]);

      if (screenshotIds.length && storage && typeof storage.destroy === "function") {
        await Promise.all(
          screenshotIds.map(async (publicId) => {
            try {
              await storage.destroy(publicId);
            } catch {
              // Abaikan galat sementara penyimpanan eksternal agar penghapusan proyek tetap selesai bersih.
            }
          })
        );
      }

      res.json({ ok: true, id: deletedProject.id, nama: deletedProject.nama });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.post("/:id/invite-code", limiters.memberAddUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengatur kode undangan." });
    }

    const projectId = akses.project.id;
    let lastConflict = false;
    for (let attempt = 0; attempt < 5; attempt++) {
      const candidate = generateInviteCode();
      try {
        const result = await transaction(async (tx) => {
          const projectRef = ref("projects", projectId);
          const actorRef = ref("users", req.user.id);
          const memberRef = ref("project_members", memberKey(projectId, req.user.id));
          const newInviteRef = ref("_project_invites", candidate);

          const [projectSnap, actorSnap, memberSnap, newInviteSnap] = await Promise.all([
            tx.get(projectRef),
            tx.get(actorRef),
            tx.get(memberRef),
            tx.get(newInviteRef),
          ]);

          if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
          const actor = actorSnap.exists ? actorSnap.data() : null;
          const member = memberSnap.exists ? memberSnap.data() : null;
          if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !member || member.peran_proyek !== "ketua") {
            throw httpError(403, "Hanya ketua kelompok yang bisa mengatur kode undangan.");
          }
          if (newInviteSnap.exists) {
            const err = new Error("COLLISION");
            err.collision = true;
            throw err;
          }

          const currentProject = projectSnap.data();
          const oldCode = currentProject.invite_code ? String(currentProject.invite_code) : null;
          const oldInviteRef = oldCode && oldCode !== candidate ? ref("_project_invites", oldCode) : null;
          const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;

          const updatedAt = now();
          tx.update(projectRef, { invite_code: candidate, invite_code_updated_at: updatedAt });
          tx.create(newInviteRef, { project_id: projectId, code: candidate, updated_at: updatedAt });
          if (oldInviteRef && oldInviteSnap && oldInviteSnap.exists && oldInviteSnap.data().project_id === projectId) {
            tx.delete(oldInviteRef);
          }
          return { invite_code: candidate, invite_code_updated_at: updatedAt };
        });
        return res.json(result);
      } catch (error) {
        if (error.collision) {
          lastConflict = true;
          continue;
        }
        if (error.status) return res.status(error.status).json({ error: error.message });
        throw error;
      }
    }
    if (lastConflict) {
      return res.status(503).json({ error: "Gagal menghasilkan kode undangan unik. Coba lagi." });
    }
    return res.status(500).json({ error: "Gagal membuat kode undangan." });
  });

  router.delete("/:id/invite-code", limiters.memberAddUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menonaktifkan kode undangan." });
    }

    const projectId = akses.project.id;
    try {
      await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const actorRef = ref("users", req.user.id);
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const [projectSnap, actorSnap, memberSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(actorRef),
          tx.get(memberRef),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        const member = memberSnap.exists ? memberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !member || member.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa menonaktifkan kode undangan.");
        }

        const currentProject = projectSnap.data();
        const oldCode = currentProject.invite_code ? String(currentProject.invite_code) : null;
        const oldInviteRef = oldCode ? ref("_project_invites", oldCode) : null;
        const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;

        tx.update(projectRef, { invite_code: null, invite_code_updated_at: null });
        if (oldInviteRef && oldInviteSnap && oldInviteSnap.exists && oldInviteSnap.data().project_id === projectId) {
          tx.delete(oldInviteRef);
        }
      });
      res.json({ ok: true, invite_code: null });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.post("/:id/members", limiters.memberAddUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menambah anggota." });
    }

    const emailRes = readString((req.body || {}).email);
    if (!emailRes.ok) return res.status(400).json({ error: "Format email anggota tidak valid." });
    const email = emailRes.value.trim().toLowerCase();
    if (!email) return res.status(400).json({ error: "Email anggota wajib diisi." });
    if (email.length > 254) return res.status(400).json({ error: "Email maksimal 254 karakter." });

    try {
      const anggota = await transaction(async (tx) => {
        const projectId = akses.project.id;
        const [projectSnap, actorSnap, actorMemberSnap, projectMembersSnap, calonQuerySnap] = await Promise.all([
          tx.get(ref("projects", projectId)),
          tx.get(ref("users", req.user.id)),
          tx.get(ref("project_members", memberKey(projectId, req.user.id))),
          tx.get(collection("project_members").where("project_id", "==", projectId)),
          tx.get(collection("users").where("email", "==", email).limit(1)),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa menambah anggota.");
        }
        if (projectMembersSnap.docs.length >= MAX_PROJECT_MEMBERS) {
          throw httpError(400, `Jumlah anggota proyek sudah mencapai batas maksimal (${MAX_PROJECT_MEMBERS} orang).`);
        }

        const calonHit = calonQuerySnap.empty ? null : calonQuerySnap.docs[0].data();
        if (!calonHit || calonHit.role !== "mahasiswa" || calonHit.status === "nonaktif") {
          throw httpError(404, "Tidak ada akun mahasiswa aktif dengan email itu. Minta dia daftar dulu.");
        }

        const calonRef = ref("users", calonHit.id);
        const newMemberRef = ref("project_members", memberKey(projectId, calonHit.id));
        const [calonSnap, existingMemberSnap] = await Promise.all([tx.get(calonRef), tx.get(newMemberRef)]);

        const calon = calonSnap.exists ? calonSnap.data() : null;
        if (!calon || calon.role !== "mahasiswa" || calon.status === "nonaktif") {
          throw httpError(404, "Tidak ada akun mahasiswa aktif dengan email itu. Minta dia daftar dulu.");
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

  router.delete("/:id/members/me", async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user)) {
      return res.status(403).json({ error: "Hanya mahasiswa anggota proyek yang dapat keluar." });
    }
    try {
      await transaction(async (tx) => {
        const projectId = akses.project.id;
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const [actorSnap, memberSnap] = await Promise.all([
          tx.get(ref("users", req.user.id)),
          tx.get(memberRef),
        ]);
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Akun tidak memiliki akses.");
        }
        if (!memberSnap.exists) throw httpError(404, "Kamu bukan anggota proyek ini.");
        if (memberSnap.data().peran_proyek === "ketua") {
          throw httpError(400, "Ketua proyek tidak dapat keluar sendiri. Minta admin mengalihkan ketua terlebih dahulu.");
        }
        tx.delete(memberRef);
      });
      res.json({ ok: true });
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
