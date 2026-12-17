process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const express = require("express");
const authRouter = require("../routes/auth");
const adminRouter = require("../routes/admin-routes");
const FirestoreSessionStore = require("../lib/session-store");
const { Timestamp } = require("firebase-admin/firestore");
const { createRequireLogin, createAdminPageGuard } = require("../lib/auth-middleware");
const {
  createAppLimiters,
  createMemoryRateLimitStore,
  createFirestoreRateLimitStore,
  createRateLimiter,
  normalizeClientIp,
} = require("../lib/rate-limit");
const { securityHeadersMiddleware, csrfGuard, resolveSessionSecret, isBlockedStaticPath } = require("../lib/security");
const { createMockStore, createMemoryApp, listen, createAgent } = require("./mock-store.helper");
const { FRONTEND, readFrontend, readFrontendBuffer } = require("./test-support/frontend-source");

function rawHttpGet(baseUrl, rawPath) {
  const target = new URL(baseUrl);
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: target.hostname,
        port: target.port,
        path: rawPath,
        method: "GET",
      },
      (res) => {
        const chunks = [];
        res.on("data", (chunk) => chunks.push(chunk));
        res.on("end", () => resolve({ status: res.statusCode, text: Buffer.concat(chunks).toString("utf8") }));
      }
    );
    req.on("error", reject);
    req.end();
  });
}

