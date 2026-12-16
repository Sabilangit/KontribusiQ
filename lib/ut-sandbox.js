/* Modul isolasi & auto-reset akun Sandbox Usability Testing (@ut.kq.id).
   HANYA memodifikasi/menghapus entitas milik domain @ut.kq.id atau prefix UT-SANDBOX-.
   Tidak pernah menyentuh akun produksi atau akun presentasi (@demo.kq.id).
*/
const bcrypt = require("bcryptjs");
const store = require("./store");

const UT_DOMAIN = "@ut.kq.id";
const UT_COURSE_PREFIX = "UT-SANDBOX-";
const UT_INVITE_CODE = "UTLAB1";
const UT_BASELINE_PROJECT_NAME = "Proyek Sandbox UT (Baseline)";
const UT_DEFAULT_PASSWORD = process.env.UT_SANDBOX_PASSWORD || "UtLab2026!";

const CORE_UT_ACCOUNTS = [
  { key: "admin", nama: "Admin UT Sandbox", email: "ut.admin@ut.kq.id", role: "admin" },
  { key: "dosen", nama: "Dosen UT Sandbox", email: "ut.dosen@ut.kq.id", role: "dosen" },
  { key: "ketua", nama: "Ketua UT Sandbox", email: "ut.ketua@ut.kq.id", role: "mahasiswa" },
  { key: "anggota", nama: "Anggota UT Sandbox", email: "ut.anggota@ut.kq.id", role: "mahasiswa" },
  { key: "kandidat", nama: "Kandidat UT Sandbox", email: "ut.kandidat@ut.kq.id", role: "mahasiswa" },
  { key: "target", nama: "Akun Uji Admin UT", email: "ut.target@ut.kq.id", role: "mahasiswa" },
];

function isUtEmail(email) {
  return typeof email === "string" && email.trim().toLowerCase().endsWith(UT_DOMAIN);
}

