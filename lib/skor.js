const store = require("./store");

const BOBOT = { tugas: 0.4, waktu: 0.2, penilaian: 0.4 };
const MIN_PENILAI = 2;
const MIN_PENILAI_LAIN_KETUA = 2;
const SELISIH_TANDAI = 3;
const RUBRIK_KEYS = ["kualitas", "komunikasi", "tanggung_jawab"];

const bulat1 = (x) => Math.round(x * 10) / 10;
const bulat2 = (x) => Math.round(x * 100) / 100;

function hasValidRubrik(rating) {
  return Boolean(
    rating &&
      rating.rubrik &&
      typeof rating.rubrik === "object" &&
      RUBRIK_KEYS.every((k) => typeof rating.rubrik[k] === "number" && rating.rubrik[k] >= 1 && rating.rubrik[k] <= 5)
  );
}

function summarizeRubrik(ratings) {
  const valid = ratings.filter(hasValidRubrik);
  if (valid.length < MIN_PENILAI) return null;
  const out = {};
  for (const k of RUBRIK_KEYS) {
    out[k] = bulat2(valid.reduce((sum, r) => sum + r.rubrik[k], 0) / valid.length);
  }
  return out;
}

function collectAnonNotes(ratings) {
  return ratings
    .map((r) => (r && typeof r.catatan === "string" ? r.catatan.trim() : ""))
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "id"));
}

function deriveTaskProgress(task, logs = []) {
  const sorted = [...logs].sort((a, b) => a.id - b.id);
  const latest = sorted.length ? sorted[sorted.length - 1] : null;
  const persen = latest ? latest.persen : 0;
  const aktivitas_terakhir = (latest ? latest.created_at : task.created_at) || null;
  let completed_at = null;
  if (persen >= 100) {
    const lastIncomplete = sorted.reduce(
      (last, log, index) => (log.persen < 100 ? index : last),
      -1
    );
    const completion = sorted.find(
      (log, index) => log.persen === 100 && index > lastIncomplete
    );
    completed_at = completion && completion.created_at ? completion.created_at : null;
  }
  return { persen, aktivitas_terakhir, completed_at };
}

function hasCompleteTaskProgress(task) {
  return Boolean(
    task &&
      typeof task.persen === "number" &&
      (task.persen < 100 || task.completed_at !== undefined)
  );
}

