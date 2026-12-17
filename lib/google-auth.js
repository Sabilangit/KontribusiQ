const crypto = require("crypto");
const { isValidEmail } = require("./security");

// Login dengan Google lewat OAuth 2.0 / OpenID Connect server-side langsung
// ke Google (bukan Firebase Auth). Server menukar authorization code di
// endpoint token Google lalu memverifikasi id_token terhadap JWKS Google
// memakai jose; tidak ada SDK Google di browser dan CSP tidak dilonggarkan.
const GOOGLE_AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URL = "https://www.googleapis.com/oauth2/v3/certs";
// Google menerbitkan id_token dengan salah satu dari dua bentuk issuer ini.
const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const GOOGLE_SCOPE = "openid email profile";
const TOKEN_TIMEOUT_MS = 10 * 1000;

// Tujuan sesudah login hanya boleh path internal yang dikenal aplikasi
// (anti open-redirect). Query dipertahankan, fragmen dibuang.
const ALLOWED_NEXT_PATHS = new Set([
  "/dashboard",
  "/proyek",
  "/tugas-saya",
  "/tugas-individu",
  "/daftar-proyek",
  "/notifikasi",
  "/laporan",
  "/profil",
  "/panduan",
  "/admin",
  "/mata-kuliah",
  "/hak-akses",
]);
const PROJECT_DETAIL_NEXT = /^\/proyek\/[1-9]\d*$/;

function safeNextPath(raw, fallback = "/dashboard") {
  if (typeof raw !== "string") return fallback;
  const value = raw.trim();
  if (!value || value.length > 512) return fallback;
  // Harus path absolut internal: satu garis miring, tanpa backslash/kontrol.
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return fallback;
  if (/[\x00-\x1f\x7f]/.test(value)) return fallback;
  let parsed;
  try {
    parsed = new URL(value, "https://kontribusiq.internal");
  } catch {
    return fallback;
  }
  if (parsed.origin !== "https://kontribusiq.internal") return fallback;
  const pathname = parsed.pathname.replace(/\/+$/, "") || "/";
  if (!ALLOWED_NEXT_PATHS.has(pathname) && !PROJECT_DETAIL_NEXT.test(pathname)) return fallback;
  return pathname + parsed.search;
}

function randomToken(bytes = 32) {
  return crypto.randomBytes(bytes).toString("base64url");
}

function pkceChallenge(codeVerifier) {
  return crypto.createHash("sha256").update(codeVerifier).digest("base64url");
}

function timingSafeEqualString(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

let josePromise = null;
function loadJose() {
  // jose adalah paket ESM; muat lewat dynamic import agar tetap kompatibel
  // dengan CommonJS aplikasi ini pada Node >= 22.
  if (!josePromise) josePromise = import("jose");
  return josePromise;
}

function createGoogleAuth({
  clientId = "",
  clientSecret = "",
  fetchImpl = (...args) => fetch(...args),
  authorizationUrl = GOOGLE_AUTHORIZATION_URL,
  tokenUrl = GOOGLE_TOKEN_URL,
  jwksUrl = GOOGLE_JWKS_URL,
} = {}) {
  const cleanClientId = String(clientId || "").trim();
  const cleanClientSecret = String(clientSecret || "").trim();
  const enabled = Boolean(cleanClientId && cleanClientSecret);
  let remoteJwks = null;

  function buildAuthorizationUrl({ redirectUri, state, nonce, codeChallenge }) {
    const url = new URL(authorizationUrl);
    url.searchParams.set("client_id", cleanClientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", GOOGLE_SCOPE);
    url.searchParams.set("state", state);
    url.searchParams.set("nonce", nonce);
    url.searchParams.set("code_challenge", codeChallenge);
    url.searchParams.set("code_challenge_method", "S256");
    url.searchParams.set("prompt", "select_account");
    return url.toString();
  }

  async function exchangeCode({ code, codeVerifier, redirectUri }) {
    const body = new URLSearchParams({
      code,
      client_id: cleanClientId,
      client_secret: cleanClientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code_verifier: codeVerifier,
    });
    const response = await fetchImpl(tokenUrl, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: body.toString(),
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
    if (!response || !response.ok) {
      // Jangan sertakan isi respons Google ke error/log: bisa memuat detail
      // token yang tidak perlu bocor.
      throw new Error(`Penukaran code Google gagal (${response ? response.status : "tanpa respons"}).`);
    }
    const data = await response.json().catch(() => null);
    if (!data || typeof data.id_token !== "string" || !data.id_token) {
      throw new Error("Respons token Google tidak memuat id_token.");
    }
    return data.id_token;
  }

  async function verifyIdToken(idToken, { nonce } = {}) {
    const jose = await loadJose();
    if (!remoteJwks) {
      remoteJwks = jose.createRemoteJWKSet(new URL(jwksUrl), {
        [jose.customFetch]: fetchImpl,
        timeoutDuration: TOKEN_TIMEOUT_MS,
      });
    }
    // jwtVerify memeriksa signature JWKS, iss, aud, dan exp sekaligus.
    const { payload } = await jose.jwtVerify(idToken, remoteJwks, {
      issuer: GOOGLE_ISSUERS,
      audience: cleanClientId,
      algorithms: ["RS256"],
    });
    if (!timingSafeEqualString(String(payload.nonce || ""), String(nonce || ""))) {
      throw new Error("Nonce id_token Google tidak cocok.");
    }
    if (payload.email_verified !== true) {
      throw new Error("Email Google belum terverifikasi.");
    }
    const sub = typeof payload.sub === "string" ? payload.sub.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!sub || sub.length > 255 || !isValidEmail(email)) {
      throw new Error("Klaim id_token Google tidak lengkap.");
    }
    const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 100) : "";
    return { sub, email, name };
  }

  return { enabled, buildAuthorizationUrl, exchangeCode, verifyIdToken };
}

function createGoogleAuthFromEnv(env = process.env) {
  return createGoogleAuth({
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
  });
}

module.exports = {
  createGoogleAuth,
  createGoogleAuthFromEnv,
  safeNextPath,
  randomToken,
  pkceChallenge,
  timingSafeEqualString,
  GOOGLE_AUTHORIZATION_URL,
  GOOGLE_TOKEN_URL,
  GOOGLE_JWKS_URL,
};