test("register, login (async bcrypt), session revocation on password change, and /api/me status enforcement", async (t) => {
  const legacyHash = bcrypt.hashSync("PasswordLama123", 10);
  const store = createMockStore({
    users: {
      1: {
        id: 1,
        nama: "Budi",
        email: "budi@example.com",
        password_hash: legacyHash,
        role: "mahasiswa",
        status: "aktif",
        session_version: 1,
        created_at: "2026-01-01 00:00:00",
      },
      2: {
        id: 2,
        nama: "Nonaktif",
        email: "nonaktif@example.com",
        password_hash: legacyHash,
        role: "mahasiswa",
        status: "nonaktif",
        session_version: 1,
        created_at: "2026-01-01 00:00:00",
      },
    },
    _meta: { counter_users: { value: 2 } },
    _unique_users: {
      [Buffer.from("budi@example.com").toString("base64url")]: { id: 1 },
      [Buffer.from("nonaktif@example.com").toString("base64url")]: { id: 2 },
    },
  });
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = createRequireLogin({ get: store.get });
  const app = createMemoryApp((a) => {
    a.use("/api", csrfGuard);
    a.use("/api", authRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/admin", adminRouter.createRouter({ ...store, requireLogin }));
  });
  const baseUrl = await listen(t, app);

  // Deactivated user blocked at login
  const dev1 = createAgent(baseUrl);
  const deactLogin = await dev1("/api/login", {
    method: "POST",
    body: { email: "nonaktif@example.com", password: "PasswordLama123" },
  });
  assert.equal(deactLogin.status, 403);

  // Valid login across 2 devices
  const d1 = createAgent(baseUrl);
  const d2 = createAgent(baseUrl);
  assert.equal((await d1("/api/login", { method: "POST", body: { email: "budi@example.com", password: "PasswordLama123" } })).status, 200);
  assert.equal((await d2("/api/login", { method: "POST", body: { email: "budi@example.com", password: "PasswordLama123" } })).status, 200);

  // Password over 72 bytes rejected on registration & password change
  const regLong = await createAgent(baseUrl)("/api/register", {
    method: "POST",
    body: { nama: "Test", email: "long@example.com", password: "a".repeat(73) },
  });
  assert.equal(regLong.status, 400);

  // Password change revokes other session (d2) while keeping current session (d1) active
  const pwRes = await d1("/api/password", {
    method: "PATCH",
    body: { password_lama: "PasswordLama123", password_baru: "PasswordBaru123" },
  });
  assert.equal(pwRes.status, 200);
  assert.equal((await d1("/api/me")).status, 200);
  assert.equal((await d2("/api/me")).status, 401);

  // Deactivating active user revokes their session on /api/me too
  await store.update("users", 1, { status: "nonaktif", session_version: 3 });
  assert.equal((await d1("/api/me")).status, 401);

  // Active status=nonaktif with matching version returns 403 on /api/me
  await store.update("users", 1, { status: "aktif", session_version: 3 });
  assert.equal((await d1("/api/login", { method: "POST", body: { email: "budi@example.com", password: "PasswordBaru123" } })).status, 200);
  await store.update("users", 1, { status: "nonaktif" });
  assert.equal((await d1("/api/me")).status, 403);

  // Register valid new account
  const reg = createAgent(baseUrl);
  const regRes = await reg("/api/register", {
    method: "POST",
    body: { nama: "Sari", email: "Sari@Example.com", password: "Password123" },
  });
  assert.equal(regRes.status, 201);
  const regJson = await regRes.json();
  assert.equal(regJson.user.role, "mahasiswa");
  assert.equal(regJson.user.email, "sari@example.com");
});

test("rate limiter enforces 429 Retry-After and fails closed 503 when storage errors", async (t) => {
  const store = createMemoryRateLimitStore();
  const failingStore = {
    async increment() {
      throw new Error("Firestore unavailable");
    },
  };
  const app = express();
  app.post("/limited", createRateLimiter({ name: "test", windowMs: 60000, max: 2, store, failClosed: true }), (req, res) => {
    res.json({ ok: true });
  });
  app.post("/broken", createRateLimiter({ name: "broken", windowMs: 60000, max: 5, store: failingStore, failClosed: true }), (req, res) => {
    res.json({ ok: true });
  });
  const baseUrl = await listen(t, app);

  assert.equal((await fetch(`${baseUrl}/limited`, { method: "POST" })).status, 200);
  assert.equal((await fetch(`${baseUrl}/limited`, { method: "POST" })).status, 200);
  const blocked = await fetch(`${baseUrl}/limited`, { method: "POST" });
  assert.equal(blocked.status, 429);
  assert.ok(Number(blocked.headers.get("retry-after")) >= 1);

  const errRes = await fetch(`${baseUrl}/broken`, { method: "POST" });
  assert.equal(errRes.status, 503);
});

test("security headers, CSP, CSRF guard, empty request body handling, and static stray file blocking", async (t) => {
  const store = createMockStore();
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const app = createMemoryApp((a) => {
    a.use(securityHeadersMiddleware);
    a.use("/api", (req, res, next) => {
      res.setHeader("Cache-Control", "no-store");
      next();
    });
    a.use("/api", csrfGuard);
    a.use("/api", authRouter.createRouter({ ...store, limiters }));
    a.use((req, res, next) => {
      if (isBlockedStaticPath(req.path)) return res.status(404).end();
      next();
    });
    a.use(express.static(path.join(FRONTEND, "dist")));
  });
  const baseUrl = await listen(t, app);

  // Security headers & stray file block
  const home = await fetch(`${baseUrl}/masuk.html`);
  assert.equal(home.status, 200);
  assert.equal(home.headers.get("x-powered-by"), null);
  assert.equal(home.headers.get("x-frame-options"), "DENY");
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  assert.equal(home.headers.get("referrer-policy"), "strict-origin-when-cross-origin");
  const csp = home.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self'/);
  assert.doesNotMatch(csp, /script-src[^;]*unsafe-inline/);
  assert.match(csp, /style-src 'self' https:\/\/fonts\.googleapis\.com/);
  assert.doesNotMatch(csp, /style-src[^;]*unsafe-inline/);

  // JSON-LD script elements contain data, not executable inline JavaScript.
  // Satu-satunya skrip inline yang boleh ada adalah tema awal di head, dan
  // hash sha256 isinya wajib tercantum di CSP (bukan unsafe-inline).
  // Verify no other executable inline script or inline style= remains in frontend/*.html and no style: attr
  // in frontend/src/**/*.js, and verify password forms explicitly set method="post"
  const htmlFiles = fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"));
  assert.ok(htmlFiles.length > 0);
  for (const file of htmlFiles) {
    const content = readFrontend(file);
    for (const cocok of content.matchAll(/<script(?![^>]*\bsrc=)(?![^>]*\btype=["']application\/ld\+json["'])[^>]*>([\s\S]*?)<\/script>/gi)) {
      const hash = crypto.createHash("sha256").update(cocok[1]).digest("base64");
      assert.ok(csp.includes(`'sha256-${hash}'`), `${file} inline script hash must be in CSP`);
    }
    assert.doesNotMatch(content, /\bstyle\s*=/i, `${file} has inline style attribute`);
    if (["masuk.html", "daftar.html", "profil.html", "admin.html"].includes(file)) {
      assert.match(content, /<form[^>]+id="(authForm|formPassword|formDosen)"[^>]+method="post"/i, `${file} password form must specify method="post"`);
    }
  }
  const srcDir = path.join(FRONTEND, "src");
  const jsFiles = fs.readdirSync(srcDir, { recursive: true }).filter((f) => f.endsWith(".js"));
  assert.ok(jsFiles.length > 0);
  for (const file of jsFiles) {
    const content = fs.readFileSync(path.join(srcDir, file), "utf8");
    assert.doesNotMatch(content, /\bstyle\s*:/, `${file} sets inline style attribute`);
  }

  const blockedVariants = [
    "/namafile.txt",
    "/NAMAFILE.TXT",
    "/%6eamafile.txt",
    "/masuk.htm",
    "/MASUK.HTM",
    "/README.md",
    "/readme.md",
    "/%72eadme.md",
    "//namafile.txt",
    "//masuk.htm",
    "/./namafile.txt",
    "/%2e/namafile.txt",
    "/%2fnamafile.txt",
    "/%5cnamafile.txt",
    "/sub/../namafile.txt",
    "/namafile.txt/",
    "/namafile.txt?x=1",
    "/namafile.txt.",
    "/namafile.txt%20",
    "/%E0%A4%A",
    "/%ZZnamafile.txt",
  ];
  for (const variant of blockedVariants) {
    const res = await rawHttpGet(baseUrl, variant);
    assert.equal(res.status, 404, `Expected 404 for blocked path variant: ${variant}`);
    assert.equal(res.text, "", `Expected empty body for blocked path variant: ${variant}`);
  }
  // Confirm single-pass decode only (no double decoding) while still returning 404 from express.static
  assert.equal(isBlockedStaticPath("/%256eamafile.txt"), false);
  const doubleEncoded = await rawHttpGet(baseUrl, "/%256eamafile.txt");
  assert.equal(doubleEncoded.status, 404);
  assert.match(doubleEncoded.text, /Cannot GET \/%256eamafile\.txt/);

  const designCss = fs.readdirSync(path.join(FRONTEND, "dist", "css")).find((f) => /^design-[a-f0-9]{8}\.css$/.test(f));
  assert.ok(designCss, "CSS design ber-hash ada di dist");
  const allowedAssets = [
    "/",
    "/masuk.html",
    "/masuk.html?next=1",
    `/css/${designCss}`,
    "/favicon.svg",
    "/robots.txt",
  ];
  for (const asset of allowedAssets) {
    const res = await rawHttpGet(baseUrl, asset);
    assert.equal(res.status, 200, `Expected 200 for allowed asset: ${asset}`);
  }

  const meAnon = await fetch(`${baseUrl}/api/me`);
  assert.equal(meAnon.status, 401);
  assert.equal(meAnon.headers.get("cache-control"), "no-store");

  // Unknown email still executes timing-safe reject cleanly
  const unknownLogin = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: "tidakada@example.com", password: "Password123" }),
  });
  assert.equal(unknownLogin.status, 401);
  assert.equal(unknownLogin.headers.get("cache-control"), "no-store");

  // CSRF cross-origin / cross-site blocked
  const badOrigin = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { origin: "https://evil.example", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.com", password: "x" }),
  });
  assert.equal(badOrigin.status, 403);

  const badFetchSite = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "sec-fetch-site": "cross-site", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.com", password: "x" }),
  });
  assert.equal(badFetchSite.status, 403);

  const badSiblingSite = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "sec-fetch-site": "same-site", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.com", password: "x" }),
  });
  assert.equal(badSiblingSite.status, 403);

  const badReferer = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { referer: "https://evil.example/page", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.com", password: "x" }),
  });
  assert.equal(badReferer.status, 403);

  const sameOrigin = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { origin: baseUrl, "sec-fetch-site": "same-origin", "content-type": "application/json" },
    body: JSON.stringify({ email: "a@b.com", password: "x" }),
  });
  assert.equal(sameOrigin.status, 401);

  // Empty non-JSON body must NOT crash 500
  const emptyPost = await fetch(`${baseUrl}/api/register`, { method: "POST" });
  assert.equal(emptyPost.status, 400);
});

