
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/dashboard.html">Dashboard</a>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg>
      <span id="crumbNama" aria-current="page">Proyek</span>
    </nav>

    <div id="statusMuat" role="status"></div>

    <header class="proj-head" id="projHead" hidden>
      <div class="proj-head-top">
        <div class="proj-title">
          <h1 id="projNama"></h1>
          <div class="proj-badges" id="projBadges"></div>
        </div>
      </div>
      <div class="alert alert-warning proj-archive-banner" id="projArchiveBanner" role="status" hidden>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg>
        <p id="projArchiveBannerText">Proyek ini diarsipkan (hanya-baca). Seluruh data, skor kontribusi, dan laporan tetap tersimpan tanpa dapat diubah.</p>
      </div>
      <p class="proj-desc" id="projDeskripsi" hidden></p>
      <div class="proj-progress" id="projProgres"></div>
      <ul class="proj-meta" id="projMeta"></ul>
    </header>

    <div id="tabsWrap" hidden>
      <div class="tablist" role="tablist" aria-label="Bagian proyek" id="tablist"></div>
      <div id="tabpanels"></div>
    </div>

    <!-- Isi tab Pengaturan. Disimpan tersembunyi, lalu dipasang ke panel Pengaturan oleh proyek.js. -->
    <div id="projSettingsStash" hidden>
      <div class="proj-settings" id="projSettingsRoot">
        <form class="panel proj-settings-form" id="formEditProyek" novalidate aria-labelledby="hDetailProyek">
          <div class="proj-settings-head">
            <h2 id="hDetailProyek">Detail proyek</h2>
            <p>Ubah isinya langsung, lalu tekan Simpan perubahan.</p>
          </div>
          <div id="pesanEditProyek" role="alert"></div>
          <div class="field">
            <label class="field-label" for="editProyekNama">Nama proyek</label>
            <input class="input" id="editProyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required>
          </div>
          <div class="field">
            <label class="field-label" for="editProyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
            <textarea class="input" id="editProyekDeskripsi" name="deskripsi" rows="3" maxlength="2000"></textarea>
          </div>
          <div class="form-row">
            <div class="field">
              <label class="field-label" for="editProyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
              <input class="input" id="editProyekDeadline" name="deadline" type="date">
            </div>
            <div class="field">
              <label class="field-label" for="editProyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
              <select class="input" id="editProyekCourse" name="course_id">
                <option value="">Belum dipilih</option>
              </select>
            </div>
          </div>
          <div class="proj-settings-foot">
            <button class="btn btn-primary" id="simpanEditProyek" type="submit">Simpan perubahan</button>
          </div>
        </form>

        <section class="panel proj-actions" id="projActions" aria-labelledby="hTindakanProyek">
          <h2 id="hTindakanProyek">Tindakan proyek</h2>
          <div class="proj-action-row" id="rowEksporIcsProyek" hidden>
            <div class="proj-action-copy">
              <strong>Ekspor kalender</strong>
              <p>Simpan deadline proyek dan tugas ke file .ics.</p>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnEksporIcsProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#calendar"/></svg>Ekspor .ics
            </button>
          </div>
          <div class="proj-action-row" id="rowArsipProyek" hidden>
            <div class="proj-action-copy">
              <strong id="judulArsipProyek">Arsipkan proyek</strong>
              <p id="infoArsipProyek">Proyek jadi hanya-baca. Data dan nilai tetap tersimpan.</p>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnArsipProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg><span id="labelArsipProyek">Arsipkan proyek</span>
            </button>
          </div>
          <div class="proj-action-row" id="rowKeluarProyek" hidden>
            <div class="proj-action-copy">
              <strong>Keluar proyek</strong>
              <p>Kamu tidak lagi punya akses ke proyek ini.</p>
            </div>
            <button class="btn btn-quiet btn-danger btn-sm" id="btnKeluarProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#log-out"/></svg>Keluar proyek
            </button>
          </div>
        </section>

        <div class="proj-danger-zone" id="projDangerZone" hidden>
          <div class="proj-danger-copy">
            <strong>Hapus proyek</strong>
            <p>Salah membuat proyek? Hapus proyek ini beserta seluruh tugas, progres, diskusi, dan kode undangan secara permanen.</p>
          </div>
          <button class="btn btn-quiet btn-danger btn-sm" id="btnBukaHapusProyek" type="button">Hapus proyek</button>
        </div>

        <div class="proj-settings-empty" id="projSettingsKosong" hidden>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg>
          <p>Tidak ada pengaturan untuk peran akun ini.</p>
        </div>
      </div>
    </div>

    <dialog class="dialog proj-task-detail-dialog" id="dlgDetailTugas" aria-labelledby="judulDlgDetailTugas" aria-modal="true">
      <div class="dialog-head">
        <h2 id="judulDlgDetailTugas">Detail tugas</h2>
        <button class="icon-btn" id="tutupDetailTugas" type="button" aria-label="Tutup detail tugas">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
        </button>
      </div>
      <div class="dialog-body">
        <div id="isiDetailTugas"></div>
      </div>
    </dialog>
  
