import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { taskId } = await params;
  const { statusBaru } = await req.json();

  const task = await prisma.tugas.findUnique({ where: { id: taskId } });
  if (!task) return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });

  if (task.picId !== session.userId) {
    return NextResponse.json({ error: 'Hanya PIC tugas yang dapat mengubah status pengerjaan.' }, { status: 403 });
  }

  // Validasi State Machine: Anggota tidak boleh melompat langsung ke DONE tanpa verifikasi
  const allowedTransitions: Record<string, string[]> = {
    TODO: ['IN_PROGRESS'],
    IN_PROGRESS: ['WAITING_VERIFICATION'],
  };

  if (!allowedTransitions[task.status]?.includes(statusBaru)) {
    return NextResponse.json(
      { error: `Transisi status dari ${task.status} ke ${statusBaru} tidak diizinkan.` },
      { status: 400 }
    );
  }

  const updated = await prisma.$transaction(async (tx) => {
    await tx.riwayatPerubahanTugas.create({
      data: {
        tugasId: taskId,
        pelakuId: session.userId,
        fieldChanged: 'status',
        nilaiLama: task.status,
        nilaiBaru: statusBaru,
      },
    });

    return await tx.tugas.update({
      where: { id: taskId },
      data: { status: statusBaru },
    });
  });

  return NextResponse.json({ message: 'Status tugas berhasil diperbarui.', task: updated });
}