<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Tugas Individu</span>
    </nav>

    <div class="head-row head-row-individu">
      <div>
        <h1 class="dash-title">Tugas individu.</h1>
        <p class="dash-lead">Catat, atur tenggat, dan pantau tugas akademik pribadimu secara mandiri.</p>
      </div>
      <div class="head-actions-individu">
        <button class="btn btn-secondary btn-sm" id="btnEksporIcs" type="button">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#download"/></svg>Ekspor .ics
        </button>
        <button class="btn btn-primary" id="btnTambahTugas" type="button">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#plus"/></svg>Tambah tugas
        </button>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <dl class="kpis kpis-individu" id="kpis" aria-label="Ringkasan tugas individu"></dl>

    <div class="pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status"></div>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari tugas individu</label>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari judul, mata kuliah, atau catatan..." autocomplete="off">
      </div>
      <label class="sr-only" for="filterPrioritas">Filter prioritas</label>
      <select class="input" id="filterPrioritas" aria-label="Filter prioritas">
        <option value="semua">Semua prioritas</option>
        <option value="tinggi">Prioritas tinggi</option>
        <option value="sedang">Prioritas sedang</option>
        <option value="rendah">Prioritas rendah</option>
      </select>
      <label class="sr-only" for="urutkan">Urutkan tugas</label>
      <select class="input" id="urutkan" aria-label="Urutkan tugas">
        <option value="deadline_asc">Deadline terdekat</option>
        <option value="created_desc">Terbaru dibuat</option>
        <option value="created_asc">Terlama dibuat</option>
      </select>
      <div class="view-seg" role="group" aria-label="Tampilan daftar tugas">
        <button class="view-seg-btn" id="btnViewTabel" type="button" aria-pressed="true">Tabel</button>
        <button class="view-seg-btn" id="btnViewKanban" type="button" aria-pressed="false">Kanban</button>
      </div>
    </div>

    <section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas individu" hidden></section>

    <section class="panel table-panel" aria-label="Daftar tugas individu">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  
  {#snippet dialogs()}
<dialog class="dialog" id="dlgTugas" aria-labelledby="judulDlgTugas" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulDlgTugas">Tambah tugas individu</h2>
      <button class="icon-btn" id="tutupDlgTugas" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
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
  {/snippet}
</AppShell>
