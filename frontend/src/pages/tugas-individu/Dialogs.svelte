<dialog class="dialog" id="dlgTugas" aria-labelledby="judulDlgTugas" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulDlgTugas">Tambah tugas individu</h2>
      <button class="icon-btn" id="tutupDlgTugas" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formTugas" novalidate>
      <div class="dialog-body">
        <div id="pesanForm" role="alert"></div>

        <div class="field">
          <label class="field-label" for="inputJudul">Judul tugas</label>
          <input class="input" id="inputJudul" name="judul" type="text" maxlength="150" autocomplete="off" placeholder="Contoh: Makalah Sistem Terdistribusi" required autofocus>
        </div>

        <div class="field">
          <label class="field-label" for="inputMataKuliah">Mata kuliah / subjek <span class="opsional">(opsional)</span></label>
          <input class="input" id="inputMataKuliah" name="mata_kuliah" type="text" maxlength="100" list="daftarMataKuliah" autocomplete="off" placeholder="Contoh: Pemrograman Web">
          <datalist id="daftarMataKuliah"></datalist>
        </div>

        <div class="field-grid">
          <div class="field">
            <label class="field-label" for="inputDeadlineTanggal">Tanggal deadline</label>
            <input class="input" id="inputDeadlineTanggal" name="deadline_tanggal" type="date" required>
          </div>
          <div class="field">
            <label class="field-label" for="inputDeadlineWaktu">Waktu deadline <span class="opsional">(opsional)</span></label>
            <input class="input" id="inputDeadlineWaktu" name="deadline_waktu" type="time">
            <p class="field-hint">Kosongkan bila berlaku hingga akhir hari.</p>
          </div>
        </div>

        <div class="field-grid">
          <div class="field">
            <label class="field-label" for="inputPrioritas">Prioritas</label>
            <select class="input" id="inputPrioritas" name="prioritas">
              <option value="rendah">Rendah</option>
              <option value="sedang" selected>Sedang</option>
              <option value="tinggi">Tinggi</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="inputStatus">Status pengerjaan</label>
            <select class="input" id="inputStatus" name="status">
              <option value="belum_dikerjakan">Belum dikerjakan</option>
              <option value="sedang_dikerjakan">Sedang dikerjakan</option>
              <option value="selesai">Selesai</option>
            </select>
            <p class="field-hint">Status terlambat terdeteksi otomatis dari tenggat.</p>
          </div>
        </div>

        <div class="field">
          <label class="field-label" for="inputPengulangan">Pengulangan <span class="opsional">(opsional)</span></label>
          <select class="input" id="inputPengulangan" name="pengulangan">
            <option value="tidak">Tidak berulang</option>
            <option value="harian">Setiap hari</option>
            <option value="mingguan">Setiap minggu</option>
            <option value="bulanan">Setiap bulan</option>
          </select>
          <p class="field-hint">Saat ditandai selesai, jadwal berikutnya akan dibuat otomatis.</p>
        </div>

        <div class="field">
          <label class="field-label" for="inputDeskripsi">Deskripsi / catatan <span class="opsional">(opsional)</span></label>
          <textarea class="input" id="inputDeskripsi" name="deskripsi" rows="3" maxlength="2000" placeholder="Tambahkan rincian tugas atau catatan pengumpulan..."></textarea>
        </div>

        <div class="field">
          <label class="field-label" for="inputTautan">Tautan referensi / LMS <span class="opsional">(opsional)</span></label>
          <input class="input" id="inputTautan" name="tautan_url" type="url" maxlength="500" autocomplete="off" placeholder="https://classroom.google.com/...">
        </div>

        <div class="field">
          <div class="subtask-field-head">
            <label class="field-label" for="inputSubtugasBaru">Checklist sub-tugas <span class="opsional">(opsional, maks. 20)</span></label>
            <button class="btn btn-quiet btn-sm btn-ai-subtask" id="btnAiSubtugas" type="button">Buat sub-tugas (AI)</button>
          </div>
          <p class="field-hint">Isi judul tugas dulu, lalu klik <strong>Buat sub-tugas (AI)</strong> untuk memecahnya otomatis jadi 4–6 langkah.</p>
          <div class="subtask-add-row">
            <input class="input" id="inputSubtugasBaru" type="text" maxlength="150" autocomplete="off" placeholder="Tambah langkah (mis. Cari referensi, Buat draf)...">
            <button class="btn btn-secondary btn-sm" id="btnTambahSubtugas" type="button">Tambah</button>
          </div>
          <ul class="subtask-form-list" id="daftarSubtugasForm" aria-label="Daftar langkah sub-tugas"></ul>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalDlgTugas" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanDlgTugas" type="submit">Simpan tugas</button>
      </div>
    </form>
  </dialog>
