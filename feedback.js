const express = require("express");
const multer = require("multer");
const store = require("./store");
const defaultMailer = require("./mailer");
const { createRequireLogin } = require("./auth-middleware");
const { readString } = require("./security");
const { createAppLimiters } = require("./rate-limit");

const DEFAULT_FEEDBACK_EMAIL = "kontribusiq@gmail.com";
const MAX_SCREENSHOT_BYTES = 2 * 1024 * 1024;
const MIME = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };

const KATEGORI_META = {
  bug: { tag: "BUG", label: "Laporan Bug / Error", bg: "#fee2e2", color: "#b91c1c" },
  saran: { tag: "SARAN", label: "Saran Fitur", bg: "#dbeafe", color: "#1d4ed8" },
  kritik: { tag: "KRITIK", label: "Kritik & Tampilan", bg: "#fef3c7", color: "#b45309" },
  lainnya: { tag: "MASUKAN", label: "Masukan Lainnya", bg: "#e2e8f0", color: "#334155" },
};

const LABEL_ROLE = {
  mahasiswa: "Mahasiswa",
  dosen: "Dosen",
  admin: "Admin",
};

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_SCREENSHOT_BYTES,
    files: 1,
    fields: 10,
    fieldSize: 8192,
    parts: 12,
    headerPairs: 50,
  },
});

function detectImageType(buf) {
  if (!Buffer.isBuffer(buf)) return null;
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

function escapeHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function cleanSingleLine(value, maxLen) {
  return String(value || "")
    .replace(/[\x00-\x1f\x7f]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function formatWibTimestamp(date = new Date()) {
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "medium",
        timeStyle: "medium",
      }).format(date) + " WIB"
    );
  } catch {
    return date.toISOString();
  }
}