async function hitungKontribusi(projectId, { viewer = null, preloaded = null, deps = store } = {}) {
  let memberships;
  let tasks;
  let ratings;
  let progressByTask;
  let userMap;
  let hariIni;
  const usePreloadedLogs = Boolean(preloaded);

  if (preloaded) {
    ({ memberships, tasks, ratings, progressByTask, userMap, hariIni } = preloaded);
  } else {
    [memberships, tasks, ratings] = await Promise.all([
      deps.list("project_members", [["project_id", "==", projectId]], [], {
        select: ["id", "project_id", "user_id", "peran_proyek"],
      }),
      deps.list("tasks", [["project_id", "==", projectId]], [], {
        select: ["id", "project_id", "pic_id", "bobot", "deadline", "persen", "completed_at", "created_at"],
      }),
      deps.list("peer_ratings", [["project_id", "==", projectId]], [], {
        select: ["id", "project_id", "rater_id", "ratee_id", "skor", "rubrik", "catatan"],
      }),
    ]);
    const legacyTaskIds = tasks.filter((t) => !hasCompleteTaskProgress(t)).map((t) => t.id);
    const [allLogs, users] = await Promise.all([
      legacyTaskIds.length
        ? deps.listIn("progress_logs", "task_id", legacyTaskIds, {
            select: ["id", "task_id", "persen", "created_at"],
          })
        : Promise.resolve([]),
      deps.getMany("users", memberships.map((m) => m.user_id), { select: ["id", "nama"] }),
    ]);
    progressByTask = new Map();
    for (const log of allLogs) {
      if (!progressByTask.has(log.task_id)) progressByTask.set(log.task_id, []);
      progressByTask.get(log.task_id).push(log);
    }
    for (const logs of progressByTask.values()) logs.sort((a, b) => a.id - b.id);
    userMap = users;
    hariIni = (deps.todayDate || store.todayDate)();
  }

  const anggota = memberships
    .map((membership) => {
      const user = userMap.get(membership.user_id);
      return user ? { id: user.id, nama: user.nama, peran_proyek: membership.peran_proyek } : null;
    })
    .filter(Boolean);

  const activeMemberIds = new Set(memberships.map((m) => m.user_id));

  const semuaTugas = tasks.map((task) => {
    if (hasCompleteTaskProgress(task) && (!usePreloadedLogs || !progressByTask.has(task.id))) {
      return {
        ...task,
        persen: task.persen,
        completed_at: task.persen >= 100 ? task.completed_at : null,
      };
    }
    const logs = progressByTask.get(task.id) || [];
    const derived = deriveTaskProgress(task, logs);
    return { ...task, persen: derived.persen, completed_at: derived.completed_at };
  });

  const viewerId = viewer && viewer.id !== undefined && viewer.id !== null ? viewer.id : null;
  const isKetuaViewer = Boolean(viewer && viewer.role === "mahasiswa" && viewer.peranProyek === "ketua");

  const hasil = anggota.map((member) => {
    // Atribusi skor tugas & ketepatan waktu mengikuti task.pic_id aktif saat ini (progress_logs.user_id tetap menyimpan penulis historis).
    const milik = semuaTugas.filter((task) => task.pic_id === member.id);

    const totalBobot = milik.reduce((sum, task) => sum + task.bobot, 0);
    const skorTugas =
      totalBobot > 0
        ? bulat1(milik.reduce((sum, task) => sum + task.bobot * task.persen, 0) / totalBobot)
        : null;

    let tepat = 0;
    let terlambat = 0;
    const toLocalDate = deps.dateInTimezone || store.dateInTimezone;
    for (const task of milik) {
      if (!task.deadline) continue;
      if (task.persen >= 100) {
        const completedDate = task.completed_at ? toLocalDate(task.completed_at) : null;
        if (completedDate && completedDate <= task.deadline) tepat++;
        else terlambat++;
      } else if (hariIni > task.deadline) {
        terlambat++;
      }
    }
    const skorWaktu =
      tepat + terlambat > 0 ? bulat1((tepat / (tepat + terlambat)) * 100) : null;

    const memberRatings = ratings.filter(
      (rating) => rating.ratee_id === member.id && activeMemberIds.has(rating.rater_id)
    );
    const skors = memberRatings.map((rating) => rating.skor);
    const hasViewerRatedMember = viewerId !== null && memberRatings.some((rating) => rating.rater_id === viewerId);
    const needsAnonymityGuard = isKetuaViewer || hasViewerRatedMember;
    const otherRatings = needsAnonymityGuard
      ? memberRatings.filter((rating) => rating.rater_id !== viewerId)
      : memberRatings;

    const tersembunyiAnonim = needsAnonymityGuard && otherRatings.length < MIN_PENILAI_LAIN_KETUA;
    const cukup = !tersembunyiAnonim && skors.length >= MIN_PENILAI;
    const rata = cukup ? skors.reduce((sum, score) => sum + score, 0) / skors.length : null;
    const skorPenilaian = rata === null ? null : bulat1((rata / 5) * 100);
    const perluDiperiksa =
      cukup && !needsAnonymityGuard && Math.max(...skors) - Math.min(...skors) >= SELISIH_TANDAI;
    const otherRubrikCount = otherRatings.filter(hasValidRubrik).length;
    const rubrikRata =
      cukup && (!needsAnonymityGuard || otherRubrikCount >= MIN_PENILAI_LAIN_KETUA)
        ? summarizeRubrik(memberRatings)
        : null;
    const catatanAnonim = cukup ? collectAnonNotes(memberRatings) : [];

    const komponen = [
      ["tugas", skorTugas],
      ["waktu", skorWaktu],
      ["penilaian", skorPenilaian],
    ].filter(([, score]) => score !== null);
    const jumlahBobot = komponen.reduce((sum, [key]) => sum + BOBOT[key], 0);
    const total = komponen.length
      ? bulat1(komponen.reduce((sum, [key, value]) => sum + BOBOT[key] * value, 0) / jumlahBobot)
      : null;

    return {
      id: member.id,
      nama: member.nama,
      peran_proyek: member.peran_proyek,
      tugas: { jumlah: milik.length, skor: skorTugas },
      waktu: { tepat, terlambat, skor: skorWaktu },
      penilaian: {
        jumlah_penilai: tersembunyiAnonim ? null : skors.length,
        rata_rata: rata === null ? null : bulat2(rata),
        skor: skorPenilaian,
        perlu_diperiksa: perluDiperiksa,
        ...(rubrikRata ? { rubrik_rata_rata: rubrikRata } : {}),
        ...(catatanAnonim.length ? { catatan_anonim: catatanAnonim } : {}),
        ...(tersembunyiAnonim ? { tersembunyi_anonim: true } : {}),
      },
      skor_total: total,
      lengkap: komponen.length === 3,
    };
  });

  hasil.sort((a, b) => a.nama.localeCompare(b.nama));
  const adaTersembunyi = hasil.some((a) => a.penilaian.tersembunyi_anonim);
  const catatan = adaTersembunyi
    ? "Skor ini hanya rekomendasi, bukan nilai akhir. Dosen yang menentukan nilai akhir. Sebagian penilaian rekan disembunyikan untuk menjaga anonimitas; skor total pada tampilan ini dihitung dari komponen yang tersedia sehingga dapat berbeda dari perhitungan penuh dosen."
    : "Skor ini hanya rekomendasi, bukan nilai akhir. Dosen yang menentukan nilai akhir.";
  return {
    bobot: { tugas: 40, waktu: 20, penilaian: 40 },
    min_penilai: MIN_PENILAI,
    catatan,
    anggota: hasil,
  };
}

module.exports = { hitungKontribusi, deriveTaskProgress, hasCompleteTaskProgress };
