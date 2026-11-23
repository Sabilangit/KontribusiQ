import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getSession } from '@/lib/auth';

async function UserHeaderInfo() {
  const session = await getSession();
  if (!session) redirect('/login');

  return (
    <p className="text-xs text-slate-400">
      {session.nama} • <span className="text-blue-400 font-medium">{session.globalRole}</span>
    </p>
  );
}

async function ProjectList() {
  const session = await getSession();
  if (!session) redirect('/login');

  const isDosen = session.globalRole === 'DOSEN' || session.globalRole === 'ADMIN';

  const projects = await prisma.proyek.findMany({
    where: isDosen ? undefined : { members: { some: { userId: session.userId } } },
    include: {
      mataKuliah: true,
      members: isDosen ? false : { where: { userId: session.userId } },
      _count: { select: { members: true, tasks: true } },
    },
    orderBy: { createdAt: 'desc' },
  });

  if (projects.length === 0) {
    return (
      <div className="p-8 bg-slate-900 border border-slate-800 rounded-2xl text-center text-slate-400">
        Belum ada proyek yang terdaftar pada akun Anda.
      </div>
    );
  }

  return (
    <div className="grid md:grid-cols-2 gap-5">
      {projects.map((proyek) => {
        const myMembership = 'members' in proyek && Array.isArray(proyek.members) ? proyek.members[0] : null;
        return (
          <Link
            key={proyek.id}
            href={`/projects/${proyek.id}`}
            className="block p-6 bg-slate-900 hover:bg-slate-900/80 border border-slate-800 hover:border-blue-500/50 rounded-2xl transition"
          >
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="px-2.5 py-1 text-xs font-medium bg-blue-500/10 text-blue-400 rounded-md">
                {proyek.mataKuliah.kodeMk} • {proyek.mataKuliah.namaMk}
              </span>
              {myMembership && (
                <span className="px-2.5 py-1 text-xs font-semibold bg-emerald-500/10 text-emerald-400 rounded-md">
                  {myMembership.projectRole}
                  {myMembership.isCoVerifier && myMembership.projectRole !== 'KETUA'
                    ? ' (Co-Verifier)'
                    : ''}
                </span>
              )}
            </div>

            <h3 className="text-lg font-bold text-white mb-1">{proyek.namaProyek}</h3>
            <p className="text-sm text-slate-400 line-clamp-2 mb-4">
              {proyek.deskripsi || 'Tidak ada deskripsi proyek.'}
            </p>

            <div className="pt-4 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
              <span>
                Kode Undangan: <strong className="text-slate-200">{proyek.kodeUndangan}</strong>
              </span>
              <span>
                {proyek._count.members} Anggota • {proyek._count.tasks} Tugas
              </span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/70 backdrop-blur sticky top-0 z-10">
        <div className="max-w-6xl mx-auto px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-white">KontribusiQ</h1>
            <Suspense fallback={<p className="text-xs text-slate-500">Memuat sesi...</p>}>
              <UserHeaderInfo />
            </Suspense>
          </div>
          <form action="/api/auth/logout" method="POST">
            <button
              type="submit"
              className="px-3.5 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg transition cursor-pointer"
            >
              Keluar
            </button>
          </form>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-6 py-8">
        <div className="mb-6">
          <h2 className="text-xl font-bold">Daftar Proyek Kelompok</h2>
          <p className="text-sm text-slate-400 mt-1">
            Pilih proyek untuk mengelola tugas, mengisi log harian append-only, atau melihat skor kontribusi.
          </p>
        </div>

        <Suspense
          fallback={
            <div className="grid md:grid-cols-2 gap-5">
              <div className="h-44 bg-slate-900/60 border border-slate-800 rounded-2xl animate-pulse" />
              <div className="h-44 bg-slate-900/60 border border-slate-800 rounded-2xl animate-pulse" />
            </div>
          }
        >
          <ProjectList />
        </Suspense>
      </main>
    </div>
  );
}