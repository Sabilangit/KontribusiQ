import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { prisma } from '@/lib/prisma';
import { getSession, getProjectAccess } from '@/lib/auth';

/* ── Helper: status → color mapping ──────────────────────── */
function statusColor(status: string) {
  switch (status) {
    case 'DONE': return { bar: 'bg-emerald-500', badge: 'badge-emerald', text: 'Selesai' };
    case 'WAITING_VERIFICATION': return { bar: 'bg-amber-500', badge: 'badge-amber', text: 'Menunggu Verifikasi' };
    case 'IN_PROGRESS': return { bar: 'bg-blue-500', badge: 'badge-blue', text: 'Sedang Dikerjakan' };
    default: return { bar: 'bg-slate-600', badge: 'badge-purple', text: 'Belum Mulai' };
  }
}

/* ── Helper: rank color for scores ───────────────────────── */
function rankColor(index: number) {
  if (index === 0) return 'from-amber-400 to-yellow-300'; // gold
  if (index === 1) return 'from-slate-300 to-slate-400';  // silver
  if (index === 2) return 'from-amber-600 to-amber-500';  // bronze
  return 'from-blue-400 to-blue-500';
}

/* ── Helper: initials from name ──────────────────────────── */
function getInitials(name: string) {
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

/* ── Helper: deadline status ─────────────────────────────── */
function deadlineStatus(deadline: Date) {
  const now = new Date();
  const diff = deadline.getTime() - now.getTime();
  const daysLeft = diff / (1000 * 60 * 60 * 24);
  if (daysLeft < 0) return 'overdue';
  if (daysLeft < 3) return 'approaching';
  return 'normal';
}

/* ── Loading Skeleton ────────────────────────────────────── */
function LoadingSkeleton() {
  return (
    <div className="space-y-8 animate-fade-in">
      {/* Header skeleton */}
      <div className="glass rounded-2xl p-6">
        <div className="shimmer h-4 w-48 mb-4 rounded" />
        <div className="shimmer h-8 w-80 mb-3 rounded" />
        <div className="shimmer h-4 w-64 rounded" />
      </div>
      {/* Content skeleton */}
      <div className="grid lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="card" style={{ animationDelay: `${i * 100}ms` }}>
              <div className="shimmer h-5 w-32 mb-3 rounded" />
              <div className="shimmer h-6 w-64 mb-2 rounded" />
              <div className="shimmer h-4 w-full mb-4 rounded" />
              <div className="shimmer h-20 w-full rounded" />
            </div>
          ))}
        </div>
        <div className="space-y-4">
          <div className="card">
            <div className="shimmer h-5 w-40 mb-4 rounded" />
            {[1, 2, 3].map((i) => (
              <div key={i} className="shimmer h-16 w-full mb-3 rounded" />
            ))}
          </div>
          <div className="card">
            <div className="shimmer h-5 w-36 mb-4 rounded" />
            {[1, 2].map((i) => (
              <div key={i} className="shimmer h-12 w-full mb-3 rounded" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Main Content Component ──────────────────────────────── */
async function ProjectWorkspaceContent({ params }: { params: Promise<{ id: string }> }) {
  const { id: proyekId } = await params;
  const session = await getSession();
  if (!session) redirect('/login');

  const access = await getProjectAccess(proyekId, session.userId, session.globalRole);
  if (!access.isAuthorized) {
    return (
      <div className="flex items-center justify-center min-h-[60vh] animate-fade-in-up">
        <div className="card text-center max-w-md mx-auto py-12 px-8">
          {/* Lock SVG */}
          <div className="mx-auto mb-6 w-16 h-16 rounded-2xl bg-red-500/10 border border-red-500/20 flex items-center justify-center">
            <svg className="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-red-400 mb-2">Akses Ditolak</h2>
          <p className="text-sm text-[var(--text-muted)] mb-6">
            Anda bukan anggota dari proyek ini. Hubungi ketua proyek untuk mendapatkan undangan.
          </p>
          <Link href="/dashboard" className="btn-primary">
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 19.5L3 12m0 0l7.5-7.5M3 12h18" />
            </svg>
            Kembali ke Dashboard
          </Link>
        </div>
      </div>
    );
  }

  const [proyek, tasks, members, scores] = await Promise.all([
    prisma.proyek.findUnique({
      where: { id: proyekId },
      include: { mataKuliah: true, creator: { select: { nama: true } } },
    }),
    prisma.tugas.findMany({
      where: { proyekId },
      include: {
        pic: { select: { id: true, nama: true } },
        logs: {
          where: { isSuperseded: false },
          orderBy: { waktuInput: 'desc' },
          include: { bukti: true, penulis: { select: { nama: true } } },
        },
        verifications: {
          orderBy: { waktuVerifikasi: 'desc' },
          include: { verifikator: { select: { nama: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.projectMember.findMany({
      where: { proyekId },
      include: { user: { select: { id: true, nama: true, email: true } } },
    }),
    prisma.skorKontribusi.findMany({
      where: { proyekId },
      include: { user: { select: { nama: true } } },
      orderBy: { totalSkor: 'desc' },
    }),
  ]);

  if (!proyek) redirect('/dashboard');

  const maxScore = scores.length > 0 ? Math.max(...scores.map(s => s.totalSkor), 1) : 1;

  return (
    <div className="space-y-8">
      {/* ═══════════════════ PROJECT HEADER (Hero) ═══════════════════ */}
      <div
        className="glass rounded-2xl overflow-hidden animate-fade-in-up"
        style={{ borderLeft: '3px solid transparent', borderImage: 'linear-gradient(to bottom, var(--accent-blue), var(--accent-purple)) 1' }}
      >
        <div className="p-6 flex flex-col md:flex-row md:items-start justify-between gap-5">
          {/* Left side */}
          <div className="flex-1 min-w-0">
            {/* Breadcrumb */}
            <nav className="flex items-center gap-2 mb-3 text-xs">
              <Link
                href="/dashboard"
                className="text-[var(--text-muted)] hover:text-[var(--accent-blue-light)] transition-colors hover:underline underline-offset-2"
              >
                Dashboard
              </Link>
              <span className="text-[var(--text-muted)]">/</span>
              <span className="text-[var(--text-secondary)] truncate">{proyek.namaProyek}</span>
            </nav>

            {/* Project name */}
            <h1 className="text-2xl font-bold text-white mb-1 gradient-text">{proyek.namaProyek}</h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">{proyek.deskripsi}</p>

            {/* Ketua badge */}
            {access.isKetua && (
              <div className="mt-3">
                <span className="badge badge-amber">
                  <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M5 16L3 5l5.5 5L12 4l3.5 6L21 5l-2 11H5zm0 2h14v2H5v-2z" />
                  </svg>
                  Mode Ketua
                </span>
              </div>
            )}
          </div>

          {/* Right side info panel */}
          <div className="flex items-center gap-4 bg-[var(--bg-primary)]/60 px-5 py-3.5 rounded-xl border border-[var(--border)] shrink-0">
            {/* Kode Undangan */}
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">Kode Undangan</div>
              <div className="flex items-center gap-2">
                <code className="font-mono font-bold text-[var(--accent-blue-light)] text-sm bg-blue-500/10 px-2.5 py-1 rounded-lg border border-blue-500/20">
                  {proyek.kodeUndangan}
                </code>
                <button className="p-1 rounded hover:bg-white/5 transition-colors group" title="Salin kode">
                  <svg className="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--accent-blue-light)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
                  </svg>
                </button>
              </div>
            </div>

            {/* Divider */}
            <div className="h-10 w-px bg-[var(--border)]" />

            {/* Tenggat Akhir */}
            <div className="text-center">
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-1">Tenggat Akhir</div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--text-primary)]">
                <svg className="w-4 h-4 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                </svg>
                {new Date(proyek.tenggatAkhir).toLocaleDateString('id-ID', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ═══════════════════ MAIN CONTENT ═══════════════════════════ */}
      <div className="grid lg:grid-cols-3 gap-8">

        {/* ──── LEFT COLUMN: Tasks & Progress (2 span) ──── */}
        <div className="lg:col-span-2 space-y-6">
          {/* Section header */}
          <div className="flex items-center gap-3">
            <h2 className="text-lg font-bold text-white">Daftar Pekerjaan & Progres</h2>
            <span className="badge badge-blue">{tasks.length} tugas</span>
          </div>

          {tasks.length === 0 ? (
            /* Empty state */
            <div className="card text-center py-16 animate-fade-in-up">
              <div className="mx-auto mb-5 w-16 h-16 rounded-2xl bg-[var(--bg-tertiary)] flex items-center justify-center">
                <svg className="w-8 h-8 text-[var(--text-muted)]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15c1.012 0 1.867.668 2.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z" />
                </svg>
              </div>
              <p className="text-[var(--text-muted)] text-sm">Belum ada tugas yang dibuat dalam proyek ini.</p>
              <p className="text-[var(--text-muted)] text-xs mt-1">Ketua proyek dapat menambahkan tugas baru.</p>
            </div>
          ) : (
            <div className="space-y-4">
              {tasks.map((task, taskIndex) => {
                const isMyTask = task.picId === session.userId;
                const canVerifyThisTask = access.canVerify && !isMyTask;
                const sc = statusColor(task.status);
                const dl = deadlineStatus(new Date(task.deadline));

                return (
                  <div
                    key={task.id}
                    className="card relative overflow-hidden animate-fade-in-up group"
                    style={{ animationDelay: `${taskIndex * 80}ms` }}
                  >
                    {/* Left color bar */}
                    <div className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-2xl ${sc.bar}`} />

                    <div className="pl-3">
                      {/* Header row */}
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`badge ${sc.badge}`}>{sc.text}</span>
                          {task.isStalled && (
                            <span className="badge badge-red">
                              <span className="relative flex h-2 w-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75" />
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-red-500" />
                              </span>
                              Macet &gt;3 Hari
                            </span>
                          )}
                          <span className="badge bg-[var(--bg-tertiary)] text-[var(--text-secondary)] border border-[var(--border)]">
                            ⚖️ Bobot: {task.bobot}
                          </span>
                        </div>
                        {/* PIC avatar */}
                        <div className="flex items-center gap-2 shrink-0">
                          <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center text-[10px] font-bold text-white">
                            {getInitials(task.pic.nama)}
                          </div>
                          <span className="text-xs text-[var(--text-secondary)]">{task.pic.nama}</span>
                        </div>
                      </div>

                      {/* Task title & description */}
                      <h3 className="font-bold text-white text-base mb-0.5">{task.judul}</h3>
                      <p className="text-xs text-[var(--text-muted)] leading-relaxed">{task.deskripsi}</p>

                      {/* ── Log Progress Section ── */}
                      <div className="mt-4 pt-4 border-t border-[var(--border)]">
                        <div className="flex items-center gap-2 mb-3">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">📋 Log Progres Terbaru</span>
                          {task.logs.length > 0 && (
                            <span className="badge badge-blue text-[10px]">{task.logs.length}</span>
                          )}
                        </div>

                        {task.logs.length === 0 ? (
                          <div className="flex items-center gap-2 py-3 text-xs text-[var(--text-muted)] italic">
                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                              <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z" />
                            </svg>
                            Belum ada log harian diunggah.
                          </div>
                        ) : (
                          <div className="relative ml-2">
                            {/* Timeline vertical line */}
                            <div className="absolute left-[5px] top-2 bottom-2 w-px bg-[var(--border)]" />

                            <div className="space-y-3">
                              {task.logs.map((log) => (
                                <div key={log.id} className="relative pl-6">
                                  {/* Timeline dot */}
                                  <div className="absolute left-0 top-2 w-[11px] h-[11px] rounded-full border-2 border-blue-500 bg-[var(--bg-secondary)]" />

                                  <div className="p-3 rounded-xl bg-[var(--bg-primary)]/60 border border-[var(--border)] text-xs space-y-1.5">
                                    <div className="flex justify-between items-center">
                                      <span className="text-[var(--text-secondary)]">
                                        <strong className="text-[var(--text-primary)]">{log.penulis.nama}</strong>
                                        <span className="mx-1.5 text-[var(--text-muted)]">•</span>
                                        {new Date(log.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })}
                                      </span>
                                      <span className="text-[10px] text-[var(--text-muted)]">
                                        {new Date(log.waktuInput).toLocaleTimeString()}
                                      </span>
                                    </div>
                                    <p className="text-[var(--text-secondary)] leading-relaxed">{log.uraian}</p>
                                    {log.bukti.length > 0 && (
                                      <div className="flex flex-wrap gap-1.5 pt-1">
                                        {log.bukti.map((b) => (
                                          <a
                                            key={b.id}
                                            href={b.tautanBukti}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium bg-blue-500/10 text-[var(--accent-blue-light)] border border-blue-500/20 hover:bg-blue-500/20 transition-colors"
                                          >
                                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                              <path strokeLinecap="round" strokeLinejoin="round" d="M13.19 8.688a4.5 4.5 0 011.242 7.244l-4.5 4.5a4.5 4.5 0 01-6.364-6.364l1.757-1.757m9.86-2.54a4.5 4.5 0 00-1.242-7.244l-4.5-4.5a4.5 4.5 0 00-6.364 6.364L4.34 8.374" />
                                            </svg>
                                            {b.jenisBukti}
                                          </a>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* ── Verification Info ── */}
                      {task.verifications.length > 0 && (
                        <div className={`mt-3 p-3 rounded-xl border text-xs ${
                          task.verifications[0].keputusan === 'APPROVED'
                            ? 'bg-emerald-500/5 border-emerald-500/20'
                            : 'bg-red-500/5 border-red-500/20'
                        }`}>
                          <div className="flex items-start gap-2">
                            <span className="text-base mt-[-1px]">
                              {task.verifications[0].keputusan === 'APPROVED' ? '✅' : '❌'}
                            </span>
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-0.5">
                                <span className="font-semibold text-[var(--text-secondary)]">Verifikasi Terakhir:</span>
                                <span className={`font-bold ${task.verifications[0].keputusan === 'APPROVED' ? 'text-emerald-400' : 'text-red-400'}`}>
                                  {task.verifications[0].keputusan}
                                </span>
                              </div>
                              {task.verifications[0].catatan && (
                                <p className="text-[var(--text-secondary)] italic">&quot;{task.verifications[0].catatan}&quot;</p>
                              )}
                              <p className="text-[var(--text-muted)] text-[10px] mt-1">
                                Oleh: {task.verifications[0].verifikator.nama}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}

                      {/* ── Action hints (bottom) ── */}
                      <div className="mt-3 pt-3 border-t border-[var(--border)] flex items-center justify-between text-xs">
                        <div className={`flex items-center gap-1.5 ${
                          dl === 'overdue' ? 'text-red-400' : dl === 'approaching' ? 'text-amber-400' : 'text-[var(--text-muted)]'
                        }`}>
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 012.25-2.25h13.5A2.25 2.25 0 0121 7.5v11.25m-18 0A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75m-18 0v-7.5A2.25 2.25 0 015.25 9h13.5A2.25 2.25 0 0121 11.25v7.5" />
                          </svg>
                          {dl === 'overdue' && 'Terlambat! '}
                          {dl === 'approaching' && 'Segera! '}
                          {new Date(task.deadline).toLocaleDateString('id-ID')}
                        </div>
                        <div className="flex gap-2">
                          {isMyTask && task.status === 'IN_PROGRESS' && (
                            <span className="text-[var(--accent-blue-light)] italic flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v6m3-3H9m12 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              Gunakan Log untuk ajukan verifikasi.
                            </span>
                          )}
                          {canVerifyThisTask && task.status === 'WAITING_VERIFICATION' && (
                            <span className="text-amber-400 font-medium flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" />
                              </svg>
                              Menunggu verifikasi Anda
                            </span>
                          )}
                          {isMyTask && task.status === 'WAITING_VERIFICATION' && (
                            <span className="text-amber-400 italic flex items-center gap-1">
                              <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                              </svg>
                              Menunggu verifikasi ketua/co-verifier.
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ──── RIGHT COLUMN: Scores & Members (1 span) ──── */}
        <div className="space-y-6">

          {/* ── Contribution Scores Card ── */}
          <div className="card animate-fade-in-up" style={{ animationDelay: '200ms' }}>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-lg">🏆</span>
              <h2 className="text-lg font-bold text-white">Skor Kontribusi Tim</h2>
            </div>
            <p className="text-[10px] text-[var(--text-muted)] mb-4 leading-relaxed">
              Kalkulasi otomatis: bobot tugas (40%) + kecepatan (25%) + konsistensi log (15%) + peer rating (20%)
            </p>

            {scores.length === 0 ? (
              <div className="text-center py-6">
                <p className="text-sm text-[var(--text-muted)] italic">Belum ada data kontribusi</p>
              </div>
            ) : (
              <div className="space-y-3">
                {scores.map((sc, idx) => (
                  <div
                    key={sc.id}
                    className="p-4 rounded-xl bg-[var(--bg-primary)]/60 border border-[var(--border)] space-y-3 animate-fade-in-up"
                    style={{ animationDelay: `${300 + idx * 100}ms` }}
                  >
                    {/* Name + total score */}
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        {idx < 3 && (
                          <span className="text-sm">{idx === 0 ? '🥇' : idx === 1 ? '🥈' : '🥉'}</span>
                        )}
                        <span className="font-bold text-white text-sm">{sc.user.nama}</span>
                      </div>
                      <span className={`text-xl font-bold bg-gradient-to-r ${rankColor(idx)} bg-clip-text text-transparent`}>
                        {sc.totalSkor}
                      </span>
                    </div>

                    {/* Visual score bars */}
                    <div className="space-y-2">
                      {/* Tugas bar — blue */}
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[var(--text-muted)]">Tugas</span>
                          <span className="text-[var(--accent-blue-light)] font-medium">{sc.skorTugas}</span>
                        </div>
                        <div className="score-bar" style={{ '--score-width': `${maxScore > 0 ? (sc.skorTugas / maxScore) * 100 : 0}%` } as React.CSSProperties}>
                          <div
                            className="absolute inset-0 rounded-full animate-score-fill"
                            style={{
                              width: `${maxScore > 0 ? (sc.skorTugas / maxScore) * 100 : 0}%`,
                              background: 'linear-gradient(90deg, var(--accent-blue), var(--accent-blue-light))',
                            }}
                          />
                        </div>
                      </div>

                      {/* Waktu bar — emerald */}
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[var(--text-muted)]">Waktu</span>
                          <span className="text-[var(--accent-emerald-light)] font-medium">{sc.skorKecepatan}</span>
                        </div>
                        <div className="score-bar" style={{ '--score-width': `${maxScore > 0 ? (sc.skorKecepatan / maxScore) * 100 : 0}%` } as React.CSSProperties}>
                          <div
                            className="absolute inset-0 rounded-full animate-score-fill"
                            style={{
                              width: `${maxScore > 0 ? (sc.skorKecepatan / maxScore) * 100 : 0}%`,
                              background: 'linear-gradient(90deg, var(--accent-emerald), var(--accent-emerald-light))',
                              animationDelay: '200ms',
                            }}
                          />
                        </div>
                      </div>

                      {/* Log bar — amber */}
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[var(--text-muted)]">Log</span>
                          <span className="text-[var(--accent-amber-light)] font-medium">{sc.skorLog}</span>
                        </div>
                        <div className="score-bar" style={{ '--score-width': `${maxScore > 0 ? (sc.skorLog / maxScore) * 100 : 0}%` } as React.CSSProperties}>
                          <div
                            className="absolute inset-0 rounded-full animate-score-fill"
                            style={{
                              width: `${maxScore > 0 ? (sc.skorLog / maxScore) * 100 : 0}%`,
                              background: 'linear-gradient(90deg, var(--accent-amber), var(--accent-amber-light))',
                              animationDelay: '400ms',
                            }}
                          />
                        </div>
                      </div>

                      {/* Rating bar — purple */}
                      <div className="space-y-0.5">
                        <div className="flex justify-between text-[10px]">
                          <span className="text-[var(--text-muted)]">Rating</span>
                          <span className="text-[var(--accent-purple-light)] font-medium">{sc.skorRating}</span>
                        </div>
                        <div className="score-bar" style={{ '--score-width': `${maxScore > 0 ? (sc.skorRating / maxScore) * 100 : 0}%` } as React.CSSProperties}>
                          <div
                            className="absolute inset-0 rounded-full animate-score-fill"
                            style={{
                              width: `${maxScore > 0 ? (sc.skorRating / maxScore) * 100 : 0}%`,
                              background: 'linear-gradient(90deg, var(--accent-purple), var(--accent-purple-light))',
                              animationDelay: '600ms',
                            }}
                          />
                        </div>
                      </div>
                    </div>

                    {/* Sub-scores grid */}
                    <div className="grid grid-cols-4 gap-1 text-[10px] text-center pt-2 border-t border-[var(--border)]">
                      <div className="text-[var(--text-muted)]">Tugas <strong className="block text-[var(--accent-blue-light)]">{sc.skorTugas}</strong></div>
                      <div className="text-[var(--text-muted)]">Waktu <strong className="block text-[var(--accent-emerald-light)]">{sc.skorKecepatan}</strong></div>
                      <div className="text-[var(--text-muted)]">Log <strong className="block text-[var(--accent-amber-light)]">{sc.skorLog}</strong></div>
                      <div className="text-[var(--text-muted)]">Rating <strong className="block text-[var(--accent-purple-light)]">{sc.skorRating}</strong></div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ── Team Members Card ── */}
          <div className="card animate-fade-in-up" style={{ animationDelay: '400ms' }}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-lg">👥</span>
                <h2 className="text-lg font-bold text-white">Anggota Proyek</h2>
              </div>
              <span className="badge badge-blue">{members.length}</span>
            </div>

            <div className="space-y-2">
              {members.map((m) => {
                const roleColor = m.projectRole === 'KETUA'
                  ? 'from-amber-500 to-orange-500'
                  : m.isCoVerifier
                  ? 'from-emerald-500 to-teal-500'
                  : 'from-purple-500 to-indigo-500';

                const roleBadge = m.projectRole === 'KETUA'
                  ? 'badge-blue'
                  : m.isCoVerifier
                  ? 'badge-emerald'
                  : 'badge-purple';

                const roleLabel = m.projectRole === 'KETUA'
                  ? 'Ketua'
                  : m.isCoVerifier
                  ? 'Co-Verifier'
                  : 'Anggota';

                return (
                  <div
                    key={m.id}
                    className="flex items-center gap-3 p-3 rounded-xl bg-[var(--bg-primary)]/60 border border-[var(--border)] hover:border-[var(--border-hover)] transition-colors"
                  >
                    {/* Avatar */}
                    <div className={`w-9 h-9 rounded-full bg-gradient-to-br ${roleColor} flex items-center justify-center text-xs font-bold text-white shrink-0`}>
                      {getInitials(m.user.nama)}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-semibold text-sm text-white truncate">{m.user.nama}</span>
                        {m.user.id === session.userId && (
                          <span className="text-[10px] text-[var(--accent-blue-light)] font-medium bg-blue-500/10 px-1.5 py-0.5 rounded">Anda</span>
                        )}
                      </div>
                      <div className="text-[11px] text-[var(--text-muted)] truncate">{m.user.email}</div>
                    </div>

                    {/* Role badge */}
                    <span className={`badge ${roleBadge} shrink-0`}>{roleLabel}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ── Page Component ──────────────────────────────────────── */
export default function ProjectWorkspacePage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] p-6 md:p-10">
      <div className="max-w-6xl mx-auto">
        <Suspense fallback={<LoadingSkeleton />}>
          <ProjectWorkspaceContent params={params} />
        </Suspense>
      </div>
    </div>
  );
}
