import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { prisma } from '@/lib/prisma';
import { createSession } from '@/lib/auth';

export async function POST(req: Request) {
  try {
    const { email, password } = await req.json();

    if (!email || !password) {
      return NextResponse.json(
        { error: 'Email dan kata sandi wajib diisi.' },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json(
        { error: 'Email atau kata sandi salah.' },
        { status: 401 }
      );
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) {
      return NextResponse.json(
        { error: 'Email atau kata sandi salah.' },
        { status: 401 }
      );
    }

    await createSession({
      userId: user.id,
      email: user.email,
      nama: user.nama,
      globalRole: user.globalRole,
    });

    return NextResponse.json({
      message: 'Login berhasil.',
      user: { id: user.id, nama: user.nama, email: user.email, globalRole: user.globalRole },
    });
  } catch {
    return NextResponse.json(
      { error: 'Terjadi kesalahan saat login.' },
      { status: 500 }
    );
  }
}