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
  if (decoded.includes("\0") || decoded.includes(":")) return null;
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
  // Hash di bawah hanya mengizinkan skrip inline tema awal di frontend/index.html.
  // Bila isi skrip itu berubah, hash wajib dihitung ulang (dikunci tes theme-init).
  "script-src 'self' 'sha256-MIGnfSaQjalJunw80fc6RmdFW/Xd1kn4u3z3H6HOVJY=' https://u-test-beta.vercel.app",
  "style-src 'self' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data:",
  "connect-src 'self' https://u-test-beta.vercel.app",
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

function isValidEmail(raw) {
  if (typeof raw !== "string") return false;
  const email = raw.trim();
  if (!email || email.length > 254) return false;
  if (/[\s\x00-\x1f\x7f,;<>'"()[\]\\]/.test(email)) return false;
  const atIndex = email.indexOf("@");
  if (atIndex <= 0 || atIndex !== email.lastIndexOf("@")) return false;
  const local = email.slice(0, atIndex);
  const domain = email.slice(atIndex + 1);
  if (local.length > 64 || !domain || domain.length > 253) return false;
  if (local.startsWith(".") || local.endsWith(".") || local.includes("..")) return false;
  if (domain.startsWith(".") || domain.endsWith(".") || domain.includes("..") || !domain.includes(".")) return false;
  const labels = domain.split(".");
  if (labels.some((label) => !label || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/i.test(label))) {
    return false;
  }
  const tld = labels[labels.length - 1];
  if (tld.length < 2) return false;
  return /^[a-z0-9.!#$%&*+/=?^_`{|}~-]+$/i.test(local);
}

function isSafeHttpUrl(raw, maxLen = 500) {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > maxLen) return false;
  if (/[\x00-\x1f\x7f]/.test(trimmed)) return false;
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

function isValidCalendarDate(raw) {
  if (typeof raw !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return false;
  const [y, m, d] = raw.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function detectImageFormat(buf) {
  if (!buf || !Buffer.isBuffer(buf)) return null;
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return "png";
  }
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return "jpg";
  }
  if (
    buf.length >= 12 &&
    buf.subarray(0, 4).toString("ascii") === "RIFF" &&
    buf.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "webp";
  }
  return null;
}

function detectProofFileFormat(buf) {
  const img = detectImageFormat(buf);
  if (img) return img;
  if (buf && Buffer.isBuffer(buf) && buf.length >= 5 && buf.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "pdf";
  }
  return null;
}

function sanitizeFilename(raw, fallbackExt = "pdf") {
  const base = path.basename(String(raw || "")).replace(/[^\w.\- ]+/g, "_").replace(/\s+/g, "-").replace(/^\.+/, "").slice(0, 80);
  if (!base) return `lampiran.${fallbackExt}`;
  return base;
}

function decodeSlug(segment) {
  try {
    return decodeURIComponent(String(segment || ""))
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } catch {
    return String(segment || "").replace(/[-_]+/g, " ").trim();
  }
}

function analyzeProofUrl(rawUrl) {
  if (!isSafeHttpUrl(rawUrl, 500)) return null;
  let u;
  try {
    u = new URL(rawUrl.trim());
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase().replace(/^www\./, "");
  const parts = u.pathname.split("/").filter(Boolean);

  if (host === "github.com") {
    if (parts.length >= 4 && parts[2] === "pull") {
      return { provider: "github", label: "GitHub PR", title: `${parts[0]}/${parts[1]} #${parts[3]}`, host };
    }
    if (parts.length >= 4 && parts[2] === "issues") {
      return { provider: "github", label: "GitHub Issue", title: `${parts[0]}/${parts[1]} #${parts[3]}`, host };
    }
    if (parts.length >= 4 && parts[2] === "commit") {
      return { provider: "github", label: "GitHub Commit", title: `${parts[0]}/${parts[1]} @ ${parts[3].slice(0, 7)}`, host };
    }
    if (parts.length >= 2) {
      return { provider: "github", label: "GitHub Repo", title: `${parts[0]}/${parts[1]}`, host };
    }
    return { provider: "github", label: "GitHub", title: host, host };
  }

  if (host === "gitlab.com") {
    const mrIdx = parts.indexOf("merge_requests");
    if (mrIdx >= 2 && parts[mrIdx + 1]) {
      return { provider: "gitlab", label: "GitLab MR", title: `${parts[0]}/${parts[1]} !${parts[mrIdx + 1]}`, host };
    }
    if (parts.length >= 2) {
      return { provider: "gitlab", label: "GitLab", title: `${parts[0]}/${parts[1]}`, host };
    }
    return { provider: "gitlab", label: "GitLab", title: host, host };
  }

  if (host === "figma.com") {
    const kindMap = { design: "Figma Design", file: "Figma Design", proto: "Figma Prototype", board: "FigJam Board", slides: "Figma Slides" };
    const label = Object.prototype.hasOwnProperty.call(kindMap, parts[0]) ? kindMap[parts[0]] : "Figma";
    const slug = parts[2] ? decodeSlug(parts[2]).slice(0, 70) : "";
    return { provider: "figma", label, title: slug || "Berkas Desain Figma", host };
  }

  if (host === "docs.google.com") {
    const map = {
      document: { provider: "gdocs", label: "Google Docs", title: "Dokumen Google Docs" },
      spreadsheets: { provider: "gsheets", label: "Google Sheets", title: "Spreadsheet Google Sheets" },
      presentation: { provider: "gslides", label: "Google Slides", title: "Presentasi Google Slides" },
      forms: { provider: "gforms", label: "Google Forms", title: "Formulir Google Forms" },
    };
    const hit = Object.prototype.hasOwnProperty.call(map, parts[0]) ? map[parts[0]] : null;
    if (hit) return { ...hit, host };
    return { provider: "gdrive", label: "Google Docs", title: "Dokumen Google", host };
  }

  if (host === "drive.google.com") {
    return { provider: "gdrive", label: "Google Drive", title: "Berkas / Folder Google Drive", host };
  }

  if (host === "notion.so" || host.endsWith(".notion.site")) {
    const last = parts[parts.length - 1] || "";
    const cleaned = decodeSlug(last.replace(/[a-f0-9]{32}$/i, "")).slice(0, 70);
    return { provider: "notion", label: "Notion", title: cleaned || "Halaman Notion", host };
  }

  if (host === "canva.com") {
    return { provider: "canva", label: "Canva", title: "Desain / Presentasi Canva", host };
  }

  if (host === "youtube.com" || host === "youtu.be" || host === "m.youtube.com") {
    return { provider: "youtube", label: "YouTube", title: "Video Demo YouTube", host };
  }

  if (host === "loom.com") {
    return { provider: "loom", label: "Loom", title: "Rekaman Video Loom", host };
  }

  if (host.endsWith(".vercel.app") || host.endsWith(".netlify.app") || host.endsWith(".run.app")) {
    return { provider: "deploy", label: "Preview Web", title: host, host };
  }

  const shortPath = parts.length ? `/${parts.slice(0, 2).join("/")}` : "";
  return {
    provider: "web",
    label: "Tautan Bukti",
    title: `${host}${shortPath}`.slice(0, 80),
    host,
  };
}

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function resolveAppOrigin(req, env = process.env) {
  const configured = String(env.APP_BASE_URL || "").trim();
  if (configured) {
    let parsed;
    try {
      parsed = new URL(configured);
    } catch {
      throw new Error("APP_BASE_URL tidak valid. Gunakan URL http:// atau https:// yang lengkap.");
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error("APP_BASE_URL harus menggunakan protokol http:// atau https://.");
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "");
    return cleanPath && cleanPath !== "/" ? `${parsed.origin}${cleanPath}` : parsed.origin;
  }

  if (env.NODE_ENV === "production") {
    throw new Error("APP_BASE_URL wajib diatur di lingkungan produksi untuk mencegah penyalahgunaan header Host.");
  }

  const rawHost = req && typeof req.get === "function" ? String(req.get("host") || "").trim() : "";
  const safeHost = /^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost) ? rawHost : "localhost:3000";
  const rawProto = req && typeof req.protocol === "string" ? req.protocol.toLowerCase() : "http";
  const safeProto = rawProto === "https" ? "https" : "http";
  return `${safeProto}://${safeHost}`;
}

module.exports = {
  getSessionCookieOptions,
  resolveSessionSecret,
  securityHeadersMiddleware,
  csrfGuard,
  readString,
  readIntInRange,
  isValidEmail,
  isSafeHttpUrl,
  sanitizeExcelCell,
  isValidCalendarDate,
  detectImageFormat,
  detectProofFileFormat,
  sanitizeFilename,
  analyzeProofUrl,
  escapeHtml,
  resolveAppOrigin,
  normalizeStaticPath,
  isBlockedStaticPath,
  CSP_DIRECTIVES,
};
