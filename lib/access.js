const store = require("./store");
const { isUtAdminUser, isAdminSandboxEntity } = require("./ut-sandbox");

async function getProjectAccess(projectId, user, deps = store) {
  if (!user) return null;
  const validateId = typeof deps.validId === "function" ? deps.validId : store.validId;
  const id = validateId(projectId);
  if (!id) return null;

  if (user.role === "mahasiswa") {
    const [project, anggota] = await Promise.all([
      deps.get("projects", id),
      deps.getMember(id, user.id),
    ]);
    if (!project || !anggota) return null;
    return { project, peranProyek: anggota.peran_proyek };
  }

  const project = await deps.get("projects", id);
  if (!project) return null;

  if (user.role === "admin") {
    if (isUtAdminUser(user) && !isAdminSandboxEntity(project)) return null;
    return { project, peranProyek: null };
  }

  if (user.role === "dosen") {
    if (project.course_id === null || project.course_id === undefined) {
      return null;
    }
    const course = await deps.get("courses", project.course_id);
    if (!course || course.dosen_id !== user.id) return null;
    return { project, peranProyek: null, course };
  }

  return null;
}

async function getAccessibleProjects(user, deps = store) {
  if (!user) return [];
  if (user.role === "admin") {
    const projects = await deps.list("projects");
    const visible = isUtAdminUser(user) ? projects.filter(isAdminSandboxEntity) : projects;
    return visible.map((project) => ({ ...project, peran_proyek: null }));
  }

  if (user.role === "dosen") {
    const courses = await deps.list("courses", [["dosen_id", "==", user.id]]);
    if (!courses.length) return [];
    const courseIds = courses.map((c) => c.id);
    const courseIdSet = new Set(courseIds);
    const projects =
      typeof deps.listIn === "function"
        ? await deps.listIn("projects", "course_id", courseIds)
        : (await deps.list("projects")).filter(
            (project) =>
              project.course_id !== null &&
              project.course_id !== undefined &&
              courseIdSet.has(project.course_id)
          );
    return projects.map((project) => ({ ...project, peran_proyek: null }));
  }

  if (user.role !== "mahasiswa") return [];
  const memberships = await deps.list("project_members", [["user_id", "==", user.id]]);
  if (!memberships.length) return [];
  const projectMap = await deps.getMany(
    "projects",
    memberships.map((m) => m.project_id)
  );
  return memberships
    .map((m) => {
      const project = projectMap.get(m.project_id);
      return project ? { ...project, peran_proyek: m.peran_proyek } : null;
    })
    .filter(Boolean);
}

function isStudentRole(user) {
  return Boolean(user && user.role === "mahasiswa");
}

function canViewReport(akses, user) {
  if (!akses || !user) return false;
  return (isStudentRole(user) && akses.peranProyek === "ketua") || user.role === "dosen" || user.role === "admin";
}

function isProjectArchived(project) {
  return Boolean(project && project.status === "arsip");
}

const ARCHIVED_PROJECT_ERROR = "Proyek ini sudah diarsipkan dan bersifat hanya-baca.";

module.exports = {
  getProjectAccess,
  getAccessibleProjects,
  isStudentRole,
  canViewReport,
  isProjectArchived,
  ARCHIVED_PROJECT_ERROR,
};
