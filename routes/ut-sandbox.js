const crypto = require("crypto");
const express = require("express");
const { UT_SCOPES, resetUtSandbox: defaultResetUtSandbox } = require("../lib/ut-sandbox");
const { invalidateUserCache: defaultInvalidateUserCache } = require("../lib/auth-middleware");

const RATE_WINDOW_MS = 60 * 1000;
const RATE_MAX_REQUESTS = 10;
const ipHits = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  const entry = ipHits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    ipHits.set(ip, { start: now, count: 1 });
    return true;
  }
  if (entry.count >= RATE_MAX_REQUESTS) {
    return false;
  }
  entry.count += 1;
  return true;
}

function timingSafeMatch(provided, expected) {
  if (typeof provided !== "string" || typeof expected !== "string") return false;
  const p = provided.trim();
  const e = expected.trim();
  if (!p || !e) return false;
  const a = crypto.createHash("sha256").update(p, "utf8").digest();
  const b = crypto.createHash("sha256").update(e, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
}

function resolveAllowedOrigin(reqOrigin) {
  const raw = String(process.env.UT_ALLOWED_ORIGIN || "").trim();
  if (!raw) return null;
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (list.includes("*")) return "*";
  if (reqOrigin && list.includes(reqOrigin)) return reqOrigin;
  return null;
}

function applyCors(req, res) {
  const reqOrigin = req.get("Origin");
  const allowed = resolveAllowedOrigin(reqOrigin);
  if (allowed) {
    res.setHeader("Access-Control-Allow-Origin", allowed);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, X-UT-Reset-Key");
}

function createUtSandboxRouter({
  resetUtSandbox = defaultResetUtSandbox,
  invalidateUserCache = defaultInvalidateUserCache,
} = {}) {
  const router = express.Router();

  router.options("/reset", (req, res) => {
    applyCors(req, res);
    return res.status(204).end();
  });

  router.post("/reset", async (req, res) => {
    applyCors(req, res);

    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: "Terlalu banyak permintaan reset. Coba lagi sebentar." });
    }

    const expectedSecret = process.env.UT_RESET_SECRET || "";
    const providedKey = req.get("X-UT-Reset-Key") || "";
    if (!expectedSecret) {
      return res.status(503).json({ error: "UT_RESET_SECRET belum dikonfigurasi di server." });
    }
    if (!timingSafeMatch(providedKey, expectedSecret)) {
      return res.status(401).json({ error: "Reset key tidak valid." });
    }

    const rawScope = (req.body && req.body.scope) || (req.query && req.query.scope) || "all";
    const scope = typeof rawScope === "string" ? rawScope.trim().toLowerCase() : "";
    if (scope !== "all" && !UT_SCOPES.includes(scope)) {
      return res.status(400).json({ error: `Scope tidak valid. Gunakan: all, ${UT_SCOPES.join(", ")}.` });
    }

    try {
      const result = await resetUtSandbox({ scope });
      return res.json(result);
    } catch (error) {
      console.error("[ut-sandbox] Gagal reset sandbox UT:", error);
      return res.status(500).json({ error: "Gagal mereset akun sandbox UT." });
    } finally {
      // Reset membuat ulang akun-akun scope; record user ter-cache (peran/
      // status/session_version lama) tidak boleh melayani request
      // berikutnya. Di finally: reset yang gagal di tengah jalan bisa
      // sudah membuat ulang sebagian akun, jadi cache tetap dikosongkan.
      invalidateUserCache();
    }
  });

  return router;
}

module.exports = createUtSandboxRouter();
module.exports.createUtSandboxRouter = createUtSandboxRouter;
