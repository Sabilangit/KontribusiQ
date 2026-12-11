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
        <p class="auth-kicker">Pemulihan Akun</p>
        <p class="auth-headline">Atur ulang password dengan aman.</p>
        <ul class="auth-points">
          <li><span class="auth-num">01</span><span>Tautan reset hanya berlaku selama 30 menit dan satu kali pakai.</span></li>
          <li><span class="auth-num">02</span><span>Setelah reset, seluruh sesi lama di perangkat lain otomatis berakhir.</span></li>
        </ul>
      </div>
    </aside>

    <main class="auth-main" id="konten">
      <div class="auth-bar">
        <a class="brand auth-brand-mobile" href="/" aria-label="KontribusiQ, kembali ke beranda">
          <span class="brand-mark" aria-hidden="true">Q</span><span>Kontribusi<span class="brand-q">Q</span></span>
        </a>
        <AuthThemeButton />
        <a class="btn btn-quiet btn-sm" href="masuk.html"><svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-left"/></svg>Kembali masuk</a>
      </div>

      <div class="auth-card">
        <h1>Lupa password</h1>
        <p class="auth-lead">Masukkan email akunmu. Jika terdaftar, kami akan mengirimkan tautan untuk mengatur ulang password.</p>

        <AuthForm mode="forgot" />

        <p class="auth-switch">Ingat passwordmu? <a href="masuk.html">Masuk kembali</a></p>
      </div>
    </main>
  </div>
