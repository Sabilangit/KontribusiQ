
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
        <button class="btn btn-primary" id="btnProyekBaru" type="button">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#plus"/></svg>Proyek baru
        </button>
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
  