<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">Ruang dosen</span><span aria-hidden="true">/</span><span aria-current="page">Laporan Kontribusi</span>
    </nav>
    <h1 class="dash-title">Laporan kontribusi.</h1>
    <p class="dash-lead">Unduh laporan per proyek, atau buka tab Kontribusi untuk melihat skor rekomendasi.</p>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari proyek</label>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari proyek..." autocomplete="off">
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel table-panel" aria-label="Laporan per proyek">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>

    <div class="alert alert-info info-bawah">
      <svg class="icon" aria-hidden="true"><use href="icons.svg#info"/></svg>
      <p>Laporan memuat skor kontribusi, daftar tugas, dan riwayat aktivitas. Penilaian rekan hanya ditampilkan sebagai rata-rata dan jumlah penilai, tanpa identitas penilai. Skor adalah rekomendasi, bukan nilai akhir.</p>
    </div>
  </AppShell>
