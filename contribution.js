const express = require("express");
const store = require("./store");
const { createRequireLogin } = require("./auth-middleware");
const { getProjectAccess, canViewReport } = require("./access");
const { hitungKontribusi: defaultHitungKontribusi } = require("./skor");

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  validId = store.validId,
  getMember = store.getMember,
  todayDate = store.todayDate,
  requireLogin = createRequireLogin({ get }),
  hitungKontribusi = defaultHitungKontribusi,
} = {}) {
  const deps = { get, getMany, list, listIn, validId, getMember, todayDate };
  const router = express.Router({ mergeParams: true });
  router.use(requireLogin);

  router.get("/", async (req, res) => {
    const akses = await getProjectAccess(req.params.projectId, req.user, deps);
    if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

    if (req.user.role === "mahasiswa" && akses.peranProyek !== "ketua") {
      if (!akses.peranProyek) return res.status(404).json({ error: "Proyek tidak ditemukan." });
      const report = await hitungKontribusi(akses.project.id, {
        viewer: { id: req.user.id, role: req.user.role, peranProyek: akses.peranProyek },
        deps,
      });
      return res.json({ ...report, anggota: report.anggota.filter((member) => member.id === req.user.id) });
    }

    if (!canViewReport(akses, req.user)) {
      return res
        .status(403)
        .json({ error: "Hanya ketua kelompok, dosen, atau admin yang bisa melihat laporan kontribusi." });
    }

    const viewer = { id: req.user.id, role: req.user.role, peranProyek: akses.peranProyek };
    res.json(await hitungKontribusi(akses.project.id, { viewer, deps }));
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;