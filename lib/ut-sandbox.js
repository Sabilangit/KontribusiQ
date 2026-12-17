/* Modul isolasi & auto-reset akun Sandbox Usability Testing (@ut.kq.id).
   Menggunakan 4 scope terisolasi (anggota, ketua, dosen, admin) agar responden
   dapat menguji tiap peran secara bersamaan tanpa saling mengganggu, dan reset
   saat logout hanya membersihkan scope akun yang bersangkutan.
   Tidak pernah menyentuh akun produksi maupun akun presentasi (@demo.kq.id).
*/
const bcrypt = require("bcryptjs");
const defaultStore = require("./store");
const defaultCloudinaryStorage = require("./cloudinary-storage");

const UT_DOMAIN = "@ut.kq.id";
const UT_SCOPES = ["anggota", "ketua", "dosen", "admin"];
const UT_COURSE_PREFIX = "UT-S-";
const LEGACY_UT_COURSE_PREFIX = "UT-SANDBOX-";
const LEGACY_UT_INVITE_CODE = "UTLAB1";
const UT_DEFAULT_PASSWORD = process.env.UT_SANDBOX_PASSWORD || "UtLab2026!";

const UT_SCOPE_COURSE_PREFIX = {
  anggota: "UT-S-A-",
  ketua: "UT-S-K-",
  dosen: "UT-S-D-",
  admin: "UT-S-ADM-",
};

const UT_SCOPE_INVITE_CODES = {
  anggota: ["UTJOIN"],
  ketua: ["UTLABK"],
  dosen: [],
  admin: [],
};

const UT_LOGIN_ACCOUNTS = {
  anggota: {
    scope: "anggota",
    label: "Mahasiswa Anggota",
    email: "ut.anggota@ut.kq.id",
    nama: "Siti Rahma (Anggota UT)",
    role: "mahasiswa",
  },
  ketua: {
    scope: "ketua",
    label: "Mahasiswa Ketua",
    email: "ut.ketua@ut.kq.id",
    nama: "Raka Pratama (Ketua UT)",
    role: "mahasiswa",
  },
  dosen: {
    scope: "dosen",
    label: "Dosen Pengampu",
    email: "ut.dosen@ut.kq.id",
    nama: "Dr. Budi Santoso (Dosen UT)",
    role: "dosen",
  },
  admin: {
    scope: "admin",
    label: "Admin Sistem",
    email: "ut.admin@ut.kq.id",
    nama: "Admin UT Sandbox",
    role: "admin",
  },
};

const CORE_UT_ACCOUNTS_BY_SCOPE = {
  anggota: [
    { key: "respondent", nama: "Siti Rahma (Anggota UT)", email: "ut.anggota@ut.kq.id", role: "mahasiswa" },
    { key: "ketua", nama: "Raka Pratama (Ketua Tim UT)", email: "ut.a.ketua@ut.kq.id", role: "mahasiswa" },
    { key: "rekan", nama: "Deni Kurniawan (Rekan Tim UT)", email: "ut.a.rekan@ut.kq.id", role: "mahasiswa" },
    { key: "dosen", nama: "Dr. Budi Santoso (Dosen UT)", email: "ut.a.dosen@ut.kq.id", role: "dosen" },
  ],
  ketua: [
    { key: "respondent", nama: "Raka Pratama (Ketua UT)", email: "ut.ketua@ut.kq.id", role: "mahasiswa" },
    { key: "mhs1", nama: "Siti Rahma (Anggota 1 UT)", email: "ut.k.mhs1@ut.kq.id", role: "mahasiswa" },
    { key: "mhs2", nama: "Deni Kurniawan (Anggota 2 UT)", email: "ut.k.mhs2@ut.kq.id", role: "mahasiswa" },
    { key: "kandidat", nama: "Nadia Putri (Kandidat Anggota UT)", email: "ut.kandidat@ut.kq.id", role: "mahasiswa" },
    { key: "dosen", nama: "Dr. Budi Santoso (Dosen UT)", email: "ut.k.dosen@ut.kq.id", role: "dosen" },
  ],
  dosen: [
    { key: "respondent", nama: "Dr. Budi Santoso (Dosen UT)", email: "ut.dosen@ut.kq.id", role: "dosen" },
    { key: "ketua", nama: "Raka Pratama (Ketua Kelompok 1)", email: "ut.d.ketua@ut.kq.id", role: "mahasiswa" },
    { key: "mhs1", nama: "Siti Rahma (Anggota Kelompok 1)", email: "ut.d.mhs1@ut.kq.id", role: "mahasiswa" },
    { key: "mhs2", nama: "Deni Kurniawan (Anggota Kelompok 1)", email: "ut.d.mhs2@ut.kq.id", role: "mahasiswa" },
  ],
  admin: [
    { key: "respondent", nama: "Admin UT Sandbox", email: "ut.admin@ut.kq.id", role: "admin" },
    { key: "dosen", nama: "Dr. Hendra Wijaya (Dosen Sandbox)", email: "ut.adm.dosen@ut.kq.id", role: "dosen" },
    { key: "target", nama: "Rina Safitri (Target Uji Admin)", email: "ut.target@ut.kq.id", role: "mahasiswa" },
    { key: "ketua", nama: "Fajar Nugroho (Ketua Sandbox)", email: "ut.adm.ketua@ut.kq.id", role: "mahasiswa" },
    { key: "anggota", nama: "Lestari Putri (Anggota Sandbox)", email: "ut.adm.anggota@ut.kq.id", role: "mahasiswa" },
  ],
};

const CORE_UT_ACCOUNTS = Object.entries(CORE_UT_ACCOUNTS_BY_SCOPE).flatMap(([scope, specs]) =>
  specs.map((spec) => ({ ...spec, scope }))
);

const EMAIL_TO_SCOPE = new Map(
  CORE_UT_ACCOUNTS.map((acc) => [acc.email.trim().toLowerCase(), acc.scope])
);
const RESPONDENT_EMAIL_TO_SCOPE = new Map(
  Object.values(UT_LOGIN_ACCOUNTS).map((acc) => [acc.email.trim().toLowerCase(), acc.scope])
);
const ADMIN_CORE_EMAILS = new Set(
  CORE_UT_ACCOUNTS_BY_SCOPE.admin.map((acc) => acc.email.trim().toLowerCase())
);

function isUtEmail(email) {
  return typeof email === "string" && email.trim().toLowerCase().endsWith(UT_DOMAIN);
}

function isUtAdminUser(user) {
  return Boolean(user && user.role === "admin" && isUtEmail(user.email));
}

function getUtUserScope(userOrEmail) {
  if (!userOrEmail) return null;
  if (typeof userOrEmail === "object") {
    if (UT_SCOPES.includes(userOrEmail.ut_sandbox_scope)) {
      return userOrEmail.ut_sandbox_scope;
    }
    const email = String(userOrEmail.email || "").trim().toLowerCase();
    return EMAIL_TO_SCOPE.get(email) || null;
  }
  const email = String(userOrEmail).trim().toLowerCase();
  return EMAIL_TO_SCOPE.get(email) || null;
}

function getUtLogoutScope(userOrEmail) {
  if (!userOrEmail) return null;
  if (typeof userOrEmail === "object") {
    const email = String(userOrEmail.email || "").trim().toLowerCase();
    if (RESPONDENT_EMAIL_TO_SCOPE.has(email)) {
      return RESPONDENT_EMAIL_TO_SCOPE.get(email);
    }
    if (userOrEmail.ut_core_key === "respondent" && UT_SCOPES.includes(userOrEmail.ut_sandbox_scope)) {
      return userOrEmail.ut_sandbox_scope;
    }
    return null;
  }
  const email = String(userOrEmail).trim().toLowerCase();
  return RESPONDENT_EMAIL_TO_SCOPE.get(email) || null;
}

