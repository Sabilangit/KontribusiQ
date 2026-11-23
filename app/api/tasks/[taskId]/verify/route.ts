import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession, getProjectAccess } from '@/lib/auth';
import { recalculateMemberScore } from '@/lib/services/scoringEngine';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ taskId: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { taskId } = await params;
  const { keputusan, catatan } = await req.json(); // APPROVED | REJECTED

  if (!['APPROVED', 'REJECTED'].includes(keputusan)) {
    return NextResponse.json({ error: 'Keputusan harus APPROVED atau REJECTED.' }, { status: 400 });
  }

  const task = await prisma.tugas.findUnique({ where: { id: taskId } });
  if (!task) return NextResponse.json({ error: 'Tugas tidak ditemukan.' }, { status: 404 });

  if (task.status !== 'WAITING_VERIFICATION') {
    return NextResponse.json(
      { error: 'Tugas ini belum berstatus WAITING_VERIFICATION.' },
      { status: 400 }
    );
  }

  // 1. Validasi RBAC Verifikator (Ketua / Co-Verifier / Dosen)
  const access = await getProjectAccess(task.proyekId, session.userId, session.globalRole);
  if (!access.canVerify) {
    return NextResponse.json(
      { error: 'Anda tidak memiliki wewenang verifikasi pada proyek ini.' },
      { status: 403 }
    );
  }

  // 2. Validasi Ketat Anti-Self-Approval
  if (task.picId === session.userId) {
    return NextResponse.json(
      { error: 'Pelanggaran Anti-Self-Approval: Anda tidak dapat memverifikasi tugas milik sendiri.' },
      { status: 403 }
    );
  }

  const nextStatus = keputusan === 'APPROVED' ? 'DONE' : 'IN_PROGRESS';

  const result = await prisma.$transaction(async (tx) => {
    const verification = await tx.verifikasiTugas.create({
      data: {
        tugasId: taskId,
        verifikatorId: session.userId,
        keputusan,
        catatan: catatan || null,
      },
    });

    await tx.riwayatPerubahanTugas.create({
      data: {
        tugasId: taskId,
        pelakuId: session.userId,
        fieldChanged: 'status',
        nilaiLama: task.status,
        nilaiBaru: nextStatus,
      },
    });

    const updatedTask = await tx.tugas.update({
      where: { id: taskId },
      data: {
        status: nextStatus,
        completedAt: keputusan === 'APPROVED' ? new Date() : null,
      },
    });

    // Kirim notifikasi hasil verifikasi ke PIC tugas
    await tx.notifikasi.create({
      data: {
        userId: task.picId,
        tipe: 'VERIFICATION_RESULT',
        pesan: `Tugas "${task.judul}" telah ${keputusan === 'APPROVED' ? 'DISETUJUI' : 'DITOLAK'}${catatan ? `: ${catatan}` : '.'}`,
      },
    });

    return { verification, updatedTask };
  });

  // Hitung ulang skor kontribusi seluruh anggota proyek jika disetujui
  if (keputusan === 'APPROVED') {
    const members = await prisma.projectMember.findMany({ where: { proyekId: task.proyekId } });
    for (const m of members) {
      await recalculateMemberScore(task.proyekId, m.userId);
    }
  }

  return NextResponse.json({
    message: `Tugas berhasil ${keputusan === 'APPROVED' ? 'disetujui' : 'dikembalikan untuk revisi'}.`,
    ...result,
  });
}