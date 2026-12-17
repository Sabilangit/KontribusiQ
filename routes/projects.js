const crypto = require("crypto");
const express = require("express");
const store = require("../lib/store");
const { createRequireLogin, requireRole: defaultRequireRole } = require("../lib/auth-middleware");
const { getProjectAccess, getAccessibleProjects, isStudentRole, isProjectArchived, ARCHIVED_PROJECT_ERROR } = require("../lib/access");
const { isUtEmail, getUtUserScope } = require("../lib/ut-sandbox");
const { readString, isValidCalendarDate } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");
const cloudinaryStorage = require("../lib/cloudinary-storage");
const { recordNotificationEvent } = require("./notifications");

const ALLOWED_REVIEW_STATUS = new Set(["belum_ditinjau", "perlu_revisi", "disetujui"]);
const LABEL_REVIEW_STATUS = {
  belum_ditinjau: "Belum ditinjau",
  perlu_revisi: "Perlu revisi",
  disetujui: "Disetujui",
};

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
  const copy = {
    ...project,
    status: project.status === "arsip" ? "arsip" : "aktif",
    archived_at: project.archived_at || null,
    review_status: ALLOWED_REVIEW_STATUS.has(project.review_status) ? project.review_status : "belum_ditinjau",
    review_note: project.review_note || null,
    reviewed_at: project.reviewed_at || null,
    reviewed_by_nama: project.reviewed_by_nama || null,
  };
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

