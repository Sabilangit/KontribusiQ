process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const test = require("node:test");
const bcrypt = require("bcryptjs");
const authRouter = require("../routes/auth");
const { createGoogleAuth, safeNextPath, GOOGLE_TOKEN_URL, GOOGLE_JWKS_URL } = require("../lib/google-auth");
const { createRequireLogin } = require("../lib/auth-middleware");
const { createAppLimiters, createMemoryRateLimitStore } = require("../lib/rate-limit");
const { createMockStore, createMemoryApp, listen, createAgent } = require("./mock-store.helper");

const CLIENT_ID = "test-client-id.apps.googleusercontent.com";
const CLIENT_SECRET = "test-client-secret";
const PASSWORD_HASH = bcrypt.hashSync("Password123", 10);

let keyPairPromise = null;
function getKeyPair() {
  if (!keyPairPromise) {
    keyPairPromise = (async () => {
      const jose = await import("jose");
      const { publicKey, privateKey } = await jose.generateKeyPair("RS256", { extractable: true });
      const publicJwk = await jose.exportJWK(publicKey);
      publicJwk.kid = "test-key-1";
      publicJwk.alg = "RS256";
      publicJwk.use = "sig";
      return { jose, privateKey, publicJwk };
    })();
  }
  return keyPairPromise;
}

async function signIdToken({ nonce, ...overrides } = {}) {
  const { jose, privateKey } = await getKeyPair();
  const claims = {
    email: "baru@gmail.com",
    email_verified: true,
    name: "Pengguna Baru",
    nonce,
    ...overrides,
  };
  const iss = claims.iss || "https://accounts.google.com";
  const aud = claims.aud || CLIENT_ID;
  const sub = claims.sub || "google-sub-1";
  delete claims.iss;
  delete claims.aud;
  delete claims.sub;
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "test-key-1" })
    .setIssuer(iss)
    .setAudience(aud)
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(privateKey);
}

