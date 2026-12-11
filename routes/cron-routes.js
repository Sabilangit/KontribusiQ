const crypto = require("crypto");
const express = require("express");
const { Timestamp } = require("firebase-admin/firestore");
const store = require("../lib/store");
const defaultMailer = require("../lib/mailer");
const { escapeHtml, isValidEmail, isSafeHttpUrl } = require("../lib/security");
const { collectUrgentReminders } = require("./dashboard");
const { getNowParts } = require("./individual-tasks");

const MAX_CRON_USERS = 100;
const DEFAULT_CONCURRENCY = 5;
const DEFAULT_MAX_DURATION_MS = 20_000;
const DAILY_REMINDER_TTL_MS = 60 * 24 * 60 * 60 * 1000; // 60 hari

function timingSafeBearerMatch(authHeader, expectedSecret) {
  if (typeof authHeader !== "string" || !expectedSecret) return false;
  const prefix = "Bearer ";
  if (!authHeader.startsWith(prefix)) return false;
  const provided = authHeader.slice(prefix.length).trim();
  const expected = String(expectedSecret).trim();
  if (!provided || !expected) return false;
  const a = crypto.createHash("sha256").update(provided, "utf8").digest();
  const b = crypto.createHash("sha256").update(expected, "utf8").digest();
  return crypto.timingSafeEqual(a, b);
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
  nowParts = () => getNowParts(),
  mailer = defaultMailer,
  env = process.env,
  maxUsers = MAX_CRON_USERS,
  concurrency = DEFAULT_CONCURRENCY,
  maxDurationMs = DEFAULT_MAX_DURATION_MS,
} = {}) {
  const router = express.Router();
  const deps = { get, getMany, list, listIn, validId, getMember, todayDate, nowParts };

  // Inti pengingat harian, dipakai endpoint cron (berpenjaga CRON_SECRET) dan
  // penjadwal dalam proses di server.js (pengganti Vercel Cron).
  async function runDailyReminders() {
    const emailConfigured = typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : false;
    if (!emailConfigured) {
      return { ok: true, skipped: true, reason: "email_unconfigured", sent: 0 };
    }

    const today = todayDate();
    const [rawUsers, existingReminders] = await Promise.all([
      list("users", [["email_reminder_enabled", "==", true]]),
      list("_daily_reminders", [["date", "==", today]]),
    ]);
    const alreadySentUserIds = new Set(existingReminders.map((r) => r && r.user_id).filter(Boolean));
    const eligible = rawUsers
      .filter(
        (u) =>
          u &&
          u.status !== "nonaktif" &&
          u.email_verified === true &&
          (u.role === "mahasiswa" || u.role === "dosen") &&
          isValidEmail(u.email)
      )
      .sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));

    const rawBaseUrl = String(env.APP_BASE_URL || "").trim().replace(/\/+$/, "");
    const appBaseUrl = isSafeHttpUrl(rawBaseUrl, 500) ? rawBaseUrl : "";
    const notifUrl = appBaseUrl ? `${appBaseUrl}/notifikasi.html` : null;

    const startedAt = Date.now();
    let checked = 0;
    let sent = 0;
    let skipped_empty = 0;
    let skipped_already_sent = 0;
    let failed = 0;
    let has_more = false;
    let stopped_by_time_budget = false;
    const batchLimit = Math.max(1, Number(maxUsers) || MAX_CRON_USERS);
    const workerCount = Math.max(1, Math.min(20, Number(concurrency) || DEFAULT_CONCURRENCY));
    const timeBudgetMs = Math.max(100, Number(maxDurationMs) || DEFAULT_MAX_DURATION_MS);

    const pendingUsers = [];
    for (const user of eligible) {
      if (alreadySentUserIds.has(user.id)) {
        skipped_already_sent++;
        continue;
      }
      if (pendingUsers.length >= batchLimit) {
        has_more = true;
        break;
      }
      pendingUsers.push(user);
    }

    let cursor = 0;
    async function worker() {
      while (cursor < pendingUsers.length) {
        if (Date.now() - startedAt >= timeBudgetMs) {
          stopped_by_time_budget = true;
          has_more = true;
          break;
        }
        const idx = cursor++;
        const user = pendingUsers[idx];
        checked++;

        let baris;
        try {
          baris = await collectUrgentReminders(user, deps);
        } catch (error) {
          console.error(`Gagal mengumpulkan pengingat user ${user.id}:`, error.message);
          failed++;
          continue;
        }
        if (!baris.length) {
          skipped_empty++;
          continue;
        }

        const lockKey = `${user.id}_${today}`;
        let acquired = false;
        try {
          acquired = await createIfMissing("_daily_reminders", lockKey, {
            user_id: user.id,
            date: today,
            count: baris.length,
            created_at: now(),
            expiresAt: Timestamp.fromMillis(Date.now() + DAILY_REMINDER_TTL_MS),
          });
        } catch (error) {
          console.error(`Gagal mencatat kunci pengingat user ${user.id}:`, error.message);
          failed++;
          continue;
        }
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
    }

    const poolSize = Math.min(workerCount, Math.max(1, pendingUsers.length));
    await Promise.all(Array.from({ length: poolSize }, () => worker()));

    return {
      ok: true,
      date: today,
      checked,
      sent,
      skipped_empty,
      skipped_already_sent,
      failed,
      has_more,
      stopped_by_time_budget,
      duration_ms: Date.now() - startedAt,
    };
  }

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
    return res.json(await runDailyReminders());
  });

  router.runDailyReminders = runDailyReminders;
  return router;
}

// Penjadwal pengingat harian dalam proses (server persisten di VM, bukan
// serverless): jalan sekali sehari pada DAILY_REMINDER_TIME (default 06:00)
// di APP_TIMEZONE (default Asia/Jakarta, sama seperti jadwal lama 23:00 UTC).
// Kunci idempotensi _daily_reminders mencegah kirim ganda bila proses restart.
function startDailyReminderScheduler({ run, env = process.env, nowParts, intervalMs = 30_000 } = {}) {
  const jam = /^([01]\d|2[0-3]):[0-5]\d$/.test(env.DAILY_REMINDER_TIME || "") ? env.DAILY_REMINDER_TIME : "06:00";
  const tz = env.APP_TIMEZONE || "Asia/Jakarta";
  const bacaWaktu = nowParts || (() => getNowParts(tz));
  let tanggalTerakhir = null;
  let berjalan = false;
  const tick = async () => {
    const bagian = bacaWaktu();
    if (berjalan || bagian.waktu !== jam || bagian.tanggal === tanggalTerakhir) return;
    tanggalTerakhir = bagian.tanggal;
    berjalan = true;
    try {
      await (run || (() => router.runDailyReminders()))();
    } catch (error) {
      console.error("Pengingat harian gagal:", error.message);
    } finally {
      berjalan = false;
    }
  };
  const timer = setInterval(tick, intervalMs);
  if (typeof timer.unref === "function") timer.unref();
  tick();
  return () => clearInterval(timer);
}

const router = createRouter();
router.createRouter = createRouter;
router.startDailyReminderScheduler = startDailyReminderScheduler;
module.exports = router;
