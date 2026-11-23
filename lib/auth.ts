import { SignJWT, jwtVerify } from 'jose';
import { cookies } from 'next/headers';
import { prisma } from '@/lib/prisma';

const SECRET_KEY = new TextEncoder().encode(
  process.env.JWT_SECRET || 'kontribusiq-fallback-secret-key'
);
const COOKIE_NAME = 'kontribusiq_session';

export interface SessionPayload {
  userId: string;
  email: string;
  nama: string;
  globalRole: 'MAHASISWA' | 'DOSEN' | 'ADMIN';
}

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('7d')
    .sign(SECRET_KEY);

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 7, // 7 hari
  });
}

export async function getSession(): Promise<SessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;
  if (!token) return null;

  try {
    const { payload } = await jwtVerify(token, SECRET_KEY);
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

export async function destroySession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

/**
 * Helper RBAC Proyek: Memeriksa peran user di dalam proyek tertentu
 */
export async function getProjectAccess(proyekId: string, userId: string, globalRole: string) {
  if (globalRole === 'DOSEN' || globalRole === 'ADMIN') {
    return { isAuthorized: true, isKetua: false, canVerify: globalRole === 'DOSEN' };
  }

  const membership = await prisma.projectMember.findUnique({
    where: { proyekId_userId: { proyekId, userId } },
  });

  if (!membership) {
    return { isAuthorized: false, isKetua: false, canVerify: false };
  }

  const isKetua = membership.projectRole === 'KETUA';
  const canVerify = isKetua || membership.isCoVerifier;

  return { isAuthorized: true, isKetua, canVerify, membership };
}