import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';

export async function POST(req: Request) {
  try {
    const { nama, email, nim, password, globalRole } = await req.json();

    if (!nama || !email || !password) {
      return NextResponse.json(
        { error: 'Nama, email, dan kata sandi wajib diisi.' },
        { status: 400 }
      );
    }

    if (password.length < 6) {
      return NextResponse.json(
        { error: 'Kata sandi minimal 6 karakter.' },
        { status: 400 }
      );
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: 'Email sudah terdaftar.' },
        { status: 409 }
      );
    }

    const role = globalRole === 'DOSEN' ? 'DOSEN' : 'MAHASISWA';

    if (role === 'MAHASISWA' && nim) {
      const existingNim = await prisma.user.findUnique({ where: { nim } });
      if (existingNim) {
        return NextResponse.json(
          { error: 'NIM sudah terdaftar.' },
          { status: 409 }
        );
      }
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.create({
      data: {
        nama,
        email,
        nim: role === 'MAHASISWA' ? nim || null : null,
        passwordHash,
        globalRole: role,
      },
      select: { id: true, nama: true, email: true, globalRole: true },
    });

    return NextResponse.json({ message: 'Registrasi berhasil.', user }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat registrasi.' },
      { status: 500 }
    );
  }
}