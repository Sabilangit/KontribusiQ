const test = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const express = require("express");
const feedbackModule = require("../routes/feedback");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");

const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
]);

function makeTestApp({ user = { id: 7, nama: "Budi <Admin>", email: "budi@kampus.ac.id", role: "mahasiswa" }, mailer, env = {}, limiters } = {}) {
  const app = express();
  app.use(express.json({ limit: "100kb" }));
  const requireLogin = (req, res, next) => {
    if (!user) return res.status(401).json({ error: "Silakan login terlebih dahulu." });
    req.user = user;
    next();
  };
  const router = feedbackModule.createRouter({
    mailer,
    requireLogin,
    env,
    limiters: limiters || createAppLimiters({ store: createMemoryRateLimitStore() }),
  });
  app.use("/api/feedback", router);
  return app;
}

async function withServer(app, fn) {
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("POST /api/feedback requires login", async () => {
  const app = makeTestApp({
    user: null,
    mailer: { isEmailConfigured: () => true, sendEmail: async () => ({ sent: true }) },
  });
  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "bug", subjek: "Tes", pesan: "Pesan cukup panjang untuk tes." }),
    });
    assert.equal(res.status, 401);
  });
});

test("POST /api/feedback sends formatted email to kontribusiq@gmail.com with replyTo and escaped HTML", async () => {
  const sent = [];
  const app = makeTestApp({
    mailer: {
      isEmailConfigured: () => true,
      async sendEmail(payload) {
        sent.push(payload);
        return { sent: true, provider: "smtp" };
      },
    },
  });

  await withServer(app, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kategori: "bug",
        subjek: "Kalender terpotong\r\nInjected",
        pesan: "Saat klik tanggal 9 Desember <script>alert(1)</script> kolom SAB dan MIN hilang.",
        halaman: "/tugas-individu.html",
        viewport: "390x844",
        perangkat: "Mozilla/5.0 Mobile",
      }),
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.match(body.message, /terkirim/i);
  });

  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "kontribusiq@gmail.com");
  assert.equal(sent[0].replyTo, "budi@kampus.ac.id");
  assert.equal(sent[0].subject, "[KontribusiQ][BUG] Kalender terpotong Injected");
  assert.equal(sent[0].attachments, undefined);
  assert.ok(sent[0].html.includes("&lt;script&gt;alert(1)&lt;/script&gt;"));
  assert.ok(sent[0].html.includes("Budi &lt;Admin&gt;"));
  assert.ok(sent[0].html.includes("/tugas-individu.html"));
  assert.ok(sent[0].text.includes("390x844"));
});

test("POST /api/feedback accepts optional valid PNG screenshot attachment and rejects spoofed/oversized files", async () => {
  const sent = [];
  const app = makeTestApp({
    env: { FEEDBACK_TO_EMAIL: "dev-override@gmail.com" },
    mailer: {
      isEmailConfigured: () => true,
      async sendEmail(payload) {
        sent.push(payload);
        return { sent: true, provider: "smtp" };
      },
    },
  });

  await withServer(app, async (baseUrl) => {
    // 1. Valid PNG upload
    const okForm = new FormData();
    okForm.append("kategori", "saran");
    okForm.append("subjek", "Tambah mode fokus");
    okForm.append("pesan", "Boleh ditambah mode fokus pomodoro untuk tugas individu ya.");
    okForm.append("screenshot", new Blob([PNG_BYTES], { type: "image/png" }), "bukti.png");

    const okRes = await fetch(`${baseUrl}/api/feedback`, { method: "POST", body: okForm });
    assert.equal(okRes.status, 200);
    assert.equal(sent.length, 1);
    assert.equal(sent[0].to, "dev-override@gmail.com");
    assert.equal(sent[0].subject, "[KontribusiQ][SARAN] Tambah mode fokus");
    assert.equal(sent[0].attachments.length, 1);
    assert.equal(sent[0].attachments[0].contentType, "image/png");
    assert.deepEqual(sent[0].attachments[0].content, PNG_BYTES);

    // 2. Spoofed file (plain text masquerading as image/png)
    const badForm = new FormData();
    badForm.append("kategori", "bug");
    badForm.append("subjek", "Tes file palsu");
    badForm.append("pesan", "Mencoba upload file teks berkedok png.");
    badForm.append("screenshot", new Blob(["not a real png"], { type: "image/png" }), "fake.png");

    const badRes = await fetch(`${baseUrl}/api/feedback`, { method: "POST", body: badForm });
    assert.equal(badRes.status, 400);
    const badBody = await badRes.json();
    assert.match(badBody.error, /PNG, JPG, atau WEBP/i);

    // 3. Oversized file (> 2 MB)
    const bigForm = new FormData();
    bigForm.append("kategori", "kritik");
    bigForm.append("subjek", "File terlalu besar");
    bigForm.append("pesan", "Mencoba upload gambar lebih dari dua megabyte.");
    bigForm.append("screenshot", new Blob([Buffer.concat([PNG_BYTES, Buffer.alloc(2 * 1024 * 1024)])], { type: "image/png" }), "big.png");

    const bigRes = await fetch(`${baseUrl}/api/feedback`, { method: "POST", body: bigForm });
    assert.equal(bigRes.status, 400);
    const bigBody = await bigRes.json();
    assert.match(bigBody.error, /maksimal 2 MB/i);
  });
});

test("POST /api/feedback validates fields, handles unconfigured mailer, and enforces rate limit", async () => {
  // Unconfigured mailer -> 503
  const unconfApp = makeTestApp({
    mailer: { isEmailConfigured: () => false, sendEmail: async () => ({ sent: false, reason: "unconfigured" }) },
  });
  await withServer(unconfApp, async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "lainnya", subjek: "Halo dev", pesan: "Pesan cukup panjang untuk diuji." }),
    });
    assert.equal(res.status, 503);
  });

  // Validation + rate limit (max 5/hour)
  const app = makeTestApp({
    mailer: { isEmailConfigured: () => true, sendEmail: async () => ({ sent: true }) },
  });
  await withServer(app, async (baseUrl) => {
    // 1. Invalid category (still counts against rate limit)
    const invRes = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "ngawur", subjek: "Tes", pesan: "Detail panjang cukup." }),
    });
    assert.equal(invRes.status, 400);

    // 2..5 valid requests
    for (let i = 0; i < 4; i++) {
      const ok = await fetch(`${baseUrl}/api/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kategori: "saran", subjek: `Saran #${i + 1}`, pesan: "Detail saran yang cukup panjang." }),
      });
      assert.equal(ok.status, 200);
    }

    // 6th request in same hour -> 429
    const limited = await fetch(`${baseUrl}/api/feedback`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kategori: "saran", subjek: "Spam", pesan: "Seharusnya ditolak oleh rate limiter." }),
    });
    assert.equal(limited.status, 429);
  });
});
