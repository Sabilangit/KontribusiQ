const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");
const vm = require("vm");
const { Readable } = require("stream");
const express = require("express");
const { createMockStore } = require("./mock-store.helper");
const projectsModule = require("../routes/projects");
const tasksModule = require("../routes/tasks");
const progressModule = require("../routes/progress");
const ratingsModule = require("../routes/ratings");
const contributionModule = require("../routes/contribution");
const dashboardModule = require("../routes/dashboard");
const laporanModule = require("../routes/laporan");
const {
  detectProofFileFormat,
  sanitizeFilename,
  analyzeProofUrl,
} = require("../lib/security");
const { createCloudinaryStorage } = require("../lib/cloudinary-storage");
const { readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

const noopLimiter = (req, res, next) => next();
const noopLimiters = new Proxy({}, { get: () => noopLimiter });

async function buildApp(store, { storageOverride } = {}) {
  const uploadedAssets = new Map();
  const storage = storageOverride || {
    upload: async (buf, opts) => {
      uploadedAssets.set(opts.publicId, { buffer: Buffer.from(buf), ...opts });
      return {
        publicId: opts.publicId,
        format: opts.format,
        resourceType: opts.resourceType || "image",
      };
    },
    download: async (publicId, format, opts = {}) => {
      const hit = uploadedAssets.get(publicId);
      if (!hit) return null;
      return { stream: Readable.from([hit.buffer]), resourceType: opts.resourceType || "image" };
    },
    destroy: async (publicId) => {
      uploadedAssets.delete(publicId);
    },
  };

  const requireLogin = async (req, res, next) => {
    const uid = Number(req.headers["x-user-id"]);
    const user = uid ? await store.get("users", uid) : null;
    if (!user || user.status === "nonaktif") {
      return res.status(401).json({ error: "Login dibutuhkan." });
    }
    req.user = user;
    next();
  };

  const deps = { ...store, requireLogin, limiters: noopLimiters, storage };
  const app = express();
  app.use(express.json());
  app.use("/api/dashboard", dashboardModule.createRouter(deps));
  app.use("/api/projects/:projectId/tasks/:taskId/progress", progressModule.createRouter(deps));
  app.use("/api/projects/:projectId/tasks", tasksModule.createRouter(deps));
  app.use("/api/projects/:projectId/ratings", ratingsModule.createRouter(deps));
  app.use("/api/projects/:projectId/contribution", contributionModule.createRouter(deps));
  app.use("/api/projects/:projectId/report", laporanModule.createRouter(deps));
  app.use("/api/projects", projectsModule.createRouter(deps));

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  return { baseUrl, server, uploadedAssets };
}

function seedBaseStore() {
  return createMockStore({
    users: {
      1: { id: 1, nama: "Ani Ketua", email: "ani@test.id", role: "mahasiswa", status: "aktif" },
      2: { id: 2, nama: "Budi Anggota", email: "budi@test.id", role: "mahasiswa", status: "aktif" },
      3: { id: 3, nama: "Citra Anggota", email: "citra@test.id", role: "mahasiswa", status: "aktif" },
      4: { id: 4, nama: "Deni Anggota", email: "deni@test.id", role: "mahasiswa", status: "aktif" },
      10: { id: 10, nama: "Pak Dosen", email: "dosen@test.id", role: "dosen", status: "aktif" },
      99: { id: 99, nama: "Admin Sistem", email: "admin@test.id", role: "admin", status: "aktif" },
    },
    courses: {
      1: { id: 1, kode: "IF301", nama: "RPL", dosen_id: 10, aktif: true },
    },
    projects: {
      100: {
        id: 100,
        nama: "Proyek Uji Fitur",
        deskripsi: "Pengembangan sistem akademik",
        deadline: "2026-12-20",
        course_id: 1,
        created_by: 1,
        created_at: "2026-12-01 08:00:00",
      },
    },
    project_members: {
      "100_1": { project_id: 100, user_id: 1, peran_proyek: "ketua", joined_at: "2026-12-01 08:00:00" },
      "100_2": { project_id: 100, user_id: 2, peran_proyek: "anggota", joined_at: "2026-12-01 08:01:00" },
      "100_3": { project_id: 100, user_id: 3, peran_proyek: "anggota", joined_at: "2026-12-01 08:02:00" },
    },
    _meta: {
      counter_projects: { value: 100 },
      counter_tasks: { value: 10 },
      counter_task_history: { value: 10 },
      counter_task_comments: { value: 10 },
      counter_progress_logs: { value: 10 },
      counter_peer_ratings: { value: 10 },
      leader_proj_100: { v: 1 },
      leader_user_1: { v: 1 },
    },
  });
}

test("Membership management: leave blocks active PIC, ketua remove reassigns PIC atomically, and ketua self-transfer swaps leadership", async () => {
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    // Create active task assigned to Budi (2)
    const createRes = await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "Modul API", pic_id: 2, bobot: 5, deadline: "2026-12-10" }),
    });
    assert.equal(createRes.status, 201);
    const taskId = (await createRes.json()).tugas.id;

    // Budi cannot leave while still PIC of active task (409 + active_tasks)
    const leaveBlocked = await fetch(`${baseUrl}/api/projects/100/members/me`, {
      method: "DELETE",
      headers: { "x-user-id": "2" },
    });
    assert.equal(leaveBlocked.status, 409);
    const leaveBody = await leaveBlocked.json();
    assert.equal(leaveBody.active_tasks.length, 1);
    assert.equal(leaveBody.active_tasks[0].id, taskId);

    // Non-ketua cannot remove another member (403)
    const nonKetuaRemove = await fetch(`${baseUrl}/api/projects/100/members/3`, {
      method: "DELETE",
      headers: { "x-user-id": "2" },
    });
    assert.equal(nonKetuaRemove.status, 403);

    // Ketua cannot remove Budi without reassign_to while Budi has active task (409)
    const removeNeedPic = await fetch(`${baseUrl}/api/projects/100/members/2`, {
      method: "DELETE",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    assert.equal(removeNeedPic.status, 409);
    assert.equal((await removeNeedPic.json()).active_tasks.length, 1);

    // Ketua removes Budi with reassign_to=3 (Citra) -> atomic transfer + task_history
    const removeOk = await fetch(`${baseUrl}/api/projects/100/members/2`, {
      method: "DELETE",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ reassign_to: 3 }),
    });
    assert.equal(removeOk.status, 200);
    const removeData = await removeOk.json();
    assert.equal(removeData.reassigned_tasks, 1);
    assert.equal(removeData.reassign_to, 3);

    const updatedTask = await store.get("tasks", taskId);
    assert.equal(updatedTask.pic_id, 3);
    assert.equal(await store.getMember(100, 2), null);

    const hist = await store.list("task_history", [["task_id", "==", taskId]]);
    assert.ok(hist.some((h) => h.field === "PIC" && h.nilai_lama === "Budi Anggota" && h.nilai_baru === "Citra Anggota"));

    // Ketua self-transfers leadership to Citra (3)
    const transferFailSelf = await fetch(`${baseUrl}/api/projects/100/leader`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ new_leader_id: 1 }),
    });
    assert.equal(transferFailSelf.status, 400);

    const transferOk = await fetch(`${baseUrl}/api/projects/100/leader`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ new_leader_id: 3 }),
    });
    assert.equal(transferOk.status, 200);
    assert.equal((await store.getMember(100, 3)).peran_proyek, "ketua");
    assert.equal((await store.getMember(100, 1)).peran_proyek, "anggota");

    // Former ketua Ani (now anggota with 0 active tasks) can now leave cleanly
    const aniLeaves = await fetch(`${baseUrl}/api/projects/100/members/me`, {
      method: "DELETE",
      headers: { "x-user-id": "1" },
    });
    assert.equal(aniLeaves.status, 200);
    assert.equal(await store.getMember(100, 1), null);
  } finally {
    server.close();
  }
});

