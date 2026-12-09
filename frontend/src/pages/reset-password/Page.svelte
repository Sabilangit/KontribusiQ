<a class="skip-link" href="#konten">Lewati ke formulir</a>
  <div class="auth">
    <aside class="auth-aside on-dark" aria-label="Tentang KontribusiQ">
      <a class="brand" href="/" aria-label="KontribusiQ, kembali ke beranda">
        <span class="brand-mark" aria-hidden="true">Q</span><span>Kontribusi<span class="brand-q">Q</span></span>
      </a>
      <div>
        <p class="auth-kicker">Keamanan Akun</p>
        <p class="auth-headline">Buat password baru yang kuat.</p>
        <ul class="auth-points">
          <li><span class="auth-num">01</span><span>Gunakan minimal 8 karakter dengan kombinasi huruf dan angka.</span></li>
          <li><span class="auth-num">02</span><span>Sesi sebelumnya akan otomatis dihentikan demi keamanan.</span></li>
        </ul>
      </div>
    </aside>

    <main class="auth-main" id="konten">
      <div class="auth-bar">
        <a class="brand auth-brand-mobile" href="/" aria-label="KontribusiQ, kembali ke beranda">
          <span class="brand-mark" aria-hidden="true">Q</span><span>Kontribusi<span class="brand-q">Q</span></span>
        </a>
        <a class="btn btn-quiet btn-sm" href="masuk.html"><svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-left"/></svg>Halaman masuk</a>
      </div>

      <div class="auth-card">
        <h1>Atur ulang password</h1>
        <p class="auth-lead">Masukkan password baru untuk akun KontribusiQ milikmu.</p>

        <div id="pesan" role="alert"></div>

        <form id="authForm" method="post" data-mode="reset" novalidate>
          <div class="field">
            <label class="field-label" for="password">Password baru</label>
            <input class="input" id="password" name="password" type="password" autocomplete="new-password" minlength="8" required>
            <p class="field-hint">Minimal 8 karakter.</p>
          </div>
          <div class="field">
            <label class="field-label" for="konfirmasi">Ulangi password baru</label>
            <input class="input" id="konfirmasi" name="konfirmasi" type="password" autocomplete="new-password" required>
          </div>
          <button class="btn btn-primary btn-block" type="submit">Simpan password baru</button>
        </form>

        <p class="auth-switch">Sudah selesai? <a href="masuk.html">Masuk sekarang</a></p>
      </div>
    </main>
  </div>
