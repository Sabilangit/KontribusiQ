<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Proyek Saya</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Proyek saya.</h1>
        <p class="dash-lead">Buka proyek untuk melihat tugas, mencatat progres, dan menilai rekan.</p>
      </div>
      <div class="head-actions">
        <button class="btn btn-secondary" id="btnGabungKode" type="button">Gabung via kode</button>
        <a class="btn btn-primary" href="/dashboard.html#proyek-baru">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#plus"/></svg>Proyek baru
        </a>
      </div>
    </div>

    <div class="pills" id="pillsPeran" role="group" aria-label="Filter berdasarkan peran"></div>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari proyek</label>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari proyek saya..." autocomplete="off">
      </div>
      <div>
        <label class="sr-only" for="filterStatus">Filter status</label>
        <select class="input" id="filterStatus">
          <option value="semua">Semua status</option>
          <option value="berjalan">Berjalan</option>
          <option value="telat">Ada keterlambatan</option>
          <option value="selesai">Selesai</option>
          <option value="kosong">Belum ada tugas</option>
          <option value="arsip">Diarsipkan</option>
        </select>
      </div>
      <div>
        <label class="sr-only" for="urut">Urutkan</label>
        <select class="input" id="urut">
          <option value="deadline">Urutkan: deadline terdekat</option>
          <option value="nama">Urutkan: nama A–Z</option>
          <option value="progres">Urutkan: progres terendah</option>
        </select>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel table-panel" aria-label="Daftar proyek">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
    <p class="hasil-info">Peran ketua hanya berlaku pada proyek yang dikelola. Ini bukan pergantian jenis akun.</p>
  
  {#snippet dialogs()}
<dialog class="dialog invite-join-dialog" id="dlgGabungKode" aria-labelledby="judulGabungKode" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulGabungKode">Gabung proyek via kode</h2>
      <button class="icon-btn" id="tutupGabungKode" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formGabungKode" novalidate>
      <div class="dialog-body">
        <div id="pesanGabungKode" role="alert"></div>
        <div class="field">
          <label class="field-label" for="inputKodeGabung">Kode undangan (6 karakter)</label>
          <input class="input invite-code-input" id="inputKodeGabung" name="kode" type="text" maxlength="10" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Contoh: K7M9P2" required>
          <p class="field-hint">Minta kode undangan dari ketua kelompok pada tab Anggota di halaman proyek.</p>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalGabungKode" type="button">Batal</button>
        <button class="btn btn-primary" type="submit">Gabung proyek</button>
      </div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