function isAdminSandboxUserDoc(user) {
  if (!user) return false;
  if (user.ut_sandbox_scope === "admin") return true;
  const email = String(user.email || "").trim().toLowerCase();
  return ADMIN_CORE_EMAILS.has(email);
}

function isAdminSandboxEntity(entity) {
  return Boolean(entity && entity.ut_sandbox_scope === "admin");
}

function addDays(baseIsoDate, offsetDays) {
  const [y, m, d] = baseIsoDate.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offsetDays));
  return dt.toISOString().slice(0, 10);
}

function tsAtDaysOffset(baseIsoDate, offsetDays, timePart = "09:00:00") {
  return `${addDays(baseIsoDate, offsetDays)} ${timePart}`;
}

function uniqueKey(raw) {
  return Buffer.from(String(raw)).toString("base64url");
}

function createUtSandbox({
  store = defaultStore,
  storage = defaultCloudinaryStorage,
  password = UT_DEFAULT_PASSWORD,
} = {}) {
  const scopeLocks = new Map();

  function withScopeLock(lockKey, taskFn) {
    const prev = scopeLocks.get(lockKey) || Promise.resolve();
    const run = prev.catch(() => {}).then(taskFn);
    const wrapped = run.finally(() => {
      if (scopeLocks.get(lockKey) === wrapped) {
        scopeLocks.delete(lockKey);
      }
    });
    scopeLocks.set(lockKey, wrapped);
    return run;
  }

  async function deleteDocsByIds(collectionName, ids) {
    let deleted = 0;
    const uniqueIds = [...new Set((ids || []).filter((id) => id !== null && id !== undefined && id !== ""))];
    for (const id of uniqueIds) {
      try {
        await store.remove(collectionName, id);
        deleted += 1;
      } catch {
        // Abaikan bila dokumen sudah tidak ada.
      }
    }
    return deleted;
  }

  async function deleteScopeSessions(userIdSet) {
    if (!userIdSet.size) return 0;
    let deleted = 0;
    try {
      if (typeof store.collection === "function") {
        const snap = await store.collection("_sessions").get();
        for (const doc of snap.docs) {
          const raw = typeof doc.data === "function" ? doc.data() : doc;
          const uid = raw?.userId ?? raw?.session?.userId ?? raw?.sess?.userId ?? null;
          if (uid !== null && userIdSet.has(uid)) {
            if (doc.ref && typeof doc.ref.delete === "function") {
              await doc.ref.delete();
              deleted += 1;
            } else if (doc.id) {
              await store.remove("_sessions", doc.id);
              deleted += 1;
            }
          }
        }
        return deleted;
      }
      const rows = await store.list("_sessions");
      for (const row of rows) {
        const uid = row?.userId ?? row?.session?.userId ?? row?.sess?.userId ?? null;
        if (uid !== null && userIdSet.has(uid) && row.id) {
          await store.remove("_sessions", row.id);
          deleted += 1;
        }
      }
    } catch {
      // Abaikan bila koleksi _sessions belum ada.
    }
    return deleted;
  }

  async function destroyCloudinaryAssets(assets) {
    if (!assets.length || !storage || typeof storage.destroy !== "function") return 0;
    let destroyed = 0;
    for (const { publicId, resourceType } of assets) {
      try {
        await storage.destroy(publicId, { resourceType: resourceType === "raw" ? "raw" : "image" });
        destroyed += 1;
      } catch {
        // Jangan gagalkan reset jika kredensial Cloudinary tidak aktif di test/lokal.
      }
    }
    return destroyed;
  }

  async function ensureCoreUser(scope, spec, passwordHash) {
    const cleanEmail = spec.email.trim().toLowerCase();
    const allUsers = await store.list("users");
    const existingByCore = allUsers.find(
      (u) => u && u.ut_sandbox_scope === scope && u.ut_core_key === spec.key
    );
    const existingByEmail = allUsers.find(
      (u) => u && String(u.email || "").trim().toLowerCase() === cleanEmail
    );
    const existing = existingByCore || existingByEmail;

    if (existing) {
      const prevEmail = String(existing.email || "").trim().toLowerCase();
      if (prevEmail && prevEmail !== cleanEmail) {
        await deleteDocsByIds("_unique_users", [uniqueKey(prevEmail)]);
        await store.put("_unique_users", uniqueKey(cleanEmail), { id: existing.id });
      }
      const nextVersion = (Number(existing.session_version) || 1) + 1;
      const patch = {
        nama: spec.nama,
        email: cleanEmail,
        role: spec.role,
        status: "aktif",
        email_verified: true,
        email_reminder_enabled: false,
        nim: "",
        prodi: "",
        bio: "",
        avatar_cloudinary_id: null,
        avatar_version: 0,
        password_hash: passwordHash,
        session_version: nextVersion,
        ut_sandbox_scope: scope,
        ut_core_key: spec.key,
      };
      await store.update("users", existing.id, patch);
      return { ...existing, ...patch };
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
        email_reminder_enabled: false,
        nim: "",
        prodi: "",
        bio: "",
        avatar_cloudinary_id: null,
        avatar_version: 0,
        session_version: 1,
        ut_sandbox_scope: scope,
        ut_core_key: spec.key,
        created_at: store.now(),
      },
      "email"
    );
    if (created) return created;
    return store.find("users", [["email", "==", cleanEmail]]);
  }

  async function ensureScopeCourse(scope, { kode, nama, dosenId, semester = "Ganjil", tahun = "2026/2027" }) {
    const upperKode = kode.trim().toUpperCase();
    const existing = await store.find("courses", [["kode", "==", upperKode]]);
    if (existing) {
      await store.update("courses", existing.id, {
        nama,
        dosen_id: dosenId,
        semester,
        tahun,
        aktif: true,
        ut_sandbox_scope: scope,
      });
      return { ...existing, nama, dosen_id: dosenId, semester, tahun, aktif: true, ut_sandbox_scope: scope };
    }

    return store.transaction(async (tx) => {
      const uniqueRef = store.ref("_unique_courses", uniqueKey(upperKode));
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
        semester,
        tahun,
        aktif: true,
        ut_sandbox_scope: scope,
        created_at: store.now(),
      };
      tx.set(counterRef, { value: id });
      tx.create(store.ref("courses", id), data);
      tx.create(uniqueRef, { id });
      return data;
    });
  }

  async function createSeedProject(
    scope,
    { nama, deskripsi, deadline, courseId, leaderUser, memberUsers = [], inviteCode = null, reviewStatus = "belum_ditinjau" }
  ) {
    const createdAt = store.now();
    return store.transaction(async (tx) => {
      const counterRef = store.ref("_meta", "counter_projects");
      const leaderLockRef = store.ref("_meta", `leader_user_${leaderUser.id}`);
      const inviteRef = inviteCode ? store.ref("_project_invites", inviteCode) : null;
      const reads = [tx.get(counterRef), tx.get(leaderLockRef)];
      if (inviteRef) reads.push(tx.get(inviteRef));
      const [counterSnap, leaderSnap, inviteSnap] = await Promise.all(reads);

      const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
      const useInvite = inviteCode && (!inviteSnap || !inviteSnap.exists) ? inviteCode : null;
      const projectData = {
        id,
        nama,
        deskripsi,
        deadline,
        course_id: courseId ?? null,
        status: "aktif",
        review_status: reviewStatus,
        review_note: null,
        reviewed_at: null,
        reviewed_by: null,
        reviewed_by_nama: null,
        invite_code: useInvite,
        invite_code_updated_at: useInvite ? createdAt : null,
        ut_sandbox_scope: scope,
        created_by: leaderUser.id,
        created_at: createdAt,
      };

      tx.set(counterRef, { value: id });
      tx.set(leaderLockRef, { v: (leaderSnap.exists ? leaderSnap.data().v : 0) + 1 });
      tx.set(store.ref("_meta", `leader_proj_${id}`), { v: 1 });
      tx.create(store.ref("projects", id), projectData);
      tx.create(store.ref("project_members", store.memberKey(id, leaderUser.id)), {
        project_id: id,
        user_id: leaderUser.id,
        peran_proyek: "ketua",
        joined_at: createdAt,
      });
      for (const m of memberUsers) {
        if (!m || m.id === leaderUser.id) continue;
        tx.create(store.ref("project_members", store.memberKey(id, m.id)), {
          project_id: id,
          user_id: m.id,
          peran_proyek: "anggota",
          joined_at: createdAt,
        });
      }
      if (useInvite) {
        tx.create(inviteRef, { project_id: id, code: useInvite, updated_at: createdAt });
      }
      return projectData;
    });
  }

  async function createTaskWithLogs({ projectId, createdBy, picUser, spec }) {
    const taskId = await store.nextId("tasks");
    const histId = await store.nextId("task_history");
    const createdAt = spec.created_at || store.now();
    const logs = Array.isArray(spec.logs) ? spec.logs : [];
    const lastLog = logs.length ? logs[logs.length - 1] : null;
    const persen = lastLog ? lastLog.persen : 0;
    const status = persen >= 100 ? "selesai" : persen > 0 ? "sedang_dikerjakan" : "belum_dimulai";
    const completedAt = persen >= 100 ? lastLog.created_at : null;
    const aktivitasTerakhir = lastLog ? lastLog.created_at : createdAt;

    const taskDoc = {
      id: taskId,
      project_id: projectId,
      judul: spec.judul,
      deskripsi: spec.deskripsi || "",
      pic_id: picUser.id,
      bobot: spec.bobot,
      deadline: spec.deadline || null,
      tahap: spec.tahap || null,
      urutan_tahap: spec.urutan_tahap || null,
      tanggal_mulai: spec.tanggal_mulai || null,
      prasyarat_tahap: Array.isArray(spec.prasyarat_tahap) ? spec.prasyarat_tahap : [],
      subtasks: Array.isArray(spec.subtasks) ? spec.subtasks : [],
      status,
      persen,
      aktivitas_terakhir: aktivitasTerakhir,
      completed_at: completedAt,
      ever_completed: persen >= 100,
      created_by: createdBy,
      created_at: createdAt,
    };

    await store.put("tasks", taskId, taskDoc);
    await store.put("task_history", histId, {
      id: histId,
      task_id: taskId,
      diubah_oleh: createdBy,
      field: "dibuat",
      nilai_lama: null,
      nilai_baru: `${spec.judul} (PIC: ${picUser.nama}, bobot ${spec.bobot})`,
      waktu: createdAt,
    });

    for (const log of logs) {
      const logId = await store.nextId("progress_logs");
      const logStatus = log.persen >= 100 ? "selesai" : log.persen > 0 ? "sedang_dikerjakan" : "belum_dimulai";
      await store.put("progress_logs", logId, {
        id: logId,
        task_id: taskId,
        user_id: picUser.id,
        persen: log.persen,
        status: logStatus,
        catatan: log.catatan,
        bukti_url: log.bukti_url || null,
        bukti_file: null,
        bukti_format: null,
        bukti_resource_type: null,
        bukti_nama: null,
        created_at: log.created_at,
      });
    }

    return taskDoc;
  }

  async function seedRating({ projectId, raterId, rateeId, rubrik, catatan, createdAt }) {
    const key = `${projectId}_${raterId}_${rateeId}`;
    const skor = Math.round(((rubrik.kualitas + rubrik.komunikasi + rubrik.tanggung_jawab) / 3) * 100) / 100;
    const id = await store.nextId("peer_ratings");
    const doc = {
      id,
      project_id: projectId,
      rater_id: raterId,
      ratee_id: rateeId,
      skor,
      rubrik,
      catatan: catatan || null,
      created_at: createdAt,
      updated_at: createdAt,
    };
    await store.put("peer_ratings", key, doc);
    return doc;
  }

  async function seedIndividualTasks(userId, specs) {
    const ts = store.now();
    for (const spec of specs) {
      const id = await store.nextId("individual_tasks");
      await store.put("individual_tasks", id, {
        id,
        user_id: userId,
        judul: spec.judul,
        deskripsi: spec.deskripsi || "",
        mata_kuliah: spec.mata_kuliah || "",
        deadline_tanggal: spec.deadline_tanggal,
        deadline_waktu: spec.deadline_waktu || "23:59",
        prioritas: spec.prioritas || "sedang",
        status: spec.status || "belum_dikerjakan",
        pengulangan: spec.pengulangan || "tidak",
        recurrence_spawned: false,
        tautan_url: spec.tautan_url || null,
        subtugas: Array.isArray(spec.subtugas) ? spec.subtugas : [],
        completed_at: spec.status === "selesai" ? ts : null,
        created_at: ts,
        updated_at: ts,
      });
    }
  }

  async function seedAnggotaScope(users, today) {
    const course = await ensureScopeCourse("anggota", {
      kode: "UT-S-A-RPL",
      nama: "Rekayasa Perangkat Lunak (UT Anggota)",
      dosenId: users.dosen.id,
    });

    const pMain = await createSeedProject("anggota", {
      nama: "Sistem Peminjaman Lab Kampus (UT)",
      deskripsi: "Proyek utama untuk pengujian peran Mahasiswa Anggota (lapor progres, komentar, penilaian rekan, dan kontribusi).",
      deadline: addDays(today, 10),
      courseId: course.id,
      leaderUser: users.ketua,
      memberUsers: [users.respondent, users.rekan],
      inviteCode: null,
    });

    const mainTasks = [
      {
        pic: users.ketua,
        spec: {
          judul: "Perancangan ERD dan kontrak API peminjaman lab",
          deskripsi: "Menyusun skema data dan spesifikasi endpoint REST.",
          bobot: 8,
          tahap: "1. Perancangan",
          urutan_tahap: 1,
          tanggal_mulai: addDays(today, -8),
          deadline: addDays(today, -2),
          prasyarat_tahap: [],
          subtasks: [
            { id: "st-1", teks: "Definisikan skema koleksi pengguna & alat lab", selesai: true },
            { id: "st-2", teks: "Susun kontrak endpoint API", selesai: true },
          ],
          created_at: tsAtDaysOffset(today, -8, "08:30:00"),
          logs: [
            {
              persen: 100,
              catatan: "ERD dan kontrak API sudah final dan disetujui tim.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -3, "15:00:00"),
            },
          ],
        },
      },
      {
        pic: users.respondent,
        spec: {
          judul: "Implementasi form pengajuan & validasi jadwal lab",
          deskripsi: "Membangun form pengajuan peminjaman alat lab lengkap dengan validasi bentrok jadwal.",
          bobot: 9,
          tahap: "2. Pengembangan",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -4),
          deadline: addDays(today, 2),
          prasyarat_tahap: [1],
          subtasks: [
            { id: "st-1", teks: "Buat form input tanggal, jam, dan daftar alat", selesai: true },
            { id: "st-2", teks: "Tambahkan validasi bentrok jam peminjaman", selesai: true },
            { id: "st-3", teks: "Hubungkan form dengan endpoint simpan", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -5, "09:00:00"),
          logs: [
            {
              persen: 60,
              catatan: "UI form dan validasi bentrok dasar selesai, lanjut integrasi simpan.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -1, "13:00:00"),
            },
          ],
        },
      },
      {
        pic: users.respondent,
        spec: {
          judul: "Halaman katalog perangkat & pratinjau responsif",
          deskripsi: "Menampilkan daftar perangkat lab beserta status ketersediaan di desktop dan mobile.",
          bobot: 6,
          tahap: "2. Pengembangan",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -3),
          deadline: addDays(today, 4),
          prasyarat_tahap: [1],
          subtasks: [
            { id: "st-1", teks: "Susun kartu katalog alat dan filter kategori", selesai: true },
            { id: "st-2", teks: "Rapikan tampilan responsif mobile", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -3, "10:00:00"),
          logs: [
            {
              persen: 40,
              catatan: "Tampilan katalog desktop selesai, lanjut penyesuaian tampilan mobile.",
              created_at: tsAtDaysOffset(today, -1, "16:30:00"),
            },
          ],
        },
      },
      {
        pic: users.rekan,
        spec: {
          judul: "Pengujian skenario bentrok jadwal lab",
          deskripsi: "Menguji kasus bentrok peminjaman alat lab dan hak akses.",
          bobot: 7,
          tahap: "3. Pengujian",
          urutan_tahap: 3,
          tanggal_mulai: addDays(today, -5),
          deadline: addDays(today, -1),
          prasyarat_tahap: [2],
          subtasks: [
            { id: "st-1", teks: "Susun daftar kasus uji positif dan negatif", selesai: true },
            { id: "st-2", teks: "Verifikasi perbaikan bug validasi", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -5, "11:00:00"),
          logs: [
            {
              persen: 45,
              catatan: "Pengujian alur normal selesai, lanjut skenario bentrok jadwal.",
              created_at: tsAtDaysOffset(today, -2, "14:00:00"),
            },
          ],
        },
      },
    ];

    for (const item of mainTasks) {
      await createTaskWithLogs({ projectId: pMain.id, createdBy: users.ketua.id, picUser: item.pic, spec: item.spec });
    }

    // MIN_PENILAI = 2 terpenuhi untuk responden (ut.anggota) agar skor 40/20/40 lengkap muncul,
    // sementara ut.anggota sengaja belum menilai siapa pun agar siap diuji di tab Penilaian.
    await seedRating({
      projectId: pMain.id,
      raterId: users.ketua.id,
      rateeId: users.respondent.id,
      rubrik: { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 },
      catatan: "Implementasi rapi dan progres selalu dilaporkan tepat waktu.",
      createdAt: tsAtDaysOffset(today, -1, "17:00:00"),
    });
    await seedRating({
      projectId: pMain.id,
      raterId: users.rekan.id,
      rateeId: users.respondent.id,
      rubrik: { kualitas: 4, komunikasi: 5, tanggung_jawab: 5 },
      catatan: "Responsif saat diskusi integrasi UI dan API.",
      createdAt: tsAtDaysOffset(today, -1, "17:20:00"),
    });
    await seedRating({
      projectId: pMain.id,
      raterId: users.ketua.id,
      rateeId: users.rekan.id,
      rubrik: { kualitas: 3, komunikasi: 3, tanggung_jawab: 3 },
      catatan: "Perlu mempercepat verifikasi bug validasi.",
      createdAt: tsAtDaysOffset(today, -1, "17:30:00"),
    });
    await seedRating({
      projectId: pMain.id,
      raterId: users.rekan.id,
      rateeId: users.ketua.id,
      rubrik: { kualitas: 5, komunikasi: 5, tanggung_jawab: 4 },
      catatan: "Koordinasi tugas dan jadwal tim sangat jelas.",
      createdAt: tsAtDaysOffset(today, -1, "17:40:00"),
    });

    const pJoin = await createSeedProject("anggota", {
      nama: "Pengembangan Modul Notifikasi Kampus (UT)",
      deskripsi: "Proyek terbuka untuk skenario gabung proyek menggunakan kode undangan UTJOIN.",
      deadline: addDays(today, 12),
      courseId: course.id,
      leaderUser: users.ketua,
      memberUsers: [users.rekan],
      inviteCode: "UTJOIN",
    });

    await createTaskWithLogs({
      projectId: pJoin.id,
      createdBy: users.ketua.id,
      picUser: users.ketua,
      spec: {
        judul: "Rancangan event notifikasi tenggat tugas",
        deskripsi: "Menyusun format pesan pengingat tenggat proyek.",
        bobot: 6,
        tahap: "1. Perancangan",
        urutan_tahap: 1,
        tanggal_mulai: addDays(today, -2),
        deadline: addDays(today, 5),
        prasyarat_tahap: [],
        subtasks: [
          { id: "st-1", teks: "Tentukan tipe notifikasi utama", selesai: true },
          { id: "st-2", teks: "Uji tampilan panel lonceng notifikasi", selesai: false },
        ],
        created_at: tsAtDaysOffset(today, -2, "09:00:00"),
        logs: [{ persen: 50, catatan: "Daftar event dasar selesai.", created_at: tsAtDaysOffset(today, -1, "10:00:00") }],
      },
    });

    await seedIndividualTasks(users.respondent.id, [
      {
        judul: "Membuat wireframe responsif tugas IMK",
        deskripsi: "Merancang 3 layar utama versi mobile untuk diskusi kelas.",
        mata_kuliah: "Interaksi Manusia & Komputer",
        deadline_tanggal: addDays(today, 2),
        deadline_waktu: "20:00",
        prioritas: "tinggi",
        status: "sedang_dikerjakan",
        subtugas: [
          { id: "s1", teks: "Sketsa layar daftar tugas", selesai: true },
          { id: "s2", teks: "Rapikan kontras dan ukuran tombol sentuh", selesai: false },
        ],
      },
      {
        judul: "Rangkuman materi pengujian black-box",
        deskripsi: "Menyusun tabel equivalence partitioning untuk soal latihan RPL.",
        mata_kuliah: "Rekayasa Perangkat Lunak",
        deadline_tanggal: addDays(today, 5),
        deadline_waktu: "23:59",
        prioritas: "sedang",
        status: "belum_dikerjakan",
        subtugas: [],
      },
    ]);

    return { courseCode: course.kode, projectIds: [pMain.id, pJoin.id], inviteCode: "UTJOIN" };
  }

  async function seedKetuaScope(users, today) {
    const mkRpl = await ensureScopeCourse("ketua", {
      kode: "UT-S-K-RPL",
      nama: "Rekayasa Perangkat Lunak (UT Ketua)",
      dosenId: users.dosen.id,
    });
    const mkImk = await ensureScopeCourse("ketua", {
      kode: "UT-S-K-IMK",
      nama: "Interaksi Manusia & Komputer (UT Ketua)",
      dosenId: users.dosen.id,
    });

    const pMain = await createSeedProject("ketua", {
      nama: "Aplikasi Presensi QR Kelas (UT)",
      deskripsi: "Proyek utama untuk menguji peran Mahasiswa Ketua (undang anggota, tambah/edit tugas, Kanban/Roadmap, laporan).",
      deadline: addDays(today, 10),
      courseId: mkRpl.id,
      leaderUser: users.respondent,
      memberUsers: [users.mhs1, users.mhs2],
      inviteCode: "UTLABK",
    });

    const tasks = [
      {
        pic: users.respondent,
        spec: {
          judul: "Desain arsitektur database & alur scan QR",
          deskripsi: "Menyusun struktur koleksi sesi presensi dan token QR dinamis.",
          bobot: 8,
          tahap: "1. Perancangan",
          urutan_tahap: 1,
          tanggal_mulai: addDays(today, -7),
          deadline: addDays(today, -2),
          prasyarat_tahap: [],
          subtasks: [
            { id: "st-1", teks: "Definisikan skema kelas dan pertemuan", selesai: true },
            { id: "st-2", teks: "Rancang validasi masa berlaku QR", selesai: true },
          ],
          created_at: tsAtDaysOffset(today, -7, "08:30:00"),
          logs: [
            {
              persen: 100,
              catatan: "Skema database dan diagram alur QR selesai.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -3, "14:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs1,
        spec: {
          judul: "Implementasi generator & scanner QR presensi",
          deskripsi: "Membangun tampilan QR dosen dan pemindai kamera mahasiswa.",
          bobot: 9,
          tahap: "2. Pengembangan",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -3),
          deadline: addDays(today, 3),
          prasyarat_tahap: [1],
          subtasks: [
            { id: "st-1", teks: "Integrasi pustaka QR generator", selesai: true },
            { id: "st-2", teks: "Validasi scan di perangkat mobile", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -3, "09:30:00"),
          logs: [
            {
              persen: 70,
              catatan: "Generator QR berjalan lancar, lanjut uji scanner mobile.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -1, "11:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs2,
        spec: {
          judul: "Dashboard rekap kehadiran per pertemuan",
          deskripsi: "Menampilkan grafik persentase hadir tiap mahasiswa.",
          bobot: 7,
          tahap: "2. Pengembangan",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -2),
          deadline: addDays(today, 5),
          prasyarat_tahap: [1],
          subtasks: [
            { id: "st-1", teks: "Buat tabel rekap pertemuan", selesai: true },
            { id: "st-2", teks: "Tambahkan filter status kehadiran", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -2, "10:00:00"),
          logs: [
            {
              persen: 45,
              catatan: "Tabel dasar sudah tampil, filter masih dalam pengerjaan.",
              created_at: tsAtDaysOffset(today, -1, "15:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs2,
        spec: {
          judul: "Penyusunan buku panduan pengguna",
          deskripsi: "Menulis panduan penggunaan aplikasi untuk dosen dan mahasiswa. (Belum ada progres agar Ketua dapat menguji edit PIC/deadline).",
          bobot: 5,
          tahap: "3. Dokumentasi",
          urutan_tahap: 3,
          tanggal_mulai: addDays(today, 2),
          deadline: addDays(today, 8),
          prasyarat_tahap: [2],
          subtasks: [
            { id: "st-1", teks: "Tulis panduan sesi presensi", selesai: false },
            { id: "st-2", teks: "Tambahkan tangkapan layar aplikasi", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -1, "09:00:00"),
          logs: [],
        },
      },
    ];

    for (const item of tasks) {
      await createTaskWithLogs({ projectId: pMain.id, createdBy: users.respondent.id, picUser: item.pic, spec: item.spec });
    }

    const ratingPairs = [
      [users.respondent.id, users.mhs1.id, { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 }, "Implementasi QR sangat cepat dan rapi."],
      [users.mhs2.id, users.mhs1.id, { kualitas: 4, komunikasi: 5, tanggung_jawab: 5 }, "Aktif membantu pengujian lintas browser."],
      [users.respondent.id, users.mhs2.id, { kualitas: 4, komunikasi: 3, tanggung_jawab: 4 }, "Progres dashboard cukup baik, tingkatkan komunikasi harian."],
      [users.mhs1.id, users.mhs2.id, { kualitas: 4, komunikasi: 4, tanggung_jawab: 4 }, "Cukup kooperatif saat pembagian tugas."],
      [users.mhs1.id, users.respondent.id, { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 }, "Pembagian bobot dan koordinasi jadwal sangat jelas."],
      [users.mhs2.id, users.respondent.id, { kualitas: 5, komunikasi: 4, tanggung_jawab: 5 }, "Ketua responsif membantu menyelesaikan kendala."],
    ];
    for (const [raterId, rateeId, rubrik, catatan] of ratingPairs) {
      await seedRating({
        projectId: pMain.id,
        raterId,
        rateeId,
        rubrik,
        catatan,
        createdAt: tsAtDaysOffset(today, -1, "17:00:00"),
      });
    }

    await seedIndividualTasks(users.respondent.id, [
      {
        judul: "Ringkasan bab arsitektur perangkat lunak",
        deskripsi: "Merangkum pola arsitektur berlapis untuk kuis pekan ini.",
        mata_kuliah: "Rekayasa Perangkat Lunak",
        deadline_tanggal: addDays(today, 2),
        deadline_waktu: "21:00",
        prioritas: "tinggi",
        status: "sedang_dikerjakan",
        subtugas: [
          { id: "s1", teks: "Baca materi bab 4", selesai: true },
          { id: "s2", teks: "Buat catatan poin penting", selesai: false },
        ],
      },
      {
        judul: "Latihan soal evaluasi heuristik Nielsen",
        deskripsi: "Menandai 10 prinsip heuristik pada studi kasus aplikasi kampus.",
        mata_kuliah: "Interaksi Manusia & Komputer",
        deadline_tanggal: addDays(today, 4),
        deadline_waktu: "17:00",
        prioritas: "sedang",
        status: "belum_dikerjakan",
        subtugas: [],
      },
    ]);

    return {
      courseCode: mkRpl.kode,
      extraCourseCode: mkImk.kode,
      projectIds: [pMain.id],
      inviteCode: "UTLABK",
    };
  }

  async function seedDosenScope(users, today) {
    const mkRpl = await ensureScopeCourse("dosen", {
      kode: "UT-S-D-RPL",
      nama: "Rekayasa Perangkat Lunak (UT Dosen)",
      dosenId: users.respondent.id,
    });
    const mkImk = await ensureScopeCourse("dosen", {
      kode: "UT-S-D-IMK",
      nama: "Interaksi Manusia & Komputer (UT Dosen)",
      dosenId: users.respondent.id,
    });

    const pAttention = await createSeedProject("dosen", {
      nama: "Sistem Peminjaman Lab — Kelompok 1 (UT)",
      deskripsi: "Proyek dengan tugas melewati deadline agar muncul di filter Perlu Perhatian pada Dashboard Dosen.",
      deadline: addDays(today, 8),
      courseId: mkRpl.id,
      leaderUser: users.ketua,
      memberUsers: [users.mhs1, users.mhs2],
      reviewStatus: "belum_ditinjau",
    });

    const p1Tasks = [
      {
        pic: users.ketua,
        spec: {
          judul: "Perancangan ERD & kontrak API",
          deskripsi: "Menyusun skema koleksi dan kontrak API.",
          bobot: 8,
          tahap: "1. Perancangan",
          urutan_tahap: 1,
          tanggal_mulai: addDays(today, -8),
          deadline: addDays(today, -3),
          prasyarat_tahap: [],
          subtasks: [{ id: "st-1", teks: "Finalisasi skema dan endpoint", selesai: true }],
          created_at: tsAtDaysOffset(today, -8, "09:00:00"),
          logs: [
            {
              persen: 100,
              catatan: "ERD dan dokumentasi API selesai tepat waktu.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -4, "15:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs1,
        spec: {
          judul: "Implementasi form peminjaman lab",
          deskripsi: "Membangun form pengajuan peminjaman perangkat.",
          bobot: 8,
          tahap: "2. Pengembangan",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -4),
          deadline: addDays(today, 2),
          prasyarat_tahap: [1],
          subtasks: [{ id: "st-1", teks: "Form input & validasi tanggal", selesai: true }],
          created_at: tsAtDaysOffset(today, -4, "09:00:00"),
          logs: [
            {
              persen: 80,
              catatan: "Form pengajuan sudah diuji, tinggal penyempurnaan pesan error.",
              bukti_url: "https://github.com/Sabilangit/KontribusiQ",
              created_at: tsAtDaysOffset(today, -1, "13:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs2,
        spec: {
          judul: "Pengujian bentrok jadwal & perbaikan bug",
          deskripsi: "Menjalankan pengujian integrasi kasus jadwal bentrok. (Melewati deadline agar muncul di Perlu Perhatian).",
          bobot: 7,
          tahap: "3. Pengujian",
          urutan_tahap: 3,
          tanggal_mulai: addDays(today, -6),
          deadline: addDays(today, -2),
          prasyarat_tahap: [2],
          subtasks: [
            { id: "st-1", teks: "Uji kasus normal", selesai: true },
            { id: "st-2", teks: "Uji kasus bentrok jadwal", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -6, "10:00:00"),
          logs: [
            {
              persen: 45,
              catatan: "Baru menyelesaikan pengujian skenario normal; masih tertahan di kasus bentrok.",
              created_at: tsAtDaysOffset(today, -3, "16:00:00"),
            },
          ],
        },
      },
    ];
    for (const item of p1Tasks) {
      await createTaskWithLogs({ projectId: pAttention.id, createdBy: users.ketua.id, picUser: item.pic, spec: item.spec });
    }

    const p1Ratings = [
      [users.ketua.id, users.mhs1.id, { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 }, "Sangat konsisten dan proaktif."],
      [users.mhs2.id, users.mhs1.id, { kualitas: 5, komunikasi: 4, tanggung_jawab: 5 }, "Membantu memperbaiki bug form."],
      [users.ketua.id, users.mhs2.id, { kualitas: 2, komunikasi: 2, tanggung_jawab: 3 }, "Update progres terlambat melewati tenggat."],
      [users.mhs1.id, users.mhs2.id, { kualitas: 5, komunikasi: 5, tanggung_jawab: 4 }, "Komunikasi di grup cukup baik."],
      [users.mhs1.id, users.ketua.id, { kualitas: 5, komunikasi: 5, tanggung_jawab: 5 }, "Pembagian kerja terstruktur."],
      [users.mhs2.id, users.ketua.id, { kualitas: 4, komunikasi: 5, tanggung_jawab: 4 }, "Ketua aktif memantau progres."],
    ];
    for (const [raterId, rateeId, rubrik, catatan] of p1Ratings) {
      await seedRating({
        projectId: pAttention.id,
        raterId,
        rateeId,
        rubrik,
        catatan,
        createdAt: tsAtDaysOffset(today, -1, "17:00:00"),
      });
    }

    const pHealthy = await createSeedProject("dosen", {
      nama: "Audit Usability Portal Akademik — Kelompok 2 (UT)",
      deskripsi: "Proyek dengan progres sehat untuk perbandingan pada Dashboard Dosen dan Rekap Mata Kuliah.",
      deadline: addDays(today, 14),
      courseId: mkImk.id,
      leaderUser: users.mhs1,
      memberUsers: [users.ketua, users.mhs2],
      reviewStatus: "belum_ditinjau",
    });

    const p2Tasks = [
      {
        pic: users.ketua,
        spec: {
          judul: "Menyusun skenario tugas & instrumen UT",
          deskripsi: "Menyiapkan 5 skenario inti dan form kuesioner SUS.",
          bobot: 7,
          tahap: "1. Persiapan",
          urutan_tahap: 1,
          tanggal_mulai: addDays(today, -5),
          deadline: addDays(today, 1),
          prasyarat_tahap: [],
          subtasks: [{ id: "st-1", teks: "Finalisasi skenario dan SUS", selesai: true }],
          created_at: tsAtDaysOffset(today, -5, "09:00:00"),
          logs: [
            {
              persen: 100,
              catatan: "Instrumen skenario UT dan kuesioner SUS siap dipakai.",
              bukti_url: "https://docs.google.com/document/d/demo-ut-kontribusiq",
              created_at: tsAtDaysOffset(today, -1, "11:00:00"),
            },
          ],
        },
      },
      {
        pic: users.mhs1,
        spec: {
          judul: "Rekap hasil kuesioner SUS",
          deskripsi: "Menghitung rata-rata skor SUS dan temuan perbaikan UX.",
          bobot: 8,
          tahap: "2. Analisis",
          urutan_tahap: 2,
          tanggal_mulai: addDays(today, -2),
          deadline: addDays(today, 7),
          prasyarat_tahap: [1],
          subtasks: [
            { id: "st-1", teks: "Input skor mentah SUS", selesai: true },
            { id: "st-2", teks: "Susun rekomendasi perbaikan", selesai: false },
          ],
          created_at: tsAtDaysOffset(today, -2, "10:00:00"),
          logs: [
            {
              persen: 75,
              catatan: "Rekap skor awal selesai, lanjut menyusun prioritas temuan.",
              created_at: tsAtDaysOffset(today, 0, "08:30:00"),
            },
          ],
        },
      },
    ];
    for (const item of p2Tasks) {
      await createTaskWithLogs({ projectId: pHealthy.id, createdBy: users.mhs1.id, picUser: item.pic, spec: item.spec });
    }

    return { courseCode: mkRpl.kode, extraCourseCode: mkImk.kode, projectIds: [pAttention.id, pHealthy.id] };
  }

  async function seedAdminScope(users, today) {
    const mkRpl = await ensureScopeCourse("admin", {
      kode: "UT-S-ADM-RPL",
      nama: "Rekayasa Perangkat Lunak (Sandbox Admin)",
      dosenId: users.dosen.id,
    });

    const pUnmapped = await createSeedProject("admin", {
      nama: "Proyek Belum Dipetakan (UT Admin)",
      deskripsi: "Proyek tanpa mata kuliah untuk menguji pemetaan mata kuliah di halaman Daftar Proyek.",
      deadline: addDays(today, 10),
      courseId: null,
      leaderUser: users.ketua,
      memberUsers: [users.anggota],
    });
    await createTaskWithLogs({
      projectId: pUnmapped.id,
      createdBy: users.ketua.id,
      picUser: users.ketua,
      spec: {
        judul: "Inisiasi modul utama proyek belum dipetakan",
        deskripsi: "Tugas awal untuk proyek tanpa mata kuliah.",
        bobot: 6,
        tahap: "1. Perancangan",
        urutan_tahap: 1,
        tanggal_mulai: addDays(today, -2),
        deadline: addDays(today, 5),
        prasyarat_tahap: [],
        subtasks: [{ id: "st-1", teks: "Susun proposal ringkas", selesai: true }],
        created_at: tsAtDaysOffset(today, -2, "09:00:00"),
        logs: [{ persen: 50, catatan: "Proposal ringkas sedang dilengkapi.", created_at: tsAtDaysOffset(today, -1, "10:00:00") }],
      },
    });

    const pMapped = await createSeedProject("admin", {
      nama: "Sistem Informasi Perpustakaan (UT Admin)",
      deskripsi: "Proyek terpetakan ke MK sandbox untuk kelengkapan statistik Admin.",
      deadline: addDays(today, 12),
      courseId: mkRpl.id,
      leaderUser: users.ketua,
      memberUsers: [users.anggota],
    });
    await createTaskWithLogs({
      projectId: pMapped.id,
      createdBy: users.ketua.id,
      picUser: users.ketua,
      spec: {
        judul: "Desain katalog buku & peminjaman",
        deskripsi: "Rancangan basis data koleksi perpustakaan.",
        bobot: 8,
        tahap: "1. Perancangan",
        urutan_tahap: 1,
        tanggal_mulai: addDays(today, -4),
        deadline: addDays(today, -1),
        prasyarat_tahap: [],
        subtasks: [{ id: "st-1", teks: "Skema buku & anggota", selesai: true }],
        created_at: tsAtDaysOffset(today, -4, "09:00:00"),
        logs: [{ persen: 100, catatan: "Skema selesai.", created_at: tsAtDaysOffset(today, -2, "11:00:00") }],
      },
    });
    await createTaskWithLogs({
      projectId: pMapped.id,
      createdBy: users.ketua.id,
      picUser: users.anggota,
      spec: {
        judul: "Implementasi pencarian katalog",
        deskripsi: "Pencarian buku berdasarkan judul dan pengarang.",
        bobot: 7,
        tahap: "2. Pengembangan",
        urutan_tahap: 2,
        tanggal_mulai: addDays(today, -1),
        deadline: addDays(today, 6),
        prasyarat_tahap: [1],
        subtasks: [{ id: "st-1", teks: "Endpoint filter kata kunci", selesai: true }],
        created_at: tsAtDaysOffset(today, -1, "10:00:00"),
        logs: [{ persen: 60, catatan: "Filter dasar berjalan.", created_at: tsAtDaysOffset(today, 0, "08:00:00") }],
      },
    });

    return { courseCode: mkRpl.kode, projectIds: [pUnmapped.id, pMapped.id] };
  }

  async function seedScopeInternal(scope) {
    const today = store.todayDate();
    const passwordHash = await bcrypt.hash(password, 10);
    const specs = CORE_UT_ACCOUNTS_BY_SCOPE[scope];
    const users = {};
    for (const spec of specs) {
      users[spec.key] = await ensureCoreUser(scope, spec, passwordHash);
    }

    let seeded;
    if (scope === "anggota") seeded = await seedAnggotaScope(users, today);
    else if (scope === "ketua") seeded = await seedKetuaScope(users, today);
    else if (scope === "dosen") seeded = await seedDosenScope(users, today);
    else if (scope === "admin") seeded = await seedAdminScope(users, today);
    else throw new Error(`Scope UT tidak dikenal: ${scope}`);

    return {
      scope,
      loginEmail: UT_LOGIN_ACCOUNTS[scope].email,
      users: Object.fromEntries(Object.entries(users).map(([k, u]) => [k, u.email])),
      ...seeded,
    };
  }

  async function findScopeUsers(scope) {
    const allUsers = await store.list("users");
    const coreEmails = new Set(CORE_UT_ACCOUNTS_BY_SCOPE[scope].map((s) => s.email.trim().toLowerCase()));
    const matched = allUsers.filter((u) => {
      if (!u) return false;
      const email = String(u.email || "").trim().toLowerCase();
      return u.ut_sandbox_scope === scope || coreEmails.has(email);
    });
    const coreUsers = matched.filter((u) => {
      const email = String(u.email || "").trim().toLowerCase();
      return coreEmails.has(email) || Boolean(u.ut_core_key);
    });
    const extraUsers = matched.filter((u) => !coreUsers.some((c) => c.id === u.id));
    return { allScopeUsers: matched, coreUsers, extraUsers };
  }

  async function cleanupScopeInternal(scope, { includeLegacy = false } = {}) {
    const { allScopeUsers, extraUsers } = await findScopeUsers(scope);
    const scopeUserIdSet = new Set(allScopeUsers.map((u) => u.id));
    const scopeUserIds = [...scopeUserIdSet];
    const coursePrefix = UT_SCOPE_COURSE_PREFIX[scope];

    const allCourses = await store.list("courses");
    const scopeCourses = allCourses.filter((c) => {
      if (!c) return false;
      const kode = String(c.kode || "").toUpperCase();
      return (
        c.ut_sandbox_scope === scope ||
        scopeUserIdSet.has(c.dosen_id) ||
        kode.startsWith(coursePrefix) ||
        (includeLegacy && kode.startsWith(LEGACY_UT_COURSE_PREFIX))
      );
    });
    const scopeCourseIdSet = new Set(scopeCourses.map((c) => c.id));

    const allProjects = await store.list("projects");
    const scopeProjects = allProjects.filter((p) => {
      if (!p) return false;
      return (
        p.ut_sandbox_scope === scope ||
        scopeUserIdSet.has(p.created_by) ||
        (p.course_id !== null && p.course_id !== undefined && scopeCourseIdSet.has(p.course_id))
      );
    });
    const scopeProjectIdSet = new Set(scopeProjects.map((p) => p.id));

    const taskIds = [];
    const taskHistoryIds = [];
    const progressLogIds = [];
    const commentIds = [];
    const ratingDocIds = [];
    const memberDocIds = [];
    const individualTaskIds = [];
    const notificationEventIds = [];
    const auditLogIds = [];
    const emailVerifTokens = [];
    const passwordResetTokens = [];
    const cloudinaryAssets = [];
    const seenPublicIds = new Set();

    function trackCloudinaryAsset(publicId, resourceType = "image") {
      const clean = typeof publicId === "string" ? publicId.trim() : "";
      if (!clean || seenPublicIds.has(clean)) return;
      seenPublicIds.add(clean);
      cloudinaryAssets.push({ publicId: clean, resourceType });
    }

    for (const u of allScopeUsers) {
      if (u.avatar_cloudinary_id) {
        trackCloudinaryAsset(u.avatar_cloudinary_id, "image");
      }
    }

    for (const projectId of scopeProjectIdSet) {
      const [tasks, members, ratings, projComments, projNotifs] = await Promise.all([
        store.list("tasks", [["project_id", "==", projectId]]),
        store.list("project_members", [["project_id", "==", projectId]]),
        store.list("peer_ratings", [["project_id", "==", projectId]]),
        store.list("task_comments", [["project_id", "==", projectId]]),
        store.list("notification_events", [["project_id", "==", projectId]]),
      ]);

      for (const t of tasks) {
        taskIds.push(t.id);
        const [hists, logs, tComments, tNotifs] = await Promise.all([
          store.list("task_history", [["task_id", "==", t.id]]),
          store.list("progress_logs", [["task_id", "==", t.id]]),
          store.list("task_comments", [["task_id", "==", t.id]]),
          store.list("notification_events", [["task_id", "==", t.id]]),
        ]);
        for (const h of hists) taskHistoryIds.push(h.id);
        for (const l of logs) {
          progressLogIds.push(l.id);
          if (l.bukti_file) {
            const resType = l.bukti_resource_type || (l.bukti_format === "pdf" ? "raw" : "image");
            trackCloudinaryAsset(l.bukti_file, resType);
          }
        }
        for (const c of tComments) commentIds.push(c.id);
        for (const n of tNotifs) notificationEventIds.push(n.id);
      }
      for (const c of projComments) commentIds.push(c.id);
      for (const n of projNotifs) notificationEventIds.push(n.id);
      for (const m of members) memberDocIds.push(store.memberKey(m.project_id, m.user_id));
      for (const r of ratings) ratingDocIds.push(`${r.project_id}_${r.rater_id}_${r.ratee_id}`);
    }

    for (const uid of scopeUserIds) {
      const [indTasks, extraMembers, userNotifs, verifs, resets] = await Promise.all([
        store.list("individual_tasks", [["user_id", "==", uid]]),
        store.list("project_members", [["user_id", "==", uid]]),
        store.list("notification_events", [["user_id", "==", uid]]),
        store.list("_email_verifications", [["user_id", "==", uid]]),
        store.list("_password_resets", [["user_id", "==", uid]]),
      ]);
      for (const it of indTasks) individualTaskIds.push(it.id);
      for (const m of extraMembers) memberDocIds.push(store.memberKey(m.project_id, m.user_id));
      for (const n of userNotifs) notificationEventIds.push(n.id);
      for (const v of verifs) emailVerifTokens.push(v.token_hash || v.id);
      for (const r of resets) passwordResetTokens.push(r.token_hash || r.id);
    }

    if (scope === "admin" || scopeUserIds.length) {
      const allAuditLogs = await store.list("admin_audit_logs");
      for (const log of allAuditLogs) {
        if (!log) continue;
        if (log.ut_sandbox_scope === scope || scopeUserIdSet.has(log.actor_id) || scopeUserIdSet.has(log.target_id)) {
          auditLogIds.push(log.id);
        }
      }
    }

    await deleteDocsByIds("task_history", taskHistoryIds);
    await deleteDocsByIds("progress_logs", progressLogIds);
    await deleteDocsByIds("task_comments", commentIds);
    await deleteDocsByIds("tasks", taskIds);
    await deleteDocsByIds("peer_ratings", ratingDocIds);
    await deleteDocsByIds("project_members", memberDocIds);
    await deleteDocsByIds("individual_tasks", individualTaskIds);
    await deleteDocsByIds("notification_events", notificationEventIds);
    await deleteDocsByIds("notification_states", scopeUserIds);
    await deleteDocsByIds("admin_audit_logs", auditLogIds);
    await deleteDocsByIds("_email_verifications", emailVerifTokens);
    await deleteDocsByIds("_password_resets", passwordResetTokens);

    const inviteCodes = new Set(UT_SCOPE_INVITE_CODES[scope] || []);
    if (includeLegacy) inviteCodes.add(LEGACY_UT_INVITE_CODE);
    for (const p of scopeProjects) {
      if (p.invite_code) inviteCodes.add(p.invite_code);
    }
    await deleteDocsByIds("_project_invites", [...inviteCodes]);
    await deleteDocsByIds(
      "_meta",
      [
        ...[...scopeProjectIdSet].map((pid) => `leader_proj_${pid}`),
        ...scopeUserIds.map((uid) => `leader_user_${uid}`),
      ]
    );
    await deleteDocsByIds("projects", [...scopeProjectIdSet]);

    await deleteDocsByIds(
      "_unique_courses",
      scopeCourses.map((c) => uniqueKey(String(c.kode || "").toUpperCase()))
    );
    await deleteDocsByIds(
      "courses",
      scopeCourses.map((c) => c.id)
    );

    if (extraUsers.length) {
      await deleteDocsByIds(
        "_unique_users",
        extraUsers.map((u) => uniqueKey(String(u.email || "").trim().toLowerCase()))
      );
      await deleteDocsByIds(
        "users",
        extraUsers.map((u) => u.id)
      );
    }

    const sessionsDeleted = await deleteScopeSessions(scopeUserIdSet);
    const cloudinaryDestroyed = await destroyCloudinaryAssets(cloudinaryAssets);

    return {
      projects: scopeProjectIdSet.size,
      tasks: new Set(taskIds).size,
      progressLogs: new Set(progressLogIds).size,
      taskHistory: new Set(taskHistoryIds).size,
      comments: new Set(commentIds).size,
      ratings: new Set(ratingDocIds).size,
      members: new Set(memberDocIds).size,
      individualTasks: new Set(individualTaskIds).size,
      notifications: new Set(notificationEventIds).size,
      auditLogs: new Set(auditLogIds).size,
      courses: scopeCourses.length,
      extraUsers: extraUsers.length,
      sessions: sessionsDeleted,
      cloudinaryDestroyed,
    };
  }

  async function seedUtSandboxScope(scope) {
    if (!UT_SCOPES.includes(scope)) {
      throw new Error(`Scope UT tidak valid: ${scope}`);
    }
    return withScopeLock(scope, () => seedScopeInternal(scope));
  }

  async function resetUtSandboxScope(scope) {
    if (!UT_SCOPES.includes(scope)) {
      throw new Error(`Scope UT tidak valid: ${scope}`);
    }
    return withScopeLock(scope, async () => {
      const deleted = await cleanupScopeInternal(scope);
      const baseline = await seedScopeInternal(scope);
      return {
        ok: true,
        scope,
        resetAt: store.now(),
        deleted,
        baseline,
      };
    });
  }

  async function seedUtSandbox() {
    const scopes = {};
    for (const scope of UT_SCOPES) {
      scopes[scope] = await seedUtSandboxScope(scope);
    }
    return { ok: true, scopes };
  }

  async function resetUtSandbox({ scope = "all" } = {}) {
    if (scope && scope !== "all") {
      return resetUtSandboxScope(scope);
    }
    return withScopeLock("all", async () => {
      const deletedByScope = {};
      const baselineByScope = {};
      for (const s of UT_SCOPES) {
        const res = await withScopeLock(s, async () => {
          const deleted = await cleanupScopeInternal(s, { includeLegacy: s === "ketua" });
          const baseline = await seedScopeInternal(s);
          return { deleted, baseline };
        });
        deletedByScope[s] = res.deleted;
        baselineByScope[s] = res.baseline;
      }
      return {
        ok: true,
        scope: "all",
        resetAt: store.now(),
        deleted: deletedByScope,
        baseline: baselineByScope,
      };
    });
  }

  return {
    seedUtSandboxScope,
    seedUtSandbox,
    resetUtSandboxScope,
    resetUtSandbox,
  };
}

const defaultInstance = createUtSandbox();

module.exports = {
  UT_DOMAIN,
  UT_SCOPES,
  UT_COURSE_PREFIX,
  UT_DEFAULT_PASSWORD,
  UT_LOGIN_ACCOUNTS,
  CORE_UT_ACCOUNTS,
  CORE_UT_ACCOUNTS_BY_SCOPE,
  isUtEmail,
  isUtAdminUser,
  getUtUserScope,
  getUtLogoutScope,
  isAdminSandboxUserDoc,
  isAdminSandboxEntity,
  createUtSandbox,
  seedUtSandboxScope: defaultInstance.seedUtSandboxScope,
  seedUtSandbox: defaultInstance.seedUtSandbox,
  resetUtSandboxScope: defaultInstance.resetUtSandboxScope,
  resetUtSandbox: defaultInstance.resetUtSandbox,
};
