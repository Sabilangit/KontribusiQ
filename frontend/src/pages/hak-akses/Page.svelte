<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { emitUtEvent } from "../../lib/app.js";
  import AppShell from "../../components/AppShell.svelte";

  onMount(() => {
    void getRuntimeApi("Topbar").pasang({ aktif: "hak-akses", konteks: ["Administrasi", "Hak Akses"] }).then((user) => {
      if (user.role !== "admin") location.href = "/dashboard";
      else emitUtEvent({ kind: "ui", action: "permissions_viewed" });
    });
  });
</script>

<AppShell>
    <nav class="crumbs" aria-label="Breadcrumb"><span>Administrasi</span><span aria-hidden="true">/</span><span aria-current="page">Hak Akses</span></nav>
    <h1 class="dash-title">Hak akses.</h1>
    <p class="dash-lead">Ringkasan kewenangan sistem. Perubahan hak sensitif hanya dilakukan pada aturan backend yang terjaga.</p>
    <section class="panel table-panel" id="roles">
      <table class="table">
        <thead><tr><th scope="col">Role</th><th scope="col">Lihat</th><th scope="col">Buat/ubah</th><th scope="col">Batas akses</th></tr></thead>
        <tbody>
          <tr><td data-label="Role"><span class="badge badge-primary">Admin</span></td><td data-label="Lihat">Pengguna, proyek, mata kuliah, laporan, audit log</td><td data-label="Buat/ubah">Akun dosen, role/status pengguna, mata kuliah, pemetaan MK proyek, alih ketua</td><td data-label="Batas">Tidak mengubah tugas, progres, atau penilaian akademik</td></tr>
          <tr><td data-label="Role"><span class="badge badge-info">Dosen</span></td><td data-label="Lihat">Proyek &amp; roster mahasiswa pada mata kuliah yang diampu, laporan proyek &amp; rekap MK</td><td data-label="Buat/ubah">Komentar diskusi tugas, catatan &amp; status tinjauan proyek</td><td data-label="Batas">Tidak mengubah bobot/progres tugas mahasiswa; keputusan nilai akhir tetap pada dosen</td></tr>
          <tr><td data-label="Role"><span class="badge badge-success">Ketua</span></td><td data-label="Lihat">Proyek yang dipimpinnya, skor &amp; laporan kontribusi proyek</td><td data-label="Buat/ubah">Detail/arsip/hapus proyek, anggota &amp; kode undangan, tugas/subtask/roadmap/AI plan, alih ketua</td><td data-label="Batas">Tetap merupakan akun mahasiswa; kewenangan diverifikasi per proyek</td></tr>
          <tr><td data-label="Role"><span class="badge">Mahasiswa</span></td><td data-label="Lihat">Proyek yang diikuti, ringkasan skor pribadi, tugas individu</td><td data-label="Buat/ubah">Progres &amp; bukti (gambar/PDF/tautan), checklist subtask, komentar tugas, penilaian rekan (rubrik), tugas individu</td><td data-label="Batas">Tidak lintas proyek atau lintas pengguna; proyek arsip bersifat hanya-baca</td></tr>
        </tbody>
      </table>
    </section>
    <section class="panel access-note" id="permissions" aria-labelledby="hPermissions">
      <div class="panel-head"><h2 id="hPermissions">Prinsip permission</h2></div>
      <div class="panel-body">
        <p>Endpoint backend tetap menjadi sumber otoritatif untuk autentikasi dan izin. Navigasi ini hanya menampilkan pintasan sesuai role dan tidak memberikan hak akses baru.</p>
        <p class="muted">Ketua adalah mahasiswa. Hak pengelolaan diverifikasi per proyek melalui keanggotaan proyek.</p>
      </div>
    </section>
  </AppShell>
