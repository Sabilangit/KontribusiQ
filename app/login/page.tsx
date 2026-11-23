'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login gagal.');
        return;
      }

      router.push('/dashboard');
      router.refresh();
    } catch {
      setError('Gagal terhubung ke server.');
    } finally {
      setLoading(false);
    }
  };

  const quickFill = (demoEmail: string) => {
    setEmail(demoEmail);
    setPassword('password123');
    setError('');
  };

  const demoAccounts = [
    { role: 'Ketua Proyek', email: 'ketua@mhs.ac.id', color: 'blue', dotClass: 'bg-blue-500', delay: '0.1s' },
    { role: 'Co-Verifier', email: 'naufal@mhs.ac.id', color: 'emerald', dotClass: 'bg-emerald-500', delay: '0.2s' },
    { role: 'Anggota Biasa', email: 'adam@mhs.ac.id', color: 'amber', dotClass: 'bg-amber-500', delay: '0.3s' },
    { role: 'Dosen Pengampu', email: 'dosen@kampus.ac.id', color: 'purple', dotClass: 'bg-purple-500', delay: '0.4s' },
  ] as const;

  const roleColorMap: Record<string, string> = {
    blue: 'text-blue-400',
    emerald: 'text-emerald-400',
    amber: 'text-amber-400',
    purple: 'text-purple-400',
  };

  return (
    <div className="relative min-h-screen flex items-center justify-center overflow-hidden bg-[var(--bg-primary)] p-4 sm:p-6">
      {/* ── Animated gradient blobs ── */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        {/* Blob 1 — top-left blue */}
        <div
          className="absolute -top-32 -left-32 h-[420px] w-[420px] rounded-full opacity-30 blur-[120px] animate-float"
          style={{ background: 'radial-gradient(circle, #3b82f6 0%, transparent 70%)' }}
        />
        {/* Blob 2 — bottom-right purple */}
        <div
          className="absolute -bottom-40 -right-40 h-[480px] w-[480px] rounded-full opacity-25 blur-[140px] animate-float"
          style={{ background: 'radial-gradient(circle, #8b5cf6 0%, transparent 70%)', animationDelay: '-3s' }}
        />
        {/* Blob 3 — center-right emerald */}
        <div
          className="absolute top-1/3 right-1/4 h-[320px] w-[320px] rounded-full opacity-20 blur-[100px] animate-float"
          style={{ background: 'radial-gradient(circle, #10b981 0%, transparent 70%)', animationDelay: '-6s' }}
        />
        {/* Blob 4 — bottom-left amber (subtle) */}
        <div
          className="absolute bottom-1/4 left-1/5 h-[260px] w-[260px] rounded-full opacity-15 blur-[110px] animate-float"
          style={{ background: 'radial-gradient(circle, #f59e0b 0%, transparent 70%)', animationDelay: '-9s' }}
        />
      </div>

      {/* ── Dot pattern overlay ── */}
      <div aria-hidden="true" className="dot-pattern pointer-events-none fixed inset-0 z-0 opacity-40" />

      {/* ── Floating decorative geometric shapes ── */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0">
        {/* Triangle */}
        <svg
          className="absolute top-[12%] left-[8%] h-16 w-16 opacity-[0.07] animate-float"
          style={{ animationDelay: '-2s' }}
          viewBox="0 0 64 64"
          fill="none"
        >
          <path d="M32 8L56 52H8L32 8Z" stroke="currentColor" strokeWidth="1.5" className="text-blue-400" />
        </svg>
        {/* Hexagon */}
        <svg
          className="absolute top-[20%] right-[10%] h-20 w-20 opacity-[0.06] animate-float"
          style={{ animationDelay: '-5s' }}
          viewBox="0 0 80 80"
          fill="none"
        >
          <path d="M40 8L68 24V56L40 72L12 56V24L40 8Z" stroke="currentColor" strokeWidth="1.5" className="text-purple-400" />
        </svg>
        {/* Diamond */}
        <svg
          className="absolute bottom-[18%] left-[12%] h-14 w-14 opacity-[0.06] animate-float"
          style={{ animationDelay: '-7s' }}
          viewBox="0 0 56 56"
          fill="none"
        >
          <path d="M28 4L52 28L28 52L4 28L28 4Z" stroke="currentColor" strokeWidth="1.5" className="text-emerald-400" />
        </svg>
        {/* Circle */}
        <svg
          className="absolute bottom-[30%] right-[15%] h-12 w-12 opacity-[0.05] animate-float"
          style={{ animationDelay: '-4s' }}
          viewBox="0 0 48 48"
          fill="none"
        >
          <circle cx="24" cy="24" r="20" stroke="currentColor" strokeWidth="1.5" className="text-amber-400" />
        </svg>
        {/* Plus / Cross */}
        <svg
          className="absolute top-[55%] left-[5%] h-10 w-10 opacity-[0.05] animate-float"
          style={{ animationDelay: '-8s' }}
          viewBox="0 0 40 40"
          fill="none"
        >
          <path d="M20 6V34M6 20H34" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" className="text-blue-300" />
        </svg>
        {/* Small pentagon top-center */}
        <svg
          className="absolute top-[6%] left-[45%] h-10 w-10 opacity-[0.04] animate-float"
          style={{ animationDelay: '-1s' }}
          viewBox="0 0 40 40"
          fill="none"
        >
          <path d="M20 4L36 16L30 34H10L4 16L20 4Z" stroke="currentColor" strokeWidth="1.5" className="text-purple-300" />
        </svg>
      </div>

      {/* ── Login Card ── */}
      <main
        className="glass relative z-10 w-full max-w-md rounded-2xl p-8 sm:p-10 shadow-2xl animate-[fadeInUp_0.6s_ease-out]"
        style={{ border: '1px solid rgba(255,255,255,0.08)' }}
      >
        {/* Logo / Brand */}
        <div className="mb-8 text-center">
          <h1 className="gradient-text text-5xl font-extrabold tracking-tight select-none mb-2">
            KontribusiQ
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Sistem Akuntabilitas Kontribusi Proyek
          </p>
          <span className="badge badge-blue mt-3 inline-block text-[11px]">
            v2.0 • SRS-SDD
          </span>
        </div>

        {/* Error Alert */}
        {error && (
          <div
            className="mb-5 flex items-center gap-2.5 rounded-xl p-3.5 text-sm text-red-300 animate-[fadeIn_0.25s_ease-out]"
            style={{
              background: 'rgba(239,68,68,0.08)',
              backdropFilter: 'blur(12px)',
              border: '1px solid rgba(239,68,68,0.2)',
            }}
            role="alert"
          >
            <svg className="h-5 w-5 shrink-0 text-red-400" viewBox="0 0 20 20" fill="currentColor">
              <path
                fillRule="evenodd"
                d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.28 7.22a.75.75 0 00-1.06 1.06L8.94 10l-1.72 1.72a.75.75 0 101.06 1.06L10 11.06l1.72 1.72a.75.75 0 101.06-1.06L11.06 10l1.72-1.72a.75.75 0 00-1.06-1.06L10 8.94 8.28 7.22z"
                clipRule="evenodd"
              />
            </svg>
            <span>{error}</span>
          </div>
        )}

        {/* Login Form */}
        <form onSubmit={handleLogin} className="space-y-4">
          {/* Email Field */}
          <div className="relative">
            <label htmlFor="login-email" className="sr-only">Email Kampus</label>
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
              <svg className="h-4.5 w-4.5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M3 4a2 2 0 00-2 2v1.161l8.441 4.221a1.25 1.25 0 001.118 0L19 7.162V6a2 2 0 00-2-2H3z" />
                <path d="M19 8.839l-7.77 3.885a2.75 2.75 0 01-2.46 0L1 8.839V14a2 2 0 002 2h14a2 2 0 002-2V8.839z" />
              </svg>
            </span>
            <input
              id="login-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="nama@mhs.ac.id"
              className="input-field w-full pl-10"
              autoComplete="email"
            />
          </div>

          {/* Password Field */}
          <div className="relative">
            <label htmlFor="login-password" className="sr-only">Kata Sandi</label>
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]">
              <svg className="h-4.5 w-4.5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M10 1a4.5 4.5 0 00-4.5 4.5V9H5a2 2 0 00-2 2v6a2 2 0 002 2h10a2 2 0 002-2v-6a2 2 0 00-2-2h-.5V5.5A4.5 4.5 0 0010 1zm3 8V5.5a3 3 0 10-6 0V9h6z"
                  clipRule="evenodd"
                />
              </svg>
            </span>
            <input
              id="login-password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="input-field w-full pl-10"
              autoComplete="current-password"
            />
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            className="btn-primary w-full flex items-center justify-center gap-2 hover:scale-[1.02] active:scale-[0.98] transition-transform"
          >
            {loading ? (
              <>
                <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span>Memverifikasi…</span>
              </>
            ) : (
              <>
                <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                  <path
                    fillRule="evenodd"
                    d="M3 4.25A2.25 2.25 0 015.25 2h5.5A2.25 2.25 0 0113 4.25v2a.75.75 0 01-1.5 0v-2a.75.75 0 00-.75-.75h-5.5a.75.75 0 00-.75.75v11.5c0 .414.336.75.75.75h5.5a.75.75 0 00.75-.75v-2a.75.75 0 011.5 0v2A2.25 2.25 0 0110.75 18h-5.5A2.25 2.25 0 013 15.75V4.25z"
                    clipRule="evenodd"
                  />
                  <path
                    fillRule="evenodd"
                    d="M19 10a.75.75 0 00-.75-.75H8.704l1.048-.943a.75.75 0 10-1.004-1.114l-2.5 2.25a.75.75 0 000 1.114l2.5 2.25a.75.75 0 101.004-1.114l-1.048-.943h9.546A.75.75 0 0019 10z"
                    clipRule="evenodd"
                  />
                </svg>
                <span>Masuk</span>
              </>
            )}
          </button>
        </form>

        {/* ── Divider ── */}
        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-[var(--border)]" />
          <span className="text-xs text-[var(--text-muted)] whitespace-nowrap">atau pilih akun simulasi</span>
          <div className="h-px flex-1 bg-[var(--border)]" />
        </div>

        {/* ── Quick-fill Demo Accounts ── */}
        <div className="grid grid-cols-2 gap-2.5">
          {demoAccounts.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => quickFill(account.email)}
              className="card-interactive p-3 text-left animate-[fadeInUp_0.5s_ease-out_both]"
              style={{ animationDelay: account.delay }}
            >
              <div className="flex items-center gap-2 mb-1">
                <span className={`inline-block h-2 w-2 rounded-full ${account.dotClass} shrink-0`} />
                <span className={`text-xs font-semibold ${roleColorMap[account.color]}`}>
                  {account.role}
                </span>
              </div>
              <div className="text-[11px] text-[var(--text-muted)] truncate pl-4">
                {account.email}
              </div>
            </button>
          ))}
        </div>

        {/* Footer */}
        <p className="mt-7 text-center text-[11px] text-[var(--text-muted)] opacity-60">
          Dikembangkan untuk tugas akademik · Universitas 2024
        </p>
      </main>
    </div>
  );
}
