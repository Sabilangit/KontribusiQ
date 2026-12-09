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
        <h1>Buat akun</h1>
        <p class="auth-lead">Daftar untuk mulai mencatat tugas dan kontribusi kelompokmu.</p>

        <div class="auth-role-note">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
          <span>Khusus pendaftaran mahasiswa. Akun dosen dibuat oleh admin.</span>
        </div>

        <div id="pesan" role="alert"></div>

        <form id="authForm" method="post" data-mode="register" novalidate>
          <div class="field">
            <label class="field-label" for="nama">Nama lengkap</label>
            <input class="input" id="nama" name="nama" type="text" autocomplete="name" required>
          </div>
          <div class="field">
            <label class="field-label" for="email">Email</label>
            <input class="input" id="email" name="email" type="email" autocomplete="email" autocapitalize="off" spellcheck="false" required>
          </div>
          <div class="field">
            <label class="field-label" for="password">Password</label>
            <input class="input" id="password" name="password" type="password" autocomplete="new-password" aria-describedby="petunjuk-password" required>
            <p class="field-hint" id="petunjuk-password">Minimal 8 karakter.</p>
          </div>
          <div class="field">
            <label class="field-label" for="konfirmasi">Ulangi password</label>
            <input class="input" id="konfirmasi" name="konfirmasi" type="password" autocomplete="new-password" required>
          </div>
          <button class="btn btn-primary btn-block" type="submit">Daftar</button>
        </form>

        <p class="auth-switch">Sudah punya akun? <a href="masuk.html">Masuk</a></p>
      </div>
    </main>
  </div>
