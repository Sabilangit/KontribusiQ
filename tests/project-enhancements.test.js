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
  const iconsSvg = fs.readFileSync(path.join(__dirname, "..", "public", "icons.svg"), "utf8");
  const validIcons = new Set([...iconsSvg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));

  const htmlFiles = ["proyek.html", "proyek-saya.html", "daftar-proyek.html"];
  for (const name of htmlFiles) {
    const content = fs.readFileSync(path.join(__dirname, "..", "public", name), "utf8");
    for (const m of content.matchAll(/icons\.svg#([^"]+)/g)) {
      assert.ok(validIcons.has(m[1]), `Invalid icon "${m[1]}" in ${name}`);
    }
  }

  const proyekHtml = fs.readFileSync(path.join(__dirname, "..", "public", "proyek.html"), "utf8");
  assert.match(proyekHtml, /id="btnEksporIcsProyek"/);
  assert.match(proyekHtml, /id="btnArsipProyek"/);
  assert.match(proyekHtml, /id="btnKeluarProyek"/);
  assert.match(proyekHtml, /id="projOverflowWrap"/);
  assert.match(proyekHtml, /id="btnProjOverflow"/);
  assert.match(proyekHtml, /id="projOverflowMenu"/);
  assert.match(proyekHtml, /id="labelArsipProyek"/);
  assert.match(proyekHtml, /id="projArchiveBanner"/);
  assert.match(proyekHtml, /id="tugasSubtaskInput"/);
  assert.match(proyekHtml, /id="dlgKeluarkanAnggota"/);
  assert.match(proyekHtml, /id="dlgAlihKetua"/);

  const daftarHtml = fs.readFileSync(path.join(__dirname, "..", "public", "daftar-proyek.html"), "utf8");
  assert.match(daftarHtml, /id="dlgAdminAlihKetua"/);

  const proyekSayaHtml = fs.readFileSync(path.join(__dirname, "..", "public", "proyek-saya.html"), "utf8");
  assert.match(proyekSayaHtml, /value="arsip"/);

  const designCss = fs.readFileSync(path.join(__dirname, "..", "public", "design.css"), "utf8");
  assert.match(designCss, /\.is-shake\b/);
  assert.match(designCss, /\.is-pop\b/);

  const proyekCss = fs.readFileSync(path.join(__dirname, "..", "public", "proyek.css"), "utf8");
  assert.match(proyekCss, /\.action-menu-pop\b/);
  assert.match(proyekCss, /\.table-panel-tugas\b/);
});

test("UX polish: UI.normalisasiTautan (Postel's Law) and UI.tampilGalat micro-shake", () => {
  const uiCode = fs.readFileSync(path.join(__dirname, "..", "public", "ui.js"), "utf8");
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
  const fieldBox = makeMockEl("div");
  const inputBukti = makeMockEl("input", { name: "bukti_url" });
  inputBukti.closest = (sel) => (sel === ".field" ? fieldBox : null);
  const mockForm = {
    id: "testForm",
    elements: { bukti_url: inputBukti },
    querySelectorAll: () => [],
  };

  const ctx = {
    window: null,
    document: {
      readyState: "complete",
      documentElement: makeMockEl("html"),
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener: () => {},
      createElement: (tag) => makeMockEl(tag),
      createElementNS: (_ns, tag) => makeMockEl(tag),
      createTextNode: (t) => ({ text: t }),
    },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    addEventListener: () => {},
    dispatchEvent: () => {},
    matchMedia: () => ({ matches: false }),
    setTimeout,
    clearTimeout,
  };
  ctx.window = ctx;
  vm.runInNewContext(uiCode, ctx);

  assert.equal(ctx.UI.normalisasiTautan(""), "");
  assert.equal(ctx.UI.normalisasiTautan("  github.com/tim/repo/pull/12  "), "https://github.com/tim/repo/pull/12");
  assert.equal(ctx.UI.normalisasiTautan("www.figma.com/design/abc"), "https://www.figma.com/design/abc");
  assert.equal(ctx.UI.normalisasiTautan("https://docs.google.com/document/d/1"), "https://docs.google.com/document/d/1");
  assert.equal(ctx.UI.normalisasiTautan("http://localhost:3000/test"), "http://localhost:3000/test");
  // Unsafe or non-HTTP schemes must NOT get https:// prepended
  assert.equal(ctx.UI.normalisasiTautan("javascript:alert(1)"), "javascript:alert(1)");
  assert.equal(ctx.UI.normalisasiTautan("data:text/html,hi"), "data:text/html,hi");
  assert.equal(ctx.UI.normalisasiTautan("ftp://files.example.com"), "ftp://files.example.com");

  ctx.UI.tampilGalat(mockForm, { bukti_url: "Format tautan tidak valid." });
  assert.equal(inputBukti.getAttribute("aria-invalid"), "true");
  assert.equal(inputBukti.classList.has("is-shake"), true);
});

