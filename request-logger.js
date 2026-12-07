const crypto = require("crypto");

const SAFE_REQUEST_ID_RE = /^[a-zA-Z0-9._-]{8,64}$/;

function resolveRequestId(rawHeader) {
  if (typeof rawHeader === "string") {
    const trimmed = rawHeader.trim();
    if (SAFE_REQUEST_ID_RE.test(trimmed)) return trimmed;
  }
  return crypto.randomUUID();
}

function requestIdMiddleware(req, res, next) {
  const id = resolveRequestId(req.get("x-request-id"));
  req.requestId = id;
  res.setHeader("X-Request-Id", id);
  next();
}

function createRequestLogger({
  sink = (level, entry) => {
    const line = JSON.stringify(entry);
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  },
  slowMs = 1000,
  logApiInfo = process.env.NODE_ENV === "production",
} = {}) {
  return function requestLoggerMiddleware(req, res, next) {
    const startNs = process.hrtime.bigint();
    res.on("finish", () => {
      const durationMs = Math.round((Number(process.hrtime.bigint() - startNs) / 1e6) * 10) / 10;
      const status = res.statusCode;
      const pathOnly = String(req.originalUrl || req.path || "/").split("?", 1)[0].slice(0, 200);
      const lowerPath = pathOnly.toLowerCase();
      const isApi = lowerPath === "/api" || lowerPath.startsWith("/api/");

      let level = null;
      if (status >= 500) level = "error";
      else if (durationMs >= slowMs) level = "warn";
      else if (logApiInfo && isApi && lowerPath !== "/api/health") level = "info";
      if (!level) return;

      sink(level, {
        level,
        event: "http_request",
        request_id: req.requestId || null,
        method: req.method,
        path: pathOnly,
        status,
        duration_ms: durationMs,
        user_id: req.user && req.user.id ? req.user.id : null,
        timestamp: new Date().toISOString(),
      });
    });
    next();
  };
}

function logStructuredError(error, req, { sink = (entry) => console.error(JSON.stringify(entry)) } = {}) {
  const pathOnly = req ? String(req.originalUrl || req.path || "/").split("?", 1)[0].slice(0, 200) : null;
  const rawMessage = error && error.message ? String(error.message) : String(error);
  const entry = {
    level: "error",
    event: "unhandled_error",
    request_id: req && req.requestId ? req.requestId : null,
    method: req ? req.method : null,
    path: pathOnly,
    user_id: req && req.user && req.user.id ? req.user.id : null,
    error_name: error && error.name ? String(error.name).slice(0, 80) : "Error",
    error_message: rawMessage.slice(0, 400),
    timestamp: new Date().toISOString(),
  };
  if (process.env.NODE_ENV !== "production" && error && error.stack) {
    entry.stack = String(error.stack).split("\n").slice(0, 6).join("\n");
  }
  sink(entry);
}

module.exports = {
  resolveRequestId,
  requestIdMiddleware,
  createRequestLogger,
  logStructuredError,
};
