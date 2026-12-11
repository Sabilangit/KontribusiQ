const express = require("express");
const store = require("../lib/store");
const { createRequireLogin } = require("../lib/auth-middleware");
const { getAccessibleProjects, isProjectArchived } = require("../lib/access");
const { createAppLimiters } = require("../lib/rate-limit");
const { escapeHtml } = require("../lib/security");
const defaultMailer = require("../lib/mailer");
const { loadUserNotificationData } = require("./notifications");
const {
  getNowParts,
  enrichIndividualTask,
  compareByNearestDeadline,
  buildSummary,
} = require("./individual-tasks");

const BATAS_SEGERA = 3;
const BATAS_DIAM = 3;
const bulat1 = (x) => Math.round(x * 10) / 10;

function hariSelisih(a, b) {
  return Math.round((Date.parse(a + "T00:00:00Z") - Date.parse(b + "T00:00:00Z")) / 86400000);
}

async function collectUrgentReminders(
  user,
  {
    get = store.get,
    getMany = store.getMany,
    list = store.list,
    listIn = store.listIn,
    validId = store.validId,
    getMember = store.getMember,
    todayDate = store.todayDate,
    nowParts = () => getNowParts(),
  } = {}
) {
  const deps = { get, getMany, list, listIn, validId, getMember };
  const hariIni = todayDate();
  const currentNow = nowParts();
  const projects = (await getAccessibleProjects(user, deps)).filter((p) => !isProjectArchived(p));
  const projectIds = projects.map((p) => p.id);
  const [projectTasks, rawIndividualTasks] = await Promise.all([
    projectIds.length ? listIn("tasks", "project_id", projectIds) : Promise.resolve([]),
    user.role === "mahasiswa" ? list("individual_tasks", [["user_id", "==", user.id]]) : Promise.resolve([]),
  ]);
  const legacyTaskIds = projectTasks.filter((t) => typeof t.persen !== "number").map((t) => t.id);
  const allLogs = legacyTaskIds.length ? await listIn("progress_logs", "task_id", legacyTaskIds) : [];
  const latestPersen = new Map();
  for (const log of allLogs) {
    const prev = latestPersen.get(log.task_id);
    if (!prev || log.id > prev.id) latestPersen.set(log.task_id, log);
  }
  const namaProyek = new Map(projects.map((p) => [p.id, p.nama]));
  const ketuaDi = new Set(projects.filter((p) => p.peran_proyek === "ketua").map((p) => p.id));

  const baris = [];
  for (const task of projectTasks) {
    const persen = typeof task.persen === "number" ? task.persen : (latestPersen.get(task.id)?.persen || 0);
    if (persen >= 100 || !task.deadline) continue;
    if (user.role !== "dosen" && task.pic_id !== user.id && !ketuaDi.has(task.project_id)) continue;
    const sisa = hariSelisih(task.deadline, hariIni);
    if (sisa < 0) baris.push(`- [Terlambat] Tugas "${task.judul}" (${namaProyek.get(task.project_id)}): lewat ${-sisa} hari.`);
    else if (sisa <= BATAS_SEGERA) baris.push(`- [Segera] Tugas "${task.judul}" (${namaProyek.get(task.project_id)}): ${sisa === 0 ? "hari ini" : `${sisa} hari lagi`}.`);
  }
  if (user.role === "mahasiswa") {
    for (const raw of rawIndividualTasks) {
      const item = enrichIndividualTask(raw, currentNow);
      if (item.status === "selesai") continue;
      if (item.is_terlambat) baris.push(`- [Terlambat] Tugas individu "${item.judul}": sudah melewati tenggat ${item.deadline_tanggal}.`);
      else if (item.is_segera) baris.push(`- [Segera] Tugas individu "${item.judul}": tenggat ${item.deadline_tanggal}${item.deadline_waktu ? ` ${item.deadline_waktu}` : ""}.`);
    }
  }
  return baris;
}

