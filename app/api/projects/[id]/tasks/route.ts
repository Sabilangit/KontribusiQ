import { NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { getSession, getProjectAccess } from '@/lib/auth';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id: proyekId } = await params;
  const access = await getProjectAccess(proyekId, session.userId, session.globalRole);
  if (!access.isAuthorized) return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });

  const tasks = await prisma.tugas.findMany({
    where: { proyekId },
    include: {
      pic: { select: { id: true, nama: true, nim: true } },
      logs: {
        orderBy: { waktuInput: 'desc' },
        include: { bukti: true, penulis: { select: { nama: true } } },
      },
      verifications: {
        orderBy: { waktuVerifikasi: 'desc' },
        include: { verifikator: { select: { nama: true } } },
      },
    },
    orderBy: { createdAt: 'asc' },
  });

  return NextResponse.json({ tasks });
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const { id: proyekId } = await params;
  const access = await getProjectAccess(proyekId, session.userId, session.globalRole);

  // Aturan RBAC v2.0: Hanya KETUA proyek yang boleh membagi tugas
  if (!access.isKetua) {
    return NextResponse.json(
      { error: 'Hanya Ketua Proyek yang memiliki hak membagi tugas.' },
      { status: 403 }
    );
  }

  const { judul, deskripsi, picId, bobot, deadline } = await req.json();
  if (!judul || !picId || !deadline) {
    return NextResponse.json(
      { error: 'Judul, penanggung jawab (PIC), dan tenggat waktu wajib diisi.' },
      { status: 400 }
    );
  }

  const deadlineDate = new Date(deadline);
  if (isNaN(deadlineDate.getTime())) {
    return NextResponse.json(
      { error: 'Format tenggat waktu tidak valid.' },
      { status: 400 }
    );
  }

  const picMembership = await prisma.projectMember.findUnique({
    where: { proyekId_userId: { proyekId, userId: picId } },
  });
  if (!picMembership) {
    return NextResponse.json(
      { error: 'Pengguna yang ditugaskan (PIC) harus merupakan anggota proyek ini.' },
      { status: 400 }
    );
  }

  const task = await prisma.$transaction(async (tx) => {
    const created = await tx.tugas.create({
      data: {
        proyekId,
        picId,
        judul,
        deskripsi: deskripsi || null,
        bobot: Number(bobot) > 0 ? Number(bobot) : 1.0,
        deadline: deadlineDate,
        status: 'TODO',
      },
    });

    await tx.riwayatPerubahanTugas.create({
      data: {
        tugasId: created.id,
        pelakuId: session.userId,
        fieldChanged: 'CREATED',
        nilaiLama: null,
        nilaiBaru: `Tugas dibuat & ditugaskan ke PIC (${picId})`,
      },
    });

    return created;
  });

  return NextResponse.json({ message: 'Tugas berhasil dibuat.', task }, { status: 201 });
}