export function projectStatus(project) {
  if (project?.status === "arsip") {
    return { key: "arsip", label: "Diarsipkan", badgeClass: "badge-warning" };
  }
  if (project.jumlah_tugas === 0) {
    return { key: "kosong", label: "Belum ada tugas", badgeClass: "" };
  }
  if (project.tugas_terlambat > 0) {
    return { key: "telat", label: `${project.tugas_terlambat} terlambat`, badgeClass: "badge-error" };
  }
  if (project.tugas_selesai === project.jumlah_tugas) {
    return { key: "selesai", label: "Selesai", badgeClass: "badge-success" };
  }
  return { key: "berjalan", label: "Berjalan", badgeClass: "badge-info" };
}

export function filterAndSortProjects(projects, filter, query, sort) {
  const normalizedQuery = query.trim().toLowerCase();
  return [...projects]
    .filter((project) => {
      if (filter === "belum_dipetakan" && project.course_id != null) return false;
      if (!["semua", "belum_dipetakan"].includes(filter) && projectStatus(project).key !== filter) return false;
      return !normalizedQuery || String(project.nama || "").toLowerCase().includes(normalizedQuery);
    })
    .sort((a, b) => {
      if (sort === "nama") return a.nama.localeCompare(b.nama, "id");
      if (sort === "progres") {
        return (a.progres_persen ?? 101) - (b.progres_persen ?? 101) || a.nama.localeCompare(b.nama, "id");
      }
      const deadlineA = a.deadline || "9999-12-31";
      const deadlineB = b.deadline || "9999-12-31";
      return deadlineA.localeCompare(deadlineB) || a.nama.localeCompare(b.nama, "id");
    });
}

export function buildProjectDetailHref(projectId, { action = "", taskFilter = "", focus = "" } = {}) {
  const query = new URLSearchParams();
  if (action) query.set("action", action);
  if (taskFilter) query.set("filter", taskFilter);
  const search = query.toString();
  return `/proyek/${projectId}${search ? `?${search}` : ""}${focus ? `#${focus}` : ""}`;
}

export function filterStudents(students, query) {
  const normalizedQuery = query.trim().toLowerCase();
  return students.filter((student) =>
    !normalizedQuery || `${student.nama} ${student.email}`.toLowerCase().includes(normalizedQuery)
  );
}

export function projectCourseOptions(project, courses) {
  const currentId = project.course_id ? Number(project.course_id) : null;
  const options = [];
  for (const course of courses) {
    if (course.aktif === false && course.id !== currentId) continue;
    options.push(course);
  }
  return options;
}