function createRouter({
  get = store.get,
  getMany = store.getMany,
  list = store.list,
  listIn = store.listIn,
  collection,
  validId = store.validId,
  getMember = store.getMember,
  todayDate = store.todayDate,
  nowParts = () => getNowParts(),
  mailer = defaultMailer,
  requireLogin = createRequireLogin({ get }),
  limiters = createAppLimiters(),
} = {}) {
  const effectiveCollection = collection !== undefined ? collection : list === store.list ? store.collection : undefined;
  const deps = { get, getMany, list, listIn, collection: effectiveCollection, validId, getMember };
  const router = express.Router();
  router.use(requireLogin);

  router.get("/", limiters.dashboardUser, async (req, res) => {
    const user = req.user;
    const lihatSemua = user.role === "dosen" || user.role === "admin";
    const hariIni = todayDate();
    const rawIndividualTasksPromise =
      user.role === "mahasiswa"
        ? list("individual_tasks", [["user_id", "==", user.id]])
        : Promise.resolve([]);
    const notifDataPromise =
      !lihatSemua || user.role === "dosen"
        ? loadUserNotificationData(user.id, deps)
        : Promise.resolve({ readKeys: [], events: [] });

    const projects = await getAccessibleProjects(user, deps);
    const projectIds = projects.map((p) => p.id);

    const [allMemberships, projectTasks, rawIndividualTasks, notifData] = await Promise.all([
      projectIds.length ? listIn("project_members", "project_id", projectIds) : Promise.resolve([]),
      projectIds.length ? listIn("tasks", "project_id", projectIds) : Promise.resolve([]),
      rawIndividualTasksPromise,
      notifDataPromise,
    ]);

    const jumlahAnggota = new Map();
    for (const membership of allMemberships) {
      jumlahAnggota.set(membership.project_id, (jumlahAnggota.get(membership.project_id) || 0) + 1);
    }

    const legacyTaskIds = projectTasks
      .filter((t) => typeof t.persen !== "number" || t.aktivitas_terakhir === undefined)
      .map((t) => t.id);
    const otherPicIds = projectTasks.map((t) => t.pic_id).filter((picId) => picId !== user.id);
    const [allLogs, userMap] = await Promise.all([
      legacyTaskIds.length ? listIn("progress_logs", "task_id", legacyTaskIds) : Promise.resolve([]),
      otherPicIds.length ? getMany("users", otherPicIds) : Promise.resolve(new Map()),
    ]);
    userMap.set(user.id, user);

    const latestLogByTask = new Map();
    for (const log of allLogs) {
      const prev = latestLogByTask.get(log.task_id);
      if (!prev || log.id > prev.id) latestLogByTask.set(log.task_id, log);
    }

    const tasks = projectTasks.map((task) => {
      const hasSummary = typeof task.persen === "number" && task.aktivitas_terakhir !== undefined;
      const latest = hasSummary ? null : latestLogByTask.get(task.id);
      const pic = userMap.get(task.pic_id);
      return {
        ...task,
        pic_nama: pic ? pic.nama : "?",
        persen: hasSummary ? task.persen : (latest ? latest.persen : 0),
        aktivitas_terakhir:
          (hasSummary ? task.aktivitas_terakhir : (latest ? latest.created_at : task.created_at)) || hariIni,
      };
    });

    const namaProyek = new Map(projects.map((project) => [project.id, project.nama]));
    const statusProyekMap = new Map(projects.map((project) => [project.id, isProjectArchived(project) ? "arsip" : "aktif"]));
    const archivedProjectIds = new Set(projects.filter(isProjectArchived).map((project) => project.id));
    const accessibleProjectIdSet = new Set(projectIds);
    const ketuaDi = new Set(projects.filter((project) => project.peran_proyek === "ketua").map((project) => project.id));
    const terlambat = (task) => task.persen < 100 && task.deadline && task.deadline < hariIni;

    const daftarProyekLengkap = projects.map((project) => {
      const projectItems = tasks.filter((task) => task.project_id === project.id);
      const totalBobot = projectItems.reduce((sum, task) => sum + task.bobot, 0);
      return {
        id: project.id,
        nama: project.nama,
        deadline: project.deadline,
        course_id: project.course_id || null,
        status: isProjectArchived(project) ? "arsip" : "aktif",
        archived_at: project.archived_at || null,
        review_status: project.review_status || "belum_ditinjau",
        review_note: project.review_note || null,
        reviewed_at: project.reviewed_at || null,
        peran_proyek: project.peran_proyek || null,
        jumlah_anggota: jumlahAnggota.get(project.id) || 0,
        jumlah_tugas: projectItems.length,
        tugas_selesai: projectItems.filter((task) => task.persen >= 100).length,
        tugas_terlambat: projectItems.filter(terlambat).length,
        progres_persen:
          totalBobot > 0
            ? bulat1(projectItems.reduce((sum, task) => sum + task.bobot * task.persen, 0) / totalBobot)
            : null,
      };
    });

    const limitParam = req.query && req.query.limit !== undefined ? Number(req.query.limit) : null;
    const offsetParam = req.query && req.query.offset !== undefined ? Number(req.query.offset) : 0;
    const cappedLimit = Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 200) : null;
    const safeOffset = Math.max(0, Number.isInteger(offsetParam) ? offsetParam : 0);
    const daftarProyek =
      cappedLimit !== null
        ? daftarProyekLengkap.slice(safeOffset, safeOffset + cappedLimit)
        : safeOffset > 0
        ? daftarProyekLengkap.slice(safeOffset)
        : daftarProyekLengkap;

    const tugasSaya = lihatSemua
      ? []
      : tasks
          .filter((task) => task.pic_id === user.id)
          .map((task) => ({
            id: task.id,
            project_id: task.project_id,
            project_nama: namaProyek.get(task.project_id),
            project_status: statusProyekMap.get(task.project_id) || "aktif",
            judul: task.judul,
            bobot: task.bobot,
            deadline: task.deadline,
            status: task.status,
            persen: task.persen,
            sisa_hari: task.deadline ? hariSelisih(task.deadline, hariIni) : null,
          }))
          .sort(
            (a, b) =>
              Number(a.persen >= 100) - Number(b.persen >= 100) ||
              Number(a.deadline === null) - Number(b.deadline === null) ||
              String(a.deadline || "").localeCompare(String(b.deadline || "")) ||
              a.id - b.id
          );

    const currentNow = nowParts();
    const tugasIndividuLengkap =
      user.role === "mahasiswa"
        ? rawIndividualTasks
            .map((item) => enrichIndividualTask(item, currentNow))
            .sort(compareByNearestDeadline)
        : [];
    const tugasIndividuRingkasan = user.role === "mahasiswa" ? buildSummary(tugasIndividuLengkap) : null;
    const tugasIndividuSegera = tugasIndividuLengkap
      .filter((t) => t.status !== "selesai")
      .slice(0, 5);

    const notifikasi = [];
    if (!lihatSemua || user.role === "dosen") {
      for (const task of tasks) {
        if (task.persen >= 100 || archivedProjectIds.has(task.project_id)) continue;
        const milik = task.pic_id === user.id;
        if (user.role !== "dosen" && !milik && !ketuaDi.has(task.project_id)) continue;

        const projectName = namaProyek.get(task.project_id);
        const sebut = user.role === "dosen"
          ? `Tugas "${task.judul}" milik ${task.pic_nama} di proyek "${projectName}"`
          : milik
          ? `Tugas "${task.judul}" di proyek "${projectName}"`
          : `Tugas "${task.judul}" milik ${task.pic_nama} di proyek "${projectName}"`;
        const sisa = task.deadline ? hariSelisih(task.deadline, hariIni) : null;
        const lastActivityDate =
          (deps.dateInTimezone || store.dateInTimezone)(task.aktivitas_terakhir) ||
          String(task.aktivitas_terakhir).slice(0, 10);
        const diam = hariSelisih(hariIni, lastActivityDate);

        let jenis = null;
        let pesan = "";
        if (sisa !== null && sisa < 0) {
          jenis = "terlambat";
          pesan = `${sebut} sudah lewat deadline ${-sisa} hari.`;
        } else if (sisa !== null && sisa <= BATAS_SEGERA) {
          jenis = "segera";
          const frase = sisa === 0 ? "deadline hari ini" : sisa === 1 ? "deadline besok" : `deadline ${sisa} hari lagi`;
          pesan = `${sebut}: ${frase}.`;
        } else if (diam >= BATAS_DIAM) {
          jenis = "tanpa_pembaruan";
          pesan = `${sebut} belum ada pembaruan selama ${diam} hari.`;
        }
        if (jenis) {
          notifikasi.push({
            jenis,
            project_id: task.project_id,
            task_id: task.id,
            href: `/proyek.html?id=${task.project_id}&task=${task.id}#tugas`,
            pesan,
          });
        }
      }

      if (user.role === "mahasiswa") {
        for (const item of tugasIndividuLengkap) {
          if (item.status === "selesai") continue;
          const labelMk = item.mata_kuliah ? ` (${item.mata_kuliah})` : "";
          if (item.is_terlambat) {
            const lewat = item.sisa_hari < 0 ? `${-item.sisa_hari} hari` : "tenggat hari ini";
            notifikasi.push({
              jenis: "terlambat",
              sumber: "tugas_individu",
              individual_task_id: item.id,
              href: "/tugas-individu.html",
              pesan: `Tugas individu "${item.judul}"${labelMk} sudah lewat ${lewat}.`,
            });
          } else if (item.is_segera) {
            const frase =
              item.sisa_hari === 0
                ? item.deadline_waktu
                  ? `deadline hari ini pukul ${item.deadline_waktu}`
                  : "deadline hari ini"
                : item.sisa_hari === 1
                  ? "deadline besok"
                  : `deadline ${item.sisa_hari} hari lagi`;
            notifikasi.push({
              jenis: "segera",
              sumber: "tugas_individu",
              individual_task_id: item.id,
              href: "/tugas-individu.html",
              pesan: `Tugas individu "${item.judul}"${labelMk}: ${frase}.`,
            });
          }
        }
      }

      const urutan = {
        terlambat: 0,
        segera: 1,
        tanpa_pembaruan: 2,
        tinjauan_dosen: 3,
        tugas_baru: 4,
        komentar: 5,
        anggota_baru: 6,
        proyek_arsip: 7,
      };
      if (notifData && Array.isArray(notifData.events) && notifData.events.length) {
        for (const ev of notifData.events) {
          if (ev.project_id && !accessibleProjectIdSet.has(ev.project_id)) {
            continue;
          }
          if (ev.project_id && archivedProjectIds.has(ev.project_id) && ev.jenis !== "tinjauan_dosen") {
            continue;
          }
          notifikasi.push(ev);
        }
      }
      notifikasi.sort((a, b) => {
        const ua = urutan[a.jenis] !== undefined ? urutan[a.jenis] : 9;
        const ub = urutan[b.jenis] !== undefined ? urutan[b.jenis] : 9;
        if (ua !== ub) return ua - ub;
        return (Number(b.event_id) || 0) - (Number(a.event_id) || 0);
      });
    }

    res.json({
      hari_ini: hariIni,
      peran: user.role,
      ringkasan: {
        proyek: daftarProyekLengkap.length,
        tugas: tasks.length,
        tugas_selesai: tasks.filter((task) => task.persen >= 100).length,
        tugas_terlambat: tasks.filter(terlambat).length,
      },
      proyek: daftarProyek,
      tugas_saya: tugasSaya,
      tugas_individu_ringkasan: tugasIndividuRingkasan,
      tugas_individu_segera: tugasIndividuSegera,
      notifikasi,
      notifikasi_dibaca: notifData && Array.isArray(notifData.readKeys) ? notifData.readKeys : [],
    });
  });

  const emailReminderLimiter = limiters.emailReminderUser || limiters.passwordUser;
  router.post("/email-reminder", emailReminderLimiter, async (req, res) => {
    const user = req.user;
    if (user.role !== "mahasiswa" && user.role !== "dosen") {
      return res.status(403).json({ error: "Fitur pengingat email hanya untuk mahasiswa dan dosen." });
    }
    const freshUser = await get("users", user.id);
    if (!freshUser || freshUser.email_verified !== true) {
      return res.status(403).json({
        error: "Verifikasi email akunmu terlebih dahulu sebelum mengirim pengingat email.",
      });
    }
    const targetEmail = freshUser.email || user.email;
    const targetNama = freshUser.nama || user.nama;
    const baris = await collectUrgentReminders(user, { ...deps, todayDate, nowParts });

    if (!baris.length) {
      return res.json({
        ok: true,
        sent: false,
        count: 0,
        email_configured: typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : true,
        message: "Tidak ada deadline mendesak atau terlambat saat ini.",
      });
    }

    let mailRes = { sent: false, reason: "unconfigured" };
    try {
      mailRes = await mailer.sendEmail({
        to: targetEmail,
        subject: `Pengingat Deadline KontribusiQ (${baris.length} tugas perlu perhatian)`,
        text: `Halo ${targetNama},\n\nBerikut ringkasan tugas yang perlu segera diperhatikan:\n\n${baris.join("\n")}\n\nBuka KontribusiQ untuk memperbarui progresmu.`,
        html: `<p>Halo <strong>${escapeHtml(targetNama)}</strong>,</p><p>Berikut ringkasan tugas yang perlu segera diperhatikan:</p><ul>${baris.map((b) => `<li>${escapeHtml(b.replace(/^- /, ""))}</li>`).join("")}</ul>`,
      });
    } catch (error) {
      console.error("Gagal mengirim ringkasan email:", error.message);
      return res.status(502).json({ error: "Gagal mengirim email pengingat. Coba lagi nanti." });
    }

    res.json({
      ok: true,
      sent: Boolean(mailRes.sent),
      count: baris.length,
      email_configured: typeof mailer.isEmailConfigured === "function" ? mailer.isEmailConfigured() : Boolean(mailRes.sent),
      message: mailRes.sent
        ? `Ringkasan ${baris.length} pengingat telah dikirim ke ${targetEmail}.`
        : "Layanan email belum dikonfigurasi di server.",
    });
  });

  return router;
}

const router = createRouter();
router.createRouter = createRouter;
router.collectUrgentReminders = collectUrgentReminders;
module.exports = router;
