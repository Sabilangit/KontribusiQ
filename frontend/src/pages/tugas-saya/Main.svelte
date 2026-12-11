<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount, tick } from "svelte";

  const pageSize = 10;
  const initialDate = new Date();
  const months = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const weekdays = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
  const filters = [
    { key: "semua", label: "Semua" },
    { key: "belum_dimulai", label: "Belum dimulai" },
    { key: "sedang_dikerjakan", label: "Sedang dikerjakan" },
    { key: "selesai", label: "Selesai" },
    { key: "terlambat", label: "Terlambat" },
  ];

  let navigationRole = $state("");
  let tasks = $state([]);
  let statusFilter = $state("semua");
  let query = $state("");
  let currentPage = $state(1);
  let calendarYear = $state(initialDate.getFullYear());
  let calendarMonth = $state(initialDate.getMonth());
  let selectedDate = $state("");
  let loading = $state(true);
  let loadError = $state("");
  let filterOpen = $state(false);
  let filterRendered = $state(false);
  let filterAnimatingOpen = $state(false);

  let filteredTasks = $derived(
    tasks.filter((task) => {
      const matchesStatus =
        statusFilter === "semua" ||
        (statusFilter === "terlambat"
          ? isOverdue(task)
          : task.status === statusFilter);
      const term = query.trim().toLowerCase();
      return (
        matchesStatus &&
        (!term || task.judul.toLowerCase().includes(term) || task.project_nama.toLowerCase().includes(term))
      );
    })
  );
  let pageCount = $derived(Math.ceil(filteredTasks.length / pageSize));
  let pageTasks = $derived(filteredTasks.slice((currentPage - 1) * pageSize, currentPage * pageSize));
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

  let deadlineTasks = $derived(tasks.filter((task) => Boolean(task.deadline)));
  let monthDays = $derived.by(() => {
    const firstDay = new Date(Date.UTC(calendarYear, calendarMonth, 1));
    const offset = (firstDay.getUTCDay() + 6) % 7;
    const count = new Date(Date.UTC(calendarYear, calendarMonth + 1, 0)).getUTCDate();
    return [
      ...Array.from({ length: offset }, (_, index) => ({ key: `empty-${index}`, empty: true })),
      ...Array.from({ length: count }, (_, index) => {
        const day = index + 1;
        const iso = `${calendarYear}-${String(calendarMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
        return { key: iso, day, iso, tasks: deadlineTasks.filter((task) => task.deadline === iso) };
      }),
    ];
  });
  let agendaTasks = $derived(
    selectedDate
      ? deadlineTasks.filter((task) => task.deadline === selectedDate)
      : deadlineTasks
          .filter((task) => task.persen < 100 && task.sisa_hari !== null && task.sisa_hari <= 7)
          .sort((a, b) => a.deadline.localeCompare(b.deadline))
          .slice(0, 5)
  );
  let agendaTitle = $derived(
    selectedDate ? `Deadline ${formatDate(selectedDate)}` : "Deadline terdekat (7 hari & terlambat)"
  );
  const todayIso = `${initialDate.getFullYear()}-${String(initialDate.getMonth() + 1).padStart(2, "0")}-${String(initialDate.getDate()).padStart(2, "0")}`;
  let hasActiveFilter = $derived(statusFilter !== "semua");
  let filterButtonLabel = $derived(hasActiveFilter ? "Filter tugas aktif" : "Buka filter tugas");
  let filterContainer;
  let filterCloseTimer;

  function isOverdue(task) {
    return task.persen < 100 && task.sisa_hari !== null && task.sisa_hari < 0;
  }

  function deadlineStatus(task) {
    if (task.persen >= 100 || task.status === "selesai") return "done";
    if (isOverdue(task)) return "late";
    if (task.sisa_hari !== null && task.sisa_hari <= 3) return "soon";
    return "ok";
  }

  function taskStatus(task) {
    if (task.status === "selesai") return { label: "Selesai", className: "badge-success", icon: "check" };
    if (task.status === "sedang_dikerjakan") return { label: "Sedang dikerjakan", className: "badge-info", icon: "" };
    return { label: "Belum dimulai", className: "", icon: "" };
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

  function taskHref(task) {
    return `/proyek/${task.project_id}#tugas`;
  }

  function openTask(task) {
    window.location.href = taskHref(task);
  }

  function handleTaskKeydown(event, task) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openTask(task);
    }
  }

  function changeMonth(amount) {
    const date = new Date(Date.UTC(calendarYear, calendarMonth + amount, 1));
    calendarYear = date.getUTCFullYear();
    calendarMonth = date.getUTCMonth();
  }

  function showToday() {
    calendarYear = initialDate.getFullYear();
    calendarMonth = initialDate.getMonth();
    selectedDate = "";
  }

  function toggleDate(date) {
    selectedDate = selectedDate === date ? "" : date;
  }

  function resetFilters() {
    statusFilter = "semua";
    query = "";
    currentPage = 1;
  }

  function exportCalendar() {
    const activeTasks = tasks.filter((task) => task.persen < 100 && task.deadline);
    if (!activeTasks.length) {
      getRuntimeApi("UI").toast("Tidak ada tugas proyek aktif dengan deadline untuk diekspor.", "info");
      return;
    }
    const events = activeTasks.map((task) => ({
      uid: `proj-task-${task.id}`,
      judul: `[${task.project_nama}] ${task.judul}`,
      tanggal: task.deadline,
      deskripsi: `Proyek: ${task.project_nama} · Bobot: ${task.bobot} · Progres: ${task.persen}%`,
    }));
    const komponen = getOptionalRuntimeApi("K");
    if (typeof komponen?.eksporIcs === "function") {
      komponen.eksporIcs("tugas-proyek-kontribusiq.ics", events);
      getRuntimeApi("UI").toast(`${events.length} jadwal tugas proyek diekspor ke file .ics.`, "success");
    }
  }

  async function loadTasks(force = false) {
    loadError = "";
    const cached =
      !force && typeof getRuntimeApi("Topbar").dashboardCache === "function" ? getRuntimeApi("Topbar").dashboardCache() : null;
    const hasCache = cached && Array.isArray(cached.tugas_saya);
    if (hasCache) tasks = cached.tugas_saya;
    loading = !hasCache;

    try {
      const data = await getRuntimeApi("Topbar").dashboard(force);
      tasks = data.tugas_saya;
    } catch (error) {
      if (!hasCache) loadError = `Tugas gagal dimuat: ${error.message}`;
    } finally {
      loading = false;
      if (currentPage > Math.max(1, Math.ceil(filteredTasks.length / pageSize))) currentPage = 1;
    }
  }

  function openFilter() {
    clearTimeout(filterCloseTimer);
    filterRendered = true;
    filterOpen = true;
    filterAnimatingOpen = false;
    requestAnimationFrame(() => {
      filterAnimatingOpen = true;
    });
    requestAnimationFrame(() => filterContainer?.querySelector("#filterStatus")?.focus());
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
    document.addEventListener("click", closeOnOutsideClick);
    document.addEventListener("keydown", closeOnEscape);

    void (async () => {
      try {
        const user = await getRuntimeApi("Topbar").pasang({ aktif: "tugas" });
        if (!active) return;
        if (user.role !== "mahasiswa") {
          window.location.href = "/dashboard.html";
          return;
        }
        navigationRole = user.peranNavigasi;
        const requestedFilter = new URLSearchParams(window.location.search).get("filter");
        if (filters.some((option) => option.key === requestedFilter)) statusFilter = requestedFilter;
        await loadTasks();
      } catch (error) {
        if (active) {
          loading = false;
          loadError = `Tugas gagal dimuat: ${error.message}`;
        }
      }
    })();

    return () => {
      active = false;
      clearTimeout(filterCloseTimer);
      document.removeEventListener("click", closeOnOutsideClick);
      document.removeEventListener("keydown", closeOnEscape);
    };
  });
</script>

<nav class="crumbs" aria-label="Breadcrumb">
  <span>{navigationRole === "ketua" ? "Ruang Ketua / Mahasiswa" : "Ruang mahasiswa"}</span>
  <span aria-hidden="true">/</span><span aria-current="page">Tugas Kelompok</span>
</nav>
<div class="head-row">
  <div>
    <h1 class="dash-title">Tugas kelompok.</h1>
    <p class="dash-lead">Semua tugas proyek kelompok yang kamu pegang sebagai penanggung jawab (PIC).</p>
  </div>
</div>

{#if loadError}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
    <p>{loadError}</p>
    <button class="btn btn-secondary btn-sm" type="button" onclick={() => loadTasks(true)}>Coba lagi</button>
  </div>
{/if}

<section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas" hidden={deadlineTasks.length === 0}>
  <div class="cal-grid-wrap">
    <div class="cal-box">
      <div class="cal-head">
        <strong>{months[calendarMonth]} {calendarYear}</strong>
        <div class="cal-nav">
          <button class="btn btn-quiet btn-sm" type="button" onclick={showToday}>Hari ini</button>
          <button class="icon-btn" type="button" aria-label="Bulan sebelumnya" onclick={() => changeMonth(-1)}>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-left"/></svg>
          </button>
          <button class="icon-btn" type="button" aria-label="Bulan berikutnya" onclick={() => changeMonth(1)}>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg>
          </button>
        </div>
      </div>
      <div class="cal-weekdays" aria-hidden="true">{#each weekdays as weekday (weekday)}<span>{weekday}</span>{/each}</div>
      <div class="cal-days">
        {#each monthDays as date (date.key)}
          {#if date.empty}
            <span class="cal-day is-empty" aria-hidden="true"></span>
          {:else}
            <button
              class="cal-day"
              class:is-today={date.iso === todayIso}
              class:is-selected={selectedDate === date.iso}
              type="button"
              aria-label={`${date.day} ${months[calendarMonth]} ${calendarYear}${date.tasks.length ? `, ${date.tasks.length} tugas` : ""}`}
              aria-pressed={selectedDate === date.iso}
              onclick={() => toggleDate(date.iso)}
            >
              {date.day}
              <span class="cal-dots" aria-hidden="true">
                {#each date.tasks.slice(0, 3) as task, index (`${date.iso}-${task.id}-${index}`)}
                  <span class="cal-dot cal-dot-{deadlineStatus(task)}"></span>
                {/each}
              </span>
            </button>
          {/if}
        {/each}
      </div>
      <div class="cal-legend">
        <span class="cal-leg-item"><span class="cal-dot cal-dot-late"></span>Terlambat</span>
        <span class="cal-leg-item"><span class="cal-dot cal-dot-soon"></span>Mepet (≤3 hari)</span>
        <span class="cal-leg-item"><span class="cal-dot cal-dot-ok"></span>Terjadwal</span>
        <span class="cal-leg-item"><span class="cal-dot cal-dot-done"></span>Selesai</span>
      </div>
    </div>
    <div class="cal-agenda">
      <div class="cal-agenda-head">
        <h2>{agendaTitle}</h2>
        {#if selectedDate}
          <button class="btn btn-quiet btn-sm" type="button" onclick={() => { selectedDate = ""; }}>Lihat terdekat</button>
        {/if}
      </div>
      {#if agendaTasks.length}
        <div class="cal-agenda-list">
          {#each agendaTasks as task (`${task.id}-${task.deadline}`)}
            {@const state = deadlineStatus(task)}
            {@const deadlineMessage = state === "done" ? "Selesai" : state === "late" ? `Terlambat ${-task.sisa_hari} hari` : task.sisa_hari === 0 ? "Hari ini" : `${task.sisa_hari} hari lagi`}
            <a class="cal-task cal-task-{state}" href={taskHref(task)}>
              <div class="cal-task-info">
                <strong>{task.judul}</strong>
                <small>{task.project_nama} · {formatDate(task.deadline)} · {deadlineMessage}</small>
              </div>
              <span class="badge" class:badge-success={state === "done"} class:badge-error={state === "late"} class:badge-warning={state === "soon"}>{task.persen}%</span>
            </a>
          {/each}
        </div>
      {:else}
        <p class="muted">{selectedDate ? "Tidak ada deadline tugas di tanggal ini." : "Tidak ada tugas yang terlambat atau jatuh tempo dalam 7 hari ke depan."}</p>
      {/if}
    </div>
  </div>
</section>

<div class="toolbar">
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
      aria-label="Filter tugas kelompok"
      aria-hidden={!filterOpen}
      data-open={filterAnimatingOpen ? "true" : "false"}
      hidden={!filterRendered}
      inert={!filterOpen}
    >
      <div class="filter-field">
        <label for="filterStatus">Status</label>
        <select
          bind:value={statusFilter}
          class="input"
          id="filterStatus"
          onchange={() => { currentPage = 1; }}
        >
          <option value="semua">Semua status</option>
          <option value="belum_dimulai">Belum dimulai</option>
          <option value="sedang_dikerjakan">Sedang dikerjakan</option>
          <option value="selesai">Selesai</option>
          <option value="terlambat">Terlambat</option>
        </select>
      </div>
    </div>
  </div>
  <div class="search">
    <label class="sr-only" for="cari">Cari tugas</label>
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
    <input
      bind:value={query}
      class="input"
      id="cari"
      type="search"
      placeholder="Cari tugas atau proyek..."
      autocomplete="off"
      oninput={() => { currentPage = 1; }}
    >
  </div>
  <div class="toolbar-actions">
    <button class="btn btn-secondary btn-sm" id="btnEksporIcsSaya" type="button" onclick={exportCalendar}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Ekspor .ics
    </button>
  </div>
</div>

<section class="panel table-panel" aria-label="Daftar tugas">
  <div id="daftar">
    {#if loading && tasks.length === 0}
      <div class="panel-body"><div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div></div>
    {:else if tasks.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#file-text"/></svg>
        <p>Belum ada tugas yang diberikan kepadamu.</p>
      </div>
    {:else if filteredTasks.length === 0}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <p>Tidak ada tugas yang cocok dengan filter atau kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilters}>Reset filter</button>
      </div>
    {:else}
      <table class="table">
        <thead>
          <tr><th scope="col">Tugas</th><th scope="col">Bobot</th><th scope="col">Deadline</th><th scope="col" class="col-progres">Progres</th><th scope="col">Status</th></tr>
        </thead>
        <tbody>
          {#each pageTasks as task (`${task.id}-${task.project_id}`)}
            {@const status = taskStatus(task)}
            {@const progress = Math.max(0, Math.min(100, Number(task.persen) || 0))}
            <tr
              tabindex="0"
              role="link"
              aria-label={`Buka detail tugas ${task.judul}`}
              onclick={() => openTask(task)}
              onkeydown={(event) => handleTaskKeydown(event, task)}
            >
              <th scope="row" class="cell-nama"><strong>{task.judul}</strong><small>{task.project_nama}</small></th>
              <td data-label="Bobot">{task.bobot}</td>
              <td data-label="Deadline">
                <div>{formatDate(task.deadline)}</div>
                {#if isOverdue(task)}
                  <span class="due late"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-triangle"/></svg>Terlambat {-task.sisa_hari} hari</span>
                {/if}
              </td>
              <td data-label="Progres">
                <div class="progress">
                  <div class="progress-track" role="progressbar" aria-label={`Progres ${task.judul}`} aria-valuemin="0" aria-valuemax="100" aria-valuenow={progress}>
                    <span class="progress-fill" class:done={progress >= 100} style={`width: ${progress}%`}></span>
                  </div>
                  <span class="progress-val">{progress}%</span>
                </div>
              </td>
              <td data-label="Status">
                <span class="badge {status.className}">
                  {#if status.icon}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + status.icon}/></svg>{/if}
                  {status.label}
                </span>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</section>

{#if pageCount > 1 && filteredTasks.length > 0}
  <nav class="project-pagination" id="pagination" aria-label="Navigasi halaman tugas kelompok">
    <button
      class="btn btn-secondary btn-sm"
      id="btnHalamanSebelumnya"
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
      id="btnHalamanBerikutnya"
      type="button"
      aria-label="Halaman berikutnya"
      disabled={currentPage === pageCount}
      onclick={() => goToPage(currentPage + 1)}
    ><svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg></button>
  </nav>
{/if}
<p class="hasil-info" aria-live="polite">
  {#if tasks.length > 0 && filteredTasks.length === 0}
    Menampilkan 0 tugas
  {:else if filteredTasks.length > 0}
    Menampilkan {(currentPage - 1) * pageSize + 1}–{Math.min(currentPage * pageSize, filteredTasks.length)} dari {filteredTasks.length} tugas
  {/if}
</p>
