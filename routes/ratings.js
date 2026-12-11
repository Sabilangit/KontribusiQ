const express = require("express");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getProjectAccess, isStudentRole, canViewReport, isProjectArchived, ARCHIVED_PROJECT_ERROR } = require("../lib/access");
const { readIntInRange, readString } = require("../lib/security");
const { createAppLimiters } = require("../lib/rate-limit");

const RUBRIK_KEYS = ["kualitas", "komunikasi", "tanggung_jawab"];
const MAX_CATATAN_CHARS = 300;

function parseRubrik(raw) {
  if (raw === undefined || raw === null) return { ok: true, value: null };
  if (typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, error: "Format rubrik penilaian tidak valid." };
  }
  const out = {};
  for (const key of RUBRIK_KEYS) {
    const val = readIntInRange(raw[key], 1, 5);
    if (val === null) {
      return { ok: false, error: "Setiap kriteria rubrik (kualitas, komunikasi, tanggung jawab) harus bilangan bulat 1 sampai 5." };
    }
    out[key] = val;
  }
  return { ok: true, value: out };
}

function hasValidRubrik(r) {
  return Boolean(
    r &&
      r.rubrik &&
      RUBRIK_KEYS.every((k) => typeof r.rubrik[k] === "number" && r.rubrik[k] >= 1 && r.rubrik[k] <= 5)
  );
}

function summarizeRubrik(ratings) {
  const valid = ratings.filter(hasValidRubrik);
  if (valid.length < MIN_PENILAI) return null;
  const out = {};
  for (const k of RUBRIK_KEYS) {
    out[k] = Math.round((valid.reduce((sum, r) => sum + r.rubrik[k], 0) / valid.length) * 100) / 100;
  }
  return out;
}

function collectAnonNotes(ratings) {
  return ratings
    .map((r) => (r && typeof r.catatan === "string" ? r.catatan.trim() : ""))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "id"));
}

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