function createRouter({
  get = store.get,
  mailer = defaultMailer,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
  env = process.env,
} = {}) {
  const router = express.Router();
  router.use(requireLogin);

  const feedbackLimiter = limiters.feedbackUser || ((req, res, next) => next());

  function parseOptionalScreenshot(req, res, next) {
    const contentType = String(req.headers["content-type"] || "").toLowerCase();
    if (!contentType.includes("multipart/form-data")) {
      return next();
    }
    upload.single("screenshot")(req, res, (err) => {
      if (!err) return next();
      if (err instanceof multer.MulterError) {
        if (err.code === "LIMIT_FILE_SIZE") {
          return res.status(400).json({ error: "Ukuran screenshot maksimal 2 MB." });
        }
        if (err.code === "LIMIT_FILE_COUNT" || err.code === "LIMIT_UNEXPECTED_FILE") {
          return res.status(400).json({ error: "Hanya bisa melampirkan maksimal 1 file screenshot." });
        }
        if (err.code === "LIMIT_FIELD_VALUE") {
          return res.status(400).json({ error: "Isian formulir melebihi batas panjang yang diizinkan." });
        }
        return res.status(400).json({ error: "Format unggahan tidak valid." });
      }
      return next(err);
    });
  }

  router.post("/", feedbackLimiter, parseOptionalScreenshot, async (req, res, next) => {
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};

      const rawKategori = readString(body.kategori);
      const rawSubjek = readString(body.subjek);
      const rawPesan = readString(body.pesan);
      const rawHalaman = readString(body.halaman);
      const rawViewport = readString(body.viewport);
      const rawPerangkat = readString(body.perangkat);

      if (!rawKategori.ok || !rawSubjek.ok || !rawPesan.ok || !rawHalaman.ok || !rawViewport.ok || !rawPerangkat.ok) {
        return res.status(400).json({ error: "Format data laporan tidak valid." });
      }

      const kategoriKey = rawKategori.value.trim().toLowerCase();
      const meta = KATEGORI_META[kategoriKey];
      if (!meta) {
        return res.status(400).json({ error: "Pilih kategori laporan yang valid (bug, saran, kritik, atau lainnya)." });
      }

      const subjek = cleanSingleLine(rawSubjek.value, 121);
      if (subjek.length < 3) {
        return res.status(400).json({ error: "Ringkasan laporan minimal 3 karakter." });
      }
      if (subjek.length > 120) {
        return res.status(400).json({ error: "Ringkasan laporan maksimal 120 karakter." });
      }

      const pesan = rawPesan.value.replace(/\r\n/g, "\n").trim();
      if (pesan.length < 10) {
        return res.status(400).json({ error: "Detail laporan minimal 10 karakter agar mudah ditindaklanjuti." });
      }
      if (pesan.length > 2000) {
        return res.status(400).json({ error: "Detail laporan maksimal 2000 karakter." });
      }

      let attachment = null;
      if (req.file) {
        if (!req.file.buffer || !req.file.buffer.length) {
          return res.status(400).json({ error: "File screenshot kosong." });
        }
        const ext = detectImageType(req.file.buffer);
        if (!ext) {
          return res.status(400).json({ error: "Format screenshot harus PNG, JPG, atau WEBP." });
        }
        const stamp = new Date().toISOString().replace(/[-:TZ.]/g, "").slice(0, 14);
        attachment = {
          filename: `screenshot-kontribusiq-${stamp}.${ext}`,
          content: req.file.buffer,
          contentType: MIME[ext],
        };
      }

      const emailConfigured =
        typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : true;
      const toEmail = String(env.FEEDBACK_TO_EMAIL || DEFAULT_FEEDBACK_EMAIL).trim() || DEFAULT_FEEDBACK_EMAIL;

      if (!emailConfigured) {
        return res.status(503).json({
          error: `Layanan email belum dikonfigurasi di server. Hubungi pengembang langsung di ${toEmail}.`,
        });
      }

      const halaman = cleanSingleLine(rawHalaman.value, 200);
      const viewport = cleanSingleLine(rawViewport.value, 40);
      const perangkat = cleanSingleLine(rawPerangkat.value, 250);
      const waktu = formatWibTimestamp();
      const senderName = cleanSingleLine(req.user.nama || "Pengguna", 120);
      const senderEmail = cleanSingleLine(req.user.email || "", 200);
      const senderRole = LABEL_ROLE[req.user.role] || String(req.user.role || "-");

      const emailSubject = `[KontribusiQ][${meta.tag}] ${subjek}`;

      const textLines = [
        `=== ${meta.label.toUpperCase()} — KONTRIBUSIQ ===`,
        "",
        `Kategori : ${meta.label}`,
        `Ringkasan: ${subjek}`,
        `Pengirim : ${senderName} (${senderEmail})`,
        `Peran    : ${senderRole} (ID #${req.user.id})`,
        `Waktu    : ${waktu}`,
      ];
      if (halaman) textLines.push(`Halaman  : ${halaman}`);
      if (viewport) textLines.push(`Layar    : ${viewport}`);
      if (perangkat) textLines.push(`Perangkat: ${perangkat}`);
      if (attachment) {
        textLines.push(`Lampiran : ${attachment.filename} (${Math.max(1, Math.round(attachment.content.length / 1024))} KB)`);
      }
      textLines.push("", "--- DETAIL PESAN ---", pesan, "", "Balas email ini langsung untuk membalas pengguna.");

      const contextRows = [
        ["Pengirim", `${escapeHtml(senderName)} &lt;${escapeHtml(senderEmail)}&gt;`],
        ["Peran / ID", `${escapeHtml(senderRole)} (ID #${escapeHtml(req.user.id)})`],
        ["Waktu", escapeHtml(waktu)],
        ...(halaman ? [["Halaman", `<code>${escapeHtml(halaman)}</code>`]] : []),
        ...(viewport ? [["Ukuran Layar", escapeHtml(viewport)]] : []),
        ...(perangkat ? [["Perangkat / Browser", escapeHtml(perangkat)]] : []),
        ...(attachment
          ? [["Lampiran", `${escapeHtml(attachment.filename)} (${Math.max(1, Math.round(attachment.content.length / 1024))} KB)`]]
          : []),
      ]
        .map(
          ([k, v]) =>
            `<tr><td style="padding:6px 12px 6px 0;color:#4f5f7a;font-size:13px;vertical-align:top;white-space:nowrap;">${k}</td><td style="padding:6px 0;color:#0c1526;font-size:13px;word-break:break-word;">${v}</td></tr>`
        )
        .join("");

      const html = `<!DOCTYPE html>
<html lang="id">
<body style="margin:0;padding:20px;background:#f4f7fc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0c1526;">
  <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #d3ddee;border-radius:12px;overflow:hidden;">
    <div style="padding:20px 24px;border-bottom:1px solid #e4ebf6;">
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${meta.bg};color:${meta.color};font-size:12px;font-weight:700;letter-spacing:0.04em;">${escapeHtml(meta.label)}</span>
      <h1 style="margin:12px 0 0;font-size:20px;line-height:1.3;color:#0c1526;">${escapeHtml(subjek)}</h1>
    </div>
    <div style="padding:20px 24px;">
      <div style="padding:16px;background:#f8fafc;border:1px solid #e4ebf6;border-radius:8px;white-space:pre-wrap;font-size:14px;line-height:1.6;color:#0c1526;">${escapeHtml(pesan)}</div>
      <table style="width:100%;border-collapse:collapse;margin-top:18px;border-top:1px solid #e4ebf6;padding-top:12px;">
        ${contextRows}
      </table>
    </div>
    <div style="padding:14px 24px;background:#f4f7fc;border-top:1px solid #e4ebf6;font-size:12px;color:#4f5f7a;">
      Dikirim dari aplikasi KontribusiQ. Klik <strong>Reply</strong> untuk membalas langsung ke ${escapeHtml(senderEmail)}.
    </div>
  </div>
</body>
</html>`;

      const mailRes = await mailer.sendEmail({
        to: toEmail,
        subject: emailSubject,
        text: textLines.join("\n"),
        html,
        replyTo: senderEmail || undefined,
        attachments: attachment ? [attachment] : undefined,
      });

      if (!mailRes || mailRes.sent === false) {
        return res.status(502).json({
          error: "Laporan gagal dikirim ke email pengembang. Coba lagi beberapa saat lagi.",
        });
      }

      return res.json({
        message: "Terima kasih! Laporanmu sudah terkirim ke pengembang KontribusiQ.",
      });
    } catch (error) {
      console.error("Gagal mengirim feedback pengguna:", error.message);
      return res.status(502).json({
        error: "Gagal mengirim laporan ke email pengembang. Silakan coba lagi sebentar.",
      });
    }
  });

  return router;
}

const defaultRouter = createRouter();
defaultRouter.createRouter = createRouter;

module.exports = defaultRouter;
