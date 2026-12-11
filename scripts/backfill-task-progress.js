const store = require("../lib/store");
const { deriveTaskProgress } = require("../lib/skor");

function statusFromPercent(persen, latestLogStatus = null, existingStatus = null) {
  if (persen >= 100) return "selesai";
  if (persen > 0) return "sedang_dikerjakan";
  if (latestLogStatus === "sedang_dikerjakan" || (!latestLogStatus && existingStatus === "sedang_dikerjakan")) {
    return "sedang_dikerjakan";
  }
  return "belum_dimulai";
}

function needsBackfill(task) {
  if (!task || !task.id) return false;
  return (
    typeof task.persen !== "number" ||
    task.aktivitas_terakhir === undefined ||
    task.completed_at === undefined
  );
}

async function backfillTaskProgress({
  dryRun = false,
  force = false,
  deps = store,
  log = console.log,
} = {}) {
  const allTasks = await deps.list("tasks");
  const candidates = force ? allTasks : allTasks.filter(needsBackfill);

  if (!candidates.length) {
    log(`Selesai: ${allTasks.length} tugas dipindai, semua sudah memiliki ringkasan progres.`);
    return { scanned: allTasks.length, candidates: 0, updated: 0, dryRun, updates: [] };
  }

  const candidateIds = candidates.map((t) => t.id).filter(Boolean);
  const allLogs = candidateIds.length ? await deps.listIn("progress_logs", "task_id", candidateIds) : [];
  const logsByTask = new Map();
  for (const item of allLogs) {
    if (!logsByTask.has(item.task_id)) logsByTask.set(item.task_id, []);
    logsByTask.get(item.task_id).push(item);
  }

  const updates = candidates.filter((t) => t && t.id).map((task) => {
    const taskLogs = (logsByTask.get(task.id) || []).slice().sort((a, b) => a.id - b.id);
    const latestLog = taskLogs.length ? taskLogs[taskLogs.length - 1] : null;
    const derived = deriveTaskProgress(task, taskLogs);
    const patch = {
      persen: derived.persen,
      aktivitas_terakhir: derived.aktivitas_terakhir,
      completed_at: derived.completed_at,
      status: statusFromPercent(derived.persen, latestLog ? latestLog.status : null, task.status || null),
    };
    return { id: task.id, patch };
  });

  if (dryRun) {
    log(
      `[DRY-RUN] ${allTasks.length} tugas dipindai, ${updates.length} tugas perlu diisi ulang (tidak ada data ditulis).`
    );
    return { scanned: allTasks.length, candidates: updates.length, updated: 0, dryRun: true, updates };
  }

  let updated = 0;
  if (deps.db && typeof deps.db.batch === "function" && typeof deps.ref === "function") {
    for (let offset = 0; offset < updates.length; offset += 400) {
      const slice = updates.slice(offset, offset + 400);
      const batch = deps.db.batch();
      for (const item of slice) {
        batch.update(deps.ref("tasks", item.id), item.patch);
      }
      await batch.commit();
      updated += slice.length;
    }
  } else {
    for (const item of updates) {
      await deps.update("tasks", item.id, item.patch);
      updated++;
    }
  }

  log(`Selesai: ${allTasks.length} tugas dipindai, ${updated} tugas berhasil diperbarui.`);
  return { scanned: allTasks.length, candidates: updates.length, updated, dryRun: false, updates };
}

if (require.main === module) {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const force = args.has("--force");
  backfillTaskProgress({ dryRun, force }).catch((error) => {
    console.error("Backfill progres tugas gagal:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { backfillTaskProgress, needsBackfill, statusFromPercent };
