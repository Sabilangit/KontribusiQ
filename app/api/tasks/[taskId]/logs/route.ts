import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';
import { recalculateMemberScore } from '@/lib/services/scoringEngine';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { taskId } = await params;
  const { tanggal, uraian, tautanBukti, jenisBukti } = await req.json();

  if (!tanggal || !uraian) {
    return NextResponse.json({ error: 'Tanggal dan uraian wajib diisi.' }, { status: 400 });
  }

  const task = await prisma.tugas.findUnique({ where: { id: taskId } });
  if (!task) return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });

  // Validasi PIC tugas
  if (task.picId !== session.userId) {
    return NextResponse.json(
      { error: 'Hanya penanggung jawab (PIC) tugas yang dapat mengisi log ini.' },
      { status: 403 }
    );
  }

  // Validasi batas maksimal 1 log valid per tugas per hari
  const targetDate = new Date(tanggal);
  targetDate.setUTCHours(0, 0, 0, 0);

  const existingDailyLog = await prisma.logProgress.findFirst({
    where: {
      tugasId: taskId,
      userId: session.userId,
      tanggal: targetDate,
      parentLogId: null, // Log utama harian (bukan entri koreksi)
    },
  });

  if (existingDailyLog) {
    return NextResponse.json(
      { error: 'Log harian untuk tugas ini pada tanggal tersebut sudah ada. Gunakan fitur Koreksi Log.' },
      { status: 409 }
    );
  }

  // Validasi format URL jika ada tautan bukti
  if (tautanBukti) {
    try {
      new URL(tautanBukti);
    } catch {
      return NextResponse.json({ error: 'Format URL tautan bukti tidak valid.' }, { status: 400 });
    }
  }

  const newLog = await prisma.$transaction(async (tx) => {
    const createdLog = await tx.logProgress.create({
      data: {
        tugasId: taskId,
        userId: session.userId,
        tanggal: targetDate,
        uraian,
        ...(tautanBukti
          ? {
              bukti: {
                create: {
                  tautanBukti,
                  jenisBukti: jenisBukti || 'LINK_DOKUMEN',
                },
              },
            }
          : {}),
      },
      include: { bukti: true },
    });

    // Reset flag tugas macet jika sebelumnya macet
    if (task.isStalled) {
      await tx.tugas.update({
        where: { id: taskId },
        data: { isStalled: false },
      });
    }

    return createdLog;
  });

  await recalculateMemberScore(task.proyekId, session.userId);

  return NextResponse.json({ message: 'Log harian berhasil disimpan.', log: newLog }, { status: 201 });
}