const MIN_PENILAI = 2;
const MIN_PENILAI_ANONIM_REKAN = 2; // Jumlah penilai lain (di luar ketua sendiri) agar skor individual tak dapat dideduksi
const ratingKey = (projectId, raterId, rateeId) => `${projectId}_${raterId}_${rateeId}`;

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  transaction = store.transaction,
  ref = store.ref,
  now = store.now,
  validId = store.validId,
  memberKey = store.memberKey,
  getMember = store.getMember,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const deps = { get, list, validId, getMember };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  router.get("/mine", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || !akses.peranProyek) {
      return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
    }

    const [memberships, myRatings] = await Promise.all([
      list("project_members", [["project_id", "==", akses.project.id]]),
      list("peer_ratings", [
        ["project_id", "==", akses.project.id],
        ["rater_id", "==", req.user.id],
      ]),
    ]);
    const others = memberships.filter((m) => m.user_id !== req.user.id);
    const userMap = await getMany("users", others.map((m) => m.user_id));
    const ratingByRatee = new Map(myRatings.map((r) => [r.ratee_id, r]));

    const rekan = others
      .map((member) => {
        const user = userMap.get(member.user_id);
        if (!user || user.role !== "mahasiswa") return null;
        const rating = ratingByRatee.get(member.user_id);
        return {
          id: user.id,
          nama: user.nama,
          skor: rating ? rating.skor : null,
          rubrik: rating && rating.rubrik ? rating.rubrik : null,
          catatan: rating && rating.catatan ? rating.catatan : "",
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.nama.localeCompare(b.nama));
    res.json({ rekan });
  });

  router.get("/summary", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!canViewReport(akses, req.user)) {
      return res
        .status(403)
        .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat rekap penilaian." });
    }

    const [memberships, ratings] = await Promise.all([
      list("project_members", [["project_id", "==", akses.project.id]]),
      list("peer_ratings", [["project_id", "==", akses.project.id]]),
    ]);
    const userMap = await getMany("users", memberships.map((m) => m.user_id));
    const activeMemberIds = new Set(memberships.map((m) => m.user_id));
    const isKetuaViewer = isStudentRole(req.user) && akses.peranProyek === "ketua";

    const anggota = memberships
      .map((membership) => {
        const user = userMap.get(membership.user_id);
        if (!user) return null;
        const memberRatings = ratings.filter(
          (rating) => rating.ratee_id === membership.user_id && activeMemberIds.has(rating.rater_id)
        );

        if (isKetuaViewer || memberRatings.some((rating) => rating.rater_id === req.user.id)) {
          const otherRatings = memberRatings.filter((rating) => rating.rater_id !== req.user.id);
          const amanAnonim = otherRatings.length >= MIN_PENILAI_ANONIM_REKAN;
          const otherRubrikCount = otherRatings.filter(hasValidRubrik).length;
          return {
            id: user.id,
            nama: user.nama,
            peran_proyek: membership.peran_proyek,
            jumlah_penilai: amanAnonim ? memberRatings.length : null,
            rata_rata: amanAnonim
              ? Math.round((memberRatings.reduce((sum, r) => sum + r.skor, 0) / memberRatings.length) * 100) / 100
              : null,
            rubrik_rata_rata: amanAnonim && otherRubrikCount >= MIN_PENILAI_ANONIM_REKAN ? summarizeRubrik(memberRatings) : null,
            catatan_anonim: amanAnonim ? collectAnonNotes(memberRatings) : [],
            anonim_terbatas: !amanAnonim,
            ...(amanAnonim ? {} : { tersembunyi_anonim: true }),
          };
        }

        const cukup = memberRatings.length >= MIN_PENILAI;
        return {
          id: user.id,
          nama: user.nama,
          peran_proyek: membership.peran_proyek,
          jumlah_penilai: memberRatings.length,
          rata_rata: cukup
            ? Math.round(
                (memberRatings.reduce((sum, rating) => sum + rating.skor, 0) / memberRatings.length) * 100
              ) / 100
            : null,
          rubrik_rata_rata: cukup ? summarizeRubrik(memberRatings) : null,
          catatan_anonim: cukup ? collectAnonNotes(memberRatings) : [],
        };
      })
      .filter(Boolean)
      .sort((a, b) => a.nama.localeCompare(b.nama));

    res.json({ min_penilai: MIN_PENILAI, anggota });
  });

  router.put("/:rateeId", limiters.ratingUser, async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
    if (!isStudentRole(req.user) || !akses.peranProyek) {
      return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
    }
    if (isProjectArchived(akses.project)) {
      return res.status(409).json({ error: ARCHIVED_PROJECT_ERROR });
    }

    const rateeId = validId(req.params.rateeId);
    if (!rateeId) {
      return res.status(404).json({ error: "Anggota tidak ditemukan di proyek ini." });
    }
    if (rateeId === req.user.id) {
      return res.status(400).json({ error: "Kamu tidak bisa menilai diri sendiri." });
    }
    if (!(await getMember(akses.project.id, rateeId))) {
      return res.status(404).json({ error: "Anggota tidak ditemukan di proyek ini." });
    }
    const rateeUser = await get("users", rateeId);
    if (!rateeUser || rateeUser.role !== "mahasiswa") {
      return res.status(400).json({ error: "Hanya anggota mahasiswa yang dapat dinilai." });
    }

    const body = req.body || {};
    const rubrikRes = parseRubrik(body.rubrik);
    if (!rubrikRes.ok) {
      return res.status(400).json({ error: rubrikRes.error });
    }
    const rubrik = rubrikRes.value;

    let score;
    if (rubrik) {
      score = Math.round(((rubrik.kualitas + rubrik.komunikasi + rubrik.tanggung_jawab) / 3) * 100) / 100;
    } else {
      score = readIntInRange(body.skor, 1, 5);
      if (score === null) {
        return res.status(400).json({ error: "Skor harus bilangan bulat 1 sampai 5." });
      }
    }

    const catatanRes = readString(body.catatan);
    if (!catatanRes.ok) {
      return res.status(400).json({ error: "Format catatan penilaian tidak valid." });
    }
    const catatan = catatanRes.value.trim();
    if (catatan.length > MAX_CATATAN_CHARS) {
      return res.status(400).json({ error: `Catatan penilaian maksimal ${MAX_CATATAN_CHARS} karakter.` });
    }
    const cleanCatatan = catatan || null;

    const key = ratingKey(akses.project.id, req.user.id, rateeId);
    try {
      await transaction(async (tx) => {
        const projectRef = ref("projects", akses.project.id);
        const ratingRef = ref("peer_ratings", key);
        const counterRef = ref("_meta", "counter_peer_ratings");
        const actorRef = ref("users", req.user.id);
        const rateeRef = ref("users", rateeId);
        const actorMemberRef = ref("project_members", memberKey(akses.project.id, req.user.id));
        const rateeMemberRef = ref("project_members", memberKey(akses.project.id, rateeId));
        const [projectSnap, existingSnap, counterSnap, actorSnap, rateeSnap, actorMemberSnap, rateeMemberSnap] =
          await Promise.all([
            tx.get(projectRef),
            tx.get(ratingRef),
            tx.get(counterRef),
            tx.get(actorRef),
            tx.get(rateeRef),
            tx.get(actorMemberRef),
            tx.get(rateeMemberRef),
          ]);
        if (!projectSnap.exists) throw httpError(404, "Proyek tidak ditemukan.");
        if (isProjectArchived(projectSnap.data())) throw httpError(409, ARCHIVED_PROJECT_ERROR);
        const actor = actorSnap.exists ? actorSnap.data() : null;
        if (!actor || !isStudentRole(actor) || actor.status === "nonaktif" || !actorMemberSnap.exists) {
          throw httpError(403, "Hanya anggota proyek yang bisa menilai.");
        }
        if (!rateeMemberSnap.exists) {
          throw httpError(404, "Anggota tidak ditemukan di proyek ini.");
        }
        const ratee = rateeSnap.exists ? rateeSnap.data() : null;
        if (!ratee || ratee.role !== "mahasiswa") {
          throw httpError(400, "Hanya anggota mahasiswa yang dapat dinilai.");
        }
        const ts = now();
        if (existingSnap.exists) {
          tx.update(ratingRef, {
            skor: score,
            rubrik,
            catatan: cleanCatatan,
            updated_at: ts,
          });
        } else {
          const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
          tx.set(counterRef, { value: id });
          tx.create(ratingRef, {
            id,
            project_id: akses.project.id,
            rater_id: req.user.id,
            ratee_id: rateeId,
            skor: score,
            rubrik,
            catatan: cleanCatatan,
            created_at: ts,
            updated_at: ts,
          });
        }
      });
    } catch (error) {
      if (error.status) return res.status(error.status).json({ error: error.message });
      throw error;
    }

    res.json({ ratee_id: rateeId, skor: score, rubrik, catatan: cleanCatatan });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