test("logout clears session, admin status/role changes revoke active sessions, and TTL stores write Timestamp", async (t) => {
  const hash = bcrypt.hashSync("Password123", 10);
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mhs", email: "m@x.com", password_hash: hash, role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Admin", email: "adm@x.com", password_hash: hash, role: "admin", status: "aktif", session_version: 1 },
    },
  });
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = createRequireLogin({ get: store.get });
  const app = createMemoryApp((a) => {
    a.use("/api", authRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use("/api/admin", adminRouter.createRouter({ ...store, requireLogin }));
  });
  const baseUrl = await listen(t, app);

  const mhs = createAgent(baseUrl);
  const adm = createAgent(baseUrl);
  assert.equal((await mhs("/api/login", { method: "POST", body: { email: "m@x.com", password: "Password123" } })).status, 200);
  assert.equal((await adm("/api/login", { method: "POST", body: { email: "adm@x.com", password: "Password123" } })).status, 200);

  // Admin status -> nonaktif revokes Mhs session
  assert.equal((await adm("/api/admin/users/1/status", { method: "PATCH", body: { status: "nonaktif" } })).status, 200);
  assert.equal((await mhs("/api/me")).status, 401);

  // Reactivate, re-login, then admin role -> dosen revokes Mhs session
  assert.equal((await adm("/api/admin/users/1/status", { method: "PATCH", body: { status: "aktif" } })).status, 200);
  assert.equal((await mhs("/api/login", { method: "POST", body: { email: "m@x.com", password: "Password123" } })).status, 200);
  assert.equal((await adm("/api/admin/users/1/role", { method: "PATCH", body: { role: "dosen" } })).status, 200);
  assert.equal((await mhs("/api/me")).status, 401);

  // Logout destroys session cleanly
  assert.equal((await adm("/api/logout", { method: "POST" })).status, 200);
  assert.equal((await adm("/api/me")).status, 401);

  // FirestoreSessionStore writes Timestamp even without cookie.expires and deletes expired docs atomically on get()
  const docs = new Map();
  let deleted = false;
  let onBeforeTxGet = null;
  const fakeDb = {
    collection: () => ({
      doc: (id) => ({
        async set(val) { docs.set(id, val); },
        async get() {
          const d = docs.get(id);
          return d
            ? { exists: true, data: () => d, ref: { async delete() { deleted = true; docs.delete(id); } } }
            : { exists: false };
        },
        async delete() { deleted = true; docs.delete(id); },
      }),
    }),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        async get(ref) {
          if (onBeforeTxGet) {
            const hook = onBeforeTxGet;
            onBeforeTxGet = null;
            await hook();
          }
          return ref.get();
        },
        set(ref, val) { writes.push(() => ref.set(val)); },
        delete(ref) { writes.push(() => ref.delete()); },
      };
      const out = await fn(tx);
      for (const w of writes) await w();
      return out;
    },
  };
  const sessStore = new FirestoreSessionStore(fakeDb);
  await new Promise((resolve, reject) => sessStore.set("s1", { userId: 9, cookie: { originalMaxAge: -5 } }, (e) => (e ? reject(e) : resolve())));
  assert.ok(docs.get("s1").expiresAt instanceof Timestamp);
  assert.ok(docs.get("s1").expiresAt.toMillis() > Date.now());

  docs.set("expired", { session: { userId: 9 }, expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  const expiredVal = await new Promise((resolve, reject) => sessStore.get("expired", (e, v) => (e ? reject(e) : resolve(v))));
  assert.equal(expiredVal, null);
  assert.equal(deleted, true);

  // Concurrent refresh race: if set() refreshes expiresAt before get()'s deletion tx reads, get() preserves and returns fresh session
  deleted = false;
  docs.set("race", { session: { userId: 10, ver: 1 }, expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  onBeforeTxGet = async () => {
    docs.set("race", { session: { userId: 10, ver: 2 }, expiresAt: Timestamp.fromMillis(Date.now() + 60000) });
  };
  const racedVal = await new Promise((resolve, reject) => sessStore.get("race", (e, v) => (e ? reject(e) : resolve(v))));
  assert.deepEqual(racedVal, { userId: 10, ver: 2 });
  assert.equal(deleted, false);

  // FirestoreRateLimitStore validates inputs, handles corrupted counts, writes Timestamp, and ignores expired count
  const rlStore = createFirestoreRateLimitStore(fakeDb);
  await assert.rejects(() => rlStore.increment("", 60000), /Key rate limiter tidak valid/);
  await assert.rejects(() => rlStore.increment("k1", 0), /windowMs/);

  const first = await rlStore.increment("k1", 60000);
  assert.equal(first.count, 1);
  const savedKey = [...docs.keys()].find((k) => !["s1", "expired", "race"].includes(k));
  assert.ok(docs.get(savedKey).expiresAt instanceof Timestamp);
  docs.set(savedKey, { count: -99, expiresAt: Timestamp.fromMillis(Date.now() + 60000) });
  assert.equal((await rlStore.increment("k1", 60000)).count, 1);
  docs.set(savedKey, { count: "corrupt", expiresAt: Timestamp.fromMillis(Date.now() + 60000) });
  assert.equal((await rlStore.increment("k1", 60000)).count, 1);
  docs.set(savedKey, { count: 99, expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
  const afterExpiry = await rlStore.increment("k1", 60000);
  assert.equal(afterExpiry.count, 1);

  // createRateLimiter validates config and fails closed 503 when keyGenerator throws or store returns invalid shape
  assert.throws(() => createRateLimiter({ name: "bad", windowMs: 0, max: 5 }), /windowMs/);
  assert.throws(() => createRateLimiter({ name: "bad", windowMs: 1000, max: 0 }), /max/);
  const edgeApp = express();
  edgeApp.post("/bad-key", createRateLimiter({
    name: "badkey", windowMs: 1000, max: 5, store: createMemoryRateLimitStore(), failClosed: true,
    keyGenerator() { throw new Error("boom"); },
  }), (req, res) => res.json({ ok: true }));
  edgeApp.post("/bad-resp", createRateLimiter({
    name: "badresp", windowMs: 1000, max: 5, failClosed: true,
    store: { async increment() { return { count: NaN, resetAt: 0 }; } },
  }), (req, res) => res.json({ ok: true }));
  const edgeBase = await listen(t, edgeApp);
  assert.equal((await fetch(`${edgeBase}/bad-key`, { method: "POST" })).status, 503);
  assert.equal((await fetch(`${edgeBase}/bad-resp`, { method: "POST" })).status, 503);
});

test("resolveSessionSecret rejects missing/weak/default secrets in production", () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.SESSION_SECRET;
  try {
    process.env.NODE_ENV = "production";
    delete process.env.SESSION_SECRET;
    assert.throws(() => resolveSessionSecret(), /SESSION_SECRET wajib/);

    process.env.SESSION_SECRET = "ganti-ini-nanti-untuk-produksi";
    assert.throws(() => resolveSessionSecret(), /SESSION_SECRET wajib/);

    process.env.SESSION_SECRET = "short";
    assert.throws(() => resolveSessionSecret(), /SESSION_SECRET wajib/);

    process.env.SESSION_SECRET = "a".repeat(32);
    assert.equal(resolveSessionSecret(), "a".repeat(32));
  } finally {
    process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.SESSION_SECRET;
    else process.env.SESSION_SECRET = prevSecret;
  }
});

test("Security regressions: CSRF cookie guard, admin HTML guard, IPv6/email rate limit, doc reuse, and type confusion", async (t) => {
  const hash = bcrypt.hashSync("Password123", 10);
  const store = createMockStore({
    users: {
      1: { id: 1, nama: "Mhs", email: "m@x.com", password_hash: hash, role: "mahasiswa", status: "aktif", session_version: 1 },
      2: { id: 2, nama: "Admin", email: "adm@x.com", password_hash: hash, role: "admin", status: "aktif", session_version: 1 },
    },
  });
  const rlMem = createMemoryRateLimitStore();
  const baseLimiters = createAppLimiters({ store: rlMem });
  const limiters = {
    ...baseLimiters,
    loginEmailGlobal: createRateLimiter({
      name: "login_email_test",
      windowMs: 60000,
      max: 2,
      keyGenerator: (req) => (typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "_"),
      store: rlMem,
    }),
  };
  const requireLogin = createRequireLogin({ get: store.get });
  const app = createMemoryApp((a) => {
    a.set("trust proxy", 1);
    a.use("/api", csrfGuard);
    a.use("/api", authRouter.createRouter({ ...store, requireLogin, limiters }));
    a.use(createAdminPageGuard({ get: store.get }));
    a.get("/admin.html", (_req, res) => res.send("ADMIN_PAGE"));
  });
  const baseUrl = await listen(t, app);

  // L-2: Admin HTML route redirects unauthenticated & non-admin, serves active admin
  const anonAdmin = await fetch(`${baseUrl}/admin.html`, { redirect: "manual" });
  assert.equal(anonAdmin.status, 302);
  assert.equal(anonAdmin.headers.get("location"), "/masuk?lanjut=1");

  const mhsAgent = createAgent(baseUrl);
  assert.equal((await mhsAgent("/api/login", { method: "POST", body: { email: "m@x.com", password: "Password123" } })).status, 200);
  const mhsAdminPage = await mhsAgent("/admin.html");
  assert.equal(mhsAdminPage.status, 302);
  assert.equal(mhsAdminPage.headers.get("location"), "/dashboard");

  // NV-3: Cookie-bearing mutating request without Origin/Referer/X-Requested-With blocked 403; allowed with X-Requested-With: fetch
  const bareCookieFail = await mhsAgent("/api/profile", {
    method: "PATCH",
    headers: { origin: null },
    body: { nama: "Ubah" },
  });
  assert.equal(bareCookieFail.status, 403);
  const customHdrOk = await mhsAgent("/api/profile", {
    method: "PATCH",
    headers: { origin: null, "x-requested-with": "fetch" },
    body: { nama: "Ubah Nama" },
  });
  assert.equal(customHdrOk.status, 200);

  const admAgent = createAgent(baseUrl);
  assert.equal((await admAgent("/api/login", { method: "POST", body: { email: "adm@x.com", password: "Password123" } })).status, 200);
  const admPage = await admAgent("/admin.html");
  assert.equal(admPage.status, 200);
  assert.equal(admPage.headers.get("cache-control"), "no-store");

  // L-4: Type confusion inputs rejected cleanly without 500/503
  assert.equal(store.validId(true), null);
  assert.equal(store.validId([1]), null);
  const badJsonType = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: { toString: 1, valueOf: 1 }, password: "x" }),
  });
  assert.equal(badJsonType.status, 401);
  const badRegObj = await fetch(`${baseUrl}/api/register`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ nama: { nested: 1 }, email: "u@x.com", password: "Password123" }),
  });
  assert.equal(badRegObj.status, 400);

  // M-4: IPv6 /64 normalization & global per-email throttle across rotating IPs
  assert.equal(normalizeClientIp("2001:db8:abcd:1::1"), normalizeClientIp("2001:db8:abcd:1:ffff::2"));
  assert.equal(normalizeClientIp("::ffff:192.0.2.10"), "192.0.2.10");

  for (const ip of ["203.0.113.1", "203.0.113.2"]) {
    const r = await fetch(`${baseUrl}/api/login`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": ip },
      body: JSON.stringify({ email: "victim@x.com", password: "wrong" }),
    });
    assert.equal(r.status, 401);
  }
  const blockedDist = await fetch(`${baseUrl}/api/login`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.3" },
    body: JSON.stringify({ email: "victim@x.com", password: "wrong" }),
  });
  assert.equal(blockedDist.status, 429);

  // M-5: FirestoreRateLimitStore reuses 1 document per keyHash across time windows
  const rlDocs = new Map();
  const fakeRlDb = {
    collection: () => ({
      doc: (id) => ({
        async get() {
          const v = rlDocs.get(id);
          return v ? { exists: true, data: () => v } : { exists: false };
        },
        async set(v) { rlDocs.set(id, v); },
      }),
    }),
    async runTransaction(fn) {
      const writes = [];
      const tx = {
        get: (r) => r.get(),
        set: (r, v) => writes.push(() => r.set(v)),
      };
      const out = await fn(tx);
      for (const w of writes) await w();
      return out;
    },
  };
  const origNow = Date.now;
  try {
    Date.now = () => 100000;
    const rlStore = createFirestoreRateLimitStore(fakeRlDb);
    await rlStore.increment("keyA", 60000);
    await rlStore.increment("keyA", 60000);
    assert.equal(rlDocs.size, 1);
    const [docKey] = [...rlDocs.keys()];
    assert.equal(rlDocs.get(docKey).count, 2);

    Date.now = () => 200000; // Next window
    const nextWin = await rlStore.increment("keyA", 60000);
    assert.equal(nextWin.count, 1);
    assert.equal(rlDocs.size, 1);
  } finally {
    Date.now = origNow;
  }

  // M-6: Transactional password update revokes sessions atomically
  const pwUser = createAgent(baseUrl);
  assert.equal((await pwUser("/api/login", { method: "POST", body: { email: "m@x.com", password: "Password123" } })).status, 200);
  const [p1, p2] = await Promise.all([
    pwUser("/api/password", { method: "PATCH", body: { password_lama: "Password123", password_baru: "NewPass123" } }),
    pwUser("/api/password", { method: "PATCH", body: { password_lama: "Password123", password_baru: "NewPass123" } }),
  ]);
  assert.ok([p1.status, p2.status].includes(200));
});

