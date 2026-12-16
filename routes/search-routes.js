const express = require("express");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getAccessibleProjects } = require("../lib/access");
const { isUtAdminUser, isAdminSandboxUserDoc } = require("../lib/ut-sandbox");
const { readString } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");

const MAX_RESULTS = 12;
const ADMIN_USER_SCAN_LIMIT = 200;
const ADMIN_PROJECT_QUOTA = 4;

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  validId = store.validId,
  getMember = store.getMember,
  collection = store.collection,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const deps = { get, getMany, list, listIn, validId, getMember };
  const router = express.Router();
  router.use(requireLogin);

  router.get("/", limiters.searchUser, async (req, res) => {
    const qRes = readString(req.query && req.query.q);
    if (!qRes.ok) return res.status(400).json({ error: "Format kata kunci tidak valid." });
    const q = qRes.value.trim().toLowerCase();
    if (q.length > 100) return res.status(400).json({ error: "Kata kunci maksimal 100 karakter." });
    if (q.length < 2) return res.json({ results: [] });

    const isAdmin = req.user.role === "admin";
    const isStudent = req.user.role === "mahasiswa";
    const [projects, adminQueries, individualTasks] = await Promise.all([
      getAccessibleProjects(req.user, deps),
      isAdmin
        ? Promise.all([
            collection("users")
              .where("email", ">=", q)
              .where("email", "<=", `${q}\uf8ff`)
              .orderBy("email", "asc")
              .limit(MAX_RESULTS + 1)
              .get(),
            collection("users").orderBy("id", "asc").limit(ADMIN_USER_SCAN_LIMIT + 1).get(),
          ])
        : Promise.resolve(null),
      isStudent ? list("individual_tasks", [["user_id", "==", req.user.id]]) : Promise.resolve([]),
    ]);

    const matchedUsers = [];
    let emailLimitReached = false;
    let nameScanTruncated = false;

    if (isAdmin && adminQueries) {
      const [emailSnap, scanSnap] = adminQueries;
      const sandboxAdmin = isUtAdminUser(req.user);
      const seenUserIds = new Set();
      emailLimitReached = emailSnap.docs.length > MAX_RESULTS;
      nameScanTruncated = scanSnap.docs.length > ADMIN_USER_SCAN_LIMIT;

      for (const doc of emailSnap.docs.slice(0, MAX_RESULTS)) {
        const user = doc.data();
        if (sandboxAdmin && !isAdminSandboxUserDoc(user)) continue;
        if (!seenUserIds.has(user.id)) {
          seenUserIds.add(user.id);
          matchedUsers.push({ type: "Pengguna", label: user.nama, detail: user.email, href: "/admin" });
        }
      }
      for (const doc of scanSnap.docs.slice(0, ADMIN_USER_SCAN_LIMIT)) {
        const user = doc.data();
        if (sandboxAdmin && !isAdminSandboxUserDoc(user)) continue;
        if (seenUserIds.has(user.id)) continue;
        if (`${user.nama || ""} ${user.email || ""}`.toLowerCase().includes(q)) {
          seenUserIds.add(user.id);
          matchedUsers.push({ type: "Pengguna", label: user.nama, detail: user.email, href: "/admin" });
        }
      }
    }

    const matchedProjects = [];
    for (const project of projects) {
      if (
        String(project.nama || "").toLowerCase().includes(q) ||
        String(project.deskripsi || "").toLowerCase().includes(q)
      ) {
        matchedProjects.push({
          type: "Proyek",
          label: project.nama,
          detail: project.deskripsi || "Tanpa deskripsi",
          href: `/proyek/${project.id}`,
        });
      }
    }

    const matchedIndividualTasks = [];
    if (isStudent) {
      for (const task of individualTasks) {
        if (
          String(task.judul || "").toLowerCase().includes(q) ||
          String(task.mata_kuliah || "").toLowerCase().includes(q) ||
          String(task.deskripsi || "").toLowerCase().includes(q)
        ) {
          const detailParts = [];
          if (task.mata_kuliah) detailParts.push(task.mata_kuliah);
          if (task.deadline_tanggal) {
            detailParts.push(
              task.deadline_waktu
                ? `Deadline ${task.deadline_tanggal} ${task.deadline_waktu}`
                : `Deadline ${task.deadline_tanggal}`
            );
          }
          matchedIndividualTasks.push({
            type: "Tugas Individu",
            label: task.judul,
            detail: detailParts.join(" · ") || "Tugas pribadi",
            href: "/tugas-individu",
          });
        }
      }
    }

    const STUDENT_INDIVIDUAL_QUOTA = 4;
    const projQuota = isAdmin
      ? Math.min(matchedProjects.length, Math.max(ADMIN_PROJECT_QUOTA, MAX_RESULTS - matchedUsers.length))
      : isStudent
        ? Math.min(matchedProjects.length, MAX_RESULTS - Math.min(matchedIndividualTasks.length, STUDENT_INDIVIDUAL_QUOTA))
        : Math.min(matchedProjects.length, MAX_RESULTS);
    const userQuota = isAdmin ? Math.min(matchedUsers.length, MAX_RESULTS - projQuota) : 0;
    const individualQuota = isStudent
      ? Math.min(matchedIndividualTasks.length, Math.max(0, MAX_RESULTS - projQuota))
      : 0;

    const results = [
      ...matchedUsers.slice(0, userQuota),
      ...matchedProjects.slice(0, projQuota),
      ...matchedIndividualTasks.slice(0, individualQuota),
    ];

    const userDisplayOmitted = isAdmin && (emailLimitReached || matchedUsers.length > userQuota);
    const projectResultsOmitted = matchedProjects.length > projQuota;
    const individualResultsOmitted = matchedIndividualTasks.length > individualQuota;
    const truncated = Boolean(nameScanTruncated || userDisplayOmitted || projectResultsOmitted || individualResultsOmitted);

    let notice = "";
    if (truncated) {
      const parts = [];
      if (nameScanTruncated && userDisplayOmitted) {
        parts.push(
          `Pencarian nama pengguna dibatasi pada ${ADMIN_USER_SCAN_LIMIT} pengguna pertama dan sebagian kecocokan pengguna tidak ditampilkan.`
        );
      } else if (nameScanTruncated) {
        parts.push(
          `Pencarian nama pengguna dibatasi pada ${ADMIN_USER_SCAN_LIMIT} pengguna pertama; pencarian awalan email dibatasi hingga ${MAX_RESULTS} kecocokan.`
        );
      } else if (userDisplayOmitted) {
        parts.push("Sebagian kecocokan pengguna tidak ditampilkan karena batas maksimum tampilan.");
      }
      if (projectResultsOmitted) {
        parts.push("Sebagian hasil proyek tidak ditampilkan; buka Daftar Proyek untuk melihat seluruhnya.");
      }
      if (individualResultsOmitted) {
        parts.push("Sebagian tugas individu tidak ditampilkan; buka halaman Tugas Individu untuk melihat seluruhnya.");
      }
      if (nameScanTruncated || userDisplayOmitted) {
        parts.push("Gunakan halaman Kelola Pengguna untuk pencarian pengguna yang lebih lengkap.");
      }
      notice = parts.join(" ");
    }

    res.json({
      results,
      ...(truncated ? { truncated: true, notice } : {}),
    });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
