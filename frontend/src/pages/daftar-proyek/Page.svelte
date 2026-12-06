<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">Ruang dosen</span><span aria-hidden="true">/</span><span id="crumbHalaman" aria-current="page">Daftar Proyek</span>
    </nav>
    <h1 class="dash-title" id="judulHalaman">Daftar proyek.</h1>
    <p class="dash-lead" id="deskripsiHalaman">Semua proyek kelompok mahasiswa. Buka proyek untuk melihat tugas, skor kontribusi, dan riwayat aktivitas.</p>

    <div class="pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status"></div>

    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari proyek</label>
        <svg class="icon" aria-hidden="true"><use href="icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari proyek..." autocomplete="off">
      </div>
      <div>
        <label class="sr-only" for="urut">Urutkan</label>
        <select class="input" id="urut">
          <option value="deadline">Urutkan: deadline terdekat</option>
          <option value="nama">Urutkan: nama A–Z</option>
          <option value="progres">Urutkan: progres terendah</option>
        </select>
      </div>
    </div>

    <div id="statusMuat" role="status"></div>

    <section class="panel table-panel" aria-label="Daftar proyek">
      <div id="daftar"></div>
    </section>
    <p class="hasil-info" id="hasil" aria-live="polite"></p>
    <p class="hasil-info">Dosen hanya memantau. Admin dapat memetakan mata kuliah serta mengalihkan ketua proyek.</p>
  
  {#snippet dialogs()}
<dialog class="dialog" id="dlgAdminAlihKetua" aria-labelledby="judulAdminAlihKetua" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulAdminAlihKetua">Alihkan ketua proyek</h2>
      <button class="icon-btn" id="tutupAdminAlihKetua" type="button" aria-label="Tutup">
        <svg class="icon" aria-hidden="true"><use href="icons.svg#x"/></svg>
      </button>
    </div>
    <form id="formAdminAlihKetua" novalidate>
      <div class="dialog-body">
        <div id="pesanAdminAlihKetua" role="alert"></div>
        <p id="infoAdminAlihKetua"></p>
        <div class="field">
          <label class="field-label" for="selectAdminKetuaBaru">Pilih ketua pengganti</label>
          <select class="input" id="selectAdminKetuaBaru" name="new_leader_id" required></select>
        </div>
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" id="batalAdminAlihKetua" type="button">Batal</button>
        <button class="btn btn-primary" id="simpanAdminAlihKetua" type="submit">Alihkan ketua</button>
      </div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
