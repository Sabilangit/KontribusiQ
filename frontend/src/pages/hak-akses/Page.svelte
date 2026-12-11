<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import AppShell from "../../components/AppShell.svelte";

  onMount(() => {
    void getRuntimeApi("Topbar").pasang({ aktif: "hak-akses", konteks: ["Administrasi", "Hak Akses"] }).then((user) => {
      if (user.role !== "admin") location.href = "/dashboard.html";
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
          <tr><td data-label="Role"><span class="badge badge-primary">Admin</span></td><td data-label="Lihat">Pengguna, proyek, mata kuliah</td><td data-label="Buat/ubah">Pengguna dan mata kuliah</td><td data-label="Batas">Tidak mengubah tugas atau penilaian akademik</td></tr>
          <tr><td data-label="Role"><span class="badge badge-info">Dosen</span></td><td data-label="Lihat">Proyek dalam lingkup pengampu</td><td data-label="Buat/ubah">Tidak mengubah pekerjaan mahasiswa</td><td data-label="Batas">Memantau dan melihat laporan</td></tr>
          <tr><td data-label="Role"><span class="badge badge-success">Ketua</span></td><td data-label="Lihat">Proyek yang dipimpinnya</td><td data-label="Buat/ubah">Anggota, tugas, dan riwayat proyek</td><td data-label="Batas">Tetap merupakan akun mahasiswa</td></tr>
          <tr><td data-label="Role"><span class="badge">Mahasiswa</span></td><td data-label="Lihat">Proyek yang diikuti</td><td data-label="Buat/ubah">Tugas milik sendiri, progres, bukti, rating</td><td data-label="Batas">Tidak lintas proyek atau lintas pengguna</td></tr>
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
