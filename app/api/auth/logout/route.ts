import { NextResponse } from 'next/server';
import { destroySession } from '@/lib/auth';

export async function POST(req: Request) {
  await destroySession();

  // If the request is from a browser form submission (not fetch/XHR),
  // redirect to the login page instead of returning JSON.
  const accept = req.headers.get('accept') || '';
  if (accept.includes('text/html')) {
    return NextResponse.redirect(new URL('/login', req.url));
  }

  return NextResponse.json({ message: 'Logout berhasil.' });
}