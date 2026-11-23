import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';

async function AuthRedirect() {
  const session = await getSession();
  if (session) redirect('/dashboard');
  redirect('/login');
  // redirect() throws internally and never returns, but TypeScript needs
  // an explicit return to satisfy the ReactNode return type.
  return null;
}

export default function HomePage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-slate-950" />}>
      <AuthRedirect />
    </Suspense>
  );
}