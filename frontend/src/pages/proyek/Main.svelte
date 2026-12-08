
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/dashboard.html">Dashboard</a>
      <svg class="icon" aria-hidden="true"><use href="icons.svg#chevron-right"/></svg>
      <span id="crumbNama" aria-current="page">Proyek</span>
    </nav>

    <div id="statusMuat" role="status"></div>

    <header class="proj-head" id="projHead" hidden>
      <div class="proj-head-top">
        <div class="proj-title">
          <h1 id="projNama"></h1>
          <div class="proj-badges" id="projBadges"></div>
        </div>
        <div id="projSettingsStash" hidden>
          <button class="btn btn-secondary btn-sm" id="btnEditProyek" type="button" hidden>Edit proyek</button>
          <div class="action-menu" id="projOverflowWrap" hidden>
            <button class="btn btn-secondary btn-sm action-menu-btn" id="btnProjOverflow" type="button" aria-label="Buka tindakan proyek" aria-haspopup="menu" aria-expanded="false" aria-controls="projOverflowMenu">
              Tindakan proyek
              <svg class="icon" aria-hidden="true"><use href="icons.svg#chevron-down"/></svg>
            </button>
            <div class="action-menu-pop" id="projOverflowMenu" role="menu" aria-labelledby="btnProjOverflow" hidden>
              <button class="action-menu-item" id="btnEksporIcsProyek" type="button" role="menuitem" hidden>
                <svg class="icon" aria-hidden="true"><use href="icons.svg#calendar"/></svg>Ekspor kalender (.ics)
              </button>
              <button class="action-menu-item" id="btnArsipProyek" type="button" role="menuitem" hidden>
                <svg class="icon" aria-hidden="true"><use href="icons.svg#folder"/></svg><span id="labelArsipProyek">Arsipkan proyek</span>
              </button>
              <button class="action-menu-item is-danger" id="btnKeluarProyek" type="button" role="menuitem" hidden>
                <svg class="icon" aria-hidden="true"><use href="icons.svg#log-out"/></svg>Keluar proyek
              </button>
            </div>
          </div>
        </div>
      </div>
      <div class="alert alert-warning proj-archive-banner" id="projArchiveBanner" role="status" hidden>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#folder"/></svg>
        <p id="projArchiveBannerText">Proyek ini diarsipkan (hanya-baca). Seluruh data, skor kontribusi, dan laporan tetap tersimpan tanpa dapat diubah.</p>
      </div>
      <p class="proj-desc" id="projDeskripsi" hidden></p>
      <ul class="proj-meta" id="projMeta"></ul>
      <div class="proj-progress" id="projProgres"></div>
    </header>

    <div id="tabsWrap" hidden>
      <div class="tablist" role="tablist" aria-label="Bagian proyek" id="tablist"></div>
      <div id="tabpanels"></div>
    </div>

    <dialog class="dialog proj-task-detail-dialog" id="dlgDetailTugas" aria-labelledby="judulDlgDetailTugas" aria-modal="true">
      <div class="dialog-head">
        <h2 id="judulDlgDetailTugas">Detail tugas</h2>
        <button class="icon-btn" id="tutupDetailTugas" type="button" aria-label="Tutup detail tugas">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
        </button>
      </div>
      <div class="dialog-body">
        <div id="isiDetailTugas"></div>
      </div>
    </dialog>
  