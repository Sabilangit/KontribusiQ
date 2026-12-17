<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";

  let role = $state("dosen");
  let query = $state("");
  let projects = $state([]);
  let loading = $state(true);
  let error = $state("");

  let filteredProjects = $derived(
    projects.filter((project) => !query.trim() || project.nama.toLowerCase().includes(query.trim().toLowerCase()))
  );

  // Klik baris membuka tab Kontribusi proyek (tujuan lama kolom Skor).
  // Elemen interaktif di dalam baris (unduh PDF/Excel, tautan nama) tidak
  // ikut ter-hijack; tautan nama tetap ada untuk keyboard/screen reader.
  function bukaKontribusi(event, project) {
    if (event.target.closest("a, button, select, input, textarea, [role='menu']")) return;
    if (window.getSelection()?.toString()) return;
    const href = `/proyek/${project.id}#kontribusi`;
    if (event.metaKey || event.ctrlKey) {
      window.open(href, "_blank", "noopener");
      return;
    }
    event.currentTarget.querySelector(".row-main-link")?.click();
  }

  function barisKeydown(event, project) {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    event.currentTarget.querySelector(".row-main-link")?.click();
  }

  function progressWidth(value) {
    return Math.max(0, Math.min(100, Number(value) || 0));
  }

  async function load(force = false) {
    loading = true;
    error = "";
    try {
      const user = await getRuntimeApi("Topbar").pasang({ aktif: "laporan" });
      if (user.role === "mahasiswa") {
        location.href = "/dashboard";
        return;
      }

      role = user.role;
      const data = await getRuntimeApi("Topbar").dashboard(force);
      projects = data.proyek.map((project) => ({
        ...project,
        projectStatus: getRuntimeApi("K").statusProyek(project),
      }));
    } catch (reason) {
      error = `Laporan gagal dimuat: ${reason.message}`;
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    void load();
  });
</script>

<nav class="crumbs" aria-label="Breadcrumb">
  <span>{role === "admin" ? "Administrasi" : "Ruang dosen"}</span>
  <span aria-hidden="true">/</span>
  <span aria-current="page">Laporan Kontribusi</span>
</nav>
<h1 class="dash-title">Laporan kontribusi.</h1>
<p class="dash-lead">Unduh laporan per proyek, atau buka tab Kontribusi untuk melihat skor rekomendasi.</p>

<div class="toolbar">
  <div class="search">
    <label class="sr-only" for="cari">Cari proyek</label>
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
    <input bind:value={query} class="input" id="cari" type="search" placeholder="Cari proyek..." autocomplete="off">
  </div>
</div>

{#if loading}
  <div class="panel-body" role="status">
    <div class="skeleton-list" aria-hidden="true">
      {#each [1, 2, 3, 4] as item (item)}
        <span class="skeleton"></span>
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
  <section class="panel table-panel" aria-label="Laporan per proyek">
    {#if projects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#file-text"/></svg>
        <p>Belum ada proyek, jadi belum ada laporan.</p>
      </div>
    {:else if filteredProjects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <p>Tidak ada proyek yang cocok dengan kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={() => { query = ""; }}>Reset pencarian</button>
      </div>
    {:else}
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Proyek</th>
            <th scope="col" class="col-progres">Progres</th>
            <th scope="col">Status</th>
            <th scope="col">Unduh laporan</th>
          </tr>
        </thead>
        <tbody>
          {#each filteredProjects as project (project.id)}
            {@const status = project.projectStatus}
            {@const progress = progressWidth(project.progres_persen)}
            <tr
              class="row-link"
              tabindex="0"
              aria-label={`Lihat skor kontribusi proyek ${project.nama}`}
              onclick={(event) => bukaKontribusi(event, project)}
              onkeydown={(event) => barisKeydown(event, project)}
            >
              <th scope="row" class="cell-nama">
                <a class="row-main-link" href={`/proyek/${project.id}#kontribusi`}>{project.nama}</a>
                <small>{project.jumlah_anggota} anggota · {project.jumlah_tugas} tugas</small>
              </th>
              <td data-label="Progres">
                {#if project.progres_persen === null}
                  <span class="muted">Belum ada tugas</span>
                {:else}
                  <div class="progress">
                    <div
                      class="progress-track"
                      role="progressbar"
                      aria-label={"Progres " + project.nama}
                      aria-valuemin="0"
                      aria-valuemax="100"
                      aria-valuenow={progress}
                    >
                      <span class:done={progress >= 100} class="progress-fill" style={`width: ${progress}%`}></span>
                    </div>
                    <span class="progress-val">{progress}%</span>
                  </div>
                {/if}
              </td>
              <td data-label="Status">
                <span class={"badge " + (status.kelas || "")}>
                  {#if status.ikon}
                    <svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + status.ikon}/></svg>
                  {/if}
                  {status.label}
                </span>
              </td>
              <td data-label="Unduh">
                <div class="aksi-unduh">
                  <a
                    class="btn btn-secondary btn-sm"
                    href={`/api/projects/${project.id}/report/pdf`}
                    aria-label={`Unduh laporan PDF proyek ${project.nama}`}
                  >
                    <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>PDF
                  </a>
                  <a
                    class="btn btn-secondary btn-sm"
                    href={`/api/projects/${project.id}/report/excel`}
                    aria-label={`Unduh laporan Excel proyek ${project.nama}`}
                  >
                    <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Excel
                  </a>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
  {#if projects.length > 0}
    <p class="hasil-info" aria-live="polite">Menampilkan {filteredProjects.length} dari {projects.length} proyek</p>
  {/if}
{/if}

<div class="alert alert-info info-bawah">
  <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
  <p>Laporan memuat skor kontribusi, daftar tugas, dan riwayat aktivitas. Penilaian rekan hanya ditampilkan sebagai rata-rata dan jumlah penilai, tanpa identitas penilai. Skor adalah rekomendasi, bukan nilai akhir.</p>
</div>
