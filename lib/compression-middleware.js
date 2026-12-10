const zlib = require("zlib");

const COMPRESSIBLE_RE = /^(?:text\/|application\/(?:javascript|json|xml|manifest\+json|speculationrules\+json)|image\/svg\+xml)/i;
const MIN_BYTES = 1024;
const MAX_BUFFER_BYTES = 2 * 1024 * 1024;

function parseQuality(param) {
  if (!param) return 1;
  const match = /;\s*q\s*=\s*([0-9.]+)/i.exec(param);
  if (!match) return 1;
  const q = Number(match[1]);
  return Number.isFinite(q) ? q : 0;
}

function selectEncoding(acceptEncoding) {
  const raw = String(acceptEncoding || "").toLowerCase();
  if (!raw) return null;
  let brQ = -1;
  let gzipQ = -1;
  let starQ = -1;
  for (const part of raw.split(",")) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const [token, ...rest] = trimmed.split(";");
    const name = token.trim();
    const q = parseQuality(rest.length ? `;${rest.join(";")}` : "");
    if (name === "br") brQ = q;
    else if (name === "gzip") gzipQ = q;
    else if (name === "*") starQ = q;
  }
  const effectiveBr = brQ >= 0 ? brQ : starQ;
  const effectiveGzip = gzipQ >= 0 ? gzipQ : starQ;
  if (effectiveBr > 0 && effectiveBr >= effectiveGzip) return "br";
  if (effectiveGzip > 0) return "gzip";
  return null;
}

function appendVary(res, headerName) {
  const prev = res.getHeader("Vary");
  if (!prev) {
    res.setHeader("Vary", headerName);
    return;
  }
  const items = String(prev)
    .split(",")
    .map((s) => s.trim().toLowerCase());
  if (!items.includes(headerName.toLowerCase())) {
    res.setHeader("Vary", `${prev}, ${headerName}`);
  }
}

function compressionMiddleware(req, res, next) {
  if (req.method === "HEAD" || req.headers.range) return next();
  const encoding = selectEncoding(req.headers["accept-encoding"]);
  if (!encoding) return next();

  const origWrite = res.write.bind(res);
  const origEnd = res.end.bind(res);
  let decided = false;
  let passthrough = false;
  const chunks = [];
  let totalBytes = 0;

  function shouldCompress() {
    if (res.headersSent) return false;
    if (res.statusCode === 204 || res.statusCode === 304) return false;
    if (res.getHeader("Content-Encoding")) return false;
    const cc = String(res.getHeader("Cache-Control") || "").toLowerCase();
    // Hindari kompresi pada respons dinamis/privat (mitigasi BREACH & no-transform).
    if (/\b(?:no-store|private|no-transform)\b/.test(cc)) return false;
    const ct = String(res.getHeader("Content-Type") || "");
    if (!COMPRESSIBLE_RE.test(ct)) return false;
    const cl = Number(res.getHeader("Content-Length"));
    if (Number.isFinite(cl) && (cl < MIN_BYTES || cl > MAX_BUFFER_BYTES)) return false;
    return true;
  }

  function flushPassthrough(extraChunk, extraEnc, cb) {
    passthrough = true;
    for (const buf of chunks) origWrite(buf);
    chunks.length = 0;
    return origEnd(extraChunk, extraEnc, cb);
  }

  res.write = function patchedWrite(chunk, enc, cb) {
    if (passthrough) return origWrite(chunk, enc, cb);
    if (!decided) {
      decided = true;
      if (!shouldCompress()) {
        passthrough = true;
        return origWrite(chunk, enc, cb);
      }
    }
    if (chunk !== undefined && chunk !== null) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof enc === "string" ? enc : "utf8");
      if (totalBytes + buf.length > MAX_BUFFER_BYTES || res.headersSent) {
        passthrough = true;
        for (const prev of chunks) origWrite(prev);
        chunks.length = 0;
        return origWrite(buf, undefined, typeof enc === "function" ? enc : cb);
      }
      chunks.push(buf);
      totalBytes += buf.length;
    }
    if (typeof enc === "function") enc();
    else if (typeof cb === "function") cb();
    return true;
  };

  res.end = function patchedEnd(chunk, enc, cb) {
    if (typeof chunk === "function") {
      cb = chunk;
      chunk = undefined;
      enc = undefined;
    } else if (typeof enc === "function") {
      cb = enc;
      enc = undefined;
    }

    if (passthrough) return origEnd(chunk, enc, cb);
    if (!decided) {
      decided = true;
      if (!shouldCompress()) {
        return flushPassthrough(chunk, enc, cb);
      }
    }

    if (chunk !== undefined && chunk !== null) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof enc === "string" ? enc : "utf8");
      chunks.push(buf);
      totalBytes += buf.length;
    }

    if (totalBytes < MIN_BYTES || totalBytes > MAX_BUFFER_BYTES || res.headersSent) {
      return flushPassthrough(undefined, undefined, cb);
    }

    const combined = Buffer.concat(chunks, totalBytes);
    chunks.length = 0;

    const done = (err, compressed) => {
      if (err || !compressed || compressed.length >= combined.length || res.headersSent) {
        passthrough = true;
        return origEnd(combined, undefined, cb);
      }
      appendVary(res, "Accept-Encoding");
      res.setHeader("Content-Encoding", encoding);
      res.setHeader("Content-Length", String(compressed.length));
      const etag = res.getHeader("ETag");
      if (typeof etag === "string" && !etag.startsWith("W/")) {
        res.setHeader("ETag", `W/${etag}`);
      }
      passthrough = true;
      return origEnd(compressed, undefined, cb);
    };

    if (encoding === "br") {
      zlib.brotliCompress(
        combined,
        { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } },
        done
      );
    } else {
      zlib.gzip(combined, { level: 6 }, done);
    }
    return res;
  };

  next();
}

module.exports = { compressionMiddleware, selectEncoding };
