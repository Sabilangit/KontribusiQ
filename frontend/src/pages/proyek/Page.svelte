<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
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
        <div class="proj-head-actions">
          <button class="btn btn-secondary btn-sm" id="btnEditProyek" type="button" hidden>Edit proyek</button>
          <div class="action-menu" id="projOverflowWrap" hidden>
            <button class="btn btn-secondary btn-sm action-menu-btn" id="btnProjOverflow" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="projOverflowMenu">
              Lainnya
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
  
  {#snippet dialogs()}
<dialog class="dialog" id="dlgEditProyek" aria-labelledby="judulDlgEditProyek">
    <div class="dialog-head">
      <h2 id="judulDlgEditProyek">Edit proyek</h2>
      <button class="icon-btn" id="tutupEditProyek" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formEditProyek" novalidate>
      <div class="dialog-body">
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
        <div class="proj-danger-zone">
          <div class="proj-danger-copy">
            <strong>Hapus proyek</strong>
            <p>Salah membuat proyek? Hapus proyek ini beserta seluruh tugas, progres, diskusi, dan kode undangan secara permanen.</p>
          </div>
          <button class="btn btn-quiet btn-danger btn-sm" id="btnBukaHapusProyek" type="button">Hapus proyek</button>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalEditProyek" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanEditProyek" type="submit">Simpan perubahan</button>
      </div>
    </form>
  </dialog>

  <dialog class="dialog" id="dlgHapusProyek" aria-labelledby="judulDlgHapusProyek">
    <div class="dialog-head">
      <h2 id="judulDlgHapusProyek">Hapus proyek permanen?</h2>
      <button class="icon-btn" id="tutupHapusProyek" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formHapusProyek" novalidate>
      <div class="dialog-body">
        <div id="pesanHapusProyek" role="alert"></div>
        <p class="proj-delete-warn" id="infoHapusProyek"></p>
        <div class="field" id="grupKonfirmasiNamaProyek" hidden>
          <label class="field-label" for="inputKonfirmasiNamaProyek">Ketik nama proyek <strong id="labelNamaKonfirmasiProyek"></strong> untuk melanjutkan</label>
          <input class="input" id="inputKonfirmasiNamaProyek" name="konfirmasi_nama" type="text" autocomplete="off">
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalHapusProyek" type="button">Batal</button>
        <button class="btn btn-danger" id="konfirmasiHapusProyek" type="submit">Ya, hapus proyek</button>
      </div>
    </form>
  </dialog>

  <dialog class="dialog" id="dlgTugas" aria-labelledby="judulDlgTugas">
    <div class="dialog-head">
      <h2 id="judulDlgTugas">Tambah tugas</h2>
      <button class="icon-btn" id="tutupTugas" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formTugas" novalidate>
      <div class="dialog-body">
        <div id="pesanTugas" role="alert"></div>
        <div class="field">
          <label class="field-label" for="tugasJudul">Judul tugas</label>
          <input class="input" id="tugasJudul" name="judul" type="text" maxlength="150" autocomplete="off" required>
        </div>
        <div class="field">
          <label class="field-label" for="tugasDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
          <textarea class="input" id="tugasDeskripsi" name="deskripsi" rows="3"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="tugasPic">PIC (penanggung jawab)</label>
          <select class="input" id="tugasPic" name="pic_id" required></select>
        </div>
        <div class="form-row">
          <div class="field">
            <label class="field-label" for="tugasBobot">Bobot (1 sampai 10)</label>
            <input class="input" id="tugasBobot" name="bobot" type="number" inputmode="numeric" aria-describedby="hintBobot" required>
            <p class="field-hint" id="hintBobot">Makin besar, makin berpengaruh pada skor.</p>
          </div>
          <div class="field">
            <label class="field-label" for="tugasDeadline">Deadline <span class="opsional">(opsional)</span></label>
            <input class="input" id="tugasDeadline" name="deadline" type="date">
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="tugasSubtaskInput">Checklist subtask <span class="opsional">(opsional, maks. 20)</span></label>
          <div class="subtask-editor-row">
            <input class="input" id="tugasSubtaskInput" type="text" maxlength="160" placeholder="Tambah langkah kerja yang bisa dicentang PIC..." autocomplete="off">
            <button class="btn btn-secondary btn-sm" id="btnTambahSubtaskTugas" type="button">Tambah</button>
          </div>
          <ul class="subtask-editor-list" id="tugasSubtaskList" aria-label="Daftar subtask tugas"></ul>
        </div>
        <details class="task-roadmap-details" id="tugasRoadmapDetails">
          <summary>Jadwal &amp; tahap roadmap <span class="opsional">(opsional)</span></summary>
          <div class="task-roadmap-fields">
            <div class="form-row">
              <div class="field">
                <label class="field-label" for="tugasTahap">Nama tahap</label>
                <input class="input" id="tugasTahap" name="tahap" type="text" maxlength="60" list="daftarTahapProyek" placeholder="Mis. Riset &amp; Pengumpulan Data" autocomplete="off">
                <datalist id="daftarTahapProyek"></datalist>
              </div>
              <div class="field">
                <label class="field-label" for="tugasUrutanTahap">Urutan tahap (1–15)</label>
                <input class="input" id="tugasUrutanTahap" name="urutan_tahap" type="number" min="1" max="15" inputmode="numeric" placeholder="Mis. 1">
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label class="field-label" for="tugasMulai">Tanggal mulai</label>
                <input class="input" id="tugasMulai" name="tanggal_mulai" type="date">
              </div>
              <div class="field">
                <label class="field-label" for="tugasPrasyarat">Prasyarat tahap</label>
                <input class="input" id="tugasPrasyarat" name="prasyarat_tahap" type="text" maxlength="30" placeholder="Mis. 1 atau 1, 2" autocomplete="off" aria-describedby="hintPrasyarat">
                <p class="field-hint" id="hintPrasyarat">Nomor tahap sebelumnya, pisahkan koma.</p>
              </div>
            </div>
          </div>
        </details>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalTugas" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanTugas" type="submit">Tambah tugas</button>
      </div>
    </form>
  </dialog>

  <dialog class="dialog" id="dlgAnggota" aria-labelledby="judulDlgAnggota">
    <div class="dialog-head">
      <h2 id="judulDlgAnggota">Tambah anggota</h2>
      <button class="icon-btn" id="tutupAnggota" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formAnggota" novalidate>
      <div class="dialog-body">
        <div id="pesanAnggota" role="alert"></div>
        <div class="field">
          <label class="field-label" for="anggotaEmail">Email anggota</label>
          <input class="input" id="anggotaEmail" name="email" type="email" autocomplete="off" autocapitalize="off" spellcheck="false" aria-describedby="hintAnggota" required>
          <p class="field-hint" id="hintAnggota">Masukkan email akun mahasiswa yang sudah terdaftar.</p>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalAnggota" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanAnggota" type="submit">Tambah anggota</button>
      </div>
    </form>
  </dialog>

  <dialog class="dialog ai-plan-dialog" id="dlgAiTugas" aria-labelledby="judulDlgAiTugas" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulDlgAiTugas">Bantu bagi tugas</h2>
      <button class="icon-btn" id="tutupAiTugas" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <div class="dialog-body">
      <div id="pesanAiTugas" role="alert"></div>

      <div class="ai-plan-box">
        <div class="field">
          <div class="ai-label-row">
            <label class="field-label" for="aiPromptInput">Rencana proyek (untuk Asisten AI)</label>
            <span class="ai-char-count tnum" id="aiPromptCount">0/600</span>
          </div>
          <textarea class="input" id="aiPromptInput" rows="3" maxlength="600" placeholder="Contoh: Membuat sistem reservasi ruang lab kampus dengan login mahasiswa, jadwal ruangan, form peminjaman, persetujuan admin, dan laporan PDF."></textarea>
          <p class="field-hint">Jangan masukkan data pribadi/rahasia. AI menyusun langkah 1-2-3, target selesai, dan saran bukti yang bisa kamu edit sebelum disimpan.</p>
        </div>

        <div class="ai-options-grid">
          <div class="ai-opt-group">
            <span class="ai-opt-label">Kedalaman tugas</span>
            <div class="ai-chip-row" id="aiDepthChips" role="group" aria-label="Pilih kedalaman pembagian tugas">
              <button class="ai-chip-btn" type="button" data-depth="ringkas" aria-pressed="false">Ringkas (5–7)</button>
              <button class="ai-chip-btn" type="button" data-depth="standar" aria-pressed="true">Standar (8–11)</button>
              <button class="ai-chip-btn" type="button" data-depth="detail" aria-pressed="false">Detail (12–15)</button>
            </div>
          </div>
          <div class="ai-opt-group">
            <span class="ai-opt-label">Gaya pemecahan</span>
            <div class="ai-chip-row" id="aiStyleChips" role="group" aria-label="Pilih gaya pemecahan tugas">
              <button class="ai-chip-btn" type="button" data-gaya="tahap" aria-pressed="true">Per Tahap Waktu</button>
              <button class="ai-chip-btn" type="button" data-gaya="modul" aria-pressed="false">Per Fitur / Modul</button>
            </div>
          </div>
          <div class="ai-opt-group ai-opt-schedule">
            <label class="ai-opt-label" for="aiStartDate">Tanggal mulai roadmap</label>
            <div class="ai-date-row">
              <input class="input input-sm" id="aiStartDate" type="date" aria-label="Tanggal mulai roadmap proyek">
              <span class="ai-date-span" id="aiDateSpanNote"></span>
            </div>
          </div>
        </div>

        <div class="ai-gen-row">
          <button class="btn btn-primary btn-sm" id="btnGenerateAi" type="button">Buat saran tugas &amp; roadmap (AI)</button>
          <span class="ai-status-note" id="aiStatusNote"></span>
        </div>
      </div>

      <div class="ai-tpl-section">
        <p class="ai-tpl-label">Atau pakai template lokal instan (tanpa kuota AI):</p>
        <div class="ai-tpl-btns" id="aiTemplateBtns"></div>
      </div>

      <div class="ai-draft-section" id="aiDraftSection" hidden>
        <div class="ai-draft-head">
          <div>
            <strong id="aiDraftTitle">Pratinjau roadmap &amp; tugas</strong>
            <small>Setiap tahap bisa melibatkan beberapa PIC, dengan 1 PIC penanggung jawab per tugas agar skor tetap adil.</small>
          </div>
          <div class="ai-draft-toolbar">
            <div class="view-seg" role="group" aria-label="Mode pratinjau tugas">
              <button class="view-seg-btn" id="btnAiViewRoadmap" type="button" aria-pressed="true">Roadmap</button>
              <button class="view-seg-btn" id="btnAiViewPeta" type="button" aria-pressed="false">Peta kerja</button>
              <button class="view-seg-btn" id="btnAiViewEdit" type="button" aria-pressed="false">Edit detail</button>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnSalinWaAi" type="button">Salin untuk WA</button>
          </div>
        </div>
        <p class="ai-strategy-note" id="aiStrategyNote" hidden></p>
        <div class="ai-load-summary" id="aiLoadSummary" aria-live="polite"></div>
        <div class="ai-draft-list" id="aiDraftList"></div>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalAiTugas" type="button">Batal</button>
      <button class="btn btn-primary" id="simpanAiTugas" type="button" disabled>Simpan tugas terpilih</button>
    </div>
  </dialog>

  <dialog class="dialog" id="dlgKeluarkanAnggota" aria-labelledby="judulDlgKeluarkan">
    <div class="dialog-head">
      <h2 id="judulDlgKeluarkan">Keluarkan anggota</h2>
      <button class="icon-btn" id="tutupKeluarkan" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formKeluarkanAnggota" novalidate>
      <div class="dialog-body">
        <div id="pesanKeluarkan" role="alert"></div>
        <p id="infoKeluarkan"></p>
        <div id="blokAlihPicKeluarkan" hidden>
          <div class="alert alert-warning">
            <svg class="icon" aria-hidden="true"><use href="icons.svg#alert-triangle"/></svg>
            <p id="ringkasanTugasKeluarkan"></p>
          </div>
          <ul class="member-task-preview" id="daftarTugasKeluarkan"></ul>
          <div class="field">
            <label class="field-label" for="selectPenggantiPic">Alihkan PIC tugas aktif ke</label>
            <select class="input" id="selectPenggantiPic" name="reassign_to"></select>
          </div>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalKeluarkan" type="button">Batal</button>
        <button class="btn btn-danger" id="simpanKeluarkan" type="submit">Keluarkan anggota</button>
      </div>
    </form>
  </dialog>

  <dialog class="dialog" id="dlgAlihKetua" aria-labelledby="judulDlgAlihKetua">
    <div class="dialog-head">
      <h2 id="judulDlgAlihKetua">Serahkan jabatan ketua</h2>
      <button class="icon-btn" id="tutupAlihKetua" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formAlihKetua" novalidate>
      <div class="dialog-body">
        <div id="pesanAlihKetua" role="alert"></div>
        <p id="infoAlihKetua">Pilih anggota kelompok yang akan menggantikan posisimu sebagai ketua proyek. Setelah dialihkan, peranmu akan berubah menjadi anggota biasa.</p>
        <div class="field">
          <label class="field-label" for="selectKetuaBaru">Ketua pengganti</label>
          <select class="input" id="selectKetuaBaru" name="new_leader_id" required></select>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalAlihKetua" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanAlihKetua" type="submit">Alihkan ketua</button>
      </div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
