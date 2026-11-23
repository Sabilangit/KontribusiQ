import { prisma } from '@/lib/prisma';

export async function recalculateMemberScore(proyekId: string, userId: string) {
  // 1. Ambil seluruh tugas proyek & tugas milik anggota ini
  const [allProjectTasks, userTasks, userLogs, peerScores, proyek] = await Promise.all([
    prisma.tugas.findMany({ where: { proyekId } }),
    prisma.tugas.findMany({ where: { proyekId, picId: userId } }),
    prisma.logProgress.findMany({
      where: {
        userId,
        tugas: { proyekId },
        isSuperseded: false,
      },
      select: { tanggal: true, tugasId: true },
    }),
    prisma.peerRatingScore.findMany({
      where: { proyekId, targetId: userId },
      select: { nilai: true },
    }),
    prisma.proyek.findUnique({
      where: { id: proyekId },
      select: { createdAt: true, tenggatAkhir: true },
    }),
  ]);

  if (!proyek) throw new Error('Proyek tidak ditemukan.');

  // =========================================================
  // A. S_tugas (Bobot 40%): Rasio bobot tugas DONE terhadap total bobot proyek
  // =========================================================
  const totalProjectWeight = allProjectTasks.reduce((sum, t) => sum + t.bobot, 0);
  const completedUserWeight = userTasks
    .filter((t) => t.status === 'DONE')
    .reduce((sum, t) => sum + t.bobot, 0);

  // Guard: Cegah division by zero jika proyek belum memiliki tugas/bobot
  const rawTaskRatio = totalProjectWeight > 0 ? completedUserWeight / totalProjectWeight : 0;
  const skorTugas = Math.min(100, rawTaskRatio * 100);

  // =========================================================
  // B. S_waktu (Bobot 25%): Faktor ketepatan waktu & penalti tugas macet
  // =========================================================
  let skorKecepatan = 0;
  if (userTasks.length > 0) {
    const timelinessFactors: number[] = userTasks.map((task) => {
      // Penalti mutlak 0.00 jika tugas macet (> 3 hari tanpa log)
      if (task.isStalled) return 0.0;

      if (task.status === 'DONE' && task.completedAt) {
        const diffMs = task.completedAt.getTime() - task.deadline.getTime();
        const diffDays = diffMs / (1000 * 60 * 60 * 24);

        if (diffDays <= 0) return 1.0;       // Tepat waktu / lebih awal
        if (diffDays <= 2) return 0.75;      // Terlambat 1-2 hari
        if (diffDays <= 5) return 0.5;       // Terlambat 3-5 hari
        return 0.25;                         // Terlambat > 5 hari
      }

      // Tugas aktif yang belum melewati deadline
      const now = new Date();
      return now <= task.deadline ? 0.8 : 0.2;
    });

    const avgFactor =
      timelinessFactors.reduce((sum, f) => sum + f, 0) / timelinessFactors.length;
    skorKecepatan = avgFactor * 100;
  }

  // =========================================================
  // C. S_log (Bobot 15%): Konsistensi hari aktif mengisi log harian
  // =========================================================
  const uniqueLogDates = new Set(
    userLogs.map((l) => l.tanggal.toISOString().split('T')[0])
  );
  const totalProjectDays = Math.max(
    1,
    Math.ceil(
      (Math.min(Date.now(), proyek.tenggatAkhir.getTime()) - proyek.createdAt.getTime()) /
        (1000 * 60 * 60 * 24)
    )
  );
  const skorLog = Math.min(100, (uniqueLogDates.size / totalProjectDays) * 100);

  // =========================================================
  // D. S_rating (Bobot 20%): Rata-rata skor Peer Rating Anonim (skala 1-5 -> 0-100)
  // =========================================================
  let skorRating = 0;
  if (peerScores.length > 0) {
    const avgRating =
      peerScores.reduce((sum, r) => sum + r.nilai, 0) / peerScores.length;
    skorRating = (avgRating / 5.0) * 100;
  }

  // =========================================================
  // TOTAL SKOR KONTRIBUSI AKHIR (0 - 100)
  // =========================================================
  const totalSkor = Number(
    (
      skorTugas * 0.4 +
      skorKecepatan * 0.25 +
      skorLog * 0.15 +
      skorRating * 0.2
    ).toFixed(2)
  );

  // Simpan hasil ke tabel skor_kontribusi
  return await prisma.skorKontribusi.upsert({
    where: {
      proyekId_userId: { proyekId, userId },
    },
    update: {
      skorTugas: Number(skorTugas.toFixed(2)),
      skorKecepatan: Number(skorKecepatan.toFixed(2)),
      skorLog: Number(skorLog.toFixed(2)),
      skorRating: Number(skorRating.toFixed(2)),
      totalSkor,
    },
    create: {
      proyekId,
      userId,
      skorTugas: Number(skorTugas.toFixed(2)),
      skorKecepatan: Number(skorKecepatan.toFixed(2)),
      skorLog: Number(skorLog.toFixed(2)),
      skorRating: Number(skorRating.toFixed(2)),
      totalSkor,
    },
  });
}