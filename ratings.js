const express = require("express");
const store = require("./store");
const { createRequireLogin } = require("./auth-middleware");
const { getProjectAccess, isStudentRole, canViewReport } = require("./access");
const { createAppLimiters } = require("./rate-limit");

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

    const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
    const others = memberships.filter((m) => m.user_id !== req.user.id);
    const userMap = await getMany("users", others.map((m) => m.user_id));

    const rekan = (
      await Promise.all(
        others.map(async (member) => {
          const user = userMap.get(member.user_id);
          if (!user || user.role !== "mahasiswa") return null;
          const rating = await get("peer_ratings", ratingKey(akses.project.id, req.user.id, member.user_id));
          return { id: user.id, nama: user.nama, skor: rating ? rating.skor : null };
        })
      )
    )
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
    const isKetuaViewer = isStudentRole(req.user) && akses.peranProyek === "ketua";

    const anggota = memberships
      .map((membership) => {
        const user = userMap.get(membership.user_id);
        if (!user) return null;
        const memberRatings = ratings.filter((rating) => rating.ratee_id === membership.user_id);

        if (isKetuaViewer || memberRatings.some((rating) => rating.rater_id === req.user.id)) {
          const otherRatings = memberRatings.filter((rating) => rating.rater_id !== req.user.id);
          const amanAnonim = otherRatings.length >= MIN_PENILAI_ANONIM_REKAN;
          return {
            id: user.id,
            nama: user.nama,
            peran_proyek: membership.peran_proyek,
            jumlah_penilai: amanAnonim ? memberRatings.length : null,
            rata_rata: amanAnonim
              ? Math.round((memberRatings.reduce((sum, r) => sum + r.skor, 0) / memberRatings.length) * 100) / 100
              : null,
            anonim_terbatas: !amanAnonim,
            ...(amanAnonim ? {} : { tersembunyi_anonim: true }),
          };
        }

        return {
          id: user.id,
          nama: user.nama,
          peran_proyek: membership.peran_proyek,
          jumlah_penilai: memberRatings.length,
          rata_rata:
            memberRatings.length >= MIN_PENILAI
              ? Math.round(
                  (memberRatings.reduce((sum, rating) => sum + rating.skor, 0) / memberRatings.length) * 100
                ) / 100
              : null,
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

    const rawScore = (req.body || {}).skor;
    const score = Number(rawScore);
    if (
      rawScore === undefined ||
      rawScore === null ||
      String(rawScore).trim() === "" ||
      !Number.isInteger(score) ||
      score < 1 ||
      score > 5
    ) {
      return res.status(400).json({ error: "Skor harus bilangan bulat 1 sampai 5." });
    }

    const key = ratingKey(akses.project.id, req.user.id, rateeId);
    await transaction(async (tx) => {
      const ratingRef = ref("peer_ratings", key);
      const counterRef = ref("_meta", "counter_peer_ratings");
      const [existingSnap, counterSnap] = await Promise.all([tx.get(ratingRef), tx.get(counterRef)]);
      const ts = now();
      if (existingSnap.exists) {
        tx.update(ratingRef, { skor: score, updated_at: ts });
      } else {
        const id = (counterSnap.exists ? counterSnap.data().value : 0) + 1;
        tx.set(counterRef, { value: id });
        tx.create(ratingRef, {
          id,
          project_id: akses.project.id,
          rater_id: req.user.id,
          ratee_id: rateeId,
          skor: score,
          created_at: ts,
          updated_at: ts,
        });
      }
    });

    res.json({ ratee_id: rateeId, skor: score });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
