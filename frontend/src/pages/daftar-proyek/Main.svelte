
    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">Ruang dosen</span><span aria-hidden="true">/</span><span id="crumbHalaman" aria-current="page">Daftar Proyek</span>
    </nav>
    <h1 class="dash-title" id="judulHalaman">Daftar proyek.</h1>
    <p class="dash-lead" id="deskripsiHalaman">Semua proyek kelompok mahasiswa. Buka proyek untuk melihat tugas, skor kontribusi, dan riwayat aktivitas.</p>

    <div class="pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status"></div>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari proyek</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari proyek..." autocomplete="off">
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
    <p class="hasil-info">Dosen hanya memantau. Admin dapat memetakan mata kuliah serta mengalihkan ketua proyek.</p>
  