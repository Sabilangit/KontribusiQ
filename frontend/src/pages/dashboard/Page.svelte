<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <div class="dash-head">
      <div>
        <h1 class="dash-title" id="judul">Dashboard</h1>
        <p class="dash-lead" id="sapaan"></p>
      </div>
      <div class="dash-head-actions">
        <a class="btn btn-secondary" id="btnGabungKodeDash" href="/proyek-saya.html?gabung=1" hidden>Gabung kode</a>
        <button class="btn btn-primary" id="btnProyekBaru" type="button" hidden>
          <svg class="icon" aria-hidden="true"><use href="icons.svg#plus"/></svg>Proyek baru
        </button>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel onboard-card" id="dashOnboarding" hidden aria-labelledby="hOnboard">
      <div class="onboard-head">
        <span class="badge badge-primary">Langkah awal</span>
        <h2 id="hOnboard">Mulai ruang kerjamu di KontribusiQ</h2>
        <p class="panel-sub">Belum ada proyek kelompok atau tugas aktif. Pilih cara mulai di bawah ini:</p>
      </div>
      <div class="onboard-grid">
        <button type="button" class="onboard-item onboard-item-primary" id="btnOnboardProyek">
          <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="icons.svg#plus"/></svg></span>
          <strong>Buat Proyek Kelompok</strong>
          <span>Jadi ketua, undang teman lewat kode 6 karakter, dan bagi tugas berbobot.</span>
        </button>
        <a class="onboard-item" href="/proyek-saya.html?gabung=1">
          <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="icons.svg#users"/></svg></span>
          <strong>Gabung via Kode Undangan</strong>
          <span>Masukkan kode 6 karakter dari ketua kelompok untuk langsung bergabung.</span>
        </a>
        <a class="onboard-item" href="/tugas-individu.html?action=add">
          <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="icons.svg#check-square"/></svg></span>
          <strong>Catat Tugas Individu</strong>
          <span>Kelola tugas kuliah pribadi dengan sub-tugas, Kanban, dan pengingat.</span>
        </a>
      </div>
    </section>

    <div class="kpis" id="kpis" aria-label="Ringkasan utama"></div>

    <div class="dash-cols" id="dashCols">
      <section class="panel" aria-labelledby="hTugas">
        <div class="panel-head dash-focus-head">
          <div>
            <h2 id="hTugas">Fokus &amp; deadline terdekat</h2>
            <p class="panel-sub">Urutan pekerjaan berdasarkan tenggat paling dekat</p>
          </div>
          <div class="focus-tabs" id="filterFokus" role="tablist" aria-label="Saring jenis tugas">
            <button class="focus-tab" type="button" role="tab" aria-selected="true" data-tab="semua">Semua</button>
            <button class="focus-tab" type="button" role="tab" aria-selected="false" data-tab="kelompok">Kelompok</button>
            <button class="focus-tab" type="button" role="tab" aria-selected="false" data-tab="individu">Individu</button>
          </div>
        </div>
        <div class="panel-body">
          <div id="daftarTugasSaya"></div>
          <div id="daftarIndividuDash" hidden></div>
        </div>
        <div class="panel-foot">
          <a class="dash-foot-link" href="/tugas-saya.html">Semua tugas kelompok →</a>
          <a class="dash-foot-link" href="/tugas-individu.html">Kelola tugas individu →</a>
        </div>
      </section>

      <div class="dash-side">
        <section class="panel" id="panelProyekDash" aria-labelledby="hProyek">
          <div class="panel-head">
            <h2 id="hProyek">Proyek kamu</h2>
            <a class="btn btn-quiet btn-sm" href="/proyek-saya.html">Lihat semua</a>
          </div>
          <div class="panel-body" id="daftarProyek"></div>
        </section>
        <section class="panel" aria-labelledby="hPerhatian">
          <div class="panel-head">
            <div class="panel-head-title">
              <h2 id="hPerhatian">Perlu perhatian</h2>
              <span class="badge badge-error" id="jumlahPerhatian" hidden></span>
            </div>
            <a class="btn btn-quiet btn-sm" href="/notifikasi.html">Semua</a>
          </div>
          <div class="panel-body" id="daftarPerhatian"></div>
        </section>
      </div>
    </div>
  
  {#snippet dialogs()}
<dialog class="dialog" id="dlgProyek" aria-labelledby="judulDlgProyek">
    <div class="dialog-head">
      <h2 id="judulDlgProyek">Proyek baru</h2>
      <button class="icon-btn" id="tutupProyek" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg></button>
    </div>
    <form id="formProyek" novalidate>
      <div class="dialog-body">
        <div id="pesanProyek" role="alert"></div>
        <div class="field">
          <label class="field-label" for="proyekNama">Nama proyek</label>
          <input class="input" id="proyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required autofocus>
        </div>
        <div class="field">
          <label class="field-label" for="proyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
          <textarea class="input" id="proyekDeskripsi" name="deskripsi" rows="3"></textarea>
        </div>
        <div class="field">
          <label class="field-label" for="proyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
          <input class="input" id="proyekDeadline" name="deadline" type="date">
        </div>
        <div class="field">
          <label class="field-label" for="proyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
          <select class="input" id="proyekCourse" name="course_id">
            <option value="">Belum dipilih</option>
          </select>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalProyek" type="button">Batal</button>
        <button class="btn btn-primary" type="submit">Buat proyek</button>
      </div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
