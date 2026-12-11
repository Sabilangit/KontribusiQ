<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount, tick } from "svelte";

  const pageSize = 10;
  const roleOptions = [
    { key: "semua", label: "Semua" },
    { key: "ketua", label: "Sebagai ketua" },
    { key: "anggota", label: "Sebagai anggota" },
  ];
  const validStatuses = ["semua", "berjalan", "telat", "selesai", "kosong", "arsip"];
  const validFocus = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas"];
  const validActions = ["progress", "logs", "resources", "history", "invite", "add-task"];
  const validTaskFilters = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"];

  let navigationRole = $state("");
  let projects = $state([]);
  let roleFilter = $state("semua");
  let statusFilter = $state("semua");
  let sortBy = $state("deadline");
  let query = $state("");
  let currentPage = $state(1);
  let loading = $state(true);
  let loadError = $state("");
  let filterOpen = $state(false);
  let filterRendered = $state(false);
  let filterAnimatingOpen = $state(false);
  let detailFocus = $state("");
  let detailAction = $state("");
  let detailTaskFilter = $state("");

  let filteredProjects = $derived.by(() => {
    const term = query.trim().toLowerCase();
    const filtered = projects.filter((project) =>
      (roleFilter === "semua" || project.peran_proyek === roleFilter) &&
      (statusFilter === "semua" || projectStatus(project).key === statusFilter) &&
      (!term || project.nama.toLowerCase().includes(term))
    );
    return filtered.sort((a, b) => {
      if (sortBy === "nama") return a.nama.localeCompare(b.nama, "id");
      if (sortBy === "progres") {
        return (a.progres_persen ?? 101) - (b.progres_persen ?? 101) || a.nama.localeCompare(b.nama, "id");
      }
      return (a.deadline || "9999-12-31").localeCompare(b.deadline || "9999-12-31") ||
        a.nama.localeCompare(b.nama, "id");
    });
  });
  let pageCount = $derived(Math.ceil(filteredProjects.length / pageSize));
  let pageProjects = $derived(filteredProjects.slice((currentPage - 1) * pageSize, currentPage * pageSize));
  let roleCounts = $derived(
    roleOptions.map((option) => ({
      ...option,
      count: option.key === "semua" ? projects.length : projects.filter((project) => project.peran_proyek === option.key).length,
    }))
  );
  let paginationItems = $derived.by(() => {
    if (pageCount < 2) return [];
    const numbers = [1, pageCount];
    for (let page = Math.max(2, currentPage - 1); page <= Math.min(pageCount - 1, currentPage + 1); page += 1) {
      if (!numbers.includes(page)) numbers.push(page);
    }
    numbers.sort((a, b) => a - b);
    const items = [];
    let previous = 0;
    for (const page of numbers) {
      if (page - previous > 1) items.push({ key: `ellipsis-${page}`, ellipsis: true });
      items.push({ key: `page-${page}`, page });
      previous = page;
    }
    return items;
  });
  let hasActiveFilter = $derived(roleFilter !== "semua" || statusFilter !== "semua" || sortBy !== "deadline");
  let filterButtonLabel = $derived(hasActiveFilter ? "Filter proyek aktif" : "Buka filter proyek");
  let filterContainer;
  let filterCloseTimer;

  function projectStatus(project) {
    if (project.status === "arsip") {
      return { key: "arsip", label: "Diarsipkan", className: "badge-warning", icon: "folder" };
    }
    if (project.jumlah_tugas === 0) {
      return { key: "kosong", label: "Belum ada tugas", className: "", icon: "" };
    }
    if (project.tugas_terlambat > 0) {
      return { key: "telat", label: "Ada keterlambatan", className: "badge-warning", icon: "alert-triangle" };
    }
    if (project.tugas_selesai === project.jumlah_tugas) {
      return { key: "selesai", label: "Selesai", className: "badge-success", icon: "check" };
    }
    return { key: "berjalan", label: "Berjalan", className: "badge-info", icon: "" };
  }

  function formatDate(value) {
    return value
      ? new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID", {
          day: "2-digit",
          month: "short",
          year: "numeric",
          timeZone: "UTC",
        })
      : "Tanpa deadline";
  }

  function detailHref(projectId) {
    const params = [];
    if (detailAction) params.push(`action=${encodeURIComponent(detailAction)}`);
    if (detailTaskFilter) params.push(`filter=${encodeURIComponent(detailTaskFilter)}`);
    const search = params.join("&");
    return `/proyek/${projectId}${search ? `?${search}` : ""}${detailFocus ? `#${detailFocus}` : ""}`;
  }

  function openProject(project) {
    window.location.href = detailHref(project.id);
  }

  function handleRowKeydown(event, project) {
    if ((event.key === "Enter" || event.key === " ") && !event.target.closest("a, button")) {
      event.preventDefault();
      openProject(project);
    }
  }

  function resetFilters() {
    roleFilter = "semua";
    statusFilter = "semua";
    sortBy = "deadline";
    query = "";
    currentPage = 1;
  }

  function openCreateDialog() {
    window.dispatchEvent(new Event("kontribusiq:buka-dialog-proyek"));
  }

  function openJoinDialog(code = "") {
    window.dispatchEvent(new CustomEvent("kontribusiq:buka-dialog-gabung", { detail: { code } }));
  }

  async function loadProjects(force = false) {
    loadError = "";
    const cached =
      !force && typeof getRuntimeApi("Topbar").dashboardCache === "function" ? getRuntimeApi("Topbar").dashboardCache() : null;
    const hasCache = cached && Array.isArray(cached.proyek);
    if (hasCache) projects = cached.proyek;
    loading = !hasCache;

    try {
      const data = await getRuntimeApi("Topbar").dashboard(force);
      projects = data.proyek;
    } catch (error) {
      if (!hasCache) loadError = `Proyek gagal dimuat: ${error.message}`;
    } finally {
      loading = false;
      if (currentPage > Math.max(1, Math.ceil(filteredProjects.length / pageSize))) currentPage = 1;
    }
  }

  function openFilter() {
    clearTimeout(filterCloseTimer);
    filterRendered = true;
    filterOpen = true;
    filterAnimatingOpen = false;
    requestAnimationFrame(() => { filterAnimatingOpen = true; });
    requestAnimationFrame(() => {
      const activeRole = filterContainer?.querySelector("#pillsPeran button[aria-pressed='true']");
      (activeRole || filterContainer?.querySelector("#filterStatus"))?.focus();
    });
  }

  function closeFilter(restoreFocus = false) {
    clearTimeout(filterCloseTimer);
    filterOpen = false;
    filterAnimatingOpen = false;
    filterCloseTimer = setTimeout(() => {
      if (!filterOpen) filterRendered = false;
    }, 180);
    if (restoreFocus) filterContainer?.querySelector("#btnFilter")?.focus();
  }

  function toggleFilter() {
    if (filterOpen) closeFilter();
    else openFilter();
  }

  function goToPage(page) {
    currentPage = page;
    void tick().then(() => document.getElementById(`btnHalaman${page}`)?.focus());
  }

  onMount(() => {
    let active = true;
    const closeOnOutsideClick = (event) => {
      if (filterOpen && !filterContainer?.contains(event.target)) closeFilter();
    };
    const closeOnEscape = (event) => {
      if (filterOpen && event.key === "Escape") closeFilter(true);
    };
    const refreshProjects = () => { void loadProjects(true); };
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("kontribusiq:proyek-dibuat", refreshProjects);
    window.addEventListener("kontribusiq:proyek-digabung", refreshProjects);

    void (async () => {
      try {
        const user = await getRuntimeApi("Topbar").pasang({ aktif: "proyek" });
        if (!active) return;
        if (user.role !== "mahasiswa") {
          window.location.href = "/dashboard.html";
          return;
        }
        navigationRole = user.peranNavigasi;
        const params = new URLSearchParams(window.location.search);
        const requestedRole = params.get("peran");
        const requestedStatus = params.get("status");
        const requestedFocus = params.get("focus");
        const requestedAction = params.get("action");
        const requestedTaskFilter = params.get("filter");
        if (roleOptions.some((option) => option.key === requestedRole)) roleFilter = requestedRole;
        if (validStatuses.includes(requestedStatus)) statusFilter = requestedStatus;
        if (validFocus.includes(requestedFocus)) detailFocus = requestedFocus;
        if (validActions.includes(requestedAction)) detailAction = requestedAction;
        if (validTaskFilters.includes(requestedTaskFilter)) detailTaskFilter = requestedTaskFilter;

        const inviteCode = params.get("kode");
        if (inviteCode || params.get("gabung") === "1") {
          openJoinDialog(inviteCode || "");
          window.history.replaceState({}, "", "/proyek");
        }
        await loadProjects();
      } catch (error) {
        if (active) {
          loading = false;
          loadError = `Proyek gagal dimuat: ${error.message}`;
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(filterCloseTimer);
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("kontribusiq:proyek-dibuat", refreshProjects);
      window.removeEventListener("kontribusiq:proyek-digabung", refreshProjects);
    };
  });
</script>

<nav class="crumbs" aria-label="Breadcrumb">
  <span>{navigationRole === "ketua" ? "Ruang Ketua / Mahasiswa" : "Ruang mahasiswa"}</span>
  <span aria-hidden="true">/</span><span aria-current="page">Proyek Saya</span>
</nav>
<div class="head-row">
  <div><h1 class="dash-title">Proyek saya.</h1></div>
  <div class="head-actions">
    <button class="btn btn-secondary" id="btnGabungKode" type="button" onclick={() => openJoinDialog()}>
      Gabung via kode
    </button>
    <button class="btn btn-primary" id="btnProyekBaru" type="button" onclick={openCreateDialog}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Proyek baru
    </button>
  </div>
</div>

{#if loadError}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
    <p>{loadError}</p>
    <button class="btn btn-secondary btn-sm" type="button" onclick={() => loadProjects(true)}>Coba lagi</button>
  </div>
{/if}

<div class="toolbar projects-toolbar">
  <div class="project-filter" bind:this={filterContainer}>
    <button
      class:is-active={hasActiveFilter}
      class="icon-btn project-filter-trigger"
      id="btnFilter"
      type="button"
      aria-label={filterButtonLabel}
      aria-expanded={filterOpen}
      aria-controls="panelFilter"
      onclick={toggleFilter}
    >
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
    </button>
    <div
      class="project-filter-panel"
      id="panelFilter"
      role="group"
      aria-label="Filter dan urutan proyek"
      aria-hidden={!filterOpen}
      data-open={filterAnimatingOpen ? "true" : "false"}
      hidden={!filterRendered}
      inert={!filterOpen}
    >
      <div class="pills" id="pillsPeran" role="group" aria-label="Filter berdasarkan peran">
        {#each roleCounts as role (role.key)}
          <button
            class="pill project-role-option"
            type="button"
            aria-pressed={roleFilter === role.key}
            onclick={() => { roleFilter = role.key; currentPage = 1; }}
          >
            <span class="project-role-label">{role.label}</span>
            <span class="project-role-count">{role.count}</span>
          </button>
        {/each}
      </div>
      <div>
        <label for="filterStatus">Status</label>
        <select bind:value={statusFilter} class="input" id="filterStatus" onchange={() => { currentPage = 1; }}>
          <option value="semua">Semua status</option>
          <option value="berjalan">Berjalan</option>
          <option value="telat">Ada keterlambatan</option>
          <option value="selesai">Selesai</option>
          <option value="kosong">Belum ada tugas</option>
          <option value="arsip">Diarsipkan</option>
        </select>
      </div>
      <div>
        <label for="urut">Urutkan</label>
        <select bind:value={sortBy} class="input" id="urut">
          <option value="deadline">Deadline terdekat</option>
          <option value="nama">Nama A–Z</option>
          <option value="progres">Progres terendah</option>
        </select>
      </div>
    </div>
  </div>
  <div class="search">
    <label class="sr-only" for="cari">Cari proyek</label>
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
    <input
      bind:value={query}
      class="input"
      id="cari"
      type="search"
      placeholder="Cari proyek saya..."
      autocomplete="off"
      oninput={() => { currentPage = 1; }}
    >
  </div>
</div>

<section class="panel table-panel" aria-label="Daftar proyek">
  <div id="daftar">
    {#if loading && projects.length === 0}
      <div class="panel-body"><div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div></div>
    {:else if projects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg>
        <p>Belum ada proyek. Buat proyek pertamamu untuk mulai mencatat tugas.</p>
        <button class="btn btn-primary btn-sm" type="button" onclick={openCreateDialog}>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Buat proyek pertama
        </button>
      </div>
    {:else if filteredProjects.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <p>Tidak ada proyek yang cocok dengan filter atau kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilters}>Reset filter</button>
      </div>
    {:else}
      <table class="table">
        <thead>
          <tr><th scope="col">Proyek</th><th scope="col" class="col-progres">Progres</th><th scope="col">Deadline</th><th scope="col">Status</th><th scope="col">Peran saya</th></tr>
        </thead>
        <tbody>
          {#each pageProjects as project (project.id)}
            {@const status = projectStatus(project)}
            {@const roleLabel = project.peran_proyek === "ketua" ? "Ketua" : "Anggota"}
            <tr
              tabindex="0"
              role="link"
              aria-label={`Buka proyek ${project.nama}`}
              onclick={(event) => { if (!event.target.closest("a, button")) openProject(project); }}
              onkeydown={(event) => handleRowKeydown(event, project)}
            >
              <th scope="row" class="cell-nama">
                <a href={detailHref(project.id)}>{project.nama}</a>
                <small>{project.jumlah_anggota} anggota</small>
              </th>
              <td data-label="Progres">
                {#if project.progres_persen === null}
                  <span class="muted">Belum ada tugas</span>
                {:else}
                  {@const progress = Math.max(0, Math.min(100, Number(project.progres_persen) || 0))}
                  <div class="progress">
                    <div class="progress-track" role="progressbar" aria-label={`Progres ${project.nama}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
                      <span class="progress-fill" class:done={progress >= 100} style={`width: ${progress}%`}></span>
                    </div>
                    <span class="progress-val">{progress}%</span>
                  </div>
                {/if}
              </td>
              <td data-label="Deadline">{formatDate(project.deadline)}</td>
              <td data-label="Status">
                <span class="badge {status.className}">
                  {#if status.icon}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + status.icon}/></svg>{/if}
                  {status.label}
                </span>
              </td>
              <td data-label="Peran saya">
                <span class="badge" class:badge-primary={project.peran_proyek === "ketua"}>{roleLabel}</span>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</section>

{#if pageCount > 1 && filteredProjects.length > 0}
  <nav class="project-pagination" id="pagination" aria-label="Navigasi halaman proyek">
    <button
      class="btn btn-secondary btn-sm"
      type="button"
      aria-label="Halaman sebelumnya"
      disabled={currentPage === 1}
      onclick={() => goToPage(currentPage - 1)}
    ><svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-left"/></svg></button>
    {#each paginationItems as item (item.key)}
      {#if item.ellipsis}
        <span class="page-ellipsis" aria-hidden="true">…</span>
      {:else}
        <button
          class="btn btn-sm pagination-page"
          class:btn-primary={currentPage === item.page}
          class:btn-secondary={currentPage !== item.page}
          id={`btnHalaman${item.page}`}
          type="button"
          aria-label={`Halaman ${item.page}`}
          aria-current={currentPage === item.page ? "page" : undefined}
          onclick={() => goToPage(item.page)}
        >{item.page}</button>
      {/if}
    {/each}
    <button
      class="btn btn-secondary btn-sm"
      type="button"
      aria-label="Halaman berikutnya"
      disabled={currentPage === pageCount}
      onclick={() => goToPage(currentPage + 1)}
    ><svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg></button>
  </nav>
{/if}
<p class="hasil-info" aria-live="polite">
  {#if projects.length > 0 && filteredProjects.length === 0}
    Menampilkan 0 proyek
  {:else if filteredProjects.length > 0}
    Menampilkan {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredProjects.length)} dari {filteredProjects.length} proyek
  {/if}
</p>
