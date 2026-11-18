const express = require("express");
const {
  get, list, find, nextId, createMany, createIfMissing, now, memberKey, getMember,
} = require("./store");
const { requireLogin, requireRole } = require("./auth-middleware");

const router = express.Router();
router.use(requireLogin);

async function ambilAkses(projectId, user) {
  const project = await get("projects", projectId);
  if (!project) return null;
  const anggota = await getMember(projectId, user.id);
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
}

router.post("/", requireRole("mahasiswa"), async (req, res) => {
  const nama = String(req.body.nama || "").trim();
  const deskripsi = String(req.body.deskripsi || "").trim();
  const deadline = req.body.deadline ? String(req.body.deadline).trim() : null;

  if (!nama) return res.status(400).json({ error: "Nama proyek wajib diisi." });
  if (nama.length > 100) return res.status(400).json({ error: "Nama proyek maksimal 100 karakter." });
  if (deadline && (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || isNaN(Date.parse(deadline)))) {
    return res.status(400).json({ error: "Deadline harus berformat YYYY-MM-DD." });
  }

  const id = await nextId("projects");
  const created_at = now();
  const [project] = await createMany([
    {
      name: "projects",
      id,
      data: { nama, deskripsi, deadline, created_by: req.user.id, created_at },
    },
    {
      name: "project_members",
      key: memberKey(id, req.user.id),
      idField: false,
      data: {
        project_id: id,
        user_id: req.user.id,
        peran_proyek: "ketua",
        joined_at: created_at,
      },
    },
  ]);
  res.status(201).json({ project: { ...project, peran_proyek: "ketua" } });
});

router.get("/", async (req, res) => {
  const semua = req.user.role === "dosen" || req.user.role === "admin";
  const [projects, memberships] = await Promise.all([
    semua ? list("projects") : Promise.resolve(null),
    semua ? list("project_members") : list("project_members", [["user_id", "==", req.user.id]]),
  ]);

  const daftar = semua
    ? projects.map((project) => ({ ...project, peran_proyek: null }))
    : (
        await Promise.all(
          memberships.map(async (membership) => {
            const project = await get("projects", membership.project_id);
            return project ? { ...project, peran_proyek: membership.peran_proyek } : null;
          })
        )
      ).filter(Boolean);

  const result = (
    await Promise.all(
      daftar.map(async (project) => ({
        ...project,
        jumlah_anggota: (await list("project_members", [["project_id", "==", project.id]])).length,
      }))
    )
  )
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id - a.id);
  res.json({ projects: result });
});

router.get("/:id", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.id), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });

  const memberships = await list("project_members", [["project_id", "==", akses.project.id]]);
  const anggota = (
    await Promise.all(
      memberships.map(async (membership) => {
        const user = await get("users", membership.user_id);
        return user
          ? {
              id: user.id,
              nama: user.nama,
              email: user.email,
              peran_proyek: membership.peran_proyek,
            }
          : null;
      })
    )
  )
    .filter(Boolean)
    .sort((a, b) => (a.peran_proyek === "ketua" ? -1 : 0) - (b.peran_proyek === "ketua" ? -1 : 0) || a.nama.localeCompare(b.nama));

  res.json({ project: { ...akses.project, peran_proyek: akses.peranProyek }, anggota });
});

router.post("/:id/members", async (req, res) => {
  const akses = await ambilAkses(Number(req.params.id), req.user);
  if (!akses) return res.status(404).json({ error: "Proyek tidak ditemukan." });
  if (akses.peranProyek !== "ketua") {
    return res.status(403).json({ error: "Hanya ketua kelompok yang bisa menambah anggota." });
  }

  const email = String(req.body.email || "").trim().toLowerCase();
  if (!email) return res.status(400).json({ error: "Email anggota wajib diisi." });

  const calon = await find("users", [["email", "==", email]]);
  if (!calon || calon.role !== "mahasiswa") {
    return res.status(404).json({ error: "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu." });
  }

  const joined = await createIfMissing("project_members", memberKey(akses.project.id, calon.id), {
    project_id: akses.project.id,
    user_id: calon.id,
    peran_proyek: "anggota",
    joined_at: now(),
  });
  if (!joined) {
    return res.status(409).json({ error: "Dia sudah jadi anggota proyek ini." });
  }
  res.status(201).json({
    anggota: { id: calon.id, nama: calon.nama, email: calon.email, peran_proyek: "anggota" },
  });
});

module.exports = router;