test("Task deletion: allows ketua to delete 0% task with cleanup and blocks tasks that already have progress", async () => {
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    const t1 = (await (await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "Tugas Salah Buat", pic_id: 2, bobot: 3 }),
    })).json()).tugas;

    // Add a comment on t1 so we verify cleanup
    await fetch(`${baseUrl}/api/projects/100/tasks/${t1.id}/comments`, {
      method: "POST",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ isi: "Komentar awal" }),
    });

    // Anggota cannot delete task (403)
    assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/${t1.id}`, {
      method: "DELETE",
      headers: { "x-user-id": "2" },
    })).status, 403);

    // Ketua deletes 0% task cleanly
    const delRes = await fetch(`${baseUrl}/api/projects/100/tasks/${t1.id}`, {
      method: "DELETE",
      headers: { "x-user-id": "1" },
    });
    assert.equal(delRes.status, 200);
    assert.equal(await store.get("tasks", t1.id), null);
    assert.equal((await store.list("task_comments", [["task_id", "==", t1.id]])).length, 0);
    assert.equal((await store.list("task_history", [["task_id", "==", t1.id]])).length, 0);

    // Create t2, submit progress, verify delete is rejected 409
    const t2 = (await (await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "Tugas Berjalan", pic_id: 2, bobot: 6 }),
    })).json()).tugas;

    await fetch(`${baseUrl}/api/projects/100/tasks/${t2.id}/progress`, {
      method: "POST",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ persen: 30, catatan: "Mulai dikerjakan" }),
    });

    const delBlocked = await fetch(`${baseUrl}/api/projects/100/tasks/${t2.id}`, {
      method: "DELETE",
      headers: { "x-user-id": "1" },
    });
    assert.equal(delBlocked.status, 409);
  } finally {
    server.close();
  }
});

test("Project archive: enforces read-only lock across all mutations, revokes invite code, excludes reminders, and restores cleanly", async () => {
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    // Generate invite code & overdue task before archiving
    const inv = await (await fetch(`${baseUrl}/api/projects/100/invite-code`, {
      method: "POST",
      headers: { "x-user-id": "1" },
    })).json();
    assert.ok(inv.invite_code);

    const task = (await (await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({
        judul: "Tugas Tenggat Lewat",
        pic_id: 2,
        bobot: 5,
        deadline: "2020-01-01",
        subtasks: [{ teks: "Langkah 1", selesai: false }],
      }),
    })).json()).tugas;

    // Anggota & Dosen cannot archive (403)
    assert.equal((await fetch(`${baseUrl}/api/projects/100/archive`, {
      method: "PATCH",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ archived: true }),
    })).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/projects/100/archive`, {
      method: "PATCH",
      headers: { "x-user-id": "10", "content-type": "application/json" },
      body: JSON.stringify({ archived: true }),
    })).status, 403);

    // Ketua archives project -> invite code revoked
    const archRes = await fetch(`${baseUrl}/api/projects/100/archive`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ archived: true }),
    });
    assert.equal(archRes.status, 200);
    const archData = await archRes.json();
    assert.equal(archData.project.status, "arsip");
    assert.equal(await store.get("_project_invites", inv.invite_code), null);

    // Mutations blocked with 409 while archived
    const blockedCalls = [
      fetch(`${baseUrl}/api/projects/100`, {
        method: "PATCH",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ nama: "Baru" }),
      }),
      fetch(`${baseUrl}/api/projects/100`, {
        method: "DELETE",
        headers: { "x-user-id": "1" },
      }),
      fetch(`${baseUrl}/api/projects/100/tasks`, {
        method: "POST",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ judul: "Baru", pic_id: 2, bobot: 2 }),
      }),
      fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
        method: "PATCH",
        headers: { "x-user-id": "2", "content-type": "application/json" },
        body: JSON.stringify({ subtask_id: task.subtasks[0].id, selesai: true }),
      }),
      fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/progress`, {
        method: "POST",
        headers: { "x-user-id": "2", "content-type": "application/json" },
        body: JSON.stringify({ persen: 50, catatan: "Coba" }),
      }),
      fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/comments`, {
        method: "POST",
        headers: { "x-user-id": "2", "content-type": "application/json" },
        body: JSON.stringify({ isi: "Halo" }),
      }),
      fetch(`${baseUrl}/api/projects/100/ratings/2`, {
        method: "PUT",
        headers: { "x-user-id": "1", "content-type": "application/json" },
        body: JSON.stringify({ skor: 5 }),
      }),
      fetch(`${baseUrl}/api/projects/100/members/me`, {
        method: "DELETE",
        headers: { "x-user-id": "3" },
      }),
    ];
    const results = await Promise.all(blockedCalls);
    for (const r of results) {
      assert.equal(r.status, 409, `Expected 409 for archived mutation, got ${r.status}`);
    }

    // Read & report still work, and dashboard/reminders exclude archived project
    assert.equal((await fetch(`${baseUrl}/api/projects/100/report`, { headers: { "x-user-id": "10" } })).status, 200);
    const dash = await (await fetch(`${baseUrl}/api/dashboard`, { headers: { "x-user-id": "2" } })).json();
    assert.equal(dash.proyek[0].status, "arsip");
    assert.equal(dash.notifikasi.length, 0);
    const urgent = await dashboardModule.collectUrgentReminders(await store.get("users", 2), store);
    assert.equal(urgent.length, 0);

    // Admin can unarchive project -> mutations work again
    const unarch = await fetch(`${baseUrl}/api/projects/100/archive`, {
      method: "PATCH",
      headers: { "x-user-id": "99", "content-type": "application/json" },
      body: JSON.stringify({ archived: false }),
    });
    assert.equal(unarch.status, 200);
    assert.equal((await unarch.json()).project.status, "aktif");

    const toggleAfterUnarch = await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ subtask_id: task.subtasks[0].id, selesai: true }),
    });
    assert.equal(toggleAfterUnarch.status, 200);
  } finally {
    server.close();
  }
});

