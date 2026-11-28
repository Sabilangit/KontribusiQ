const crypto = require("crypto");
const path = require("path");

const BLOCKED_STATIC_PATHS = new Set(["/namafile.txt", "/masuk.htm", "/readme.md"]);

function normalizeStaticPath(reqPath) {
  const raw = String(reqPath || "").split(/[?#]/, 1)[0];
  let decoded;
  try {
    // Decode satu kali saja agar perilaku konsisten dengan express.static tanpa double decoding.
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (decoded.includes("\0")) return null;
  const unified = decoded.replace(/\\/g, "/");
  const normalized = path.posix.normalize(unified.startsWith("/") ? unified : `/${unified}`);
  const withoutTrailingSlash = normalized.replace(/\/+$/, "") || "/";
  return withoutTrailingSlash.toLowerCase().replace(/[. ]+$/, "") || "/";
}

function isBlockedStaticPath(reqPath) {
  const canonical = normalizeStaticPath(reqPath);
  if (!canonical) return true;
  return BLOCKED_STATIC_PATHS.has(canonical);
}

const MIN_SECRET_LENGTH = 32;
const FORBIDDEN_SECRET = "ganti-ini-nanti-untuk-produksi";
let devSessionSecret = null;

function isSecureCookie() {
  if (process.env.COOKIE_SECURE === "true") return true;
  if (process.env.COOKIE_SECURE === "false") return false;
  return process.env.NODE_ENV === "production";
}

function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax",
    secure: isSecureCookie(),
    path: "/",
  };
}

function resolveSessionSecret() {
  const configured = process.env.SESSION_SECRET;
  const isProd = process.env.NODE_ENV === "production";

  if (isProd) {
    if (!configured || configured === FORBIDDEN_SECRET || configured.length < MIN_SECRET_LENGTH) {
      throw new Error(
        "SESSION_SECRET wajib diatur minimal 32 karakter dan tidak boleh memakai nilai bawaan di lingkungan produksi."
      );
    }
    return configured;
  }

  if (configured && configured !== FORBIDDEN_SECRET) {
    if (configured.length < MIN_SECRET_LENGTH) {
      console.warn("Peringatan: SESSION_SECRET sebaiknya minimal 32 karakter.");
    }
    return configured;
  }

  if (!devSessionSecret) {
    devSessionSecret = crypto.randomBytes(32).toString("hex");
    console.warn("Peringatan: SESSION_SECRET belum diatur; memakai secret acak sementara untuk pengembangan.");
  }
  return devSessionSecret;
}

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

function securityHeadersMiddleware(req, res, next) {
  res.setHeader("Content-Security-Policy", CSP_DIRECTIVES);
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  if (process.env.NODE_ENV === "production" || req.secure) {
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  next();
}

function parseOrigin(raw) {
  try {
    return new URL(raw).origin;
  } catch {
    return null;
  }
}

function allowedOriginsForRequest(req) {
  const origins = new Set();
  const host = req.get("host");
  if (host) {
    const proto = req.protocol || "http";
    const origin = parseOrigin(`${proto}://${host}`);
    if (origin) origins.add(origin);
  }
  const extra = process.env.ALLOWED_ORIGINS || "";
  for (const item of extra.split(",")) {
    const trimmed = item.trim();
    if (!trimmed) continue;
    const origin = parseOrigin(trimmed);
    if (origin) origins.add(origin);
  }
  return origins;
}

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function csrfGuard(req, res, next) {
  if (!MUTATING_METHODS.has(req.method)) return next();

  const secFetchSite = String(req.get("sec-fetch-site") || "").toLowerCase();
  if (secFetchSite && secFetchSite !== "same-origin" && secFetchSite !== "none") {
    return res.status(403).json({ error: "Permintaan lintas asal ditolak." });
  }

  const allowed = allowedOriginsForRequest(req);
  const originHeader = req.get("origin");
  if (originHeader) {
    const parsed = parseOrigin(originHeader);
    if (!parsed || !allowed.has(parsed)) {
      return res.status(403).json({ error: "Origin permintaan tidak diizinkan." });
    }
    return next();
  }

  const refererHeader = req.get("referer");
  if (refererHeader) {
    const parsed = parseOrigin(refererHeader);
    if (!parsed || !allowed.has(parsed)) {
      return res.status(403).json({ error: "Referer permintaan tidak diizinkan." });
    }
    return next();
  }

  const hasCookie = Boolean(req.get("cookie"));
  if (hasCookie && !originHeader && !refererHeader && req.get("x-requested-with") !== "fetch") {
    return res.status(403).json({ error: "Header origin wajib disertakan." });
  }

  if ((secFetchSite || req.get("sec-fetch-mode") === "navigate") && !originHeader && !refererHeader) {
    return res.status(403).json({ error: "Header origin wajib disertakan." });
  }

  return next();
}

function readString(raw, fallback = "") {
  if (raw === undefined || raw === null) return { ok: true, value: fallback };
  if (typeof raw !== "string") return { ok: false, value: "" };
  return { ok: true, value: raw };
}

function readIntInRange(raw, min, max) {
  if (typeof raw === "boolean" || raw === null || raw === undefined || Array.isArray(raw) || typeof raw === "object") {
    return null;
  }
  let n;
  if (typeof raw === "number") {
    n = raw;
  } else if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!/^-?\d+$/.test(trimmed)) return null;
    n = Number(trimmed);
  } else {
    return null;
  }
  if (!Number.isSafeInteger(n) || n < min || n > max) return null;
  return n;
}

function isSafeHttpUrl(raw, maxLen = 500) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  try {
    const url = new URL(trimmed);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function sanitizeExcelCell(value) {
  if (typeof value !== "string") return value;
  const cleaned = value.replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "");
  if (/^[\t\r\n]/.test(cleaned) || /^[\s]*[=+\-@|]/.test(cleaned)) {
    return `'${cleaned}`;
  }
  return cleaned;
}

module.exports = {
  getSessionCookieOptions,
  resolveSessionSecret,
  securityHeadersMiddleware,
  csrfGuard,
  readString,
  readIntInRange,
  isSafeHttpUrl,
  sanitizeExcelCell,
  normalizeStaticPath,
  isBlockedStaticPath,
  CSP_DIRECTIVES,
};
