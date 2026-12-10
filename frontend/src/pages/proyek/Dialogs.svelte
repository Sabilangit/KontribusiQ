  <dialog class="dialog" id="dlgTugas" aria-labelledby="judulDlgTugas">
    <div class="dialog-head">
      <h2 id="judulDlgTugas">Tambah tugas</h2>
      <button class="icon-btn" id="tutupTugas" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg></button>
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

  <dialog class="dialog ai-plan-dialog" id="dlgAiTugas" aria-labelledby="judulDlgAiTugas" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulDlgAiTugas">Bantu bagi tugas</h2>
      <button class="icon-btn" id="tutupAiTugas" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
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