test("Rubric peer rating & anonymous notes enforce anonymity guard for ketua while showing rubric averages & sorted notes to dosen", async () => {
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    // Ani (1, ketua) & Citra (3) rate Budi (2) with rubric + notes (only 2 raters in 3-person group -> ketua has only 1 other rater!)
    const r1 = await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({
        rubrik: { kualitas: 5, komunikasi: 4, tanggung_jawab: 5 },
        catatan: "Sangat rapi dan responsif",
      }),
    });
    assert.equal(r1.status, 200);
    const r1Body = await r1.json();
    assert.equal(r1Body.skor, 4.67);
    assert.deepEqual(r1Body.rubrik, { kualitas: 5, komunikasi: 4, tanggung_jawab: 5 });

    const r2 = await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "3", "content-type": "application/json" },
      body: JSON.stringify({
        rubrik: { kualitas: 4, komunikasi: 4, tanggung_jawab: 4 },
        catatan: "Bisa lebih cepat update progres",
      }),
    });
    assert.equal(r2.status, 200);

    // Reject invalid rubric & overly long note
    assert.equal((await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "3", "content-type": "application/json" },
      body: JSON.stringify({ rubrik: { kualitas: 6, komunikasi: 4, tanggung_jawab: 4 } }),
    })).status, 400);
    assert.equal((await fetch(`${baseUrl}/api/projects/100/ratings/2`, {
      method: "PUT",
      headers: { "x-user-id": "3", "content-type": "application/json" },
      body: JSON.stringify({ skor: 4, catatan: "x".repeat(301) }),
    })).status, 400);

    // GET /mine returns rater's own rubric & catatan
    const mine = await (await fetch(`${baseUrl}/api/projects/100/ratings/mine`, {
      headers: { "x-user-id": "1" },
    })).json();
    const budiMine = mine.rekan.find((r) => r.id === 2);
    assert.deepEqual(budiMine.rubrik, { kualitas: 5, komunikasi: 4, tanggung_jawab: 5 });
    assert.equal(budiMine.catatan, "Sangat rapi dan responsif");

    // Ketua view MUST hide Budi's rubric & notes (only 1 other rater < MIN_PENILAI_LAIN_KETUA=2)
    const ketuaContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, {
      headers: { "x-user-id": "1" },
    })).json();
    const budiKetua = ketuaContrib.anggota.find((a) => a.id === 2);
    assert.equal(budiKetua.penilaian.tersembunyi_anonim, true);
    assert.equal(budiKetua.penilaian.rubrik_rata_rata, undefined);
    assert.equal(budiKetua.penilaian.catatan_anonim, undefined);

    // Dosen view sees rubric averages & alphabetically sorted anonymous notes
    const dosenContrib = await (await fetch(`${baseUrl}/api/projects/100/contribution`, {
      headers: { "x-user-id": "10" },
    })).json();
    const budiDosen = dosenContrib.anggota.find((a) => a.id === 2);
    assert.deepEqual(budiDosen.penilaian.rubrik_rata_rata, {
      kualitas: 4.5,
      komunikasi: 4,
      tanggung_jawab: 4.5,
    });
    assert.deepEqual(budiDosen.penilaian.catatan_anonim, [
      "Bisa lebih cepat update progres",
      "Sangat rapi dan responsif",
    ]);
  } finally {
    server.close();
  }
});