function makeDashboardDomHarness() {
  const byId = new Map();
  function matchSel(node, sel) {
    if (!node || typeof node !== "object" || node.tag === "#text") return false;
    if (sel === "[data-tab]") return Object.prototype.hasOwnProperty.call(node.attrs || {}, "data-tab");
    if (sel.startsWith(".")) {
      const cls = sel.slice(1);
      return String(node.className || "").split(/\s+/).includes(cls);
    }
    return node.tag === sel;
  }
  function makeNode(tag, attrs = {}, ...children) {
    const node = {
      tag,
      attrs: { ...attrs },
      style: {},
      className: attrs.class || "",
      hidden: Object.prototype.hasOwnProperty.call(attrs, "hidden"),
      value: attrs.value !== undefined ? String(attrs.value) : "",
      listeners: {},
      children: [],
      elements: {},
      _textContent: "",
      get id() { return this.attrs.id || ""; },
      set id(v) { this.attrs.id = v; if (v) byId.set(v, this); },
      get textContent() {
        if (this._textContent) return this._textContent;
        return this.children.map((c) => (c.tag === "#text" ? c.text : c.textContent)).join("");
      },
      set textContent(v) {
        this._textContent = String(v);
        this.children = [];
      },
      setAttribute(k, v) {
        this.attrs[k] = String(v);
        if (k === "id") byId.set(String(v), this);
      },
      getAttribute(k) { return this.attrs[k] ?? null; },
      removeAttribute(k) { delete this.attrs[k]; },
      addEventListener(evt, fn) { (this.listeners[evt] ||= []).push(fn); },
      append(...items) {
        for (const it of items.flat()) {
          if (it === null || it === undefined || it === false) continue;
          const child = typeof it === "string" ? { tag: "#text", text: it } : it;
          this.children.push(child);
        }
      },
      replaceChildren(...items) {
        this.children = [];
        this._textContent = "";
        this.append(...items);
      },
      querySelector(sel) {
        return this.querySelectorAll(sel)[0] || null;
      },
      querySelectorAll(sel) {
        const out = [];
        const walk = (n) => {
          if (!n || typeof n !== "object" || n.tag === "#text") return;
          if (matchSel(n, sel)) out.push(n);
          for (const c of n.children || []) walk(c);
        };
        walk(this);
        return out;
      },
      closest(sel) { return matchSel(this, sel) ? this : null; },
      focus() {},
      reset() {},
      showModal() {},
      close() {},
    };
    if (attrs.id) byId.set(attrs.id, node);
    node.append(...children);
    return node;
  }
  const el = (tag, attrs = {}, ...children) => makeNode(tag, attrs, ...children);
  return { byId, makeNode, el };
}

