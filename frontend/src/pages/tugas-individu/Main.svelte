
    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Tugas Individu</span>
    </nav>

    <div class="head-row head-row-individu">
      <div>
        <h1 class="dash-title">Tugas individu.</h1>
        <p class="dash-lead">Catat, atur tenggat, dan pantau tugas akademik pribadimu secara mandiri.</p>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <dl class="kpis kpis-individu" id="kpis" aria-label="Ringkasan tugas individu"></dl>

    <section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas individu" hidden></section>

    <div class="toolbar">
      <div class="project-filter">
        <button class="icon-btn project-filter-trigger" id="btnFilter" type="button" aria-label="Buka filter tugas" aria-expanded="false" aria-controls="panelFilter">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
        </button>
        <div class="project-filter-panel" id="panelFilter" role="group" aria-label="Filter tugas individu" aria-hidden="true" data-open="false" hidden inert>
          <div class="filter-pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status"></div>
          <div class="filter-field">
            <label for="filterPrioritas">Prioritas</label>
            <select class="input" id="filterPrioritas" aria-label="Filter prioritas">
              <option value="semua">Semua prioritas</option>
              <option value="tinggi">Prioritas tinggi</option>
              <option value="sedang">Prioritas sedang</option>
              <option value="rendah">Prioritas rendah</option>
            </select>
          </div>
          <div class="filter-field">
            <label for="urutkan">Urutkan</label>
            <select class="input" id="urutkan" aria-label="Urutkan tugas">
              <option value="deadline_asc">Deadline terdekat</option>
              <option value="created_desc">Terbaru dibuat</option>
              <option value="created_asc">Terlama dibuat</option>
            </select>
          </div>
        </div>
      </div>
      <div class="search">
        <label class="sr-only" for="cari">Cari tugas individu</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari judul, mata kuliah, atau catatan..." autocomplete="off">
      </div>
      <div class="view-seg" role="group" aria-label="Tampilan daftar tugas">

        <button class="view-seg-btn" id="btnViewTabel" type="button" aria-pressed="true">Tabel</button>
        <button class="view-seg-btn" id="btnViewKanban" type="button" aria-pressed="false">Kanban</button>
      </div>
      <div class="toolbar-actions">
        <button class="btn btn-secondary btn-sm" id="btnEksporIcs" type="button">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Ekspor .ics
        </button>
        <button class="btn btn-primary btn-sm" id="btnTambahTugas" type="button">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Tambah tugas
        </button>
      </div>
    </div>

    <section class="panel table-panel individual-task-panel" aria-label="Daftar tugas individu">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  