function addDays(baseIsoDate, offsetDays) {
  const [y, m, d] = baseIsoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function uniqueCourseKey(code) {
  return Buffer.from(String(code)).toString("base64url");
}

async function deleteDocsByIds(collectionName, ids) {
  let deleted = 0;
  for (const id of ids) {
    if (id === null || id === undefined) continue;
    try {
      await store.ref(collectionName, id).delete();
      deleted += 1;
    } catch {
      // Abaikan bila dokumen sudah tidak ada.
    }
  }
  return deleted;
}

async function findAllUtUsers() {
  const allUsers = await store.list("users");
  return allUsers.filter((u) => isUtEmail(u.email));
}

async function deleteUtSessions(utUserIdSet) {
  let deleted = 0;
  try {
    const snap = await store.collection("sessions").get();
    for (const doc of snap.docs) {
      const raw = doc.data();
      let parsed = raw?.sess;
      if (!parsed && typeof raw?.data === "string") {
        try {
          parsed = JSON.parse(raw.data);
        } catch {
          parsed = null;
        }
      }
      const uid = parsed?.user?.id ?? parsed?.userId ?? null;
      if (uid !== null && utUserIdSet.has(uid)) {
        await doc.ref.delete();
        deleted += 1;
      }
    }
  } catch {
    // Abaikan jika koleksi sessions belum ada / format berbeda.
  }
  return deleted;
}

async function ensureCoreUser(spec, passwordHash) {
  const cleanEmail = spec.email.trim().toLowerCase();
  const existing = await store.find("users", [["email", "==", cleanEmail]]);
  if (existing) {
    const nextVersion = (Number(existing.session_version) || 1) + 1;
    await store.update("users", existing.id, {
      nama: spec.nama,
      role: spec.role,
      status: "aktif",
      email_verified: true,
      password_hash: passwordHash,
      session_version: nextVersion,
    });
    return { ...existing, nama: spec.nama, role: spec.role, status: "aktif", session_version: nextVersion };
  }

  const created = await store.createUnique(
    "users",
    {
      nama: spec.nama,
      email: cleanEmail,
      password_hash: passwordHash,
      role: spec.role,
      status: "aktif",
      email_verified: true,
      session_version: 1,
      created_at: store.now(),
    },
    "email"
  );
  if (created) return created;
  return store.find("users", [["email", "==", cleanEmail]]);
}

async function ensureUtCourse(kode, nama, dosenId) {
  const upperKode = kode.trim().toUpperCase();
  const existing = await store.find("courses", [["kode", "==", upperKode]]);
  if (existing) return existing;

  return store.transaction(async (tx) => {
    const uniqueRef = store.ref("_unique_courses", uniqueCourseKey(upperKode));
    const counterRef = store.ref("_meta", "counter_courses");
    const [uniqueSnap, counterSnap] = await Promise.all([tx.get(uniqueRef), tx.get(counterRef)]);
    if (uniqueSnap.exists) {
      const snap = await tx.get(store.ref("courses", uniqueSnap.data().id));
      return snap.exists ? snap.data() : null;
    }
    const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
    const data = {
      id,
      kode: upperKode,
      nama,
      dosen_id: dosenId,
      semester: "Ganjil",
      tahun: "2026/2027",
      aktif: true,
      created_at: store.now(),
    };
    tx.set(counterRef, { value: id });
    tx.create(store.ref("courses", id), data);
    tx.create(uniqueRef, { id });
    return data;
  });
}

async function seedUtSandbox() {
  const today = store.todayDate();
  const passwordHash = await bcrypt.hash(UT_DEFAULT_PASSWORD, 10);

  const users = {};
  for (const spec of CORE_UT_ACCOUNTS) {
    users[spec.key] = await ensureCoreUser(spec, passwordHash);
  }

  const course = await ensureUtCourse(
    `${UT_COURSE_PREFIX}RPL`,
    "Rekayasa Perangkat Lunak (UT Sandbox)",
    users.dosen.id
  );

  // Proyek baseline dibuat dengan leader = ut.anggota agar ut.ketua tetap bebas (0 proyek)
  // untuk langsung menguji skenario "Buat Proyek Baru" tanpa terkena batas 1 proyek ketua.
  const createdAt = store.now();
  const project = await store.transaction(async (tx) => {
    const counterRef = store.ref("_meta", "counter_projects");
    const leaderLockRef = store.ref("_meta", `leader_user_${users.anggota.id}`);
    const inviteRef = store.ref("_project_invites", UT_INVITE_CODE);
    const [counterSnap, leaderSnap, inviteSnap] = await Promise.all([
      tx.get(counterRef),
      tx.get(leaderLockRef),
      tx.get(inviteRef),
    ]);

    const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
    const useInvite = !inviteSnap.exists ? UT_INVITE_CODE : null;
    const projectData = {
      id,
      nama: UT_BASELINE_PROJECT_NAME,
      deskripsi:
        "Proyek baseline otomatis untuk pengujian Usability Testing KontribusiQ. Semua perubahan akan di-reset otomatis setelah tes selesai.",
      deadline: addDays(today, 7),
      course_id: course.id,
      status: "aktif",
      review_status: "belum_ditinjau",
      review_note: null,
      reviewed_at: null,
      reviewed_by: null,
      reviewed_by_nama: null,
      invite_code: useInvite,
      invite_code_updated_at: useInvite ? createdAt : null,
      created_by: users.anggota.id,
      created_at: createdAt,
    };

    tx.set(counterRef, { value: id });
    tx.set(leaderLockRef, { v: (leaderSnap.exists ? leaderSnap.data().v : 0) + 1 });
    tx.set(store.ref("_meta", `leader_proj_${id}`), { v: 1 });
    tx.create(store.ref("projects", id), projectData);
    tx.create(store.ref("project_members", store.memberKey(id, users.anggota.id)), {
      project_id: id,
      user_id: users.anggota.id,
      peran_proyek: "ketua",
      joined_at: createdAt,
    });
    if (useInvite) {
      tx.create(inviteRef, { project_id: id, code: useInvite, updated_at: createdAt });
    }
    return projectData;
  });

  // 1 task baseline (0% & lewat deadline) agar Anggota siap lapor progres
  // dan Dosen langsung melihat proyek terlambat / perlu perhatian.
  const taskId = await store.nextId("tasks");
  const histId = await store.nextId("task_history");
  await store.set("tasks", taskId, {
    id: taskId,
    project_id: project.id,
    judul: "Susun laporan progres modul utama (UT Sandbox)",
    deskripsi: "Task baseline untuk skenario pembaruan progres menjadi 50% dan diskusi tim.",
    pic_id: users.anggota.id,
    bobot: 5,
    deadline: addDays(today, -1),
    tahap: "1. Pengembangan",
    urutan_tahap: 1,
    tanggal_mulai: addDays(today, -5),
    prasyarat_tahap: [],
    subtasks: [{ id: "st-1", teks: "Perbarui progres menjadi 50%", selesai: false }],
    status: "belum_dimulai",
    persen: 0,
    aktivitas_terakhir: createdAt,
    completed_at: null,
    ever_completed: false,
    created_by: users.anggota.id,
    created_at: createdAt,
  });
  await store.set("task_history", histId, {
    id: histId,
    task_id: taskId,
    diubah_oleh: users.anggota.id,
    field: "dibuat",
    nilai_lama: null,
    nilai_baru: "Task baseline UT Sandbox",
    waktu: createdAt,
  });

  return {
    users: Object.fromEntries(Object.entries(users).map(([k, u]) => [k, u.email])),
    courseCode: course.kode,
    projectId: project.id,
    inviteCode: project.invite_code || UT_INVITE_CODE,
  };
}

async function resetUtSandbox() {
  const utUsers = await findAllUtUsers();
  const utUserIdSet = new Set(utUsers.map((u) => u.id));
  const utUserIds = Array.from(utUserIdSet);

  // 1. Cari semua courses dengan prefix UT-SANDBOX-
  const allCourses = await store.list("courses");
  const utCourses = allCourses.filter(
    (c) =>
      String(c.kode || "").toUpperCase().startsWith(UT_COURSE_PREFIX) ||
      utUserIdSet.has(c.dosen_id)
  );
  const utCourseIdSet = new Set(utCourses.map((c) => c.id));

  // 2. Cari semua projects milik akun UT atau di bawah course UT
  const allProjects = await store.list("projects");
  const utProjects = allProjects.filter(
    (p) => utUserIdSet.has(p.created_by) || utCourseIdSet.has(p.course_id)
  );
  const utProjectIdSet = new Set(utProjects.map((p) => p.id));

  // 3. Kumpulkan tasks, task_history, progress_logs, peer_ratings, project_members, individual_tasks
  const taskIds = [];
  const taskHistoryIds = [];
  const progressLogIds = [];
  const ratingDocIds = [];
  const memberDocIds = [];
  const individualTaskIds = [];

  for (const projectId of utProjectIdSet) {
    const tasks = await store.list("tasks", [["project_id", "==", projectId]]);
    for (const t of tasks) {
      taskIds.push(t.id);
      const hists = await store.list("task_history", [["task_id", "==", t.id]]);
      for (const h of hists) taskHistoryIds.push(h.id);
      const logs = await store.list("progress_logs", [["task_id", "==", t.id]]);
      for (const l of logs) progressLogIds.push(l.id);
    }

    const members = await store.list("project_members", [["project_id", "==", projectId]]);
    for (const m of members) {
      memberDocIds.push(store.memberKey(m.project_id, m.user_id));
    }

    const ratings = await store.list("peer_ratings", [["project_id", "==", projectId]]);
    for (const r of ratings) {
      ratingDocIds.push(`${r.project_id}_${r.rater_id}_${r.ratee_id}`);
    }
  }

  for (const uid of utUserIds) {
    const indTasks = await store.list("individual_tasks", [["user_id", "==", uid]]);
    for (const it of indTasks) individualTaskIds.push(it.id);

    const extraMembers = await store.list("project_members", [["user_id", "==", uid]]);
    for (const m of extraMembers) {
      memberDocIds.push(store.memberKey(m.project_id, m.user_id));
    }
  }

  // 4. Hapus dokumen turunan
  await deleteDocsByIds("task_history", taskHistoryIds);
  await deleteDocsByIds("progress_logs", progressLogIds);
  await deleteDocsByIds("tasks", taskIds);
  await deleteDocsByIds("peer_ratings", Array.from(new Set(ratingDocIds)));
  await deleteDocsByIds("project_members", Array.from(new Set(memberDocIds)));
  await deleteDocsByIds("individual_tasks", individualTaskIds);

  // Hapus invite code & leader lock proyek UT
  const inviteCodes = new Set([UT_INVITE_CODE]);
  for (const p of utProjects) {
    if (p.invite_code) inviteCodes.add(p.invite_code);
    await deleteDocsByIds("_meta", [`leader_proj_${p.id}`]);
  }
  await deleteDocsByIds("_project_invites", Array.from(inviteCodes));
  await deleteDocsByIds("projects", Array.from(utProjectIdSet));

  // Hapus lock ketua semua user UT agar bisa membuat proyek baru lagi
  await deleteDocsByIds(
    "_meta",
    utUserIds.map((uid) => `leader_user_${uid}`)
  );

  // Hapus courses UT-SANDBOX-*
  for (const c of utCourses) {
    await deleteDocsByIds("_unique_courses", [uniqueCourseKey(String(c.kode).toUpperCase())]);
  }
  await deleteDocsByIds("courses", utCourses.map((c) => c.id));

  // Invalidate sesi aktif akun UT
  const sessionsDeleted = await deleteUtSessions(utUserIdSet);

  // 5. Kembalikan akun inti + data baseline
  const baseline = await seedUtSandbox();

  return {
    ok: true,
    resetAt: store.now(),
    deleted: {
      projects: utProjectIdSet.size,
      tasks: taskIds.length,
      progressLogs: progressLogIds.length,
      taskHistory: taskHistoryIds.length,
      ratings: new Set(ratingDocIds).size,
      members: new Set(memberDocIds).size,
      individualTasks: individualTaskIds.length,
      courses: utCourses.length,
      sessions: sessionsDeleted,
    },
    baseline,
  };
}

module.exports = {
  UT_DOMAIN,
  UT_INVITE_CODE,
  UT_DEFAULT_PASSWORD,
  CORE_UT_ACCOUNTS,
  seedUtSandbox,
  resetUtSandbox,
};
