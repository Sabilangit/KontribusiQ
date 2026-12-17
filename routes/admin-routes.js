const express = require("express");
const bcrypt = require("bcryptjs");
const store = require("../lib/store");
const { createRequireLogin, requireRole: defaultRequireRole, invalidateUserCache } = require("../lib/auth-middleware");
const { readString, isValidEmail } = require("../lib/security");
const { isUtAdminUser, isAdminSandboxUserDoc, isAdminSandboxEntity } = require("../lib/ut-sandbox");

function uniqueCodeKey(code) {
  return Buffer.from(String(code)).toString("base64url");
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const ADMIN_USER_SEARCH_SCAN_LIMIT = 200;
const ADMIN_EMAIL_PREFIX_SCAN_LIMIT = 200;

// Firestore menolak query yang butuh indeks komposit belum ter-deploy dengan
// FAILED_PRECONDITION (kode gRPC 9). Indeks role+id ada di
// firestore.indexes.json, tetapi status deploy-nya di produksi tidak selalu
// terverifikasi dari kode, jadi query filter role punya fallback di bawah.
function isFailedPrecondition(error) {
  return Boolean(
    error &&
      (error.code === 9 ||
        error.code === "FAILED_PRECONDITION" ||
        /FAILED_PRECONDITION|requires an index/i.test(String(error.message || "")))
  );
}

function isActiveStudent(user) {
  return Boolean(user && user.role === "mahasiswa" && user.status !== "nonaktif");
}

// Field yang benar-benar dipakai respons admin; proyeksi ini mencegah
// password_hash/avatar/dll ikut terbaca pada jalur daftar pengguna.
const FIELD_USER_ADMIN = ["id", "nama", "email", "role", "status", "created_at"];
const FIELD_COURSE_ADMIN = ["id", "kode", "nama", "dosen_id", "semester", "tahun", "aktif", "ut_sandbox_scope", "created_at"];
const FIELD_AUDIT_LOG = ["id", "actor_id", "actor_nama", "action", "target_type", "target_id", "summary", "details", "ut_sandbox_scope", "created_at"];

function serializeAdminUser(u) {
  return {
    id: u.id,
    nama: u.nama,
    email: u.email,
    role: u.role,
    status: u.status || "aktif",
    created_at: u.created_at,
  };
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  collection = store.collection,
  create,
  createUnique = store.createUnique,
  update = store.update,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  validId = store.validId,
  memberKey = store.memberKey,
  requireLogin = createRequireLogin({ get }),
  requireRole = defaultRequireRole,
} = {}) {
  const router = express.Router();
  router.use(requireLogin, requireRole("admin"));
  const auditCreate = create !== undefined ? create : get === store.get ? store.create : null;

  async function recordAdminAudit(req, { action, target_type, target_id = null, summary = "", details = null }) {
    if (!auditCreate) return;
    try {
      await auditCreate("admin_audit_logs", {
        actor_id: req.user ? req.user.id : null,
        actor_nama: req.user ? req.user.nama || "Admin" : "Admin",
        action: String(action || "unknown").slice(0, 60),
        target_type: String(target_type || "system").slice(0, 40),
        target_id: target_id !== undefined && target_id !== null ? target_id : null,
        summary: String(summary || "").slice(0, 260),
        details: details || null,
        ...(isUtAdminUser(req.user) ? { ut_sandbox_scope: "admin" } : {}),
        created_at: now(),
      });
    } catch (error) {
      console.warn("Gagal mencatat audit log admin:", error.message);
    }
  }
  router.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD" && req.path.startsWith("/users")) {
      res.on("finish", () => {
        if (res.statusCode < 400) invalidateUserCache();
      });
    }
    next();
  });

  async function applyUserChangeWithLeaderTransfers({
    actorId,
    targetId,
    nextRole = null,
    nextStatus = null,
    rawTransfers,
    conflictMessage,
  }) {
    if (rawTransfers !== undefined && !Array.isArray(rawTransfers)) {
      throw httpError(400, "Format leader_transfers tidak valid.");
    }
    if (Array.isArray(rawTransfers) && rawTransfers.length > 50) {
      throw httpError(400, "Jumlah pengalihan ketua melebihi batas.");
    }

    const transferMap = new Map();
    for (const item of rawTransfers || []) {
      const pid = validId(item && item.project_id);
      const newLeaderId = validId(item && item.new_leader_id);
      if (!pid || !newLeaderId || newLeaderId === targetId) {
        throw httpError(400, "Setiap pengalihan ketua wajib memilih proyek dan mahasiswa pengganti yang valid.");
      }
      if (transferMap.has(pid)) {
        throw httpError(400, "Duplikat project_id pada leader_transfers.");
      }
      transferMap.set(pid, newLeaderId);
    }

    return transaction(async (tx) => {
      // Round 1 reads: actor, target user, target coordination lock, memberships, and optional course assignments
      const actorRef = actorId ? ref("users", actorId) : null;
      const targetRef = ref("users", targetId);
      const targetLockRef = ref("_meta", `leader_user_${targetId}`);
      const checksDosenCourses =
        (nextRole !== null && nextRole !== "dosen") || nextStatus === "nonaktif";
      const [actorSnap, targetSnap, targetLockSnap, ownMembersSnap, dosenCoursesSnap] = await Promise.all([
        actorRef ? tx.get(actorRef) : Promise.resolve(null),
        tx.get(targetRef),
        tx.get(targetLockRef),
        tx.get(collection("project_members").where("user_id", "==", targetId)),
        checksDosenCourses
          ? tx.get(collection("courses").where("dosen_id", "==", targetId).limit(1))
          : Promise.resolve(null),
      ]);

      if (actorRef) {
        const actor = actorSnap && actorSnap.exists ? actorSnap.data() : null;
        if (!actor || actor.role !== "admin" || actor.status === "nonaktif") {
          throw httpError(403, "Kamu tidak punya akses untuk ini.");
        }
      }
      if (!targetSnap.exists) throw httpError(404, "Pengguna tidak ditemukan.");
      const curTarget = targetSnap.data();

      const isNoOp =
        (nextRole !== null && curTarget.role === nextRole && transferMap.size === 0) ||
        (nextStatus !== null && (curTarget.status || "aktif") === nextStatus && transferMap.size === 0);
      if (isNoOp) {
        return curTarget;
      }

      if (curTarget.role === "dosen" && checksDosenCourses && dosenCoursesSnap && !dosenCoursesSnap.empty) {
        throw httpError(
          409,
          "Pengguna ini masih menjadi dosen pengampu mata kuliah. Lepas penugasan mata kuliah terlebih dahulu."
        );
      }

      const demotingOrDeactivatingAdmin =
        curTarget.role === "admin" &&
        curTarget.status !== "nonaktif" &&
        (nextStatus === "nonaktif" || (nextRole !== null && nextRole !== "admin"));
      const adminLockRef = ref("_meta", "admin_lock");
      let adminLockSnap = null;
      if (demotingOrDeactivatingAdmin) {
        const [lockSnap, activeAdminsSnap] = await Promise.all([
          tx.get(adminLockRef),
          tx.get(collection("users").where("role", "==", "admin")),
        ]);
        adminLockSnap = lockSnap;
        const activeAdmins = activeAdminsSnap.docs.filter((d) => d.data().status !== "nonaktif");
        if (activeAdmins.length <= 1) {
          throw httpError(409, "Minimal harus ada satu admin aktif di sistem.");
        }
      }

      const needLeaderCheck =
        (nextRole !== null && curTarget.role === "mahasiswa" && nextRole !== "mahasiswa") ||
        (nextStatus !== null && curTarget.role === "mahasiswa" && nextStatus === "nonaktif");

      if (!needLeaderCheck && transferMap.size > 0) {
        throw httpError(400, "Pengalihan ketua tidak diperlukan untuk perubahan ini.");
      }

      const projSnapMap = new Map();
      const projLockSnapMap = new Map();
      const membersByProj = new Map();
      const userMap = new Map([[targetId, curTarget]]);
      const lockUserSnapMap = new Map();
      let blocked = [];

      if (needLeaderCheck) {
        const ownMembers = ownMembersSnap.docs.map((d) => d.data());
        const ketuaProjectIds = [...new Set(ownMembers.filter((m) => m.peran_proyek === "ketua").map((m) => m.project_id))];
        const allProjectIds = [...new Set([...ketuaProjectIds, ...transferMap.keys()])];

        if (allProjectIds.length > 0) {
          // Round 2 reads: every affected project doc, project coordination lock, and full membership list
          const round2 = await Promise.all(
            allProjectIds.map(async (pid) => {
              const [pSnap, pLockSnap, mSnap] = await Promise.all([
                tx.get(ref("projects", pid)),
                tx.get(ref("_meta", `leader_proj_${pid}`)),
                tx.get(collection("project_members").where("project_id", "==", pid)),
              ]);
              return { pid, pSnap, pLockSnap, members: mSnap.docs.map((d) => d.data()) };
            })
          );

          const otherUserIds = new Set();
          const otherLockUserIds = new Set();
          for (const { pid, pSnap, pLockSnap, members } of round2) {
            projSnapMap.set(pid, pSnap);
            projLockSnapMap.set(pid, pLockSnap);
            membersByProj.set(pid, members);
            for (const m of members) {
              if (m.user_id !== targetId) otherUserIds.add(m.user_id);
              if (transferMap.has(pid) && m.peran_proyek === "ketua" && m.user_id !== targetId) {
                otherLockUserIds.add(m.user_id);
              }
            }
          }
          for (const newLeaderId of transferMap.values()) {
            otherUserIds.add(newLeaderId);
            otherLockUserIds.add(newLeaderId);
          }

          // Round 3 reads (still before any write): user records and coordination locks for candidates/co-ketuas
          const uidList = [...otherUserIds];
          const lockUidList = [...otherLockUserIds];
          const [uSnaps, lSnaps] = await Promise.all([
            Promise.all(uidList.map((uid) => tx.get(ref("users", uid)))),
            Promise.all(lockUidList.map((uid) => tx.get(ref("_meta", `leader_user_${uid}`)))),
          ]);
          uidList.forEach((uid, i) => {
            if (uSnaps[i].exists) userMap.set(uid, uSnaps[i].data());
          });
          lockUidList.forEach((uid, i) => {
            lockUserSnapMap.set(uid, lSnaps[i]);
          });
        }

        for (const pid of ketuaProjectIds) {
          const members = membersByProj.get(pid) || [];
          const hasOtherActiveKetua = members.some(
            (m) => m.user_id !== targetId && m.peran_proyek === "ketua" && isActiveStudent(userMap.get(m.user_id))
          );
          if (hasOtherActiveKetua) continue;

          const candidates = members
            .filter((m) => m.user_id !== targetId)
            .map((m) => {
              const u = userMap.get(m.user_id);
              if (!isActiveStudent(u)) return null;
              return { id: u.id, nama: u.nama, email: u.email, peran_proyek: m.peran_proyek };
            })
            .filter(Boolean)
            .sort((a, b) => a.nama.localeCompare(b.nama));

          const pSnap = projSnapMap.get(pid);
          if (!pSnap || !pSnap.exists) continue;
          blocked.push({
            id: pid,
            nama: pSnap.data().nama || `Proyek #${pid}`,
            candidates,
          });
        }
        blocked.sort((a, b) => a.id - b.id);

        if (blocked.length > 0 && transferMap.size === 0) {
          const err = httpError(409, conflictMessage);
          err.extra = { blocked_projects: blocked };
          throw err;
        }

        const blockedIds = new Set(blocked.map((b) => b.id));
        for (const pid of transferMap.keys()) {
          const pSnap = projSnapMap.get(pid);
          if (!pSnap || !pSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
          if (!blockedIds.has(pid)) {
            throw httpError(
              400,
              "Pengalihan ketua hanya berlaku untuk proyek yang membutuhkan ketua pengganti dari pengguna ini."
            );
          }
        }

        if (blocked.some((b) => !transferMap.has(b.id))) {
          const err = httpError(409, "Semua proyek yang dipimpin pengguna wajib memiliki ketua pengganti yang valid.");
          err.extra = { blocked_projects: blocked };
          throw err;
        }

        for (const [pid, newLeaderId] of transferMap) {
          const members = membersByProj.get(pid) || [];
          if (!members.some((m) => m.user_id === newLeaderId)) {
            throw httpError(400, "Ketua pengganti harus anggota proyek ini.");
          }
          if (!isActiveStudent(userMap.get(newLeaderId))) {
            throw httpError(400, "Ketua pengganti harus akun mahasiswa aktif.");
          }
        }
      }

      // Write phase (strictly after all reads)
      if (demotingOrDeactivatingAdmin) {
        tx.set(adminLockRef, { v: (adminLockSnap && adminLockSnap.exists ? adminLockSnap.data().v : 0) + 1 });
      }
      tx.set(targetLockRef, { v: (targetLockSnap.exists ? targetLockSnap.data().v : 0) + 1 });
      for (const [uid, lSnap] of lockUserSnapMap) {
        tx.set(ref("_meta", `leader_user_${uid}`), { v: (lSnap.exists ? lSnap.data().v : 0) + 1 });
      }
      for (const [pid, newLeaderId] of transferMap) {
        const pLockSnap = projLockSnapMap.get(pid);
        tx.set(ref("_meta", `leader_proj_${pid}`), { v: (pLockSnap && pLockSnap.exists ? pLockSnap.data().v : 0) + 1 });
        const members = membersByProj.get(pid) || [];
        for (const m of members) {
          if (m.peran_proyek === "ketua" && m.user_id !== newLeaderId) {
            tx.update(ref("project_members", memberKey(pid, m.user_id)), { peran_proyek: "anggota" });
          }
        }
        tx.update(ref("project_members", memberKey(pid, newLeaderId)), { peran_proyek: "ketua" });
      }

      const userPatch = nextRole !== null ? { role: nextRole } : { status: nextStatus };
      const session_version = (curTarget.session_version || 1) + 1;
      tx.update(targetRef, { ...userPatch, session_version });
      return { ...curTarget, ...userPatch, session_version };
    });
  }

  async function ensureSandboxTransferTargets(rawTransfers) {
    if (!Array.isArray(rawTransfers) || !rawTransfers.length) return;
    for (const item of rawTransfers) {
      const pid = validId(item && item.project_id);
      const newLeaderId = validId(item && item.new_leader_id);
      if (pid) {
        const proj = await get("projects", pid);
        if (proj && !isAdminSandboxEntity(proj)) {
          throw httpError(403, "Akun sandbox admin hanya dapat mengelola proyek sandbox.");
        }
      }
      if (newLeaderId) {
        const cand = await get("users", newLeaderId);
        if (cand && !isAdminSandboxUserDoc(cand)) {
          throw httpError(403, "Akun sandbox admin hanya dapat menunjuk mahasiswa sandbox.");
        }
      }
    }
  }

  router.get("/users/summary", async (req, res) => {
    const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
      .toISOString()
      .replace("T", " ")
      .slice(0, 19);
    if (isUtAdminUser(req.user)) {
      const allUsers = await list("users", [], [], { select: [...FIELD_USER_ADMIN, "ut_sandbox_scope"] });
      const sandboxUsers = allUsers.filter(isAdminSandboxUserDoc);
      const terbaru = [...sandboxUsers]
        .sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")) || b.id - a.id)
        .slice(0, 5)
        .map(serializeAdminUser);
      return res.json({
        counts: {
          total: sandboxUsers.length,
          mahasiswa: sandboxUsers.filter((u) => u.role === "mahasiswa").length,
          dosen: sandboxUsers.filter((u) => u.role === "dosen").length,
          admin: sandboxUsers.filter((u) => u.role === "admin").length,
          baru_7_hari: sandboxUsers.filter((u) => String(u.created_at || "") >= sevenDaysAgoIso).length,
        },
        terbaru,
      });
    }
    const usersCol = collection("users");
    const [totalSnap, mhsSnap, dosenSnap, adminSnap, recentCountSnap, terbaruSnap] = await Promise.all([
      usersCol.count().get(),
      usersCol.where("role", "==", "mahasiswa").count().get(),
      usersCol.where("role", "==", "dosen").count().get(),
      usersCol.where("role", "==", "admin").count().get(),
      usersCol.where("created_at", ">=", sevenDaysAgoIso).count().get(),
      usersCol.orderBy("created_at", "desc").select(...FIELD_USER_ADMIN).limit(5).get(),
    ]);
    res.json({
      counts: {
        total: totalSnap.data().count,
        mahasiswa: mhsSnap.data().count,
        dosen: dosenSnap.data().count,
        admin: adminSnap.data().count,
        baru_7_hari: recentCountSnap.data().count,
      },
      terbaru: terbaruSnap.docs.map((d) => serializeAdminUser(d.data())),
    });
  });

  router.get("/users", async (req, res) => {
    const queryObj = req.query || {};
    const roleQ = readString(queryObj.role);
    const qQ = readString(queryObj.q);
    const limitQ = readString(queryObj.limit);
    const cursorQ = readString(queryObj.cursor);
    if (!roleQ.ok || !qQ.ok || !limitQ.ok || !cursorQ.ok) {
      return res.status(400).json({ error: "Parameter query tidak valid." });
    }
    const rawRole = roleQ.value.trim();
    if (rawRole && !["mahasiswa", "dosen", "admin"].includes(rawRole)) {
      return res.status(400).json({ error: "Filter role tidak valid." });
    }
    const rawQ = qQ.value.trim().toLowerCase();
    const hasLimit = queryObj.limit !== undefined && limitQ.value.trim() !== "";
    const rawLimit = hasLimit ? Number(limitQ.value.trim()) : null;
    if (hasLimit && (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 200)) {
      return res.status(400).json({ error: "Batas pagination tidak valid." });
    }
    const hasCursor = queryObj.cursor !== undefined && cursorQ.value.trim() !== "";
    const rawCursor = hasCursor ? validId(cursorQ.value) : null;
    if (hasCursor && !rawCursor) {
      return res.status(400).json({ error: "Cursor tidak valid." });
    }

    if (isUtAdminUser(req.user)) {
      if (rawQ) {
        if (rawQ.length < 2) return res.status(400).json({ error: "Kata kunci pencarian minimal 2 karakter." });
        if (rawQ.length > 100) return res.status(400).json({ error: "Kata kunci maksimal 100 karakter." });
      }
      const records = (await list("users", [], [], { select: [...FIELD_USER_ADMIN, "ut_sandbox_scope"] })).filter(isAdminSandboxUserDoc);
      let filtered = records.filter((u) => {
        if (rawRole && u.role !== rawRole) return false;
        if (rawQ && !`${u.nama || ""} ${u.email || ""}`.toLowerCase().includes(rawQ)) return false;
        return true;
      });
      filtered = filtered.map(serializeAdminUser).sort((a, b) => a.id - b.id);
      if (!rawRole && !rawQ && !hasLimit && !hasCursor) {
        return res.json({ users: filtered });
      }
      if (rawCursor) filtered = filtered.filter((u) => u.id > rawCursor);
      const limitNum = rawLimit || 50;
      const hasMore = filtered.length > limitNum;
      const users = hasMore ? filtered.slice(0, limitNum) : filtered;
      const nextCursor = hasMore ? users[users.length - 1].id : null;
      return res.json({ users, has_more: hasMore, next_cursor: nextCursor });
    }

    // Legacy caller compatibility when no query parameters are supplied
    if (!rawRole && !rawQ && !hasLimit && !hasCursor) {
      const records = await list("users", [], [["id", "asc"]], { select: FIELD_USER_ADMIN });
      const users = records.map(serializeAdminUser).sort((a, b) => a.id - b.id);
      return res.json({ users });
    }

    // Server-side search (single-field queries, deterministic sort by id, and honest truncation signals)
    if (rawQ) {
      if (rawQ.length < 2) return res.status(400).json({ error: "Kata kunci pencarian minimal 2 karakter." });
      if (rawQ.length > 100) return res.status(400).json({ error: "Kata kunci maksimal 100 karakter." });
      const limitNum = rawLimit || 50;
      const usersCol = collection("users");

      const scanQuery = rawRole
        ? usersCol.where("role", "==", rawRole).select(...FIELD_USER_ADMIN).limit(ADMIN_USER_SEARCH_SCAN_LIMIT + 1)
        : usersCol.orderBy("id", "asc").select(...FIELD_USER_ADMIN).limit(ADMIN_USER_SEARCH_SCAN_LIMIT + 1);

      const scanSnap = await scanQuery.get();
      const scanTruncated = scanSnap.docs.length > ADMIN_USER_SEARCH_SCAN_LIMIT;

      let emailSnapDocs = [];
      let emailScanTruncated = false;
      if (!rawRole || scanTruncated) {
        const emailSnap = await usersCol
          .where("email", ">=", rawQ)
          .where("email", "<=", `${rawQ}\uf8ff`)
          .orderBy("email", "asc")
          .select(...FIELD_USER_ADMIN)
          .limit(ADMIN_EMAIL_PREFIX_SCAN_LIMIT + 1)
          .get();
        emailScanTruncated = emailSnap.docs.length > ADMIN_EMAIL_PREFIX_SCAN_LIMIT;
        emailSnapDocs = emailSnap.docs.slice(0, ADMIN_EMAIL_PREFIX_SCAN_LIMIT);
      }

      const merged = new Map();
      for (const d of emailSnapDocs) {
        const u = serializeAdminUser(d.data());
        if (!rawRole || u.role === rawRole) merged.set(u.id, u);
      }
      for (const d of scanSnap.docs.slice(0, ADMIN_USER_SEARCH_SCAN_LIMIT)) {
        const u = serializeAdminUser(d.data());
        if (merged.has(u.id)) continue;
        if (rawRole && u.role !== rawRole) continue;
        if (`${u.nama} ${u.email}`.toLowerCase().includes(rawQ)) {
          merged.set(u.id, u);
        }
      }

      const sorted = [...merged.values()].sort((a, b) => a.id - b.id);
      const afterCursor = rawCursor ? sorted.filter((u) => u.id > rawCursor) : sorted;
      const hasMore = afterCursor.length > limitNum;
      const users = hasMore ? afterCursor.slice(0, limitNum) : afterCursor;
      const nextCursor = hasMore ? users[users.length - 1].id : null;
      const truncated = scanTruncated || emailScanTruncated;

      let notice = "";
      if (truncated) {
        if (scanTruncated && emailScanTruncated) {
          notice = rawRole
            ? `Pencarian pada peran ini dibatasi pada ${ADMIN_USER_SEARCH_SCAN_LIMIT} pengguna pertama dan awalan email pada ${ADMIN_EMAIL_PREFIX_SCAN_LIMIT} kecocokan pertama.`
            : `Pencarian dibatasi pada ${ADMIN_USER_SEARCH_SCAN_LIMIT} pengguna pertama dan ${ADMIN_EMAIL_PREFIX_SCAN_LIMIT} kecocokan awalan email pertama.`;
        } else if (emailScanTruncated) {
          notice = `Pencarian awalan email dibatasi pada ${ADMIN_EMAIL_PREFIX_SCAN_LIMIT} kecocokan pertama.`;
        } else {
          notice = rawRole
            ? `Pencarian nama pada peran ini dibatasi pada ${ADMIN_USER_SEARCH_SCAN_LIMIT} pengguna pertama.`
            : `Pencarian nama dibatasi pada ${ADMIN_USER_SEARCH_SCAN_LIMIT} pengguna pertama; pencarian awalan email mencakup hingga ${ADMIN_EMAIL_PREFIX_SCAN_LIMIT} kecocokan pertama.`;
        }
      }

      return res.json({
        users,
        has_more: hasMore,
        next_cursor: nextCursor,
        truncated,
        ...(truncated ? { notice } : {}),
      });
    }

    // Filter role terurut id di Firestore memakai indeks komposit role+id
    // (firestore.indexes.json); cursor/limit diterapkan di query, bukan
    // memuat semua pengguna peran itu. Tanpa limit/cursor perilaku lama
    // dipertahankan (semua pengguna peran itu, mis. dropdown dosen), hanya
    // field-nya terproyeksi. Bila indeks belum ter-deploy di produksi, query
    // terindeks gagal FAILED_PRECONDITION: fallback ke query role tanpa
    // orderBy komposit (jalur lama) dan urutan/cursor/limit diterapkan di
    // memori oleh pemrosesan yang sama di bawah, hasil terlihat identik.
    if (rawRole) {
      const limitNum = rawLimit || 50;
      let records;
      try {
        records = await list("users", [["role", "==", rawRole]], [["id", "asc"]], {
          select: FIELD_USER_ADMIN,
          ...(hasLimit || hasCursor
            ? { limit: limitNum + 1, ...(rawCursor ? { startAfter: rawCursor } : {}) }
            : {}),
        });
      } catch (error) {
        if (!isFailedPrecondition(error)) throw error;
        console.warn("Indeks Firestore role+id belum tersedia; filter role admin memakai fallback tanpa orderBy.");
        records = await list("users", [["role", "==", rawRole]], [], { select: FIELD_USER_ADMIN });
      }
      let sorted = records.map(serializeAdminUser).sort((a, b) => a.id - b.id);
      if (!hasLimit && !hasCursor) {
        return res.json({ users: sorted });
      }
      if (rawCursor) sorted = sorted.filter((u) => u.id > rawCursor);
      const hasMore = sorted.length > limitNum;
      const users = hasMore ? sorted.slice(0, limitNum) : sorted;
      const nextCursor = hasMore ? users[users.length - 1].id : null;
      return res.json({ users, has_more: hasMore, next_cursor: nextCursor });
    }

    // Pure cursor-based Firestore pagination on id (single-field index only)
    const limitNum = rawLimit || 50;
    let query = collection("users").orderBy("id", "asc").select(...FIELD_USER_ADMIN);
    if (rawCursor) query = query.startAfter(rawCursor);
    const snap = await query.limit(limitNum + 1).get();
    const docs = snap.docs.map((d) => serializeAdminUser(d.data()));
    const hasMore = docs.length > limitNum;
    const users = hasMore ? docs.slice(0, limitNum) : docs;
    const nextCursor = hasMore ? users[users.length - 1].id : null;
    return res.json({ users, has_more: hasMore, next_cursor: nextCursor });
  });

  router.patch("/users/:id/status", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
    const body = req.body || {};
    const statusRes = readString(body.status);
    const status = statusRes.ok ? statusRes.value : "";
    if (!["aktif", "nonaktif"].includes(status)) {
      return res.status(400).json({ error: "Status harus aktif atau nonaktif." });
    }
    if (id === req.user.id) {
      return res.status(400).json({ error: "Admin tidak bisa menonaktifkan akun sendiri." });
    }

    try {
      if (isUtAdminUser(req.user)) {
        const target = await get("users", id);
        if (!target) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
        if (!isAdminSandboxUserDoc(target)) {
          return res.status(403).json({ error: "Akun sandbox admin hanya dapat mengelola data sandbox." });
        }
        await ensureSandboxTransferTargets(body.leader_transfers);
      }
      const updated = await applyUserChangeWithLeaderTransfers({
        actorId: req.user.id,
        targetId: id,
        nextStatus: status,
        rawTransfers: body.leader_transfers,
        conflictMessage:
          "Pengguna ini masih menjadi Ketua proyek aktif. Alihkan kepemimpinan proyek terlebih dahulu sebelum menonaktifkan akun.",
      });
      await recordAdminAudit(req, {
        action: "user_status_changed",
        target_type: "user",
        target_id: updated.id,
        summary: `Mengubah status ${updated.nama} (${updated.email}) menjadi ${status}.`,
        details: { status, transfers: Array.isArray(body.leader_transfers) ? body.leader_transfers.length : 0 },
      });
      res.json({ user: { id: updated.id, nama: updated.nama, email: updated.email, role: updated.role, status } });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message, ...(error.extra || {}) });
      throw error;
    }
  });

  router.patch("/users/:id/role", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
    const body = req.body || {};
    const roleRes = readString(body.role);
    const role = roleRes.ok ? roleRes.value : "";
    if (!["mahasiswa", "dosen", "admin"].includes(role)) {
      return res.status(400).json({ error: "Role tidak didukung." });
    }
    if (id === req.user.id) {
      return res.status(400).json({ error: "Admin tidak bisa mengubah role akun sendiri." });
    }

    try {
      if (isUtAdminUser(req.user)) {
        const target = await get("users", id);
        if (!target) return res.status(404).json({ error: "Pengguna tidak ditemukan." });
        if (!isAdminSandboxUserDoc(target)) {
          return res.status(403).json({ error: "Akun sandbox admin hanya dapat mengelola data sandbox." });
        }
        await ensureSandboxTransferTargets(body.leader_transfers);
      }
      const updated = await applyUserChangeWithLeaderTransfers({
        actorId: req.user.id,
        targetId: id,
        nextRole: role,
        rawTransfers: body.leader_transfers,
        conflictMessage:
          "Pengguna ini masih menjadi Ketua proyek aktif. Alihkan kepemimpinan proyek terlebih dahulu sebelum mengubah role.",
      });
      await recordAdminAudit(req, {
        action: "user_role_changed",
        target_type: "user",
        target_id: updated.id,
        summary: `Mengubah peran ${updated.nama} (${updated.email}) menjadi ${role}.`,
        details: { role, transfers: Array.isArray(body.leader_transfers) ? body.leader_transfers.length : 0 },
      });
      res.json({ user: { id: updated.id, nama: updated.nama, email: updated.email, role } });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message, ...(error.extra || {}) });
      throw error;
    }
  });

  router.post("/users", async (req, res) => {
    const body = req.body || {};
    const namaRes = readString(body.nama);
    const emailRes = readString(body.email);
    const passRes = readString(body.password);
    if (!namaRes.ok || !emailRes.ok || !passRes.ok) {
      return res.status(400).json({ error: "Format nama, email, dan password tidak valid." });
    }
    const nama = namaRes.value.trim();
    const email = emailRes.value.trim().toLowerCase();
    const password = passRes.value;

    if (!nama || !email || !password) {
      return res.status(400).json({ error: "Nama, email, dan password wajib diisi." });
    }
    if (nama.length > 100) {
      return res.status(400).json({ error: "Nama maksimal 100 karakter." });
    }
    if (!isValidEmail(email)) {
      return res.status(400).json({ error: "Format email tidak valid." });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: "Password minimal 8 karakter." });
    }
    if (Buffer.byteLength(password, "utf8") > 72) {
      return res.status(400).json({ error: "Password maksimal 72 byte." });
    }
    const password_hash = await bcrypt.hash(password, 10);
    const user = await createUnique(
      "users",
      {
        nama,
        email,
        password_hash,
        role: "dosen",
        status: "aktif",
        session_version: 1,
        ...(isUtAdminUser(req.user) ? { ut_sandbox_scope: "admin" } : {}),
        created_at: now(),
      },
      "email"
    );
    if (!user) return res.status(409).json({ error: "Email sudah terdaftar." });

    await recordAdminAudit(req, {
      action: "dosen_created",
      target_type: "user",
      target_id: user.id,
      summary: `Membuat akun dosen ${nama} (${email}).`,
    });

    res.status(201).json({
      user: { id: user.id, nama, email, role: "dosen" },
    });
  });

  router.get("/courses", async (req, res) => {
    const allCourses = await list("courses", [], [], { select: FIELD_COURSE_ADMIN });
    const rawCourses = isUtAdminUser(req.user) ? allCourses.filter(isAdminSandboxEntity) : allCourses;
    const dosenMap = await getMany("users", rawCourses.map((c) => c.dosen_id), { select: ["id", "nama"] });
    const courses = rawCourses.map((course) => ({
      ...course,
      dosen_nama: course.dosen_id ? dosenMap.get(course.dosen_id)?.nama || null : null,
    }));
    courses.sort((a, b) => String(a.kode).localeCompare(String(b.kode)));
    res.json({ courses });
  });

  router.post("/courses", async (req, res) => {
    const body = req.body || {};
    const kodeRes = readString(body.kode);
    const namaRes = readString(body.nama);
    const semRes = readString(body.semester);
    const thnRes = readString(body.tahun);
    if (!kodeRes.ok || !namaRes.ok || !semRes.ok || !thnRes.ok) {
      return res.status(400).json({ error: "Format data mata kuliah tidak valid." });
    }
    if (body.aktif !== undefined && typeof body.aktif !== "boolean") {
      return res.status(400).json({ error: "Status aktif harus berupa boolean." });
    }
    const kode = kodeRes.value.trim().toUpperCase();
    const nama = namaRes.value.trim();
    const hasDosen =
      body.dosen_id !== undefined &&
      body.dosen_id !== null &&
      (typeof body.dosen_id !== "string" || body.dosen_id.trim() !== "");
    const dosen_id = hasDosen ? validId(body.dosen_id) : null;
    const semester = semRes.value.trim() ? semRes.value.trim() : null;
    const tahun = thnRes.value.trim() ? thnRes.value.trim() : null;
    const aktif = body.aktif !== false;

    if (!kode || !nama) return res.status(400).json({ error: "Kode dan nama mata kuliah wajib diisi." });
    if (kode.length > 20) return res.status(400).json({ error: "Kode mata kuliah maksimal 20 karakter." });
    if (nama.length > 100) return res.status(400).json({ error: "Nama mata kuliah maksimal 100 karakter." });
    if (semester && semester.length > 20) return res.status(400).json({ error: "Semester maksimal 20 karakter." });
    if (tahun && tahun.length > 20) return res.status(400).json({ error: "Tahun akademik maksimal 20 karakter." });
    if (hasDosen && !dosen_id) return res.status(400).json({ error: "Dosen pengampu tidak valid." });

    try {
      const course = await transaction(async (tx) => {
        const uniqueRef = ref("_unique_courses", uniqueCodeKey(kode));
        const counterRef = ref("_meta", "counter_courses");
        const reads = [tx.get(uniqueRef), tx.get(counterRef)];
        if (dosen_id) reads.push(tx.get(ref("users", dosen_id)));
        const [uniqueSnap, counterSnap, dosenSnap] = await Promise.all(reads);

        if (dosen_id) {
          const dosen = dosenSnap && dosenSnap.exists ? dosenSnap.data() : null;
          if (!dosen || dosen.role !== "dosen" || dosen.status === "nonaktif") {
            throw httpError(400, "Dosen pengampu tidak valid atau tidak aktif.");
          }
          if (isUtAdminUser(req.user) && !isAdminSandboxUserDoc(dosen)) {
            throw httpError(403, "Akun sandbox admin hanya dapat menugaskan dosen sandbox.");
          }
        }
        if (uniqueSnap.exists) {
          throw httpError(409, "Kode mata kuliah sudah digunakan.");
        }

        const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
        const created = {
          id,
          kode,
          nama,
          dosen_id,
          semester,
          tahun,
          aktif,
          ...(isUtAdminUser(req.user) ? { ut_sandbox_scope: "admin" } : {}),
          created_at: now(),
        };
        tx.set(counterRef, { value: id });
        tx.create(ref("courses", id), created);
        tx.create(uniqueRef, { id });
        return created;
      });
      await recordAdminAudit(req, {
        action: "course_created",
        target_type: "course",
        target_id: course.id,
        summary: `Menambahkan mata kuliah ${course.kode} — ${course.nama}.`,
      });
      res.status(201).json({ course });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/courses/:id", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Mata kuliah tidak ditemukan." });
    const body = req.body || {};
    const values = {};

    if (body.kode !== undefined) {
      const kodeRes = readString(body.kode);
      if (!kodeRes.ok) return res.status(400).json({ error: "Format kode mata kuliah tidak valid." });
      values.kode = kodeRes.value.trim().toUpperCase();
      if (!values.kode) return res.status(400).json({ error: "Kode dan nama tidak boleh kosong." });
      if (values.kode.length > 20) return res.status(400).json({ error: "Kode mata kuliah maksimal 20 karakter." });
    }
    if (body.nama !== undefined) {
      const namaRes = readString(body.nama);
      if (!namaRes.ok) return res.status(400).json({ error: "Format nama mata kuliah tidak valid." });
      values.nama = namaRes.value.trim();
      if (!values.nama) return res.status(400).json({ error: "Kode dan nama tidak boleh kosong." });
      if (values.nama.length > 100) return res.status(400).json({ error: "Nama mata kuliah maksimal 100 karakter." });
    }
    if (body.dosen_id !== undefined) {
      const hasDosen = body.dosen_id !== null && (typeof body.dosen_id !== "string" || body.dosen_id.trim() !== "");
      values.dosen_id = hasDosen ? validId(body.dosen_id) : null;
      if (hasDosen && !values.dosen_id) {
        return res.status(400).json({ error: "Dosen pengampu tidak valid." });
      }
    }
    if (body.semester !== undefined) {
      const semRes = readString(body.semester);
      if (!semRes.ok) return res.status(400).json({ error: "Format semester tidak valid." });
      values.semester = semRes.value.trim() ? semRes.value.trim() : null;
      if (values.semester && values.semester.length > 20) {
        return res.status(400).json({ error: "Semester maksimal 20 karakter." });
      }
    }
    if (body.tahun !== undefined) {
      const thnRes = readString(body.tahun);
      if (!thnRes.ok) return res.status(400).json({ error: "Format tahun akademik tidak valid." });
      values.tahun = thnRes.value.trim() ? thnRes.value.trim() : null;
      if (values.tahun && values.tahun.length > 20) {
        return res.status(400).json({ error: "Tahun akademik maksimal 20 karakter." });
      }
    }
    if (body.aktif !== undefined) {
      if (typeof body.aktif !== "boolean") return res.status(400).json({ error: "Status aktif harus berupa boolean." });
      values.aktif = body.aktif;
    }
    if (Object.keys(values).length === 0) return res.status(400).json({ error: "Tidak ada perubahan." });

    try {
      const updated = await transaction(async (tx) => {
        const courseRef = ref("courses", id);
        const reads = [tx.get(courseRef)];
        if (values.dosen_id) reads.push(tx.get(ref("users", values.dosen_id)));
        const [courseSnap, dosenSnap] = await Promise.all(reads);
        if (!courseSnap.exists) throw httpError(404, "Mata kuliah tidak ditemukan.");
        const current = courseSnap.data();
        if (isUtAdminUser(req.user) && !isAdminSandboxEntity(current)) {
          throw httpError(403, "Akun sandbox admin hanya dapat mengelola mata kuliah sandbox.");
        }
        if (values.dosen_id) {
          const dosen = dosenSnap && dosenSnap.exists ? dosenSnap.data() : null;
          if (!dosen || dosen.role !== "dosen" || dosen.status === "nonaktif") {
            throw httpError(400, "Dosen pengampu tidak valid atau tidak aktif.");
          }
          if (isUtAdminUser(req.user) && !isAdminSandboxUserDoc(dosen)) {
            throw httpError(403, "Akun sandbox admin hanya dapat menugaskan dosen sandbox.");
          }
        }

        let oldUniqueRef = null;
        let oldUniqueSnap = null;
        let newUniqueRef = null;
        if (values.kode && values.kode !== current.kode) {
          newUniqueRef = ref("_unique_courses", uniqueCodeKey(values.kode));
          const uniqueReads = [tx.get(newUniqueRef)];
          if (current.kode) {
            oldUniqueRef = ref("_unique_courses", uniqueCodeKey(current.kode));
            uniqueReads.push(tx.get(oldUniqueRef));
          }
          const [dupSnap, oldSnap] = await Promise.all(uniqueReads);
          if (dupSnap.exists) throw httpError(409, "Kode mata kuliah sudah digunakan.");
          oldUniqueSnap = oldSnap || null;
        }

        tx.update(courseRef, values);
        if (newUniqueRef) {
          if (oldUniqueRef && oldUniqueSnap && oldUniqueSnap.exists && oldUniqueSnap.data().id === id) {
            tx.delete(oldUniqueRef);
          }
          tx.create(newUniqueRef, { id });
        }
        return { ...current, ...values };
      });
      await recordAdminAudit(req, {
        action: "course_updated",
        target_type: "course",
        target_id: updated.id,
        summary: `Memperbarui mata kuliah ${updated.kode} — ${updated.nama}.`,
        details: values,
      });
      res.json({ course: updated });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.delete("/courses/:id", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Mata kuliah tidak ditemukan." });

    try {
      await transaction(async (tx) => {
        const courseRef = ref("courses", id);
        const [snap, referencingSnap] = await Promise.all([
          tx.get(courseRef),
          tx.get(collection("projects").where("course_id", "==", id).limit(1)),
        ]);
        if (!snap.exists) throw httpError(404, "Mata kuliah tidak ditemukan.");
        const course = snap.data();
        if (isUtAdminUser(req.user) && !isAdminSandboxEntity(course)) {
          throw httpError(403, "Akun sandbox admin hanya dapat mengelola mata kuliah sandbox.");
        }
        if (!referencingSnap.empty) {
          throw httpError(409, "Mata kuliah masih digunakan oleh proyek dan tidak bisa dihapus.");
        }
        const uniqueRef = course.kode ? ref("_unique_courses", uniqueCodeKey(course.kode)) : null;
        const uniqueSnap = uniqueRef ? await tx.get(uniqueRef) : null;
        tx.delete(courseRef);
        if (uniqueRef && uniqueSnap && uniqueSnap.exists && uniqueSnap.data().id === id) {
          tx.delete(uniqueRef);
        }
      });
      await recordAdminAudit(req, {
        action: "course_deleted",
        target_type: "course",
        target_id: id,
        summary: `Menghapus mata kuliah #${id}.`,
      });
      res.json({ ok: true });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/projects/:id/course", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const body = req.body || {};
    const hasCourse =
      body.course_id !== undefined &&
      body.course_id !== null &&
      (typeof body.course_id !== "string" || body.course_id.trim() !== "");
    const courseId = hasCourse ? validId(body.course_id) : null;
    if (hasCourse && !courseId) {
      return res.status(400).json({ error: "Mata kuliah tidak valid." });
    }

    try {
      const updated = await transaction(async (tx) => {
        const projectRef = ref("projects", id);
        const reads = [tx.get(projectRef)];
        if (courseId) reads.push(tx.get(ref("courses", courseId)));
        const [projectSnap, courseSnap] = await Promise.all(reads);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isUtAdminUser(req.user) && !isAdminSandboxEntity(projectSnap.data())) {
          throw httpError(403, "Akun sandbox admin hanya dapat mengelola proyek sandbox.");
        }
        if (courseId && (!courseSnap.exists || courseSnap.data().aktif === false)) {
          throw httpError(400, "Mata kuliah tidak ditemukan atau tidak aktif.");
        }
        if (isUtAdminUser(req.user) && courseId && !isAdminSandboxEntity(courseSnap.data())) {
          throw httpError(403, "Akun sandbox admin hanya dapat memetakan ke mata kuliah sandbox.");
        }

        tx.update(projectRef, { course_id: courseId });
        return { ...projectSnap.data(), course_id: courseId };
      });
      await recordAdminAudit(req, {
        action: "project_course_mapped",
        target_type: "project",
        target_id: id,
        summary: courseId
          ? `Memetakan proyek "${updated.nama}" (#${id}) ke mata kuliah #${courseId}.`
          : `Melepas pemetaan mata kuliah dari proyek "${updated.nama}" (#${id}).`,
        details: { course_id: courseId },
      });
      res.json({ project: updated });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.patch("/projects/:id/leader", async (req, res) => {
    const id = validId(req.params.id);
    if (!id) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    const body = req.body || {};
    const newLeaderId = validId(body.new_leader_id);
    if (!newLeaderId) {
      return res.status(400).json({ error: "Ketua pengganti wajib dipilih." });
    }

    try {
      const leader = await transaction(async (tx) => {
        const projectRef = ref("projects", id);
        const projLockRef = ref("_meta", `leader_proj_${id}`);
        const newUserRef = ref("users", newLeaderId);
        const newUserLockRef = ref("_meta", `leader_user_${newLeaderId}`);
        const [projectSnap, projLockSnap, newUserSnap, newUserLockSnap, membersSnap] = await Promise.all([
          tx.get(projectRef),
          tx.get(projLockRef),
          tx.get(newUserRef),
          tx.get(newUserLockRef),
          tx.get(collection("project_members").where("project_id", "==", id)),
        ]);

        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isUtAdminUser(req.user) && !isAdminSandboxEntity(projectSnap.data())) {
          throw httpError(403, "Akun sandbox admin hanya dapat mengelola proyek sandbox.");
        }
        const members = membersSnap.docs.map((d) => d.data());
        const newMember = members.find((m) => m.user_id === newLeaderId);
        if (!newMember) throw httpError(400, "Ketua pengganti harus anggota proyek ini.");
        const newUser = newUserSnap.exists ? newUserSnap.data() : null;
        if (!isActiveStudent(newUser)) {
          throw httpError(400, "Ketua pengganti harus akun mahasiswa aktif.");
        }
        if (isUtAdminUser(req.user) && !isAdminSandboxUserDoc(newUser)) {
          throw httpError(403, "Akun sandbox admin hanya dapat menunjuk mahasiswa sandbox.");
        }

        const otherKetuas = members.filter((m) => m.peran_proyek === "ketua" && m.user_id !== newLeaderId);
        if (newMember.peran_proyek === "ketua" && otherKetuas.length === 0) {
          throw httpError(400, "Anggota tersebut sudah menjadi ketua proyek ini.");
        }

        const oldKetuaIds = [...new Set(otherKetuas.map((m) => m.user_id))];
        const oldLockSnaps = await Promise.all(
          oldKetuaIds.map((uid) => tx.get(ref("_meta", `leader_user_${uid}`)))
        );

        tx.set(projLockRef, { v: (projLockSnap.exists ? projLockSnap.data().v : 0) + 1 });
        tx.set(newUserLockRef, { v: (newUserLockSnap.exists ? newUserLockSnap.data().v : 0) + 1 });
        oldKetuaIds.forEach((uid, i) => {
          tx.set(ref("_meta", `leader_user_${uid}`), { v: (oldLockSnaps[i].exists ? oldLockSnaps[i].data().v : 0) + 1 });
        });
        for (const m of otherKetuas) {
          tx.update(ref("project_members", memberKey(id, m.user_id)), { peran_proyek: "anggota" });
        }
        if (newMember.peran_proyek !== "ketua") {
          tx.update(ref("project_members", memberKey(id, newLeaderId)), { peran_proyek: "ketua" });
        }
        return { id: newUser.id, nama: newUser.nama, email: newUser.email, peran_proyek: "ketua" };
      });
      await recordAdminAudit(req, {
        action: "project_leader_transferred",
        target_type: "project",
        target_id: id,
        summary: `Mengalihkan ketua proyek #${id} ke ${leader.nama} (${leader.email}).`,
        details: { new_leader_id: leader.id },
      });
      res.json({ project_id: id, leader });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }
  });

  router.get("/audit-logs", async (req, res) => {
    const rawLimit = req.query && req.query.limit !== undefined ? Number(req.query.limit) : 30;
    const limit = Number.isInteger(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 30;
    const rawAction = req.query && typeof req.query.action === "string" ? req.query.action.trim() : "";

    let items = [];
    if (isUtAdminUser(req.user)) {
      items = (await list("admin_audit_logs", [], [], { select: FIELD_AUDIT_LOG }))
        .filter((item) => item && (item.ut_sandbox_scope === "admin" || item.actor_id === req.user.id))
        .sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
      if (rawAction) {
        items = items.filter((item) => item.action === rawAction);
      }
      return res.json({ logs: items.slice(0, limit) });
    }
    try {
      const query = rawAction
        ? collection("admin_audit_logs").where("action", "==", rawAction).orderBy("id", "desc").select(...FIELD_AUDIT_LOG).limit(limit)
        : collection("admin_audit_logs").orderBy("id", "desc").select(...FIELD_AUDIT_LOG).limit(limit);
      const snap = await query.get();
      items = snap.docs.map((d) => d.data());
    } catch {
      items = await list("admin_audit_logs", [], [], { select: FIELD_AUDIT_LOG });
      items.sort((a, b) => (Number(b.id) || 0) - (Number(a.id) || 0));
      if (rawAction) {
        items = items.filter((item) => item && item.action === rawAction);
      }
    }
    res.json({ logs: items.slice(0, limit) });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;