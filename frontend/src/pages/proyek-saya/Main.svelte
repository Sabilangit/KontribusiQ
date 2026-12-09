
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Proyek Saya</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Proyek saya.</h1>
      </div>
      <div class="head-actions">
        <button class="btn btn-secondary" id="btnGabungKode" type="button">Gabung via kode</button>
        <button class="btn btn-primary" id="btnProyekBaru" type="button">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Proyek baru
        </button>
      </div>
    </div>

    <div class="toolbar projects-toolbar">
      <div class="project-filter">
        <button class="icon-btn project-filter-trigger" id="btnFilter" type="button" aria-label="Buka filter proyek" aria-expanded="false" aria-controls="panelFilter">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
        </button>
        <div class="project-filter-panel" id="panelFilter" role="group" aria-label="Filter dan urutan proyek" aria-hidden="true" data-open="false" hidden inert>
          <div class="pills" id="pillsPeran" role="group" aria-label="Filter berdasarkan peran"></div>
          <div>
            <label for="filterStatus">Status</label>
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
            <label for="urut">Urutkan</label>
            <select class="input" id="urut">
              <option value="deadline">Deadline terdekat</option>
              <option value="nama">Nama A–Z</option>
              <option value="progres">Progres terendah</option>
            </select>
          </div>
        </div>
      </div>
      <div class="search">
        <label class="sr-only" for="cari">Cari proyek</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari proyek saya..." autocomplete="off">
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel table-panel" aria-label="Daftar proyek">
      <div id="daftar"></div>
    </section>
    <nav class="project-pagination" id="pagination" aria-label="Navigasi halaman proyek" hidden></nav>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  