test("Dashboard & Shell UX overhaul contracts: simplified hierarchy, unified search, and sidebar labels", () => {
  const iconsSvg = fs.readFileSync(path.join(__dirname, "..", "public", "icons.svg"), "utf8");
  const validIcons = new Set([...iconsSvg.matchAll(/id="([^"]+)"/g)].map((m) => m[1]));

  const dashHtml = fs.readFileSync(path.join(__dirname, "..", "public", "dashboard.html"), "utf8");
  for (const m of dashHtml.matchAll(/icons\.svg#([^"]+)/g)) {
    assert.ok(validIcons.has(m[1]), `Invalid icon "${m[1]}" in dashboard.html`);
  }
  for (const id of [
    "dashOnboarding", "btnOnboardProyek", "filterFokus",
    "daftarTugasSaya", "daftarIndividuDash", "daftarProyek",
    "daftarPerhatian", "btnProyekBaru", "btnGabungKodeDash",
  ]) {
    assert.match(dashHtml, new RegExp(`id="${id}"`), `dashboard.html must contain #${id}`);
  }
  assert.doesNotMatch(dashHtml, /id="pills"/);
  assert.doesNotMatch(dashHtml, /class="crumbs"/);

  const dashCss = fs.readFileSync(path.join(__dirname, "..", "public", "dash.css"), "utf8");
  assert.doesNotMatch(dashCss, /gradient/i);
  for (const cls of [".app-shell .crumbs", ".onboard-card", ".kpi-link", ".focus-tabs", ".proj-card", ".rem-ok"]) {
    assert.ok(dashCss.includes(cls), `dash.css must define ${cls}`);
  }

  const topbarJs = fs.readFileSync(path.join(__dirname, "..", "public", "topbar.js"), "utf8");
  assert.match(topbarJs, /teks:\s*"Tugas Kelompok"/);
  assert.doesNotMatch(topbarJs, /teks:\s*"Tugas Saya"/);
  assert.match(topbarJs, /cmd-trigger app-search-kbd/);
  assert.match(topbarJs, /app-search-results/);

  const layoutCss = fs.readFileSync(path.join(__dirname, "..", "public", "layout.css"), "utf8");
  assert.match(layoutCss, /\.cmd-trigger\.app-search-kbd\b/);

  const tugasSayaHtml = fs.readFileSync(path.join(__dirname, "..", "public", "tugas-saya.html"), "utf8");
  assert.match(tugasSayaHtml, /Tugas Kelompok/);
});

test("Dashboard mahasiswa runtime: onboarding zero-state, clickable KPIs, unified focus tabs, and compact alerts", async () => {
  const dashCode = fs.readFileSync(path.join(__dirname, "..", "public", "dashboard.js"), "utf8");

  async function runStudentDash(payload) {
    const { byId, makeNode, el } = makeDashboardDomHarness();
    for (const id of [
      "statusMuat", "dashOnboarding", "btnOnboardProyek", "kpis", "dashCols",
      "daftarTugasSaya", "daftarIndividuDash", "daftarPerhatian", "jumlahPerhatian",
      "daftarProyek", "btnProyekBaru", "btnGabungKodeDash", "dlgProyek",
      "formProyek", "pesanProyek", "proyekCourse", "batalProyek", "tutupProyek",
      "judul", "sapaan",
    ]) {
      makeNode("div", { id });
    }
    const tabSemua = makeNode("button", { class: "focus-tab", "data-tab": "semua", "aria-selected": "true" }, "Semua");
    const tabKelompok = makeNode("button", { class: "focus-tab", "data-tab": "kelompok", "aria-selected": "false" }, "Kelompok");
    const tabIndividu = makeNode("button", { class: "focus-tab", "data-tab": "individu", "aria-selected": "false" }, "Individu");
    makeNode("div", { id: "filterFokus" }, tabSemua, tabKelompok, tabIndividu);

    const ctx = {
      document: {
        createElement: (tag) => makeNode(tag),
        getElementById: (id) => byId.get(id) || null,
      },
      location: { search: "", hash: "", href: "" },
      FormData: class { entries() { return []; } },
      URLSearchParams,
      el,
      UI: { ikon: () => "", pasangDialog() {}, bersihkanGalat() {}, sibuk() {}, toast() {} },
      Topbar: {
        async pasang() { return { id: 2, nama: "Sabil Ahmad", role: "mahasiswa", peranNavigasi: "ketua" }; },
        dashboardCache: () => null,
        async dashboard() { return payload; },
        setPengingat() {},
        hitungBelumDibaca: (list) => (list || []).length,
      },
      async api() { return { courses: [] }; },
      setTimeout,
      clearTimeout,
      console,
    };
    ctx.window = ctx;
    vm.runInNewContext(dashCode, ctx);
    await new Promise((r) => setTimeout(r, 30));
    return { byId, tabIndividu };
  }

  // Zero-state reveals onboarding card & hides empty KPI/column panels
  const zero = await runStudentDash({
    proyek: [],
    tugas_saya: [],
    tugas_individu_segera: [],
    tugas_individu_ringkasan: { total: 0, terlambat: 0, selesai: 0 },
    notifikasi: [],
  });
  assert.equal(zero.byId.get("dashOnboarding").hidden, false);
  assert.equal(zero.byId.get("kpis").hidden, true);
  assert.equal(zero.byId.get("dashCols").hidden, true);

  // Active-state shows clickable KPIs, unified focus list + tabs, compact projects & calm alert
  const active = await runStudentDash({
    proyek: [
      {
        id: 10, nama: "Proyek Basis Data", status: "aktif", peran_proyek: "ketua",
        jumlah_anggota: 4, jumlah_tugas: 3, tugas_selesai: 1, tugas_terlambat: 1,
        progres_persen: 45, deadline: "2026-12-20",
      },
    ],
    tugas_saya: [
      {
        id: 1, project_id: 10, project_nama: "Proyek Basis Data", project_status: "aktif",
        judul: "Desain ERD", bobot: 5, deadline: "2026-12-01", status: "sedang_dikerjakan",
        persen: 60, sisa_hari: -2,
      },
    ],
    tugas_individu_segera: [
      {
        id: 9, judul: "Resume Jurnal", mata_kuliah: "Metodologi", deadline_tanggal: "2026-12-08",
        deadline_waktu: "23:59", sisa_hari: 2, is_terlambat: false, is_hari_ini: false,
        status: "belum_dikerjakan", subtugas_total: 2, subtugas_selesai: 1,
      },
    ],
    tugas_individu_ringkasan: { total: 1, terlambat: 0, selesai: 0 },
    notifikasi: [],
  });
  assert.equal(active.byId.get("dashOnboarding").hidden, true);
  assert.equal(active.byId.get("kpis").hidden, false);
  assert.equal(active.byId.get("dashCols").hidden, false);

  const kpiLinks = active.byId.get("kpis").querySelectorAll(".kpi-link");
  assert.equal(kpiLinks.length, 3);
  assert.equal(kpiLinks[0].tag, "a");
  assert.ok(active.byId.get("progresSaya"), "card #progresSaya must exist inside #kpis");

  const focusAllText = active.byId.get("daftarTugasSaya").textContent;
  assert.match(focusAllText, /Desain ERD/);
  assert.match(focusAllText, /Resume Jurnal/);

  // Switch focus tab -> Individu
  active.byId.get("filterFokus").listeners.click[0]({ target: active.tabIndividu });
  assert.equal(active.byId.get("daftarTugasSaya").hidden, true);
  assert.equal(active.byId.get("daftarIndividuDash").hidden, false);
  assert.match(active.byId.get("daftarIndividuDash").textContent, /Resume Jurnal/);

  assert.equal(active.byId.get("daftarProyek").querySelectorAll(".proj-card").length, 1);
  assert.equal(active.byId.get("daftarPerhatian").querySelectorAll(".rem-ok").length, 1);
});

test("Dashboard dosen runtime: shows Dashboard Dosen title, clickable KPIs, and project overview when none overdue", async () => {
  const { byId, makeNode, el } = makeDashboardDomHarness();
  makeNode("div", { id: "konten" });
  const ctx = {
    document: {
      createElement: (tag) => makeNode(tag),
      getElementById: (id) => byId.get(id) || null,
    },
    el,
    UI: { ikon: () => "" },
    Topbar: {
      async dashboard() {
        return {
          hari_ini: "2026-12-06",
          notifikasi: [],
          ringkasan: { proyek: 2, tugas: 6, tugas_selesai: 4, tugas_terlambat: 0 },
          proyek: [
            { id: 10, nama: "Kelompok A", jumlah_anggota: 4, jumlah_tugas: 3, tugas_selesai: 2, tugas_terlambat: 0, progres_persen: 70, deadline: "2026-12-20" },
            { id: 11, nama: "Kelompok B", jumlah_anggota: 3, jumlah_tugas: 3, tugas_selesai: 2, tugas_terlambat: 0, progres_persen: 80, deadline: "2026-12-22" },
          ],
        };
      },
      setPengingat() {},
    },
    async api() {
      return { aktivitas: [], tugas: [] };
    },
    console,
  };
  ctx.window = ctx;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "komponen.js"), "utf8"), ctx);
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "public", "dashboard-dosen.js"), "utf8"), ctx);
  await ctx.window.DashboardDosen({ id: 3, nama: "Dr. Rina", role: "dosen" });
  await new Promise((r) => setTimeout(r, 30));

  const konten = byId.get("konten");
  assert.match(konten.textContent, /Dashboard Dosen/);
  assert.equal(konten.querySelectorAll(".kpi-link").length, 4);
  assert.equal(konten.querySelectorAll(".rem-ok").length, 1);
  assert.equal(konten.querySelectorAll(".proj-card").length, 2);
});
