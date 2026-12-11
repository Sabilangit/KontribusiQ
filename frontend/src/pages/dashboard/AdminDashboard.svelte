<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../../lib/app.js";

  let loading = $state(true);
  let error = $state("");
  let projectError = $state("");
  let counts = $state(null);
  let latestUsers = $state([]);
  let projectSummary = $state(null);
  let overdueProjects = $state([]);

  const roleLabels = { mahasiswa: "mahasiswa", dosen: "dosen", admin: "admin" };

  function shortDate(value) {
    if (!value) return "-";
    const [year, month, day] = String(value).slice(0, 10).split("-");
    return year && month && day ? `${day}/${month}/${year}` : "-";
  }

  async function load(force = false) {
    loading = true;
    error = "";
    projectError = "";
    const [usersResult, dashboardResult] = await Promise.allSettled([
      api("/api/admin/users/summary"),
      getRuntimeApi("Topbar").dashboard(force),
    ]);

    if (usersResult.status === "rejected") {
      error = `Dashboard gagal dimuat: ${usersResult.reason?.message || "Terjadi kesalahan."}`;
      loading = false;
      return;
    }

    counts = usersResult.value.counts;
    latestUsers = usersResult.value.terbaru || [];
    if (dashboardResult.status === "fulfilled") {
      projectSummary = dashboardResult.value.ringkasan;
      overdueProjects = (dashboardResult.value.proyek || [])
        .filter((project) => project.tugas_terlambat > 0)
        .sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);
    } else {
      projectError = "Data proyek gagal dimuat.";
    }
    loading = false;
  }

  onMount(() => {
    load();
  });
</script>

<div class="dash-head">
  <div>
    <h1 class="dash-title">Dashboard Admin</h1>
    <p class="dash-lead">Kelola akun pengguna, mata kuliah, dan pantau ringkasan proyek secara hanya-baca.</p>
  </div>
  <div class="dash-head-actions">
    <a class="btn btn-secondary" href="/mata-kuliah.html">Mata kuliah</a>
    <a class="btn btn-primary" href="/admin.html?action=add">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Tambah dosen
    </a>
  </div>
</div>

{#if loading}
  <div role="status" aria-label="Memuat dashboard admin">
    <div class="kpis kpis-admin" aria-hidden="true">
      {#each ["Total pengguna", "Mahasiswa", "Dosen", "Admin", "Pengguna baru 7 hari"] as label (label)}
        <div class="kpi"><div class="kpi-top"><span class="kpi-label">{label}</span></div><div class="kpi-val">–</div></div>
      {/each}
    </div>
  </div>
{:else if error}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
    <p>{error}</p>
    <button class="btn btn-secondary btn-sm" type="button" onclick={() => load(true)}>Coba lagi</button>
  </div>
{:else}
  <div class="kpis kpis-admin" aria-label="Ringkasan sistem">
    <a class="kpi kpi-link" href="/admin.html"><div class="kpi-top"><span class="kpi-label">Total pengguna</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#users"/></svg></span></div><div class="kpi-val">{counts.total}</div></a>
    <a class="kpi kpi-link" href="/admin.html?role=mahasiswa"><div class="kpi-top"><span class="kpi-label">Mahasiswa</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#user"/></svg></span></div><div class="kpi-val">{counts.mahasiswa}</div></a>
    <a class="kpi kpi-link" href="/admin.html?role=dosen"><div class="kpi-top"><span class="kpi-label">Dosen</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#book-open"/></svg></span></div><div class="kpi-val">{counts.dosen}</div></a>
    <a class="kpi kpi-link" href="/admin.html?role=admin"><div class="kpi-top"><span class="kpi-label">Admin</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#shield"/></svg></span></div><div class="kpi-val">{counts.admin}</div></a>
    <a class="kpi kpi-link" href="/admin.html"><div class="kpi-top"><span class="kpi-label">Pengguna baru 7 hari</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#clock"/></svg></span></div><div class="kpi-val">{counts.baru_7_hari}</div></a>
  </div>

  <div class="dash-cols">
    <section class="panel" aria-labelledby="hAktivitasSistem">
      <div class="panel-head">
        <div>
          <h2 id="hAktivitasSistem">Aktivitas sistem terbaru</h2>
          <p class="panel-sub">Akun yang baru dibuat</p>
        </div>
      </div>
      <div class="panel-body">
        {#if latestUsers.length}
          {#each latestUsers as account (account.id)}
            <div class="act-item">
              <time>{shortDate(account.created_at)}</time>
              <span class="act-text">Akun {roleLabels[account.role] || account.role} dibuat: {account.nama}</span>
            </div>
          {/each}
          <a class="btn btn-secondary btn-sm mt-3" href="/admin.html">Kelola pengguna</a>
        {:else}
          <p>Belum ada pengguna.</p>
        {/if}
      </div>
    </section>

    <div class="dash-side">
      <section class="panel" aria-labelledby="hProyekAdmin">
        <div class="panel-head"><h2 id="hProyekAdmin">Proyek</h2></div>
        <div class="panel-body">
          {#if projectError}
            <div class="alert alert-error" role="alert"><p>{projectError}</p></div>
          {:else if projectSummary}
            <div class="grp">
              <div class="angka-besar">{projectSummary.proyek}</div>
              <p class="grp-help">{projectSummary.tugas} tugas, {projectSummary.tugas_selesai} selesai, {projectSummary.tugas_terlambat} terlambat</p>
              <a class="btn btn-secondary btn-sm mt-3" href="/daftar-proyek.html">Daftar proyek</a>
            </div>
            {#if overdueProjects.length}
              <h3 class="mt-4">{overdueProjects.length} proyek bermasalah</h3>
              {#each overdueProjects.slice(0, 5) as project (project.id)}
                <a class="task-row" href={"/proyek/" + project.id}>
                  <div class="task-top"><strong>{project.nama}</strong><span class="badge badge-error">{project.tugas_terlambat} terlambat</span></div>
                </a>
              {/each}
            {:else}
              <p class="grp-help mt-4">Tidak ada proyek dengan tugas terlambat.</p>
            {/if}
          {/if}
        </div>
      </section>
      <section class="panel" aria-labelledby="hBatas">
        <div class="panel-head"><h2 id="hBatas">Batas akses</h2></div>
        <div class="panel-body"><p class="grp-help my-3-2">Admin membuat akun dosen dan melihat data. Admin tidak mengedit log, rating, tugas, atau skor mahasiswa.</p></div>
      </section>
    </div>
  </div>
{/if}
