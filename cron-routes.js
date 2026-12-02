const crypto = require("crypto");
const express = require("express");
const store = require("./store");
const defaultMailer = require("./mailer");
const { collectUrgentReminders } = require("./dashboard");
const { nowParts: defaultNowParts } = require("./individual-tasks");

const MAX_CRON_USERS = 100;

function timingSafeBearerMatch(authHeader, expectedSecret) {
  if (typeof authHeader !== "string" || !expectedSecret) return false;
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;
  const provided = authHeader.slice(prefix.length).trim();
  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(String(expectedSecret).trim(), "utf8");
  if (a.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function escapeHtml(text) {
  return String(text || "").replace(/[<>&"]/g, "");
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  createIfMissing = store.createIfMissing,
  remove = store.remove,
  now = store.now,
  todayDate = store.todayDate,
  validId = store.validId,
  getMember = store.getMember,
  nowParts = defaultNowParts,
  mailer = defaultMailer,
  env = process.env,
} = {}) {
  const router = express.Router();
  const deps = { get, getMany, list, listIn, validId, getMember, todayDate, nowParts };

  router.get("/daily-reminders", async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Pragma", "no-cache");

    const secret = String(env.CRON_SECRET || "").trim();
    if (!secret) {
      return res.status(503).json({ error: "CRON_SECRET belum dikonfigurasi di server." });
    }
    if (!timingSafeBearerMatch(req.get("authorization"), secret)) {
      return res.status(401).json({ error: "Unauthorized." });
    }

    const emailConfigured = typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : false;
    if (!emailConfigured) {
      return res.json({ ok: true, skipped: true, reason: "email_unconfigured", sent: 0 });
    }

    const today = todayDate();
    const rawUsers = await list("users", [["email_reminder_enabled", "==", true]]);
    const eligible = rawUsers
      .filter(
        (u) =>
          u &&
          u.status !== "nonaktif" &&
          u.email_verified === true &&
          (u.role === "mahasiswa" || u.role === "dosen") &&
          typeof u.email === "string" &&
          u.email.includes("@")
      )
      .slice(0, MAX_CRON_USERS);

    const appBaseUrl = String(env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
    const notifUrl = appBaseUrl ? `${appBaseUrl}/notifikasi.html` : null;

    let checked = 0;
    let sent = 0;
    let skipped_empty = 0;
    let skipped_already_sent = 0;
    let failed = 0;

    for (const user of eligible) {
      checked++;
      const baris = await collectUrgentReminders(user, deps);
      if (!baris.length) {
        skipped_empty++;
        continue;
      }

      const lockKey = `${user.id}_${today}`;
      const acquired = await createIfMissing("_daily_reminders", lockKey, {
        user_id: user.id,
        date: today,
        count: baris.length,
        created_at: now(),
      });
      if (!acquired) {
        skipped_already_sent++;
        continue;
      }

      try {
        const mailRes = await mailer.sendEmail({
          to: user.email,
          subject: `Pengingat Harian KontribusiQ (${baris.length} tenggat perlu perhatian)`,
          text:
            `Halo ${user.nama},\n\n` +
            `Berikut ringkasan tugas yang perlu segera diperhatikan hari ini (${today}):\n\n` +
            `${baris.join("\n")}\n\n` +
            (notifUrl ? `Buka KontribusiQ: ${notifUrl}\n\n` : "") +
            `Anda dapat mematikan pengingat harian kapan saja di halaman Profil.`,
          html:
            `<p>Halo <strong>${escapeHtml(user.nama)}</strong>,</p>` +
            `<p>Berikut ringkasan tugas yang perlu segera diperhatikan hari ini (${escapeHtml(today)}):</p>` +
            `<ul>${baris.map((b) => `<li>${escapeHtml(b.replace(/^- /, ""))}</li>`).join("")}</ul>` +
            (notifUrl ? `<p><a href="${escapeHtml(notifUrl)}">Buka Pusat Notifikasi KontribusiQ</a></p>` : "") +
            `<p><small>Anda dapat mematikan pengingat email harian kapan saja di halaman Profil.</small></p>`,
        });
        if (mailRes && mailRes.sent) {
          sent++;
        } else {
          await remove("_daily_reminders", lockKey).catch(() => {});
          failed++;
        }
      } catch (error) {
        console.error(`Gagal mengirim pengingat harian ke user ${user.id}:`, error.message);
        await remove("_daily_reminders", lockKey).catch(() => {});
        failed++;
      }
    }

    res.json({
      ok: true,
      date: today,
      checked,
      sent,
      skipped_empty,
      skipped_already_sent,
      failed,
    });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
module.exports = router;
