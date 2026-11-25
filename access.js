const store = require("./store");

async function getProjectAccess(projectId, user, deps = store) {
  const id = store.validId(projectId);
  if (!id) return null;
  const project = await deps.get("projects", id);
  if (!project) return null;

  if (user.role === "admin") {
    return { project, peranProyek: null };
  }

  if (user.role === "dosen") {
    if (project.course_id === null || project.course_id === undefined) {
      return { project, peranProyek: null };
    }
    const course = await deps.get("courses", project.course_id);
    if (!course || course.dosen_id !== user.id) return null;
    return { project, peranProyek: null };
  }

  const anggota = await deps.getMember(id, user.id);
  if (!anggota) return null;
  return { project, peranProyek: anggota.peran_proyek };
}

async function getAccessibleProjects(user, deps = store) {
  if (user.role === "admin") {
    const projects = await deps.list("projects");
    return projects.map((project) => ({ ...project, peran_proyek: null }));
  }

  if (user.role === "dosen") {
    const [courses, projects] = await Promise.all([
      deps.list("courses", [["dosen_id", "==", user.id]]),
      deps.list("projects"),
    ]);
    const courseIds = new Set(courses.map((c) => c.id));
    return projects
      .filter(
        (project) =>
          project.course_id === null || project.course_id === undefined || courseIds.has(project.course_id)
      )
      .map((project) => ({ ...project, peran_proyek: null }));
  }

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

module.exports = {
  getProjectAccess,
  getAccessibleProjects,
  isStudentRole,
  canViewReport,
};
