<script>
  import AuthForm from "../../components/AuthForm.svelte";
  import AuthThemeButton from "../../components/AuthThemeButton.svelte";
</script>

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
        <AuthThemeButton />
        <a class="btn btn-quiet btn-sm" href="masuk.html"><svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-left"/></svg>Halaman masuk</a>
      </div>

      <div class="auth-card">
        <h1>Atur ulang password</h1>
        <p class="auth-lead">Masukkan password baru untuk akun KontribusiQ milikmu.</p>

        <AuthForm mode="reset" />

        <p class="auth-switch">Sudah selesai? <a href="masuk.html">Masuk sekarang</a></p>
      </div>
    </main>
  </div>
