import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession, getProjectAccess } from '@/lib/auth';
import { recalculateMemberScore } from '@/lib/services/scoringEngine';

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id: proyekId } = await params;
  const access = await getProjectAccess(proyekId, session.userId, session.globalRole);
  if (!access.isAuthorized || session.globalRole !== 'MAHASISWA') {
    return NextResponse.json({ error: 'Hanya anggota proyek yang dapat mengisi peer rating.' }, { status: 403 });
  }

  const { ratings } = await req.json();
  // Format ratings: [{ targetId: string, scores: [{ aspek: string, nilai: number }] }]

  const proyek = await prisma.proyek.findUnique({ where: { id: proyekId } });
  if (!proyek || !proyek.isPeerRatingOpen) {
    return NextResponse.json({ error: 'Sesi peer rating belum dibuka atau sudah dikunci.' }, { status: 400 });
  }

  if (!Array.isArray(ratings) || ratings.length === 0 || ratings.some((r) => r.targetId === session.userId)) {
    return NextResponse.json(
      { error: 'Validasi gagal: Data tidak valid atau terdeteksi penilaian diri sendiri.' },
      { status: 400 }
    );
  }

  // Validasi anggota target dan format nilai rating (skala 1-5)
  const projectMembers = await prisma.projectMember.findMany({
    where: { proyekId },
    select: { userId: true },
  });
  const memberSet = new Set(projectMembers.map((m) => m.userId));

  for (const item of ratings) {
    if (!item.targetId || !memberSet.has(item.targetId)) {
      return NextResponse.json(
        { error: 'Anggota yang dinilai harus merupakan bagian dari proyek ini.' },
        { status: 400 }
      );
    }
    if (!Array.isArray(item.scores) || item.scores.length === 0) {
      return NextResponse.json(
        { error: 'Format aspek penilaian tidak valid.' },
        { status: 400 }
      );
    }
    for (const s of item.scores) {
      const val = Number(s.nilai);
      if (isNaN(val) || val < 1 || val > 5) {
        return NextResponse.json(
          { error: 'Nilai rating harus berada dalam rentang skala 1 hingga 5.' },
          { status: 400 }
        );
      }
    }
  }

  try {
    await prisma.$transaction(async (tx) => {
      for (const item of ratings) {
        // A. Catat partisipasi (akan melempar error jika sudah pernah submit untuk target ini)
        await tx.ratingSubmission.create({
          data: {
            proyekId,
            evaluatorId: session.userId,
            targetId: item.targetId,
          },
        });

        // B. Simpan nilai anonim TANPA evaluatorId
        await tx.peerRatingScore.createMany({
          data: item.scores.map((s: { aspek: string; nilai: number }) => ({
            proyekId,
            targetId: item.targetId,
            aspek: s.aspek,
            nilai: Number(s.nilai),
          })),
        });
      }
    });

    // Perbarui skor kontribusi anggota yang dinilai
    for (const item of ratings) {
      await recalculateMemberScore(proyekId, item.targetId);
    }

    return NextResponse.json({ message: 'Peer rating anonim berhasil disimpan.' }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Anda sudah pernah mengirimkan peer rating untuk anggota ini.' },
      { status: 409 }
    );
  }
}