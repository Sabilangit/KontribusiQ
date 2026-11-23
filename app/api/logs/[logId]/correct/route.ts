import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { recalculateMemberScore } from '@/lib/services/scoringEngine';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ logId: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { logId } = await params;
  const { uraianBaru } = await req.json();

  if (!uraianBaru) {
    return NextResponse.json({ error: 'Uraian koreksi wajib diisi.' }, { status: 400 });
  }

  const oldLog = await prisma.logProgress.findUnique({
    where: { id: logId },
    include: { tugas: { select: { proyekId: true } } },
  });
  if (!oldLog) return NextResponse.json({ error: 'Log tidak ditemukan.' }, { status: 404 });

  if (oldLog.userId !== session.userId) {
    return NextResponse.json({ error: 'Anda hanya dapat mengoreksi log milik sendiri.' }, { status: 403 });
  }

  if (oldLog.isSuperseded) {
    return NextResponse.json(
      { error: 'Log ini sudah pernah dikoreksi. Silakan koreksi entri versi terbaru.' },
      { status: 400 }
    );
  }

  // Transaksi Append-Only: Log lama ditandai isSuperseded=true (tanpa mengubah uraiannya), lalu buat entri baru
  const correctionLog = await prisma.$transaction(async (tx) => {
    await tx.logProgress.update({
      where: { id: oldLog.id },
      data: { isSuperseded: true },
    });

    return await tx.logProgress.create({
      data: {
        tugasId: oldLog.tugasId,
        userId: session.userId,
        parentLogId: oldLog.id,
        tanggal: oldLog.tanggal,
        uraian: uraianBaru,
      },
    });
  });

  await recalculateMemberScore(oldLog.tugas.proyekId, session.userId);

  return NextResponse.json({
    message: 'Koreksi log berhasil dicatat secara append-only.',
    log: correctionLog,
  });
}