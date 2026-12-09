<script>
  import AppShell from "../../components/AppShell.svelte";
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb"><span>Administrasi</span><span aria-hidden="true">/</span><span aria-current="page">Mata Kuliah</span></nav>
    <div class="head-row">
      <div><h1 class="dash-title">Mata kuliah.</h1><p class="dash-lead">Kelola data mata kuliah dan dosen pengampu.</p></div>
      <button class="btn btn-primary" id="tambahCourse" type="button">Tambah mata kuliah</button>
    </div>
    <div class="toolbar">
      <div class="search">
        <label class="sr-only" for="cari">Cari mata kuliah</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input class="input" id="cari" type="search" placeholder="Cari kode atau nama..." autocomplete="off">
      </div>
    </div>
    <div id="statusMuat" role="status"></div>
    <section class="panel table-panel"><div id="daftar"></div></section>
  
  {#snippet dialogs()}
<dialog class="dialog" id="dialogCourse" aria-labelledby="judulCourse">
    <div class="dialog-head"><h2 id="judulCourse">Tambah mata kuliah</h2><button class="icon-btn" id="tutupCourse" type="button" aria-label="Tutup"><svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg></button></div>
    <form id="formCourse" novalidate>
      <div class="dialog-body">
        <div id="pesanCourse" role="alert"></div>
        <div class="field"><label class="field-label" for="kode">Kode</label><input class="input" id="kode" maxlength="20" required></div>
        <div class="field"><label class="field-label" for="nama">Nama mata kuliah</label><input class="input" id="nama" maxlength="100" required></div>
        <div class="field"><label class="field-label" for="dosen">Dosen pengampu</label><select class="input" id="dosen"><option value="">Belum ditentukan</option></select></div>
        <div class="field"><label class="field-label" for="semester">Semester</label><input class="input" id="semester" maxlength="20"></div>
        <div class="field"><label class="field-label" for="tahun">Tahun akademik</label><input class="input" id="tahun" maxlength="20"></div>
        <div class="field"><label class="field-label" for="aktif">Status</label><select class="input" id="aktif"><option value="true">Aktif</option><option value="false">Nonaktif</option></select></div>
      </div>
      <div class="dialog-foot"><button class="btn btn-secondary" id="batalCourse" type="button">Batal</button><button class="btn btn-primary" type="submit">Simpan</button></div>
    </form>
  </dialog>
  {/snippet}
</AppShell>
