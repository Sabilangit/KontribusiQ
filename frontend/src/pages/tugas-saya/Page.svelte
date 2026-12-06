<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span>Ruang mahasiswa</span><span aria-hidden="true">/</span><span aria-current="page">Tugas Kelompok</span>
    </nav>
    <div class="head-row">
      <div>
        <h1 class="dash-title">Tugas kelompok.</h1>
        <p class="dash-lead">Semua tugas proyek kelompok yang kamu pegang sebagai penanggung jawab (PIC).</p>
      </div>
      <button class="btn btn-secondary btn-sm" id="btnEksporIcsSaya" type="button">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#download"/></svg>Ekspor .ics
      </button>
    </div>

    <div class="pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status"></div>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari tugas</label>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari tugas atau proyek..." autocomplete="off">
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas" hidden></section>

    <section class="panel table-panel" aria-label="Daftar tugas">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
  </AppShell>