function httpError(status, message, extra = null) {
  const err = new Error(message);
  err.status = status;
  if (extra) err.extra = extra;
  return err;
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  find = store.find,
  create,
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
  const notifDeps = {
    create: create !== undefined ? create : get === store.get ? store.create : null,
    validId,
    now,
  };
  const router = express.Router();
  router.use(requireLogin);

  router.get("/courses", async (req, res) => {
    const rawCourses = await list("courses");
    const isUt = isUtEmail(req.user.email);
    const utScope = isUt ? getUtUserScope(req.user) : null;
    const courses = rawCourses
      .filter((c) => {
        if (c.aktif === false) return false;
        if (isUt) return Boolean(utScope && c.ut_sandbox_scope === utScope);
        return !c.ut_sandbox_scope;
      })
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
    if (deadline && !isValidCalendarDate(deadline)) {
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

  const projectListLimiter = limiters.projectListUser || limiters.dashboardUser || ((_req, _res, next) => next());
  router.get("/", projectListLimiter, async (req, res) => {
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
      cappedLimit !== null
        ? sorted.slice(safeOffset, safeOffset + cappedLimit)
        : safeOffset > 0
        ? sorted.slice(safeOffset)
        : sorted;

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
        if (isProjectArchived(project)) {
          throw httpError(409, ARCHIVED_PROJECT_ERROR);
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
          ketuaIds: projectMembersSnap.docs
            .map((d) => d.data())
            .filter((m) => m && m.peran_proyek === "ketua")
            .map((m) => m.user_id),
        };
      });

      if (joined.ketuaIds && joined.ketuaIds.length) {
        await recordNotificationEvent(notifDeps, {
          userIds: joined.ketuaIds,
          actor_id: req.user.id,
          project_id: joined.id,
          jenis: "anggota_baru",
          href: `/proyek/${joined.id}#anggota`,
          pesan: `${req.user.nama || "Mahasiswa"} bergabung ke proyek "${joined.nama}" melalui kode undangan.`,
        });
      }

      res.status(201).json({
        ok: true,
        project: { id: joined.id, nama: joined.nama, deadline: joined.deadline },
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
      akses.course
        ? Promise.resolve(akses.course)
        : akses.project.course_id
          ? get("courses", akses.project.course_id)
          : Promise.resolve(null),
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
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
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
        if (isProjectArchived(currentProject)) {
          throw httpError(409, ARCHIVED_PROJECT_ERROR);
        }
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

  router.patch("/:id/archive", projectEditLimiter, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const isAdmin = req.user.role === "admin";
    const isKetua = isStudentRole(req.user) && akses.peranProyek === "ketua";
    if (!isKetua && !isAdmin) {
      return res.status(403).json({ error: "Hanya ketua kelompok atau admin yang bisa mengarsipkan proyek." });
    }
    const body = req.body || {};
    if (typeof body.archived !== "boolean") {
      return res.status(400).json({ error: "Parameter archived harus bernilai true atau false." });
    }
    const wantArchive = body.archived;
    const projectId = akses.project.id;

    try {
      const updated = await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const actorRef = ref("users", req.user.id);
        const reads = [tx.get(projectRef), tx.get(actorRef)];
        if (!isAdmin) reads.push(tx.get(ref("project_members", memberKey(projectId, req.user.id))));
        const [projectSnap, actorSnap, memberSnap] = await Promise.all(reads);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || actor.status === "nonaktif") {
          throw httpError(403, "Akun tidak memiliki akses.");
        }
        if (isAdmin) {
          if (actor.role !== "admin") throw httpError(403, "Hanya ketua kelompok atau admin yang bisa mengarsipkan proyek.");
        } else {
          const member = memberSnap && memberSnap.exists ? memberSnap.data() : null;
          if (!isStudentRole(actor) || !member || member.peran_proyek !== "ketua") {
            throw httpError(403, "Hanya ketua kelompok atau admin yang bisa mengarsipkan proyek.");
          }
        }

        const currentProject = projectSnap.data();
        const oldCode = wantArchive && currentProject.invite_code ? String(currentProject.invite_code) : null;
        const oldInviteRef = oldCode ? ref("_project_invites", oldCode) : null;
        const oldInviteSnap = oldInviteRef ? await tx.get(oldInviteRef) : null;

        const ts = now();
        const patch = wantArchive
          ? {
              status: "arsip",
              archived_at: ts,
              archived_by: req.user.id,
              invite_code: null,
              invite_code_updated_at: null,
              updated_at: ts,
            }
          : {
              status: "aktif",
              archived_at: null,
              archived_by: null,
              updated_at: ts,
            };

        tx.update(projectRef, patch);
        if (oldInviteRef && oldInviteSnap && oldInviteSnap.exists && oldInviteSnap.data().project_id === projectId) {
          tx.delete(oldInviteRef);
        }
        return sanitizeProjectPublic({ ...currentProject, ...patch }, isKetua);
      });

      if (notifDeps.create) {
        try {
          const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
          await recordNotificationEvent(notifDeps, {
            userIds: memberships.map((m) => m.user_id),
            actor_id: req.user.id,
            project_id: akses.project.id,
            jenis: "proyek_arsip",
            href: `/proyek/${akses.project.id}`,
            pesan: wantArchive
              ? `${req.user.nama || "Ketua"} mengarsipkan proyek "${akses.project.nama}" (mode hanya-baca).`
              : `${req.user.nama || "Ketua"} membuka kembali proyek "${akses.project.nama}".`,
          });
        } catch {}
      }

      res.json({
        project: {
          ...updated,
          peran_proyek: akses.peranProyek,
        },
        message: wantArchive ? "Proyek berhasil diarsipkan (hanya-baca)." : "Proyek berhasil dibuka kembali.",
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/:id/review", projectEditLimiter, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (req.user.role !== "dosen") {
      return res.status(403).json({ error: "Hanya dosen pengampu yang dapat menyimpan tinjauan proyek." });
    }

    const body = req.body || {};
    const statusRes = readString(body.review_status, akses.project.review_status || "belum_ditinjau");
    if (!statusRes.ok) return res.status(400).json({ error: "Format status tinjauan tidak valid." });
    const reviewStatus = statusRes.value.trim() || "belum_ditinjau";
    if (!ALLOWED_REVIEW_STATUS.has(reviewStatus)) {
      return res.status(400).json({ error: "Status tinjauan harus belum_ditinjau, perlu_revisi, atau disetujui." });
    }

    const noteRes = readString(body.review_note, "");
    if (!noteRes.ok) return res.status(400).json({ error: "Format catatan tinjauan tidak valid." });
    const reviewNote = noteRes.value.trim();
    if (reviewNote.length > 1000) {
      return res.status(400).json({ error: "Catatan tinjauan maksimal 1000 karakter." });
    }

    try {
      const updated = await transaction(async (tx) => {
        const projectRef = ref("projects", akses.project.id);
        const actorRef = ref("users", req.user.id);
        const [projectSnap, actorSnap] = await Promise.all([tx.get(projectRef), tx.get(actorRef)]);
        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || actor.role !== "dosen" || actor.status === "nonaktif") {
          throw httpError(403, "Hanya dosen pengampu aktif yang dapat menyimpan tinjauan proyek.");
        }
        const cur = projectSnap.data();
        if (cur.course_id === null || cur.course_id === undefined) {
          throw httpError(403, "Proyek ini tidak terhubung ke mata kuliah yang kamu ampu.");
        }
        const courseSnap = await tx.get(ref("courses", cur.course_id));
        const courseData = courseSnap.exists ? courseSnap.data() : null;
        if (!courseData || courseData.dosen_id !== req.user.id) {
          throw httpError(403, "Hanya dosen pengampu mata kuliah ini yang dapat meninjau proyek.");
        }
        const ts = now();
        const patch = {
          review_status: reviewStatus,
          review_note: reviewNote || null,
          reviewed_at: ts,
          reviewed_by: req.user.id,
          reviewed_by_nama: actor.nama || req.user.nama || "Dosen",
          updated_at: ts,
        };
        tx.update(projectRef, patch);
        return sanitizeProjectPublic({ ...cur, ...patch }, false);
      });

      if (notifDeps.create) {
        try {
          const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
          const labelStatus = LABEL_REVIEW_STATUS[reviewStatus] || reviewStatus;
          const ringkasNote = reviewNote ? ` — "${reviewNote.length > 80 ? `${reviewNote.slice(0, 77)}...` : reviewNote}"` : "";
          await recordNotificationEvent(notifDeps, {
            userIds: memberships.map((m) => m.user_id),
            actor_id: req.user.id,
            project_id: akses.project.id,
            jenis: "tinjauan_dosen",
            href: `/proyek/${akses.project.id}`,
            pesan: `Dosen ${updated.reviewed_by_nama} memperbarui tinjauan proyek "${akses.project.nama}" menjadi ${labelStatus}${ringkasNote}.`,
          });
        } catch {}
      }

      res.json({
        project: {
          ...updated,
          peran_proyek: null,
        },
        message: "Catatan tinjauan dosen tersimpan.",
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/:id/leader", projectEditLimiter, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengalihkan kepemimpinan proyek." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const newLeaderId = validId((req.body || {}).new_leader_id);
    if (!newLeaderId) {
      return res.status(400).json({ error: "Ketua pengganti wajib dipilih." });
    }
    if (newLeaderId === req.user.id) {
      return res.status(400).json({ error: "Pilih anggota lain sebagai ketua pengganti." });
    }

    const projectId = akses.project.id;
    try {
      const leader = await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const projLockRef = ref("_meta", `leader_proj_${projectId}`);
        const actorRef = ref("users", req.user.id);
        const actorLockRef = ref("_meta", `leader_user_${req.user.id}`);
        const newUserRef = ref("users", newLeaderId);
        const newUserLockRef = ref("_meta", `leader_user_${newLeaderId}`);
        const [projectSnap, projLockSnap, actorSnap, actorLockSnap, newUserSnap, newUserLockSnap, membersSnap] =
          await Promise.all([
            tx.get(projectRef),
            tx.get(projLockRef),
            tx.get(actorRef),
            tx.get(actorLockRef),
            tx.get(newUserRef),
            tx.get(newUserLockRef),
            tx.get(collection("project_members").where("project_id", "==", projectId)),
          ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const members = membersSnap.docs.map((d) => d.data());
        const actorMember = members.find((m) => m.user_id === req.user.id);
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa mengalihkan kepemimpinan proyek.");
        }

        const newMember = members.find((m) => m.user_id === newLeaderId);
        if (!newMember) throw httpError(400, "Ketua pengganti harus anggota proyek ini.");
        const newUser = newUserSnap.exists ? newUserSnap.data() : null;
        if (!newUser || !isStudentRole(newUser) || newUser.status === "nonaktif") {
          throw httpError(400, "Ketua pengganti harus akun mahasiswa aktif.");
        }

        tx.set(projLockRef, { v: (projLockSnap.exists ? projLockSnap.data().v : 0) + 1 });
        tx.set(actorLockRef, { v: (actorLockSnap.exists ? actorLockSnap.data().v : 0) + 1 });
        tx.set(newUserLockRef, { v: (newUserLockSnap.exists ? newUserLockSnap.data().v : 0) + 1 });
        tx.update(ref("project_members", memberKey(projectId, req.user.id)), { peran_proyek: "anggota" });
        tx.update(ref("project_members", memberKey(projectId, newLeaderId)), { peran_proyek: "ketua" });
        return { id: newUser.id, nama: newUser.nama, email: newUser.email, peran_proyek: "ketua" };
      });
      res.json({ project_id: projectId, leader });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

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
        if (isProjectArchived(currentProject)) {
          throw httpError(409, "Buka kembali arsip proyek terlebih dahulu sebelum menghapus proyek.");
        }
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
      const [members, tasks, ratings, projectComments, projectNotifs] = await Promise.all([
        list("project_members", [["project_id", "==", projectId]]),
        list("tasks", [["project_id", "==", projectId]]),
        list("peer_ratings", [["project_id", "==", projectId]]),
        list("task_comments", [["project_id", "==", projectId]]),
        list("notification_events", [["project_id", "==", projectId]]),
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
      const proofAssets = [];
      const seenProofIds = new Set();
      for (const l of logs) {
        const publicId = l && typeof l.bukti_file === "string" ? l.bukti_file.trim() : "";
        if (!publicId || seenProofIds.has(publicId)) continue;
        seenProofIds.add(publicId);
        const resType = l.bukti_resource_type || (l.bukti_format === "pdf" ? "raw" : "image");
        proofAssets.push({ publicId, resType });
      }

      await Promise.all([
        deleteKeysInChunks("project_members", members.map((m) => memberKey(projectId, m.user_id))),
        deleteKeysInChunks("tasks", taskIds),
        deleteKeysInChunks("progress_logs", logs.map((l) => l && l.id)),
        deleteKeysInChunks("task_history", histories.map((h) => h && h.id)),
        deleteKeysInChunks("task_comments", commentIds),
        deleteKeysInChunks("peer_ratings", ratings.map((r) => `${projectId}_${r.rater_id}_${r.ratee_id}`)),
        deleteKeysInChunks("notification_events", projectNotifs.map((n) => n && n.id)),
      ]);

      if (proofAssets.length && storage && typeof storage.destroy === "function") {
        const CHUNK_SIZE = 5;
        for (let i = 0; i < proofAssets.length; i += CHUNK_SIZE) {
          const chunk = proofAssets.slice(i, i + CHUNK_SIZE);
          await Promise.all(
            chunk.map(async ({ publicId, resType }) => {
              try {
                if (resType === "raw") {
                  await storage.destroy(publicId, { resourceType: "raw" });
                } else {
                  await storage.destroy(publicId);
                }
              } catch {
                // Abaikan galat sementara penyimpanan eksternal agar penghapusan proyek tetap selesai bersih.
              }
            })
          );
        }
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
          if (isProjectArchived(currentProject)) {
            throw httpError(409, ARCHIVED_PROJECT_ERROR);
          }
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
        if (isProjectArchived(currentProject)) {
          throw httpError(409, ARCHIVED_PROJECT_ERROR);
        }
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
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);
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
      await recordNotificationEvent(notifDeps, {
        userIds: [anggota.id],
        actor_id: req.user.id,
        project_id: akses.project.id,
        jenis: "anggota_baru",
        href: `/proyek/${akses.project.id}`,
        pesan: `${req.user.nama || "Ketua"} menambahkanmu ke proyek "${akses.project.nama}".`,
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
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }
    try {
      await transaction(async (tx) => {
        const projectId = akses.project.id;
        const memberRef = ref("project_members", memberKey(projectId, req.user.id));
        const [projectSnap, actorSnap, memberSnap, tasksSnap] = await Promise.all([
          tx.get(ref("projects", projectId)),
          tx.get(ref("users", req.user.id)),
          tx.get(memberRef),
          tx.get(collection("tasks").where("project_id", "==", projectId)),
        ]);
        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif") {
          throw httpError(403, "Akun tidak memiliki akses.");
        }
        if (!memberSnap.exists) throw httpError(404, "Kamu bukan anggota proyek ini.");
        if (memberSnap.data().peran_proyek === "ketua") {
          throw httpError(
            400,
            "Ketua proyek tidak dapat keluar sendiri. Serahkan jabatan ketua terlebih dahulu atau minta admin mengalihkan ketua."
          );
        }
        const activeTasks = tasksSnap.docs
          .map((d) => d.data())
          .filter((t) => t && t.pic_id === req.user.id && t.status !== "selesai")
          .map((t) => ({ id: t.id, judul: t.judul, status: t.status }));
        if (activeTasks.length > 0) {
          throw httpError(
            409,
            `Kamu masih menjadi PIC pada ${activeTasks.length} tugas aktif. Minta ketua mengalihkan PIC terlebih dahulu sebelum keluar.`,
            { active_tasks: activeTasks }
          );
        }
        tx.delete(memberRef);
      });
      res.json({ ok: true });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ error: error.message, ...(error.extra || {}) });
      }
      throw error;
    }
  });

  router.delete("/:id/members/:userId", limiters.memberAddUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.id, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || akses.peranProyek !== "ketua") {
      return res.status(403).json({ error: "Hanya ketua kelompok yang bisa mengeluarkan anggota." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const targetUserId = validId(req.params.userId);
    if (!targetUserId) {
      return res.status(404).json({ error: "Anggota tidak ditemukan di proyek ini." });
    }
    if (targetUserId === req.user.id) {
      return res.status(400).json({ error: "Ketua tidak dapat mengeluarkan dirinya sendiri. Alihkan jabatan ketua terlebih dahulu." });
    }

    const rawReassign = (req.body && req.body.reassign_to !== undefined)
      ? req.body.reassign_to
      : (req.query && req.query.reassign_to !== undefined ? req.query.reassign_to : null);
    const hasReassign = rawReassign !== null && rawReassign !== undefined && String(rawReassign).trim() !== "";
    const reassignToId = hasReassign ? validId(rawReassign) : null;
    if (hasReassign && !reassignToId) {
      return res.status(400).json({ error: "PIC pengganti tidak valid." });
    }
    if (reassignToId && reassignToId === targetUserId) {
      return res.status(400).json({ error: "PIC pengganti tidak boleh anggota yang sedang dikeluarkan." });
    }

    const projectId = akses.project.id;
    try {
      const result = await transaction(async (tx) => {
        const projectRef = ref("projects", projectId);
        const actorRef = ref("users", req.user.id);
        const actorMemberRef = ref("project_members", memberKey(projectId, req.user.id));
        const targetMemberRef = ref("project_members", memberKey(projectId, targetUserId));
        const targetUserRef = ref("users", targetUserId);
        const histCounterRef = ref("_meta", "counter_task_history");
        const reads = [
          tx.get(projectRef),
          tx.get(actorRef),
          tx.get(actorMemberRef),
          tx.get(targetMemberRef),
          tx.get(targetUserRef),
          tx.get(histCounterRef),
          tx.get(collection("tasks").where("project_id", "==", projectId)),
        ];
        if (reassignToId) {
          reads.push(tx.get(ref("project_members", memberKey(projectId, reassignToId))));
          reads.push(tx.get(ref("users", reassignToId)));
        }
        const [
          projectSnap,
          actorSnap,
          actorMemberSnap,
          targetMemberSnap,
          targetUserSnap,
          histCounterSnap,
          tasksSnap,
          reassignMemberSnap,
          reassignUserSnap,
        ] = await Promise.all(reads);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);

        const actor = actorSnap.exists ? actorSnap.data() : null;
        const actorMember = actorMemberSnap.exists ? actorMemberSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMember || actorMember.peran_proyek !== "ketua") {
          throw httpError(403, "Hanya ketua kelompok yang bisa mengeluarkan anggota.");
        }
        if (!targetMemberSnap.exists) {
          throw httpError(404, "Anggota tidak ditemukan di proyek ini.");
        }
        if (targetMemberSnap.data().peran_proyek === "ketua") {
          throw httpError(400, "Tidak dapat mengeluarkan anggota berstatus ketua.");
        }

        const activeTasks = tasksSnap.docs
          .map((d) => d.data())
          .filter((t) => t && t.pic_id === targetUserId && t.status !== "selesai");

        let reassignUser = null;
        if (activeTasks.length > 0) {
          if (!reassignToId) {
            throw httpError(
              409,
              `Anggota ini masih menjadi PIC untuk ${activeTasks.length} tugas aktif. Pilih anggota pengganti PIC terlebih dahulu.`,
              {
                active_tasks: activeTasks.map((t) => ({ id: t.id, judul: t.judul, status: t.status })),
              }
            );
          }
          if (!reassignMemberSnap || !reassignMemberSnap.exists) {
            throw httpError(400, "PIC pengganti harus anggota proyek ini.");
          }
          reassignUser = reassignUserSnap && reassignUserSnap.exists ? reassignUserSnap.data() : null;
          if (!reassignUser || !isStudentRole(reassignUser) || reassignUser.status === "nonaktif") {
            throw httpError(400, "PIC pengganti harus akun mahasiswa aktif.");
          }

          const targetNama = targetUserSnap.exists ? targetUserSnap.data().nama : "?";
          const reassignNama = reassignUser.nama || "?";
          const ts = now();
          let nextHist = histCounterSnap.exists ? histCounterSnap.data().value : 0;

          for (const task of activeTasks) {
            tx.update(ref("tasks", task.id), { pic_id: reassignToId });
            nextHist += 1;
            tx.create(ref("task_history", nextHist), {
              id: nextHist,
              task_id: task.id,
              diubah_oleh: req.user.id,
              field: "PIC",
              nilai_lama: targetNama,
              nilai_baru: reassignNama,
              waktu: ts,
            });
          }
          tx.set(histCounterRef, { value: nextHist });
        }

        tx.delete(targetMemberRef);
        const curProjectData = projectSnap.data();
        if (curProjectData && curProjectData.invite_code) {
          tx.delete(ref("_project_invites", curProjectData.invite_code));
          tx.update(projectRef, { invite_code: null, invite_code_updated_at: now() });
        }
        return {
          removed_user_id: targetUserId,
          reassigned_tasks: activeTasks.length,
          reassign_to: activeTasks.length ? reassignToId : null,
          invite_code_revoked: Boolean(curProjectData && curProjectData.invite_code),
        };
      });
      res.json({ ok: true, ...result });
    } catch (error) {
      if (error.status) {
        return res.status(error.status).json({ error: error.message, ...(error.extra || {}) });
      }
      throw error;
    }
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