async function createHarness(t, { initial = {}, googleEnabled = true, emailConfigured = true } = {}) {
  const { publicJwk } = await getKeyPair();
  const sentEmails = [];
  const tokenRequests = [];
  const mock = { idToken: null, tokenStatus: 200 };
  const fetchImpl = async (url, options = {}) => {
    const href = String(url);
    if (href === GOOGLE_JWKS_URL) {
      return new Response(JSON.stringify({ keys: [publicJwk] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    if (href === GOOGLE_TOKEN_URL) {
      tokenRequests.push(new URLSearchParams(String(options.body || "")));
      if (mock.tokenStatus !== 200) {
        return new Response(JSON.stringify({ error: "invalid_grant" }), {
          status: mock.tokenStatus,
          headers: { "content-type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ id_token: mock.idToken, token_type: "Bearer" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }
    throw new Error(`URL mock tidak dikenal: ${href}`);
  };
  const store = createMockStore(initial);
  const limiters = createAppLimiters({ store: createMemoryRateLimitStore() });
  const requireLogin = createRequireLogin({ get: store.get });
  const mailer = {
    isEmailConfigured: () => emailConfigured,
    async sendEmail(message) {
      sentEmails.push(message);
      return { sent: true };
    },
  };
  const googleAuth = googleEnabled
    ? createGoogleAuth({ clientId: CLIENT_ID, clientSecret: CLIENT_SECRET, fetchImpl })
    : null;
  const app = createMemoryApp((a) => {
    a.use("/api", authRouter.createRouter({ ...store, requireLogin, limiters, mailer, googleAuth }));
  });
  const baseUrl = await listen(t, app);
  return { store, baseUrl, sentEmails, tokenRequests, mock };
}

async function mulaiGoogle(agent, next) {
  const path = next ? `/api/auth/google?next=${encodeURIComponent(next)}` : "/api/auth/google";
  const res = await agent(path);
  assert.equal(res.status, 302);
  await res.text();
  return new URL(res.headers.get("location"));
}

async function callbackGoogle(harness, agent, authUrl, claimOverrides = {}, { state, code = "code-1" } = {}) {
  harness.mock.idToken = await signIdToken({
    nonce: authUrl.searchParams.get("nonce"),
    ...claimOverrides,
  });
  const query = new URLSearchParams({
    code,
    state: state === undefined ? authUrl.searchParams.get("state") : state,
  });
  const res = await agent(`/api/auth/google/callback?${query}`);
  await res.text();
  return res;
}

function userLama(overrides = {}) {
  return {
    id: 1,
    nama: "Pengguna Lama",
    email: "lama@gmail.com",
    password_hash: PASSWORD_HASH,
    role: "mahasiswa",
    status: "aktif",
    email_verified: true,
    session_version: 1,
    created_at: "2026-01-01 00:00:00",
    ...overrides,
  };
}

test("feature flag mati: config false dan endpoint Google 503 rapi", async (t) => {
  const harness = await createHarness(t, { googleEnabled: false });
  const agent = createAgent(harness.baseUrl);

  const config = await agent("/api/auth/config");
  assert.equal(config.status, 200);
  assert.deepEqual(await config.json(), { google_login: false });

  const start = await agent("/api/auth/google");
  assert.equal(start.status, 503);
  assert.match((await start.json()).error, /belum tersedia/);

  const callback = await agent("/api/auth/google/callback?code=x&state=y");
  assert.equal(callback.status, 503);
});

test("start redirect ke Google dengan PKCE S256, state, nonce, prompt, dan scope", async (t) => {
  const harness = await createHarness(t);
  const agent = createAgent(harness.baseUrl);

  const config = await agent("/api/auth/config");
  const configText = await config.text();
  assert.deepEqual(JSON.parse(configText), { google_login: true });
  assert.ok(!configText.includes(CLIENT_SECRET));
  assert.ok(!configText.includes(CLIENT_ID));

  const url = await mulaiGoogle(agent, "/proyek");
  assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(url.searchParams.get("client_id"), CLIENT_ID);
  assert.equal(url.searchParams.get("response_type"), "code");
  assert.equal(url.searchParams.get("scope"), "openid email profile");
  assert.equal(url.searchParams.get("prompt"), "select_account");
  assert.equal(url.searchParams.get("code_challenge_method"), "S256");
  assert.ok(url.searchParams.get("code_challenge"));
  assert.ok(url.searchParams.get("state"));
  assert.ok(url.searchParams.get("nonce"));
  assert.ok(url.searchParams.get("redirect_uri").endsWith("/api/auth/google/callback"));
});

test("safeNextPath hanya menerima path internal yang dikenal", () => {
  assert.equal(safeNextPath("/dashboard"), "/dashboard");
  assert.equal(safeNextPath("/proyek/12?tab=tugas"), "/proyek/12?tab=tugas");
  assert.equal(safeNextPath("https://evil.example"), "/dashboard");
  assert.equal(safeNextPath("//evil.example"), "/dashboard");
  assert.equal(safeNextPath("/\\evil.example"), "/dashboard");
  assert.equal(safeNextPath("/masuk"), "/dashboard");
  assert.equal(safeNextPath(""), "/dashboard");
  assert.equal(safeNextPath(null), "/dashboard");
});

test("state salah ditolak sebelum tukar code; callback tidak bisa diulang", async (t) => {
  const harness = await createHarness(t);
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);

  const salah = await callbackGoogle(harness, agent, url, {}, { state: "state-palsu" });
  assert.equal(salah.status, 302);
  assert.equal(salah.headers.get("location"), "/masuk?google=gagal");
  assert.equal(harness.tokenRequests.length, 0);
  assert.equal(await harness.store.find("users", [["email", "==", "baru@gmail.com"]]), null);

  // State yang benar pun sudah hangus karena percobaan di atas memakainya.
  const ulang = await callbackGoogle(harness, agent, url);
  assert.equal(ulang.headers.get("location"), "/masuk?google=gagal");
  assert.equal(harness.tokenRequests.length, 0);
});

test("nonce, aud, iss salah dan email_verified false semuanya ditolak", async (t) => {
  const skenario = [
    { nonce: "nonce-palsu" },
    { aud: "client-lain" },
    { iss: "https://penyerang.example" },
    { email_verified: false },
  ];
  for (const overrides of skenario) {
    const harness = await createHarness(t);
    const agent = createAgent(harness.baseUrl);
    const url = await mulaiGoogle(agent);
    const res = await callbackGoogle(harness, agent, url, overrides);
    assert.equal(res.status, 302, JSON.stringify(overrides));
    assert.equal(res.headers.get("location"), "/masuk?google=gagal");
    assert.equal(await harness.store.find("users", [["email", "==", "baru@gmail.com"]]), null);
    assert.equal((await agent("/api/me")).status, 401);
  }
});

test("penukaran code gagal di Google: redirect gagal tanpa detail error", async (t) => {
  const harness = await createHarness(t);
  harness.mock.tokenStatus = 400;
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url);
  assert.equal(res.headers.get("location"), "/masuk?google=gagal");
  assert.equal(await harness.store.find("users", [["email", "==", "baru@gmail.com"]]), null);
});

test("email baru menjadi mahasiswa aktif; password diatur pertama kali dari profil", async (t) => {
  const harness = await createHarness(t);
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent, "/proyek");
  const res = await callbackGoogle(harness, agent, url);
  assert.equal(res.status, 302);
  assert.equal(res.headers.get("location"), "/proyek");

  // Code verifier yang dikirim cocok dengan code_challenge saat start.
  assert.equal(harness.tokenRequests.length, 1);
  const tokenBody = harness.tokenRequests[0];
  assert.equal(tokenBody.get("grant_type"), "authorization_code");
  assert.equal(tokenBody.get("client_secret"), CLIENT_SECRET);
  const challenge = crypto
    .createHash("sha256")
    .update(tokenBody.get("code_verifier"))
    .digest("base64url");
  assert.equal(challenge, url.searchParams.get("code_challenge"));

  const me = await (await agent("/api/me")).json();
  assert.equal(me.user.role, "mahasiswa");
  assert.equal(me.user.nama, "Pengguna Baru");
  assert.equal(me.user.email_verified, true);
  assert.equal(me.user.has_password, false);
  assert.equal(me.user.google_linked, true);

  const stored = await harness.store.get("users", me.user.id);
  assert.equal(stored.google_sub, "google-sub-1");
  assert.equal(stored.auth_provider, "google");
  assert.equal(stored.status, "aktif");
  assert.ok(!("password_hash" in stored));
  assert.deepEqual(
    await harness.store.get("_unique_users", Buffer.from("baru@gmail.com").toString("base64url")),
    { id: me.user.id }
  );
  assert.deepEqual(
    await harness.store.get("_unique_users_google", Buffer.from("google-sub-1").toString("base64url")),
    { id: me.user.id }
  );

  // Ganti email sebelum punya password: pesan jelas, bukan crash.
  const gantiEmail = await agent("/api/profile/email", {
    method: "PATCH",
    body: { email_baru: "lain@gmail.com", password: "apa saja" },
  });
  assert.equal(gantiEmail.status, 400);
  assert.match((await gantiEmail.json()).error, /Atur password dulu/);

  // Login password user Google-only: 401 normal.
  const orangLain = createAgent(harness.baseUrl);
  const loginPassword = await orangLain("/api/login", {
    method: "POST",
    body: { email: "baru@gmail.com", password: "Password123" },
  });
  assert.equal(loginPassword.status, 401);

  // Atur password pertama kali tanpa password lama, lalu dual-login jalan.
  const atur = await agent("/api/password", {
    method: "PATCH",
    body: { password_baru: "PasswordBaru123" },
  });
  assert.equal(atur.status, 200);
  assert.equal((await harness.store.get("users", me.user.id)).auth_provider, "password+google");
  assert.equal((await agent("/api/logout", { method: "POST" })).status, 200);
  const loginLagi = await agent("/api/login", {
    method: "POST",
    body: { email: "baru@gmail.com", password: "PasswordBaru123" },
  });
  assert.equal(loginLagi.status, 200);
});

test("tujuan sesudah login di luar whitelist jatuh ke /dashboard", async (t) => {
  const harness = await createHarness(t);
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent, "https://evil.example/curi");
  const res = await callbackGoogle(harness, agent, url);
  assert.equal(res.headers.get("location"), "/dashboard");
});

test("penautan akun lama belum terverifikasi: role tetap, sesi lama mati, email notifikasi terkirim", async (t) => {
  const harness = await createHarness(t, {
    initial: {
      users: {
        1: userLama({ role: "admin", email_verified: false, session_version: 3 }),
      },
      _meta: { counter_users: { value: 1 } },
      _unique_users: { [Buffer.from("lama@gmail.com").toString("base64url")]: { id: 1 } },
    },
  });

  const sesiLama = createAgent(harness.baseUrl);
  assert.equal(
    (await sesiLama("/api/login", { method: "POST", body: { email: "lama@gmail.com", password: "Password123" } })).status,
    200
  );
  assert.equal((await sesiLama("/api/me")).status, 200);

  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, {
    email: "lama@gmail.com",
    name: "Nama Google Berbeda",
  });
  assert.equal(res.headers.get("location"), "/dashboard");
  assert.equal((await agent("/api/me")).status, 200);

  const stored = await harness.store.get("users", 1);
  assert.equal(stored.role, "admin");
  assert.equal(stored.nama, "Pengguna Lama");
  assert.equal(stored.google_sub, "google-sub-1");
  assert.equal(stored.auth_provider, "password+google");
  assert.equal(stored.email_verified, true);
  assert.equal(stored.session_version, 4);

  // Sesi password lama mati, sesi Google baru hidup.
  assert.equal((await sesiLama("/api/me")).status, 401);

  assert.equal(harness.sentEmails.length, 1);
  assert.equal(harness.sentEmails[0].to, "lama@gmail.com");
  assert.match(harness.sentEmails[0].subject, /ditautkan/);

  // Password lama tetap bisa dipakai berdampingan.
  const dual = createAgent(harness.baseUrl);
  assert.equal(
    (await dual("/api/login", { method: "POST", body: { email: "lama@gmail.com", password: "Password123" } })).status,
    200
  );
});

test("penautan akun lama terverifikasi tidak menaikkan session_version dan tanpa email", async (t) => {
  const harness = await createHarness(t, {
    initial: {
      users: { 1: userLama({ role: "dosen", email_verified: true, session_version: 2 }) },
      _meta: { counter_users: { value: 1 } },
      _unique_users: { [Buffer.from("lama@gmail.com").toString("base64url")]: { id: 1 } },
    },
  });
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, { email: "lama@gmail.com" });
  assert.equal(res.headers.get("location"), "/dashboard");

  const stored = await harness.store.get("users", 1);
  assert.equal(stored.role, "dosen");
  assert.equal(stored.google_sub, "google-sub-1");
  assert.equal(stored.session_version, 2);
  assert.equal(harness.sentEmails.length, 0);
});

test("penautan saat email mati tetap berhasil tanpa mengirim notifikasi", async (t) => {
  const harness = await createHarness(t, {
    emailConfigured: false,
    initial: {
      users: { 1: userLama({ email_verified: false, session_version: 1 }) },
      _meta: { counter_users: { value: 1 } },
      _unique_users: { [Buffer.from("lama@gmail.com").toString("base64url")]: { id: 1 } },
    },
  });
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, { email: "lama@gmail.com" });
  assert.equal(res.headers.get("location"), "/dashboard");
  assert.equal(harness.sentEmails.length, 0);
  assert.equal((await harness.store.get("users", 1)).session_version, 2);
});

test("akun nonaktif ditolak dan tidak ditautkan", async (t) => {
  const harness = await createHarness(t, {
    initial: {
      users: {
        1: userLama({ status: "nonaktif" }),
        2: userLama({
          id: 2,
          email: "tertua@gmail.com",
          status: "nonaktif",
          google_sub: "google-sub-2",
          auth_provider: "google",
        }),
      },
      _meta: { counter_users: { value: 2 } },
    },
  });

  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, { email: "lama@gmail.com" });
  assert.equal(res.headers.get("location"), "/masuk?nonaktif=1");
  assert.equal((await harness.store.get("users", 1)).google_sub, undefined);
  assert.equal((await agent("/api/me")).status, 401);

  const agent2 = createAgent(harness.baseUrl);
  const url2 = await mulaiGoogle(agent2);
  const res2 = await callbackGoogle(harness, agent2, url2, {
    email: "tertua@gmail.com",
    sub: "google-sub-2",
  });
  assert.equal(res2.headers.get("location"), "/masuk?nonaktif=1");
});

test("email yang sudah tertaut ke akun Google lain ditolak", async (t) => {
  const harness = await createHarness(t, {
    initial: {
      users: { 1: userLama({ google_sub: "google-sub-lain", auth_provider: "password+google" }) },
      _meta: { counter_users: { value: 1 } },
    },
  });
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, { email: "lama@gmail.com" });
  assert.equal(res.headers.get("location"), "/masuk?google=gagal");
  assert.equal((await harness.store.get("users", 1)).google_sub, "google-sub-lain");
});