test("Group task subtasks: PIC can toggle, non-PIC anggota blocked 403, and Ketua can edit list", async () => {
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    const createRes = await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({
        judul: "Desain Database",
        pic_id: 2,
        bobot: 7,
        subtasks: [
          { teks: "Buat ERD", selesai: false },
          { teks: "Review relasi tabel", selesai: false },
        ],
      }),
    });
    assert.equal(createRes.status, 201);
    const task = (await createRes.json()).tugas;
    assert.equal(task.subtasks.length, 2);

    // PIC (Budi=2) can toggle subtask
    const togglePic = await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ subtask_id: task.subtasks[0].id, selesai: true }),
    });
    assert.equal(togglePic.status, 200);
    assert.equal((await togglePic.json()).tugas.subtasks[0].selesai, true);

    // Non-PIC anggota (Citra=3) blocked 403
    assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "x-user-id": "3", "content-type": "application/json" },
      body: JSON.stringify({ subtask_id: task.subtasks[1].id, selesai: true }),
    })).status, 403);

    // PIC cannot replace full subtask list (Ketua only)
    assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "x-user-id": "2", "content-type": "application/json" },
      body: JSON.stringify({ subtasks: [{ teks: "Baru" }] }),
    })).status, 403);

    // Reject > 20 subtasks
    assert.equal((await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/subtasks`, {
      method: "PATCH",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ subtasks: Array.from({ length: 21 }, (_, i) => ({ teks: `Item ${i}` })) }),
    })).status, 400);
  } finally {
    server.close();
  }
});

test("PDF proof attachment upload/proxy, Cloudinary raw resourceType, and proof link analyzer", async () => {
  // Unit checks for security helpers
  const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF", "ascii");
  assert.equal(detectProofFileFormat(pdfBytes), "pdf");
  assert.equal(detectProofFileFormat(Buffer.from("not a pdf")), null);
  assert.equal(sanitizeFilename("../../Laporan Final (v2).pdf"), "Laporan-Final-_v2_.pdf");

  assert.deepEqual(analyzeProofUrl("https://github.com/kontribusiq/app/pull/42"), {
    provider: "github",
    label: "GitHub PR",
    title: "kontribusiq/app #42",
    host: "github.com",
  });
  assert.equal(analyzeProofUrl("https://www.figma.com/design/abc123/Wireframe-Dashboard").label, "Figma Design");
  assert.equal(analyzeProofUrl("https://docs.google.com/document/d/123/edit").label, "Google Docs");
  assert.equal(analyzeProofUrl("javascript:alert(1)"), null);

  // Cloudinary raw resourceType support
  let seenUploadOpts = null;
  let seenDownloadArgs = null;
  const mockCloud = {
    uploader: {
      upload_stream: (opts, cb) => {
        seenUploadOpts = opts;
        const { Writable } = require("stream");
        return new Writable({
          write(chunk, enc, done) { done(); },
          final(done) {
            cb(null, { public_id: opts.public_id, resource_type: opts.resource_type });
            done();
          },
        });
      },
      destroy: async () => ({ result: "ok" }),
    },
    utils: {
      private_download_url: (publicId, format, opts) => {
        seenDownloadArgs = { publicId, format, opts };
        return "https://api.cloudinary.com/private/raw";
      },
    },
  };
  const cloudStorage = createCloudinaryStorage({
    getClient: () => mockCloud,
    fetchImpl: async () => ({ ok: true, status: 200, body: Readable.toWeb(Readable.from([pdfBytes])) }),
  });
  const up = await cloudStorage.upload(pdfBytes, { publicId: "progress/doc-1.pdf", format: "pdf", resourceType: "raw" });
  assert.equal(up.resourceType, "raw");
  assert.equal(seenUploadOpts.resource_type, "raw");
  const dl = await cloudStorage.download("progress/doc-1.pdf", "pdf", { resourceType: "raw" });
  assert.ok(dl && dl.stream);
  assert.equal(seenDownloadArgs.opts.resource_type, "raw");

  // Full HTTP progress upload & proxy download with PDF + GitHub PR link metadata
  const store = seedBaseStore();
  const { baseUrl, server } = await buildApp(store);
  try {
    const task = (await (await fetch(`${baseUrl}/api/projects/100/tasks`, {
      method: "POST",
      headers: { "x-user-id": "1", "content-type": "application/json" },
      body: JSON.stringify({ judul: "Laporan Bab 3", pic_id: 2, bobot: 5 }),
    })).json()).tugas;

    const fd = new FormData();
    fd.append("persen", "80");
    fd.append("catatan", "Draft PDF Bab 3 dan PR GitHub");
    fd.append("bukti_url", "https://github.com/kontribusiq/app/pull/42");
    fd.append("screenshot", new Blob([pdfBytes], { type: "application/pdf" }), "Bab 3 Final.pdf");

    const postRes = await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/progress`, {
      method: "POST",
      headers: { "x-user-id": "2" },
      body: fd,
    });
    assert.equal(postRes.status, 201);
    const postData = await postRes.json();
    assert.equal(postData.progres.bukti_jenis, "pdf");
    assert.equal(postData.progres.bukti_format, "pdf");
    assert.equal(postData.progres.bukti_meta.label, "GitHub PR");
    assert.equal(postData.progres.bukti_meta.title, "kontribusiq/app #42");

    // Proxy download streams PDF with proper headers
    const fileRes = await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/progress/${postData.progres.id}/file`, {
      headers: { "x-user-id": "10" },
    });
    assert.equal(fileRes.status, 200);
    assert.equal(fileRes.headers.get("content-type"), "application/pdf");
    assert.match(fileRes.headers.get("content-disposition") || "", /^inline; filename="Bab-3-Final\.pdf"$/);
    assert.equal(fileRes.headers.get("x-content-type-options"), "nosniff");
    const returnedBytes = Buffer.from(await fileRes.arrayBuffer());
    assert.deepEqual(returnedBytes, pdfBytes);

    // Spoofed PDF bytes rejected 400
    const badFd = new FormData();
    badFd.append("persen", "85");
    badFd.append("catatan", "File palsu");
    badFd.append("screenshot", new Blob([Buffer.from("<html>fake</html>")], { type: "application/pdf" }), "fake.pdf");
    const badRes = await fetch(`${baseUrl}/api/projects/100/tasks/${task.id}/progress`, {
      method: "POST",
      headers: { "x-user-id": "2" },
      body: badFd,
    });
    assert.equal(badRes.status, 400);
  } finally {
    server.close();
  }
});

test("UI contracts: proyek, proyek-saya, and daftar-proyek expose new dialogs, archive controls, rubric UI, and valid icons", () => {
  const iconsSvg = readFrontend("icons.svg");
  const validIcons = new Set([...iconsSvg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));

  const htmlFiles = ["proyek-detail.html", "proyek.html", "daftar-proyek.html"];
  for (const name of htmlFiles) {
    const content = readFrontend(name);
    for (const m of content.matchAll(/icons\.svg#([^"]+)/g)) {
      assert.ok(validIcons.has(m[1]), `Invalid icon "${m[1]}" in ${name}`);
    }
  }

  const proyekHtml = readFrontend("proyek-detail.html");
  // Migrasi Svelte: tombol/kontrol tab Pengaturan hanya dirender saat bolehEdit (butuh sesi
  // login), sehingga tidak ada di prerender; dicek di sumber TabPengaturan.svelte.
  const tabPengaturan = readFrontend("TabPengaturan.svelte", "proyek/pengaturan");
  assert.match(tabPengaturan, /id="btnEksporIcsProyek"/);
  assert.match(tabPengaturan, /id="btnArsipProyek"/);
  assert.match(tabPengaturan, /id="btnKeluarProyek"/);
  // Pengaturan proyek tampil langsung di tab (tanpa tombol Edit proyek atau menu Tindakan proyek).
  assert.match(tabPengaturan, /id="formEditProyek"/);
  assert.doesNotMatch(proyekHtml, /id="btnEditProyek"/);
  assert.doesNotMatch(proyekHtml, /id="projOverflowWrap"/);
  assert.match(tabPengaturan, /id="labelArsipProyek"/);
  assert.match(readFrontend("Main.svelte", "proyek"), /class="alert alert-warning proj-archive-banner"/);
  // Dialog tugas/anggota dimuat malas (chunk terpisah): id dicek di sumber
  // komponennya, bukan prerender halaman.
  assert.match(readFrontend("DialogTugas.svelte", "proyek/tugas"), /id="tugasSubtaskInput"/);
  assert.match(readFrontend("DialogKeluarkanAnggota.svelte", "proyek/anggota"), /id="dlgKeluarkanAnggota"/);
  assert.match(readFrontend("DialogAlihKetua.svelte", "proyek/anggota"), /id="dlgAlihKetua"/);

  const daftarPage = readFrontend("Main.svelte", "daftar-proyek");
  assert.match(daftarPage, /id="judulAdminAlihKetua"/);

  const proyekSayaHtml = readFrontend("proyek.html");
  assert.match(proyekSayaHtml, /value="arsip"/);

  const designCss = readFrontend("design.css");
  assert.match(designCss, /\.is-shake\b/);
  assert.match(designCss, /\.is-pop\b/);

  const proyekCss = readFrontend("proyek.css");
  assert.match(proyekCss, /\.action-menu-pop\b/);
  assert.match(proyekCss, /\.table-panel-tugas\b/);
});

test("UX polish: UI.normalisasiTautan (Postel's Law) and UI.tampilGalat micro-shake", async () => {
  // Migrasi Svelte: ui.js kini ES module sehingga tidak bisa dievaluasi via vm; diimpor
  // langsung dengan stub DOM minimal di globalThis (dipulihkan setelah tes agar tidak
  // bocor ke tes lain). Fungsi yang diuji tetap fungsi asli dari ui.js.
  const g = globalThis;
  const saved = {
    localStorage: g.localStorage,
    document: g.document,
    window: g.window,
    matchMedia: g.matchMedia,
    requestAnimationFrame: g.requestAnimationFrame,
    addEventListener: g.addEventListener,
    removeEventListener: g.removeEventListener,
    dispatchEvent: g.dispatchEvent,
  };
  function makeMockEl(tag, initialAttrs = {}) {
    const classes = new Set();
    const attrs = { ...initialAttrs };
    const children = [];
    return {
      tag,
      dataset: {},
      children,
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        has: (c) => classes.has(c),
      },
      setAttribute: (k, v) => { attrs[k] = String(v); },
      getAttribute: (k) => (k in attrs ? attrs[k] : null),
      removeAttribute: (k) => { delete attrs[k]; },
      append: (...xs) => children.push(...xs),
      querySelectorAll: () => [],
      addEventListener: () => {},
      focus: () => {},
      closest: () => null,
      offsetWidth: 100,
    };
  }
  g.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  g.document = {
    readyState: "complete",
    documentElement: makeMockEl("html"),
    body: makeMockEl("body"),
    head: makeMockEl("head"),
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {},
    createElement: (tag) => makeMockEl(tag),
    createElementNS: (_ns, tag) => makeMockEl(tag),
    createTextNode: (t) => ({ text: t }),
  };
  g.addEventListener = () => {};
  g.removeEventListener = () => {};
  g.dispatchEvent = () => true;
  g.window = g;
  g.matchMedia = () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  g.requestAnimationFrame = (fn) => setTimeout(fn, 0);
  // Stub global dipertahankan selama pemanggilan UI (tampilGalat memakai document),
  // baru dipulihkan di akhir tes.
  const { getRuntimeApi } = await import("../frontend/src/lib/runtime-api.js");
  await import("../frontend/src/lib/ui.js");
  const UI = getRuntimeApi("UI");
  try {
  const fieldBox = makeMockEl("div");
  const inputBukti = makeMockEl("input", { name: "bukti_url" });
  inputBukti.closest = (sel) => (sel === ".field" ? fieldBox : null);
  const mockForm = {
    id: "testForm",
    elements: { bukti_url: inputBukti },
    querySelectorAll: () => [],
  };

  assert.equal(UI.normalisasiTautan(""), "");
  assert.equal(UI.normalisasiTautan("  github.com/tim/repo/pull/12  "), "https://github.com/tim/repo/pull/12");
  assert.equal(UI.normalisasiTautan("www.figma.com/design/abc"), "https://www.figma.com/design/abc");
  assert.equal(UI.normalisasiTautan("https://docs.google.com/document/d/1"), "https://docs.google.com/document/d/1");
  assert.equal(UI.normalisasiTautan("http://localhost:3000/test"), "http://localhost:3000/test");
  // Unsafe or non-HTTP schemes must NOT get https:// prepended
  assert.equal(UI.normalisasiTautan("javascript:alert(1)"), "javascript:alert(1)");
  assert.equal(UI.normalisasiTautan("data:text/html,hi"), "data:text/html,hi");
  assert.equal(UI.normalisasiTautan("ftp://files.example.com"), "ftp://files.example.com");

  UI.tampilGalat(mockForm, { bukti_url: "Format tautan tidak valid." });
  assert.equal(inputBukti.getAttribute("aria-invalid"), "true");
  assert.equal(inputBukti.classList.has("is-shake"), true);
  } finally {
    for (const [k, v] of Object.entries(saved)) {
      if (v === undefined) delete g[k];
      else g[k] = v;
    }
  }
});

test("Dashboard & Shell UX overhaul contracts: Svelte hierarchy, unified search, and sidebar labels", () => {
  const iconsSvg = readFrontend("icons.svg");
  const validIcons = new Set([...iconsSvg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));

  const dashHtml = readFrontend("dashboard.html");
  const studentDashboard = readFrontend("StudentDashboard.svelte", "dashboard");
  for (const m of studentDashboard.matchAll(/icons\.svg#([^"]+)/g)) {
    assert.ok(validIcons.has(m[1]), `Invalid icon "${m[1]}" in StudentDashboard.svelte`);
  }
  for (const cls of ["onboard-card", "kpis", "focus-tabs", "proj-card", "rem-ok"]) {
    assert.ok(studentDashboard.includes(cls), `StudentDashboard.svelte must render .${cls}`);
  }
  assert.match(studentDashboard, /id="dashOnboarding"/);
  assert.doesNotMatch(dashHtml, /id="pills"/);
  assert.doesNotMatch(dashHtml, /class="crumbs"/);

  const dashCss = readFrontend("dash.css");
  assert.doesNotMatch(dashCss, /gradient/i);
  for (const cls of [".app-shell .crumbs", ".onboard-card", ".kpi-link", ".focus-tabs", ".proj-card", ".rem-ok"]) {
    assert.ok(dashCss.includes(cls), `dash.css must define ${cls}`);
  }

  const topbarJs = readFrontend("topbar.js");
  assert.match(topbarJs, /teks:\s*"Tugas Kelompok"/);
  assert.doesNotMatch(topbarJs, /teks:\s*"Tugas Saya"/);
  assert.match(topbarJs, /cmd-trigger app-search-kbd/);
  assert.match(topbarJs, /app-search-results/);

  const layoutCss = readFrontend("layout.css");
  assert.match(layoutCss, /\.cmd-trigger\.app-search-kbd\b/);

  const tugasSayaPage = readFrontend("Main.svelte", "tugas-saya");
  assert.match(tugasSayaPage, /Tugas Kelompok/);
  assert.match(tugasSayaPage, /id="kalenderDeadline"/);
  assert.match(tugasSayaPage, /id="btnEksporIcsSaya"/);
});

test("Dashboard mahasiswa rendering and behavior are managed by its Svelte component", () => {
  const studentPage = readFrontend("StudentDashboard.svelte", "dashboard");
  assert.match(studentPage, /dashboardCache/);
  assert.match(studentPage, /isEmpty/);
  assert.match(studentPage, /compareUrgency/);
  assert.match(studentPage, /aria-selected=\{focusTab === tab\.id\}/);
  assert.match(studentPage, /onclick/);
  assert.match(studentPage, /kontribusiq:buka-dialog-proyek/);
  assert.match(studentPage, /kontribusiq:buka-dialog-gabung/);
  assert.doesNotMatch(studentPage, /replaceChildren/);
});

test("Dashboard dosen markup and data are managed by its Svelte component", () => {
  const lecturerPage = readFrontend("LecturerDashboard.svelte", "dashboard");
  assert.match(lecturerPage, /getRuntimeApi\("Topbar"\)\.dashboard\(force\)/);
  assert.match(lecturerPage, /api\(`\/api\/projects\/\$\{project\.id\}\/report`\)/);
  assert.match(lecturerPage, /flaggedProjects\.slice\(0, MAX_FLAGGED\)/);
  assert.match(lecturerPage, /recentActivities/);
  assert.match(lecturerPage, /aria-label="Ringkasan pengampuan"/);
  assert.doesNotMatch(lecturerPage, /replaceChildren/);
});

test("Project summary header is rendered from data by its Svelte page", () => {
  const projectPage = readFrontend("Main.svelte", "proyek");
  // Migrasi Svelte: event `kontribusiq:project-loaded` dihapus; pemuatan kini lewat shell
  // reaktif (mulaiHalaman + status "memuat"/"siap"). Logika halaman di shell.svelte.js.
  const projectLogic = readFrontend("shell.svelte.js", "proyek");
  assert.match(projectPage, /projectStatus/);
  assert.match(projectPage, /weightedProgress/);
  assert.match(projectPage, /aria-valuenow=\{weightedProgress\}/);
  assert.match(projectLogic, /export function mulaiHalaman/);
  assert.match(projectLogic, /status: "memuat"/);
  assert.doesNotMatch(projectLogic, /\$\("(?:projHead|projNama|projBadges|projArchiveBanner|projDeskripsi|projProgres|projMeta|crumbNama)"\)/);
});