test("login Google: rate limiter start per IP, config publik tanpa secret, tombol hanya dari flag", async (t) => {
  const store = createMockStore();
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  assert.equal(typeof limiters.googleAuthIp, "function");
  assert.equal(typeof limiters.googleCallbackIp, "function");
  const app = createMemoryApp((a) => {
    a.use(securityHeadersMiddleware);
    a.use("/api", authRouter.createRouter({ ...store, limiters, googleAuth: null }));
  });
  const baseUrl = await listen(t, app);
  const agent = createAgent(baseUrl);

  const config = await agent("/api/auth/config");
  assert.equal(config.status, 200);
  assert.deepEqual(await config.json(), { google_login: false });
  // CSP tidak dilonggarkan untuk Google: tidak ada domain Google di header.
  assert.doesNotMatch(config.headers.get("content-security-policy"), /accounts\.google|oauth2\.googleapis|www\.googleapis/);

  let lastStatus = 0;
  for (let i = 0; i < 21; i += 1) {
    const res = await agent("/api/auth/google");
    lastStatus = res.status;
    await res.text();
  }
  assert.equal(lastStatus, 429);

  const authForm = fs.readFileSync(
    path.join(FRONTEND, "src", "components", "AuthForm.svelte"),
    "utf8"
  );
  assert.match(authForm, /Masuk dengan Google/);
  assert.match(authForm, /\/api\/auth\/config/);
  assert.doesNotMatch(authForm, /GOOGLE_CLIENT_SECRET|GOOGLE_CLIENT_ID/);
});
