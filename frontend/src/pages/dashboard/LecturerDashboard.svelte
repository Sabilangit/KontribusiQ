<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { api } from "../../lib/app.js";

  const MAX_FLAGGED = 3;
  const MAX_PROJECTS = 5;
  const MAX_ACTIVITIES = 5;
  let loading = $state(true);
  let error = $state("");
  let dashboard = $state(null);
  let projects = $state([]);
  let flaggedProjects = $state([]);
  let reports = $state(new Map());
  let activityError = $state(false);

  function projectStatus(project) {
    if (project.status === "arsip") return { label: "Diarsipkan", className: "badge-warning", icon: "folder" };
    if (project.jumlah_tugas === 0) return { label: "Belum ada tugas", className: "", icon: "" };
    if (project.tugas_terlambat > 0) return { label: `${project.tugas_terlambat} terlambat`, className: "badge-error", icon: "alert-triangle" };
    if (project.tugas_selesai === project.jumlah_tugas) return { label: "Selesai", className: "badge-success", icon: "check" };
    return { label: "Berjalan", className: "badge-info", icon: "" };
  }

  function shortDate(value) {
    if (!value) return "Tanpa deadline";
    const [year, month, day] = String(value).split("-");
    return year && month && day ? `${day}/${month}/${year}` : "Tanpa deadline";
  }

  function shortTime(value) {
    return new Date(String(value).replace(" ", "T") + "Z").toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function projectProgress(project) {
    if (project.progres_persen === null) return null;
    return Math.max(0, Math.min(100, Number(project.progres_persen) || 0));
  }

  async function load(force = false) {
    loading = true;
    error = "";
    activityError = false;
    try {
      const data = await getRuntimeApi("Topbar").dashboard(force);
      dashboard = data;
      projects = Array.isArray(data.proyek) ? data.proyek : [];
      flaggedProjects = projects
        .filter((project) => project.tugas_terlambat > 0)
        .sort((a, b) => b.tugas_terlambat - a.tugas_terlambat);
      if (Array.isArray(data.notifikasi)) getRuntimeApi("Topbar").setPengingat?.(data.notifikasi.length);

      const flagged = flaggedProjects.slice(0, MAX_FLAGGED);
      const candidates = [...flagged, ...projects.filter((project) => !flagged.includes(project))].slice(0, 3);
      const results = candidates.length
        ? await Promise.allSettled(candidates.map((project) => api(`/api/projects/${project.id}/report`)))
        : [];
      reports = new Map(results.flatMap((result, index) =>
        result.status === "fulfilled" ? [[candidates[index].id, result.value]] : []));
      activityError = results.length > 0 && results.every((result) => result.status === "rejected");
    } catch (loadError) {
      error = `Dashboard gagal dimuat: ${loadError.message || "Terjadi kesalahan."}`;
    } finally {
      loading = false;
    }
  }

  let summary = $derived(dashboard?.ringkasan || { proyek: 0, tugas: 0, tugas_selesai: 0 });
  let candidateProjects = $derived([...flaggedProjects.slice(0, MAX_FLAGGED), ...projects.filter((project) => !flaggedProjects.slice(0, MAX_FLAGGED).includes(project))].slice(0, 3));
  let recentActivities = $derived(candidateProjects.flatMap((project) =>
    (reports.get(project.id)?.aktivitas || [])
      .filter((activity) => activity.jenis !== "anggota")
      .map((activity) => ({ ...activity, projectName: project.nama, projectId: project.id }))
  ).sort((a, b) => String(b.waktu).localeCompare(String(a.waktu))).slice(0, MAX_ACTIVITIES));

  onMount(() => {
    load();
  });
</script>

<div class="dash-head">
  <div>
    <h1 class="dash-title">Dashboard Dosen</h1>
    <p class="dash-lead">Pantau progres kelompok di mata kuliah Anda. Skor 40/20/40 hanya rekomendasi — keputusan nilai tetap pada dosen.</p>
  </div>
  <div class="dash-head-actions">
    <a class="btn btn-secondary" href="/laporan">Laporan kontribusi</a>
    <a class="btn btn-primary" href="/daftar-proyek">Semua proyek</a>
  </div>
</div>

{#if loading}
  <div role="status" aria-label="Memuat dashboard dosen">
    <div class="kpis" aria-hidden="true">
      {#each ["Proyek", "Tugas", "Selesai", "Perlu perhatian"] as label (label)}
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
  <div class="kpis" aria-label="Ringkasan pengampuan">
    <a class="kpi kpi-link" href="/daftar-proyek">
      <div class="kpi-top"><span class="kpi-label">Proyek</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#folder"/></svg></span></div>
      <div class="kpi-val">{summary.proyek}</div><span class="kpi-sub">{summary.proyek ? "Total proyek terpantau" : "Belum ada proyek"}</span>
    </a>
    <a class="kpi kpi-link" href="/daftar-proyek">
      <div class="kpi-top"><span class="kpi-label">Tugas</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#clipboard-list"/></svg></span></div>
      <div class="kpi-val">{summary.tugas}</div><span class="kpi-sub">{summary.tugas_selesai} tugas selesai</span>
    </a>
    <a class="kpi kpi-link kpi-success" href="/daftar-proyek?status=selesai">
      <div class="kpi-top"><span class="kpi-label">Selesai</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#check-circle"/></svg></span></div>
      <div class="kpi-val">{summary.tugas_selesai}</div><span class="kpi-sub">Tugas tuntas 100%</span>
    </a>
    <a class={"kpi kpi-link" + (flaggedProjects.length ? " kpi-alert" : "")} href="/daftar-proyek?status=telat">
      <div class="kpi-top"><span class="kpi-label">Perlu perhatian</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#alert-triangle"/></svg></span></div>
      <div class="kpi-val">{flaggedProjects.length}</div><span class="kpi-sub">{flaggedProjects.length ? "Melewati deadline" : "Semua sesuai jadwal"}</span>
    </a>
  </div>

  <div class="dash-cols">
    <section class="panel" aria-labelledby="hKelompok">
      <div class="panel-head">
        <div class="panel-head-title"><h2 id="hKelompok">Kelompok &amp; status proyek</h2>
          {#if flaggedProjects.length}<span class="badge badge-error">{flaggedProjects.length} perlu perhatian</span>{/if}
        </div>
        <a class="btn btn-quiet btn-sm" href="/daftar-proyek">Semua</a>
      </div>
      <div class="panel-body">
        {#if !projects.length}
          <p>Belum ada proyek pada mata kuliah yang Anda ampu.</p>
        {:else if !flaggedProjects.length}
          <div class="rem-ok"><svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg><span>Semua kelompok sesuai jadwal — tidak ada tugas terlambat.</span></div>
          {#each (projects.filter((project) => project.status !== "arsip").length ? projects.filter((project) => project.status !== "arsip") : projects).slice(0, MAX_PROJECTS) as project (project.id)}
            <a class={"proj-card" + (project.status === "arsip" ? " is-archived" : "")} href={"/proyek/" + project.id}>
              <div class="proj-card-top"><strong>{project.nama}</strong><span class={"badge " + projectStatus(project).className}>{projectStatus(project).label}</span></div>
              {#if projectProgress(project) === null}
                <p class="proj-card-empty">Belum ada tugas</p>
              {:else}
                <div class="progress-track" role="progressbar" aria-label={"Progres " + project.nama} aria-valuemin="0" aria-valuemax="100" aria-valuenow={projectProgress(project)}>
                  <span class={"progress-fill" + (projectProgress(project) >= 100 ? " done" : "")} style={"width:" + projectProgress(project) + "%"}></span>
                </div>
              {/if}
              <div class="proj-card-meta"><span>{project.tugas_selesai}/{project.jumlah_tugas} tugas · {project.jumlah_anggota} anggota</span><span>{shortDate(project.deadline)}</span></div>
            </a>
          {/each}
          {#if projects.length > MAX_PROJECTS}<a class="btn btn-quiet btn-sm lipat" href="/daftar-proyek">Lihat semua ({projects.length} proyek)<svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-right"/></svg></a>{/if}
        {:else}
          {#each flaggedProjects.slice(0, MAX_FLAGGED) as project (project.id)}
            {@const report = reports.get(project.id)}
            {@const lateTasks = (report?.tugas || []).filter((task) => task.persen < 100 && task.deadline && task.deadline < (dashboard.hari_ini || new Date().toISOString().slice(0, 10))).sort((a, b) => a.deadline.localeCompare(b.deadline))}
            <div class="grp">
              <h3><a href={"/proyek/" + project.id}>{project.nama}</a></h3>
              <p class="late-text"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-triangle"/></svg>
                {lateTasks.length
                  ? `${lateTasks[0].judul} melewati deadline · PIC ${lateTasks[0].pic_nama}${lateTasks.length > 1 ? ` (dan ${lateTasks.length - 1} tugas lain)` : ""}`
                  : `${project.tugas_terlambat} tugas melewati deadline`}
              </p>
              <a class="btn btn-secondary btn-sm" href={`/proyek/${project.id}#kontribusi`}>Tinjau kelompok</a>
              <div class="grp-progres">Progres kelompok
                {#if projectProgress(project) === null}
                  <span class="muted">Belum ada tugas</span>
                {:else}
                  <div class="progress-track" role="progressbar" aria-label={"Progres " + project.nama} aria-valuemin="0" aria-valuemax="100" aria-valuenow={projectProgress(project)}>
                    <span class={"progress-fill" + (projectProgress(project) >= 100 ? " done" : "")} style={"width:" + projectProgress(project) + "%"}></span>
                  </div>
                {/if}
              </div>
              <p class="grp-help">Buka tab Aktivitas dan riwayat tugas untuk memahami konteks pekerjaan.</p>
            </div>
          {/each}
          {#each projects.filter((project) => !flaggedProjects.slice(0, MAX_FLAGGED).includes(project) && project.status !== "arsip").slice(0, 3) as project (project.id)}
            <a class="proj-card" href={"/proyek/" + project.id}>
              <div class="proj-card-top"><strong>{project.nama}</strong><span class={"badge " + projectStatus(project).className}>{projectStatus(project).label}</span></div>
              <div class="proj-card-meta"><span>{project.tugas_selesai}/{project.jumlah_tugas} tugas · {project.jumlah_anggota} anggota</span><span>{shortDate(project.deadline)}</span></div>
            </a>
          {/each}
          {#if flaggedProjects.length > MAX_FLAGGED}<a class="btn btn-quiet btn-sm lipat" href="/daftar-proyek?status=telat">Lihat semua ({flaggedProjects.length} perlu perhatian)<svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-right"/></svg></a>{/if}
        {/if}
      </div>
    </section>

    <section class="panel" aria-labelledby="hAktivitas">
      <div class="panel-head"><h2 id="hAktivitas">Aktivitas terbaru</h2></div>
      <div class="panel-body">
        {#if activityError}
          <div class="alert alert-error" role="alert"><p>Aktivitas gagal dimuat.</p></div>
        {:else if !candidateProjects.length || !recentActivities.length}
          <p>Belum ada aktivitas.</p>
        {:else}
          {#each recentActivities as activity, index (activity.projectId + "-" + activity.waktu + "-" + index)}
            <a class="act-item" href={`/proyek/${activity.projectId}#aktivitas`}>
              <div class="act-item-top">
                <span class={"badge " + (activity.jenis === "progres" ? "badge-primary" : "badge-success")}>
                  {activity.jenis === "progres" ? "Progres" : "Tugas"}
                </span>
                {#if activity.jenis === "progres" && typeof activity.persen === "number"}
                  <span class="badge act-pct-chip tnum">{activity.persen}%</span>
                {/if}
                <time>{shortTime(activity.waktu)}</time>
              </div>
              <span class="act-text">
                <strong>{activity.oleh}</strong>
                {activity.jenis === "progres"
                  ? ` · ${activity.catatan || activity.ringkas}`
                  : ` ${activity.ringkas}`}
              </span>
              <span class="act-meta">{activity.projectName} · {activity.tugas}</span>
            </a>
          {/each}
          <p class="panel-sub mt-3">Dari {candidateProjects.length} proyek terbaru. Buka proyek untuk riwayat lengkap.</p>
        {/if}
      </div>
    </section>
  </div>
{/if}
