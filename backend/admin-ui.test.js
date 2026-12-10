const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

const utilsUrl = pathToFileURL(path.join(__dirname, "../frontend/src/pages/admin/admin-utils.js"));

test("Admin user query preserves role, search threshold, and cursor pagination", async () => {
  const { buildUsersUrl } = await import(utilsUrl.href);

  assert.equal(
    buildUsersUrl({ filter: "mahasiswa", query: "al", cursor: 50 }),
    "/api/admin/users?limit=50&role=mahasiswa&q=al&cursor=50"
  );
  assert.equal(
    buildUsersUrl({ filter: "semua", query: "a", pageSize: 50 }),
    "/api/admin/users?limit=50"
  );
});

test("Admin pagination appends new users without duplicating IDs", async () => {
  const { appendUniqueUsers } = await import(utilsUrl.href);
  const existing = [{ id: 1, nama: "A" }, { id: 2, nama: "B" }];
  const next = [{ id: 2, nama: "B updated" }, { id: 3, nama: "C" }, { id: 3, nama: "C duplicate" }];

  assert.deepEqual(appendUniqueUsers(existing, next), [
    { id: 1, nama: "A" },
    { id: 2, nama: "B" },
    { id: 3, nama: "C" },
  ]);
});

test("Admin one-character search stays within loaded users while longer searches use the server", async () => {
  const { filterLoadedUsers } = await import(utilsUrl.href);
  const users = [
    { nama: "Alya Putri", email: "alya@example.test" },
    { nama: "Budi", email: "budi@example.test" },
  ];

  assert.deepEqual(filterLoadedUsers(users, "y"), [users[0]]);
  assert.equal(filterLoadedUsers(users, "al"), users);
  assert.equal(filterLoadedUsers(users, ""), users);
});

test("Admin counts and lecturer account validation retain user-visible rules", async () => {
  const { getTotalScope, validateDosen } = await import(utilsUrl.href);

  assert.equal(getTotalScope({ total: 25, mahasiswa: 20 }, "semua", 10), 25);
  assert.equal(getTotalScope({ total: 25, mahasiswa: 20 }, "mahasiswa", 10), 20);
  assert.equal(getTotalScope(null, "dosen", 8), 8);
  assert.deepEqual(validateDosen({ nama: " ", email: "bad", password: "short" }), {
    nama: "Nama lengkap wajib diisi.",
    email: "Format email belum benar.",
    password: "Password minimal 8 karakter.",
  });
  assert.deepEqual(validateDosen({ nama: "Dosen", email: "dosen@example.test", password: "password8" }), {});
});

test("Admin leader transfer requires a selected replacement for every blocked project", async () => {
  const { buildLeaderTransfers, prepareBlockedChange } = await import(utilsUrl.href);
  const projects = [
    { id: 11, nama: "Proyek A" },
    { id: 12, nama: "Proyek B" },
  ];

  assert.deepEqual(buildLeaderTransfers(projects, { 11: "4" }), {
    transfers: [],
    missingProject: projects[1],
  });
  assert.deepEqual(buildLeaderTransfers(projects, { 11: "4", 12: "5" }), {
    transfers: [
      { project_id: 11, new_leader_id: 4 },
      { project_id: 12, new_leader_id: 5 },
    ],
    missingProject: null,
  });

  const refreshed = prepareBlockedChange(
    { id: 1, nama: "Ketua" },
    "/api/admin/users/1/role",
    { role: "dosen" },
    { blocked_projects: [...projects, { id: 13, nama: "Proyek C", candidates: [{ id: 8, nama: "C", email: "c@example.test" }] }] },
    "Selesai"
  );
  assert.equal(refreshed.change.projects.length, 3);
  assert.equal(refreshed.selections[13], "8");
});
