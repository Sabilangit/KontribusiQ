<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Administrasi</span><span aria-hidden="true">/</span><span aria-current="page">Kelola Pengguna</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Kelola pengguna.</h1>
        <p class="dash-lead">Lihat semua akun dan buat akun dosen. Admin tidak mengubah pekerjaan akademik mahasiswa.</p>
      </div>
      <a class="btn btn-primary" id="btnBuatDosen" href="#hBuat">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Buat akun dosen
      </a>
    </div>

    <div class="pills" id="pillsPeran" role="group" aria-label="Filter berdasarkan peran"></div>

    <div id="statusMuat" role="status"></div>

    <div class="admin-grid">
      <div>
        <div class="toolbar">
          <div class="search">
            <label class="sr-only" for="cari">Cari pengguna</label>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
            <input class="input" id="cari" type="search" placeholder="Cari nama atau email..." autocomplete="off">
          </div>
        </div>
        <section class="panel table-panel" aria-label="Daftar pengguna">
          <div id="daftarPengguna"></div>
        </section>
        <p class="hasil-info" id="hasil" aria-live="polite"></p>
      </div>

      <section class="panel" aria-labelledby="hBuat">
        <div class="panel-head"><h2 id="hBuat">Buat akun dosen</h2></div>
        <div class="panel-body admin-form">
          <div class="alert alert-info">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
            <p>Dosen tidak bisa mendaftar sendiri. Berikan email dan password awal ini kepada dosen. Dosen dapat mengganti password sendiri di halaman Profil Saya.</p>
          </div>
          <div id="pesanDosen" role="alert"></div>
          <form id="formDosen" method="post" novalidate>
            <div class="field">
              <label class="field-label" for="dosenNama">Nama lengkap</label>
              <input class="input" id="dosenNama" name="nama" type="text" autocomplete="off" required>
            </div>
            <div class="field">
              <label class="field-label" for="dosenEmail">Email</label>
              <input class="input" id="dosenEmail" name="email" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" required>
            </div>
            <div class="field">
              <label class="field-label" for="dosenPassword">Password awal</label>
              <input class="input" id="dosenPassword" name="password" type="password" maxlength="72" autocomplete="new-password" aria-describedby="hintDosen" required>
              <p class="field-hint" id="hintDosen">Minimal 8 karakter. Berikan password awal ke dosen melalui saluran aman.</p>
            </div>
            <button class="btn btn-primary" type="submit">Buat akun dosen</button>
          </form>
        </div>
      </section>
    </div>
  </AppShell>
