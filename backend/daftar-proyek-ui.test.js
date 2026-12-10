const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const utilsUrl = pathToFileURL(path.join(__dirname, "../frontend/src/pages/daftar-proyek/daftar-proyek-utils.js"));

test("Project filters classify archived, overdue, completed, empty, and active projects", async () => {
  const { filterAndSortProjects, projectStatus } = await import(utilsUrl.href);
  const projects = [
    { id: 1, nama: "Archived", status: "arsip", jumlah_tugas: 1, tugas_selesai: 0, tugas_terlambat: 0 },
    { id: 2, nama: "Late", jumlah_tugas: 2, tugas_selesai: 1, tugas_terlambat: 1 },
    { id: 3, nama: "Done", jumlah_tugas: 1, tugas_selesai: 1, tugas_terlambat: 0 },
    { id: 4, nama: "Empty", jumlah_tugas: 0, tugas_selesai: 0, tugas_terlambat: 0 },
    { id: 5, nama: "Active", jumlah_tugas: 2, tugas_selesai: 0, tugas_terlambat: 0 },
  ];

  assert.deepEqual(projects.map((project) => projectStatus(project).key), ["arsip", "telat", "selesai", "kosong", "berjalan"]);
  assert.deepEqual(filterAndSortProjects(projects, "telat", "", "deadline").map((project) => project.id), [2]);
});

test("Project sorting, unmapped filter, and detail navigation keep their existing context", async () => {
  const { buildProjectDetailHref, filterAndSortProjects } = await import(utilsUrl.href);
  const projects = [
    { id: 1, nama: "Beta", course_id: null, deadline: "2026-12-12", progres_persen: 70 },
    { id: 2, nama: "Alpha", course_id: 10, deadline: "2026-12-10", progres_persen: 20 },
    { id: 3, nama: "Gamma", course_id: 11, deadline: null, progres_persen: null },
  ];

  assert.deepEqual(filterAndSortProjects(projects, "belum_dipetakan", "", "nama").map((project) => project.id), [1]);
  assert.deepEqual(filterAndSortProjects(projects, "semua", "", "deadline").map((project) => project.id), [2, 1, 3]);
  assert.deepEqual(filterAndSortProjects(projects, "semua", "", "progres").map((project) => project.id), [2, 1, 3]);
  assert.equal(buildProjectDetailHref(102, { action: "history", taskFilter: "terlambat", focus: "tugas" }), "/proyek/102?action=history&filter=terlambat#tugas");
});

test("Project roster search and course options preserve role-specific mapping behavior", async () => {
  const { filterStudents, projectCourseOptions } = await import(utilsUrl.href);
  const students = [
    { id: 1, nama: "Alya Putri", email: "alya@example.test" },
    { id: 2, nama: "Budi", email: "budi@example.test" },
  ];
  const courses = [
    { id: 10, kode: "IF1", nama: "RPL", aktif: true },
    { id: 11, kode: "IF2", nama: "Arsip", aktif: false },
    { id: 12, kode: "IF3", nama: "Jaringan", aktif: false },
  ];

  assert.deepEqual(filterStudents(students, "ALYA"), [students[0]]);
  assert.deepEqual(projectCourseOptions({ course_id: 11 }, courses).map((course) => course.id), [10, 11]);
});
