
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Tugas Kelompok</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Tugas kelompok.</h1>
        <p class="dash-lead">Semua tugas proyek kelompok yang kamu pegang sebagai penanggung jawab (PIC).</p>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas" hidden></section>

    <div class="toolbar">
      <div class="project-filter">
        <button class="icon-btn project-filter-trigger" id="btnFilter" type="button" aria-label="Buka filter tugas" aria-expanded="false" aria-controls="panelFilter">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
        </button>
        <div class="project-filter-panel" id="panelFilter" role="group" aria-label="Filter tugas kelompok" aria-hidden="true" data-open="false" hidden inert>
          <div class="filter-field">
            <label for="filterStatus">Status</label>
            <select class="input" id="filterStatus">
              <option value="semua">Semua status</option>
              <option value="belum_dimulai">Belum dimulai</option>
              <option value="sedang_dikerjakan">Sedang dikerjakan</option>
              <option value="selesai">Selesai</option>
              <option value="terlambat">Terlambat</option>
            </select>
          </div>
        </div>
      </div>
      <div class="search">
        <label class="sr-only" for="cari">Cari tugas</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari tugas atau proyek..." autocomplete="off">
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-secondary btn-sm" id="btnEksporIcsSaya" type="button">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Ekspor .ics
        </button>
      </div>
    </div>

    <section class="panel table-panel" aria-label="Daftar tugas">
      <div id="daftar"></div>
    </section>
    <nav class="project-pagination" id="pagination" aria-label="Navigasi halaman tugas kelompok" hidden></nav>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  