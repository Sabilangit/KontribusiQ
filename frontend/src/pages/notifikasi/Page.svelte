<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Notifikasi</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Notifikasi.</h1>
        <p class="dash-lead">Pengingat dihitung otomatis dari deadline dan progres tugas proyek maupun tugas individu.</p>
      </div>
      <div class="head-actions-notif">
        <button class="btn btn-quiet btn-sm" id="btnBrowserNotif" type="button">
          <svg class="icon" aria-hidden="true"><use href="icons.svg#bell"/></svg>Pengingat browser
        </button>
        <button class="btn btn-secondary btn-sm" id="btnEmailDigest" type="button">
          Kirim ringkasan email
        </button>
        <button class="btn btn-secondary btn-sm" id="btnTandaiSemua" type="button" hidden>
          <svg class="icon" aria-hidden="true"><use href="icons.svg#check"/></svg>Tandai semua dibaca
        </button>
      </div>
    </div>

    <div class="pills" id="pillsJenis" role="group" aria-label="Filter berdasarkan jenis"></div>

    <div class="toolbar">
      <label class="sr-only" for="filterSumber">Filter sumber pengingat</label>
      <select class="input" id="filterSumber" aria-label="Filter sumber pengingat" hidden>
        <option value="semua">Semua sumber</option>
        <option value="proyek">Tugas proyek</option>
        <option value="tugas_individu">Tugas individu</option>
      </select>
      <label class="sr-only" for="filterBaca">Filter status baca</label>
      <select class="input" id="filterBaca" aria-label="Filter status baca">
        <option value="semua">Semua pengingat</option>
        <option value="belum">Belum dibaca</option>
        <option value="dibaca">Sudah dibaca</option>
      </select>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel" aria-label="Daftar pengingat">
      <div class="panel-body daftar-isi" id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  </AppShell>
