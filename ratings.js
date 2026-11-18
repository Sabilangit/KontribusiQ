const express = require("express");
const { get, list, nextId, put, now, getMember } = require("./store");
const { requireLogin } = require("./auth-middleware");

const router = express.Router({ mergeParams: true });
router.use(requireLogin);

const MIN_PENILAI = 2;
const ratingKey = (projectId, raterId, rateeId) => `${projectId}_${raterId}_${rateeId}`;

async function ambilAkses(projectId, user) {
  const project = await get("projects", projectId);
  if (!project) return null;
  const anggota = await getMember(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

router.get("/mine", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (!akses.peranProyek) {
    return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
  }

  const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
  const rekan = (
    await Promise.all(
      memberships
        .filter((member) => member.user_id !== req.user.id)
        .map(async (member) => {
          const [user, rating] = await Promise.all([
            get("users", member.user_id),
            get("peer_ratings", ratingKey(akses.project.id, req.user.id, member.user_id)),
          ]);
          return user ? { id: user.id, nama: user.nama, skor: rating ? rating.skor : null } : null;
        })
    )
  )
    .filter(Boolean)
    .sort((a, b) => a.nama.localeCompare(b.nama));
  res.json({ rekan });
});

router.get("/summary", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const boleh =
    akses.peranProyek === "ketua" || req.user.role === "dosen" || req.user.role === "admin";
  if (!boleh) {
    return res
      .status(403)
      .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat rekap penilaian." });
  }

  const [memberships, ratings] = await Promise.all([
    list("project_members", [["project_id", "==", akses.project.id]]),
    list("peer_ratings", [["project_id", "==", akses.project.id]]),
  ]);
  const anggota = (
    await Promise.all(
      memberships.map(async (membership) => {
        const user = await get("users", membership.user_id);
        const memberRatings = ratings.filter((rating) => rating.ratee_id === membership.user_id);
        return user
          ? {
              id: user.id,
              nama: user.nama,
              peran_proyek: membership.peran_proyek,
              jumlah_penilai: memberRatings.length,
              rata_rata:
                memberRatings.length >= MIN_PENILAI
                  ? Math.round(
                      (memberRatings.reduce((sum, rating) => sum + rating.skor, 0) /
                        memberRatings.length) *
                        100
                    ) / 100
                  : null,
            }
          : null;
      })
    )
  )
    .filter(Boolean)
    .sort((a, b) => a.nama.localeCompare(b.nama));

  res.json({ min_penilai: MIN_PENILAI, anggota });
});

router.put("/:rateeId", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.projectId), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (!akses.peranProyek) {
    return res.status(403).json({ error: "Hanya anggota proyek yang bisa menilai." });
  }

  const rateeId = Number(req.params.rateeId);
  if (rateeId === req.user.id) {
    return res.status(400).json({ error: "Kamu tidak bisa menilai diri sendiri." });
  }
  if (!(await getMember(akses.project.id, rateeId))) {
    return res.status(404).json({ error: "Anggota tidak ditemukan di proyek ini." });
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
  const existing = await get("peer_ratings", key);
  await put("peer_ratings", key, {
    id: existing ? existing.id : await nextId("peer_ratings"),
    project_id: akses.project.id,
    rater_id: req.user.id,
    ratee_id: rateeId,
    skor: score,
    created_at: existing ? existing.created_at : now(),
    updated_at: now(),
  });
  res.json({ ratee_id: rateeId, skor: score });
});

module.exports = router;
