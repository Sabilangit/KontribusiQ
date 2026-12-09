<a class="skip-link" href="#konten">Lewati ke formulir</a>
  <div class="auth">
    <aside class="auth-aside on-dark" aria-label="Tentang KontribusiQ">
      <a class="brand" href="/" aria-label="KontribusiQ, kembali ke beranda">
        <span class="brand-mark" aria-hidden="true">Q</span><span>Kontribusi<span class="brand-q">Q</span></span>
      </a>
      <div>
        <p class="auth-kicker">Workspace Kelompok Mahasiswa</p>
        <p class="auth-headline">Setiap kontribusi tercatat. Setiap anggota terlihat.</p>
        <div class="auth-preview" aria-hidden="true">
          <div class="auth-preview-head">
            <span class="auth-preview-title">Kelompok 04 · RPL</span>
            <span class="auth-preview-pill">Tercatat</span>
          </div>
          <div class="auth-preview-rows">
            <div class="auth-preview-row">
              <div class="auth-preview-meta"><span>Tugas terselesaikan</span><strong>88%</strong></div>
              <div class="auth-preview-track"><span class="auth-preview-fill bar-88"></span></div>
            </div>
            <div class="auth-preview-row">
              <div class="auth-preview-meta"><span>Ketepatan deadline</span><strong>95%</strong></div>
              <div class="auth-preview-track"><span class="auth-preview-fill bar-95"></span></div>
            </div>
            <div class="auth-preview-row">
              <div class="auth-preview-meta"><span>Indeks penilaian rekan</span><strong>82%</strong></div>
              <div class="auth-preview-track"><span class="auth-preview-fill bar-82"></span></div>
            </div>
          </div>
        </div>
        <ul class="auth-points">
          <li><span class="auth-num">01</span><span>Tugas dan bukti progres tersimpan sebagai riwayat.</span></li>
          <li><span class="auth-num">02</span><span>Penilaian antaranggota dijaga anonim oleh sistem.</span></li>
          <li><span class="auth-num">03</span><span>Skor kontribusi sebagai rekomendasi; nilai akhir di tangan dosen.</span></li>
        </ul>
      </div>
    </aside>

    <main class="auth-main" id="konten">
      <div class="auth-bar">
        <a class="brand auth-brand-mobile" href="/" aria-label="KontribusiQ, kembali ke beranda">
          <span class="brand-mark" aria-hidden="true">Q</span><span>Kontribusi<span class="brand-q">Q</span></span>
        </a>
        <a class="btn btn-quiet btn-sm" href="/"><svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-left"/></svg>Beranda</a>
      </div>

      <div class="auth-card">
        <h1>Masuk</h1>
        <p class="auth-lead">Gunakan email dan password akunmu untuk melihat proyek dan tugas kelompok.</p>

        <div id="pesan" role="alert"></div>

        <form id="authForm" method="post" data-mode="login" novalidate>
          <div class="field">
            <label class="field-label" for="email">Email</label>
            <input class="input" id="email" name="email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" required>
          </div>
          <div class="field">
            <div class="field-label-row">
              <label class="field-label" for="password">Password</label>
              <a class="auth-forgot" href="lupa-password.html">Lupa password?</a>
            </div>
            <input class="input" id="password" name="password" type="password" autocomplete="current-password" required>
          </div>
          <button class="btn btn-primary btn-block" type="submit">Masuk</button>
        </form>

        <p class="auth-switch">Belum punya akun? <a href="daftar.html">Daftar</a></p>
      </div>
    </main>
  </div>