test("login Google berikutnya ditemukan lewat google_sub walau email berubah", async (t) => {
  const harness = await createHarness(t, {
    initial: {
      users: {
        1: userLama({
          email: "sudah-ganti@gmail.com",
          google_sub: "google-sub-1",
          auth_provider: "password+google",
        }),
      },
      _meta: { counter_users: { value: 1 } },
    },
  });
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  const res = await callbackGoogle(harness, agent, url, { email: "lama@gmail.com" });
  assert.equal(res.headers.get("location"), "/dashboard");
  const me = await (await agent("/api/me")).json();
  assert.equal(me.user.id, 1);
  assert.equal(me.user.email, "sudah-ganti@gmail.com");
});

test("lupa password user Google-only membuat password lewat tautan email", async (t) => {
  const harness = await createHarness(t);
  const agent = createAgent(harness.baseUrl);
  const url = await mulaiGoogle(agent);
  await callbackGoogle(harness, agent, url);
  await agent("/api/logout", { method: "POST" });

  const lupa = await agent("/api/forgot-password", {
    method: "POST",
    body: { email: "baru@gmail.com" },
  });
  assert.equal(lupa.status, 200);
  assert.equal(harness.sentEmails.length, 1);
  const token = harness.sentEmails[0].text.match(/token=([a-f0-9]{64})/)[1];

  const reset = await agent("/api/reset-password", {
    method: "POST",
    body: { token, password_baru: "PasswordDariEmail123" },
  });
  assert.equal(reset.status, 200);

  const stored = await harness.store.find("users", [["email", "==", "baru@gmail.com"]]);
  assert.equal(stored.auth_provider, "password+google");
  const login = await agent("/api/login", {
    method: "POST",
    body: { email: "baru@gmail.com", password: "PasswordDariEmail123" },
  });
  assert.equal(login.status, 200);
});
