<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { api } from "../../lib/app.js";
  import { onMount } from "svelte";

  let role = $state("dosen");
  let query = $state("");
  let statusFilter = $state("semua");
  let sortMode = $state("prioritas");
  let projects = $state([]);
  let courses = $state([]);
  let loading = $state(true);
  let error = $state("");

  const stats = $derived.by(() => {
    const total = projects.length;
    let totalAnggota = 0;
    let totalTugas = 0;
    let selesai = 0;
    let berjalan = 0;
    let telat = 0;
    let arsip = 0;
    let kosong = 0;
    let sumProgres = 0;
    let countProgres = 0;

    for (const p of projects) {
      totalAnggota += Number(p.jumlah_anggota) || 0;
      totalTugas += Number(p.jumlah_tugas) || 0;
      const k = p.projectStatus?.kunci || "berjalan";
      if (k === "selesai") selesai++;
      else if (k === "telat") telat++;
      else if (k === "arsip") arsip++;
      else if (k === "kosong") kosong++;
      else berjalan++;
      if (typeof p.progres_persen === "number") {
        sumProgres += p.progres_persen;
        countProgres++;
      }
    }

    const rataProgres = countProgres > 0 ? Math.round((sumProgres / countProgres) * 10) / 10 : null;
    const pct = (n) => (total > 0 ? Math.round((n / total) * 1000) / 10 : 0);

    return {
      total,
      totalAnggota,
      totalTugas,
      selesai,
      berjalan,
      telat,
      arsip,
      kosong,
      rataProgres,
      segs: [
        { key: "selesai", label: "Selesai", count: selesai, pct: pct(selesai), cls: "is-success" },
        { key: "berjalan", label: "Berjalan", count: berjalan, pct: pct(berjalan), cls: "is-primary" },
        { key: "telat", label: "Terlambat", count: telat, pct: pct(telat), cls: "is-error" },
        { key: "kosong", label: "Belum ada tugas", count: kosong, pct: pct(kosong), cls: "is-muted" },
        { key: "arsip", label: "Diarsipkan", count: arsip, pct: pct(arsip), cls: "is-warning" },
      ].filter((s) => s.count > 0),
    };
  });

  const filteredProjects = $derived.by(() => {
    const q = query.trim().toLowerCase();
    const list = projects.filter((project) => {
      if (statusFilter !== "semua" && project.projectStatus?.kunci !== statusFilter) return false;
      if (q && !String(project.nama || "").toLowerCase().includes(q)) return false;
      return true;
    });

    const priorityRank = (p) => {
      const k = p.projectStatus?.kunci;
      if (k === "telat") return 0;
      if (k === "berjalan") return 1;
      if (k === "kosong") return 2;
      if (k === "selesai") return 3;
      return 4;
    };

    return [...list].sort((a, b) => {
      if (sortMode === "nama") return String(a.nama || "").localeCompare(String(b.nama || ""), "id");
      if (sortMode === "progres_desc") {
        return (Number(b.progres_persen) || -1) - (Number(a.progres_persen) || -1) || String(a.nama || "").localeCompare(String(b.nama || ""), "id");
      }
      if (sortMode === "progres_asc") {
        return (Number(a.progres_persen) ?? 101) - (Number(b.progres_persen) ?? 101) || String(a.nama || "").localeCompare(String(b.nama || ""), "id");
      }
      return (
        priorityRank(a) - priorityRank(b) ||
        (Number(b.tugas_terlambat) || 0) - (Number(a.tugas_terlambat) || 0) ||
        String(a.nama || "").localeCompare(String(b.nama || ""), "id")
      );
    });
  });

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

  function barisKeydown(event) {
    if (event.key !== "Enter" && event.key !== " ") return;
    if (event.target !== event.currentTarget) return;
    event.preventDefault();
    event.currentTarget.querySelector(".row-main-link")?.click();
  }

  function progressWidth(value) {
    return Math.max(0, Math.min(100, Number(value) || 0));
  }

  function statusBadge(project) {
    const st = project.projectStatus;
    if (!st) return { label: "Berjalan", kelas: "badge-info", ikon: null };
    if (st.kunci === "telat") {
      return {
        label: project.tugas_terlambat > 0 ? `${project.tugas_terlambat} terlambat` : st.label,
        kelas: "badge-error",
        ikon: "alert-triangle",
      };
    }
    return st;
  }

  function resetFilter() {
    query = "";
    statusFilter = "semua";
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
      const [dashResult, courseResult] = await Promise.allSettled([
        getRuntimeApi("Topbar").dashboard(force),
        api("/api/courses/mine"),
      ]);
      if (dashResult.status === "rejected") throw dashResult.reason;
      const data = dashResult.value;
      projects = (data.proyek || []).map((project) => ({
        ...project,
        projectStatus: getRuntimeApi("K").statusProyek(project),
      }));
      courses =
        courseResult.status === "fulfilled" && Array.isArray(courseResult.value?.courses)
          ? courseResult.value.courses.filter((c) => c.jumlah_proyek > 0)
          : [];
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
<p class="dash-lead">Pantau kesehatan seluruh kelompok, unduh laporan PDF atau Excel, atau klik baris proyek untuk membuka rincian kontribusi.</p>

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
  {#if projects.length > 0}
    <div class="lap-kpis" aria-label="Ringkasan laporan global">
      <div class="panel lap-kpi">
        <span class="lap-kpi-label">Total Proyek</span>
        <strong class="lap-kpi-val tnum">{stats.total}</strong>
        <span class="lap-kpi-sub">{stats.totalAnggota} anggota · {stats.totalTugas} tugas</span>
      </div>
      <div class="panel lap-kpi">
        <span class="lap-kpi-label">Rata-rata Progres</span>
        <strong class="lap-kpi-val tnum is-primary">{stats.rataProgres === null ? "-" : `${stats.rataProgres}%`}</strong>
        {#if stats.rataProgres !== null}
          <div class="lap-kpi-track" aria-hidden="true">
            <span class="lap-kpi-fill" style={`width: ${progressWidth(stats.rataProgres)}%`}></span>
          </div>
        {:else}
          <span class="lap-kpi-sub">Belum ada tugas tercatat</span>
        {/if}
      </div>
      <div class="panel lap-kpi">
        <span class="lap-kpi-label">Sesuai Jadwal / Selesai</span>
        <strong class="lap-kpi-val tnum is-success">{stats.selesai + stats.berjalan}</strong>
        <span class="lap-kpi-sub">{stats.selesai} selesai · {stats.berjalan} berjalan</span>
      </div>
      <div class="panel lap-kpi">
        <span class="lap-kpi-label">Ada Keterlambatan</span>
        <strong class={"lap-kpi-val tnum" + (stats.telat > 0 ? " is-error" : " is-success")}>{stats.telat}</strong>
        <span class={"lap-kpi-sub" + (stats.telat > 0 ? " is-error" : "")}>
          {stats.telat > 0 ? "Perlu tinjauan dosen" : "Semua proyek sesuai jadwal"}
        </span>
      </div>
    </div>

    <section class="panel lap-dist-card" aria-label="Distribusi status seluruh kelompok">
      <div class="lap-dist-head">
        <div>
          <h2>Distribusi Status Seluruh Kelompok</h2>
          <p class="lap-dist-sub">Pilih pil status di bawah untuk menyaring daftar laporan proyek secara instan.</p>
        </div>
        <div class="lap-dist-legend">
          {#each stats.segs as s (s.key)}
            <span class="lap-leg-item">
              <span class={"lap-leg-dot " + s.cls} aria-hidden="true"></span>
              {s.label} ({s.count})
            </span>
          {/each}
        </div>
      </div>

      <div class="lap-dist-bar" role="img" aria-label={`Distribusi ${stats.total} proyek: ${stats.selesai} selesai, ${stats.berjalan} berjalan, ${stats.telat} terlambat`}>
        {#each stats.segs as s (s.key)}
          <span class={"lap-dist-seg " + s.cls} style={`width: ${s.pct}%`} title={`${s.label}: ${s.count} proyek (${s.pct}%)`}></span>
        {/each}
      </div>

      <div class="lap-filter-row">
        <div class="lap-filter-pills" role="group" aria-label="Filter status proyek">
          {#each [
            ["semua", "Semua", stats.total],
            ["telat", "Ada keterlambatan", stats.telat],
            ["berjalan", "Berjalan", stats.berjalan],
            ["selesai", "Selesai", stats.selesai],
            ...(stats.arsip > 0 ? [["arsip", "Diarsipkan", stats.arsip]] : []),
          ] as [key, label, count] (key)}
            <button
              type="button"
              class="pill lap-pill"
              aria-pressed={String(statusFilter === key)}
              onclick={() => (statusFilter = key)}
            >
              {label} <span class="tnum">({count})</span>
            </button>
          {/each}
        </div>
      </div>
    </section>

    {#if courses.length > 0}
      <section class="panel lap-courses-card" aria-label="Rekap per mata kuliah">
        <div class="lap-courses-head">
          <div>
            <h2>Rekap per Mata Kuliah</h2>
            <p class="lap-dist-sub">Unduh rangkuman seluruh kelompok dan kontribusi mahasiswa dalam satu mata kuliah.</p>
          </div>
          <span class="badge">{courses.length} mata kuliah</span>
        </div>
        <div class="lap-courses-grid">
          {#each courses as c (c.id)}
            <div class="lap-course-item">
              <div class="lap-course-info">
                <strong>{c.kode ? `${c.kode} - ${c.nama}` : c.nama}</strong>
                <small>
                  {c.jumlah_proyek} kelompok{[c.semester, c.tahun].filter(Boolean).length ? ` · ${[c.semester, c.tahun].filter(Boolean).join(" ")}` : ""}
                </small>
              </div>
              <div class="aksi-unduh">
                <a class="btn btn-secondary btn-sm" href={`/api/courses/${c.id}/report/pdf`} aria-label={`Unduh rekap PDF mata kuliah ${c.nama}`}>
                  <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>PDF
                </a>
                <a class="btn btn-secondary btn-sm" href={`/api/courses/${c.id}/report/excel`} aria-label={`Unduh rekap Excel mata kuliah ${c.nama}`}>
                  <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Excel
                </a>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}

  <div class="toolbar lap-toolbar">
    <div class="search">
      <label class="sr-only" for="cari">Cari proyek</label>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
      <input bind:value={query} class="input" id="cari" type="search" placeholder="Cari proyek..." autocomplete="off">
    </div>
    {#if projects.length > 1}
      <div class="lap-sort">
        <label for="urutLaporan">Urutkan:</label>
        <select id="urutLaporan" class="input lap-sort-select" bind:value={sortMode}>
          <option value="prioritas">Prioritas keterlambatan</option>
          <option value="progres_desc">Progres tertinggi</option>
          <option value="progres_asc">Progres terendah</option>
          <option value="nama">Nama A-Z</option>
        </select>
      </div>
    {/if}
  </div>

  <section class="panel table-panel" aria-label="Laporan per proyek">
    {#if projects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#file-text"/></svg>
        <p>Belum ada proyek, jadi belum ada laporan.</p>
      </div>
    {:else if filteredProjects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <p>Tidak ada proyek yang cocok dengan filter atau kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilter}>Reset filter</button>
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
            {@const status = statusBadge(project)}
            {@const progress = progressWidth(project.progres_persen)}
            {@const isLate = project.projectStatus?.kunci === "telat"}
            <tr
              class="row-link"
              tabindex="0"
              aria-label={`Lihat skor kontribusi proyek ${project.nama}`}
              onclick={(event) => bukaKontribusi(event, project)}
              onkeydown={(event) => barisKeydown(event)}
            >
              <th scope="row" class="cell-nama">
                <a class="row-main-link" href={`/proyek/${project.id}#kontribusi`}>{project.nama}</a>
                <small>{project.jumlah_anggota} anggota · {project.tugas_selesai}/{project.jumlah_tugas} tugas selesai</small>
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
                      <span
                        class:done={progress >= 100}
                        class:is-late={isLate && progress < 100}
                        class="progress-fill"
                        style={`width: ${progress}%`}
                      ></span>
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
