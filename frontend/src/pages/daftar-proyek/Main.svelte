<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount, tick } from "svelte";
  import { api, emitUtEvent } from "../../lib/app.js";
  import MenuAksi from "../../components/MenuAksi.svelte";
  import FilterPopover from "../../components/FilterPopover.svelte";
  import KotakCari from "../../components/KotakCari.svelte";
  import { bukaDialog, tutupDialog, pasangDialogAnimasi } from "../../lib/dialog-animasi.js";
  import {
    buildProjectDetailHref,
    filterAndSortProjects,
    filterStudents,
    projectCourseOptions,
    projectStatus,
  } from "./daftar-proyek-utils.js";

  const projectFilters = [
    { key: "semua", label: "Semua" },
    { key: "belum_dipetakan", label: "Belum dipetakan", adminOnly: true },
    { key: "berjalan", label: "Berjalan" },
    { key: "telat", label: "Ada keterlambatan" },
    { key: "selesai", label: "Selesai" },
    { key: "kosong", label: "Belum ada tugas" },
    { key: "arsip", label: "Diarsipkan" },
  ];
  const sortOptions = [
    { key: "deadline", label: "Deadline terdekat" },
    { key: "nama", label: "Nama A–Z" },
    { key: "progres", label: "Progres terendah" },
  ];
  const validFocus = ["tugas", "anggota", "penilaian", "kontribusi", "aktivitas"];
  const validActions = ["progress", "logs", "resources", "history", "invite", "add-task"];
  const validTaskFilters = ["belum_dimulai", "sedang_dikerjakan", "selesai", "terlambat"];

  let isAdmin = $state(false);
  let rosterView = $state(false);
  let studentId = $state(null);
  let invalidStudentParam = $state(false);
  let focus = $state("");
  let action = $state("");
  let taskFilter = $state("");
  let projects = $state([]);
  let students = $state([]);
  let courses = $state([]);
  let coursesLoaded = $state(false);
  let filter = $state("semua");
  let sort = $state("deadline");
  let query = $state("");
  let loading = $state(true);
  let loadError = $state("");
  let courseError = $state("");
  let actionError = $state("");
  let mappingId = $state(null);
  let mappingSelection = $state({});
  let leaderDialog;
  let targetProject = $state(null);
  let leaderCandidates = $state([]);
  let currentLeaderName = $state("");
  let replacementLeaderId = $state("");
  let leaderLoading = $state(false);
  let leaderSaving = $state(false);
  let leaderError = $state("");
  let leaderInfo = $state("");

  let courseMap = $derived(new Map(courses.map((course) => [course.id, course])));
  let visibleFilters = $derived(projectFilters.filter((item) => !item.adminOnly || isAdmin));
  let visibleProjects = $derived(filterAndSortProjects(projects, filter, query, sort));
  let visibleStudents = $derived(filterStudents(students, query));
  let selectedStudent = $derived(studentId ? students[0] : null);

  function dateLabel(value) {
    if (!value) return "Tanpa deadline";
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isNaN(date.getTime())
      ? "Tanpa deadline"
      : date.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric", timeZone: "UTC" });
  }

  function projectHref(projectId) {
    return buildProjectDetailHref(projectId, { action, taskFilter, focus });
  }

  // Klik baris membuka detail proyek (pola klik baris /laporan). Menu kebab
  // hanya untuk admin (Alih ketua); dosen tidak punya menu berisi Detail saja.
  // Elemen interaktif di dalam baris (select mata kuliah, kebab, tautan nama)
  // tidak ikut ter-hijack; tautan nama tetap ada untuk keyboard/screen reader.
  function bukaDetail(event, project) {
    if (event.target.closest("a, button, select, input, textarea, [role='menu']")) return;
    if (window.getSelection()?.toString()) return;
    if (event.metaKey || event.ctrlKey) {
      window.open(projectHref(project.id), "_blank", "noopener");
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

  function studentInitials(name) {
    const words = String(name || "").trim().split(/\s+/).filter(Boolean);
    return `${words[0]?.[0] || "?"}${words[1]?.[0] || ""}`.toUpperCase();
  }

  function statusClass(status) {
    return `badge ${status.badgeClass}`.trim();
  }

  function visibleCount(filterKey) {
    if (filterKey === "semua") return projects.length;
    return projects.filter((project) =>
      filterKey === "belum_dipetakan"
        ? project.course_id === null || project.course_id === undefined
        : projectStatus(project).key === filterKey
    ).length;
  }

  function confirmAction(options) {
    const ui = getOptionalRuntimeApi("UI");
    if (typeof ui?.konfirmasi === "function") return ui.konfirmasi(options);
    return Promise.resolve(window.confirm(options.pesan));
  }

  function updateProject(projectId, changes) {
    projects = projects.map((project) => project.id === projectId ? { ...project, ...changes } : project);
  }

  function restoreCourseSelection(project) {
    mappingSelection[project.id] = project.course_id == null ? "" : String(project.course_id);
  }

  async function mapProjectCourse(project, event) {
    const select = event.currentTarget;
    const currentId = project.course_id ? Number(project.course_id) : null;
    const selectedId = select.value ? Number(select.value) : null;
    if (selectedId === currentId || mappingId !== null) return;

    if (selectedId !== null) {
      const target = courseMap.get(selectedId);
      if (!target || target.aktif === false) {
        restoreCourseSelection(project);
        actionError = "Mata kuliah tidak aktif atau tidak valid.";
        return;
      }

      if (target.dosen_id) {
        const confirmed = await confirmAction({
          judul: "Petakan mata kuliah?",
          pesan: `Petakan proyek "${project.nama}" ke ${target.kode} — ${target.nama} (Dosen: ${target.dosen_nama || "Dosen pengampu"})? Setelah dipetakan, proyek ini hanya terlihat oleh dosen pengampu tersebut.`,
          labelYa: "Petakan",
        });
        if (!confirmed) {
          restoreCourseSelection(project);
          return;
        }
      } else {
        const confirmed = await confirmAction({
          judul: "Petakan mata kuliah?",
          pesan: `Petakan proyek "${project.nama}" ke ${target.kode} — ${target.nama} (Belum ada dosen)?`,
          labelYa: "Lanjutkan",
        });
        if (!confirmed) {
          restoreCourseSelection(project);
          return;
        }
        const warningConfirmed = await confirmAction({
          judul: "Belum ada dosen pengampu",
          pesan: `Peringatan: Mata kuliah ${target.kode} — ${target.nama} belum memiliki dosen pengampu. Proyek "${project.nama}" tidak akan terlihat oleh dosen mana pun sampai dosen ditugaskan. Tetap lanjutkan?`,
          catatan: "Anda dapat menugaskan dosen pengampu nanti di menu Mata Kuliah.",
          labelYa: "Tetap petakan",
          bahaya: true,
        });
        if (!warningConfirmed) {
          restoreCourseSelection(project);
          return;
        }
      }
    } else {
      const confirmed = await confirmAction({
        judul: "Lepas mata kuliah?",
        pesan: `Lepas mata kuliah dari proyek "${project.nama}"? Proyek akan kembali terlihat oleh semua dosen sementara.`,
        labelYa: "Lepas mata kuliah",
        bahaya: true,
      });
      if (!confirmed) {
        restoreCourseSelection(project);
        return;
      }
    }

    actionError = "";
    mappingId = project.id;
    try {
      await api(`/api/admin/projects/${project.id}/course`, {
        method: "PATCH",
        body: { course_id: selectedId },
      });
      updateProject(project.id, { course_id: selectedId });
      getRuntimeApi("UI").toast("Mata kuliah proyek diperbarui.", "success");
      await load(true);
    } catch (error) {
      restoreCourseSelection(project);
      actionError = error.message || "Mata kuliah proyek gagal diperbarui.";
    } finally {
      mappingId = null;
    }
  }

  async function openLeaderDialog(project) {
    targetProject = project;
    leaderCandidates = [];
    replacementLeaderId = "";
    leaderError = "";
    leaderInfo = `Memuat daftar anggota proyek "${project.nama}"...`;
    leaderLoading = true;
    bukaDialog(leaderDialog);
    try {
      const { anggota = [] } = await api(`/api/projects/${project.id}`);
      const currentLeader = anggota.find((member) => member.peran_proyek === "ketua");
      leaderCandidates = anggota.filter((member) => member.peran_proyek !== "ketua");
      currentLeaderName = currentLeader?.nama || "-";
      if (!leaderCandidates.length) {
        leaderInfo = `Proyek "${project.nama}" belum memiliki anggota lain selain ketua saat ini (${currentLeaderName}).`;
        return;
      }
      leaderInfo = `Ketua saat ini pada "${project.nama}": ${currentLeaderName}. Pilih anggota aktif untuk menjadi ketua baru.`;
      replacementLeaderId = String(leaderCandidates[0].id);
      await tick();
      document.getElementById("selectAdminKetuaBaru")?.focus();
    } catch (error) {
      leaderError = error.message || "Gagal memuat anggota proyek.";
    } finally {
      leaderLoading = false;
    }
  }

  async function submitLeaderTransfer(event) {
    event.preventDefault();
    if (!targetProject || leaderSaving) return;
    const newLeaderId = Number(replacementLeaderId);
    if (!newLeaderId) {
      leaderError = "Pilih anggota yang akan menjadi ketua baru.";
      return;
    }

    leaderSaving = true;
    leaderError = "";
    try {
      const result = await api(`/api/admin/projects/${targetProject.id}/leader`, {
        method: "PATCH",
        body: { new_leader_id: newLeaderId },
      });
      const projectName = targetProject.nama;
      void tutupDialog(leaderDialog);
      getRuntimeApi("UI").toast(`Ketua proyek "${projectName}" dialihkan ke ${result.leader.nama}.`, "success");
      await load(true);
    } catch (error) {
      leaderError = error.message || "Gagal mengalihkan ketua proyek.";
    } finally {
      leaderSaving = false;
    }
  }

  async function load(force = false) {
    loading = true;
    loadError = "";
    courseError = "";
    actionError = "";
    try {
      if (rosterView) {
        if (invalidStudentParam) throw new Error("Mahasiswa tidak ditemukan dalam lingkup pengampuan.");
        const path = studentId
          ? `/api/projects/students/${encodeURIComponent(studentId)}`
          : "/api/projects/students";
        const result = await api(path);
        students = studentId ? [result.mahasiswa] : result.mahasiswa;
        return;
      }

      if (!isAdmin) {
        const dashboard = await getRuntimeApi("Topbar").dashboard(force);
        projects = dashboard.proyek;
        return;
      }

      const [dashboardResult, courseResult] = await Promise.allSettled([
        getRuntimeApi("Topbar").dashboard(force),
        api("/api/admin/courses"),
      ]);
      if (dashboardResult.status === "rejected") throw dashboardResult.reason;
      projects = dashboardResult.value.proyek;
      if (courseResult.status === "fulfilled") {
        courses = courseResult.value.courses || [];
        coursesLoaded = true;
      } else {
        courses = [];
        coursesLoaded = false;
        courseError = `Daftar mata kuliah gagal dimuat: ${courseResult.reason.message}`;
      }
    } catch (error) {
      loadError = `${rosterView ? "Mahasiswa" : "Proyek"} gagal dimuat: ${error.message || "Terjadi kesalahan."}`;
      projects = [];
      students = [];
    } finally {
      loading = false;
    }
  }

  onMount(() => {
    const params = new URLSearchParams(location.search);
    const rosterRequested = params.get("view") === "mahasiswa";
    const rawStudentId = params.get("student");
    const initialStatus = params.get("status") || location.hash.replace(/^#/, "");
    const requestedFocus = params.get("focus");
    const requestedAction = params.get("action");
    const requestedTaskFilter = params.get("filter");

    rosterView = rosterRequested;
    studentId = rawStudentId && /^[1-9]\d*$/.test(rawStudentId) ? rawStudentId : null;
    invalidStudentParam = Boolean(rawStudentId && !studentId);
    focus = validFocus.includes(requestedFocus) ? requestedFocus : "";
    action = validActions.includes(requestedAction) ? requestedAction : "";
    taskFilter = validTaskFilters.includes(requestedTaskFilter) ? requestedTaskFilter : "";
    if (projectFilters.some((item) => item.key === initialStatus)) filter = initialStatus;

    void getRuntimeApi("Topbar").pasang({ aktif: rosterRequested ? "mahasiswa" : "proyek" }).then((user) => {
      if (user.role === "mahasiswa") {
        location.href = "/proyek";
        return;
      }
      isAdmin = user.role === "admin";
      if (rosterView && user.role !== "dosen") {
        location.href = "/dashboard";
        return;
      }
      if (rosterView) {
        document.title = `${studentId ? "Detail mahasiswa" : "Daftar mahasiswa"} — KontribusiQ`;
        if (studentId) {
          filter = "semua";
        }
      } else if (filter === "belum_dipetakan" && !isAdmin) {
        filter = "semua";
      }
      void load();
    }).catch((error) => {
      loading = false;
      loadError = `Halaman gagal dimuat: ${error.message || "Terjadi kesalahan."}`;
    });

    pasangDialogAnimasi(leaderDialog, () => !leaderSaving);
  });
</script>

  <nav class="crumbs" aria-label="Breadcrumb">
    <span>{rosterView ? "Ruang dosen" : isAdmin ? "Administrasi" : "Ruang dosen"}</span>
    <span aria-hidden="true">/</span>
    <span aria-current="page">{rosterView ? studentId ? "Detail Mahasiswa" : "Daftar Mahasiswa" : "Daftar Proyek"}</span>
  </nav>

  {#if rosterView}
    <h1 class="dash-title">{studentId ? "Detail mahasiswa." : "Daftar mahasiswa."}</h1>
    <p class="dash-lead">{studentId ? "Informasi akun dan proyek yang dapat dipantau dalam lingkup pengampuan." : "Mahasiswa dalam lingkup proyek yang dapat Anda pantau."}</p>
  {:else}
    <h1 class="dash-title" id="judulHalaman">Daftar proyek.</h1>
    <p class="dash-lead" id="deskripsiHalaman">Semua proyek kelompok mahasiswa. Buka proyek untuk melihat tugas, skor kontribusi, dan riwayat aktivitas.</p>
  {/if}

  <div class="toolbar">
    {#if !rosterView}
      <FilterPopover label="Filter dan urutan proyek" aktif={filter !== "semua" || sort !== "deadline"}>
        <div>
          <p class="filter-group-label" aria-hidden="true">Status</p>
          <div class="filter-pills" role="group" aria-label="Filter berdasarkan status">
            {#each visibleFilters as item (item.key)}
              <button type="button" class="pill filter-choice" aria-pressed={filter === item.key} onclick={() => {
                filter = item.key;
                if (item.key === "telat") emitUtEvent({ kind: "ui", action: "filter_overdue" });
              }}>
                <span class="filter-choice-label">{item.label}</span><span class="filter-choice-count">{visibleCount(item.key)}</span>
              </button>
            {/each}
          </div>
        </div>
        <div class="filter-field">
          <label for="urutkanProyek">Urutkan</label>
          <select class="input" id="urutkanProyek" aria-label="Urutkan proyek" bind:value={sort}>
            {#each sortOptions as item (item.key)}
              <option value={item.key}>{item.label}</option>
            {/each}
          </select>
        </div>
      </FilterPopover>
    {/if}
    {#if !studentId}
      <KotakCari bind:value={query} id="cari" label={rosterView ? "Cari mahasiswa" : "Cari proyek"} placeholder={rosterView ? "Cari nama atau email mahasiswa..." : "Cari proyek..."} />
    {/if}
  </div>

  {#if loadError}
    <div class="alert alert-error" role="alert">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
      <p>{loadError}</p><button class="btn btn-secondary btn-sm" type="button" onclick={() => load(true)}>Coba lagi</button>
    </div>
  {/if}
  {#if courseError}
    <div class="alert alert-error" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg><p>{courseError}</p></div>
  {/if}
  {#if actionError}
    <div class="alert alert-error" role="alert"><svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg><p>{actionError}</p></div>
  {/if}

  <section class="panel table-panel" aria-label={rosterView ? "Daftar mahasiswa" : "Daftar proyek"}>
    {#if loading}
      <div class="panel-body" role="status"><div class="skeleton-list" aria-hidden="true">{#each [1, 2, 3, 4] as item (item)}<span class="skeleton"></span>{/each}</div></div>
    {:else if loadError}
      <div class="empty" role="status"><p>Data tidak tersedia sampai pemuatan berhasil.</p></div>
    {:else if rosterView && studentId}
      {#if selectedStudent}
        <section class="panel">
          <div class="panel-head"><div class="student-cell"><span class="avatar" aria-hidden="true">{studentInitials(selectedStudent.nama)}</span><h2>{selectedStudent.nama}</h2></div></div>
          <div class="panel-body">
            <p>{selectedStudent.email}</p>
            <p><span class={selectedStudent.status === "aktif" ? "badge badge-success" : "badge badge-error"}>{selectedStudent.status === "aktif" ? "Aktif" : "Nonaktif"}</span></p>
            <h3>Proyek dan kelompok</h3>
            {#if selectedStudent.proyek.length}
              <ul>
                {#each selectedStudent.proyek as project (project.id)}
                  <li><a href={`/proyek/${project.id}#anggota`}>{project.nama}</a> · {project.peran_proyek === "ketua" ? "Ketua" : "Anggota"}</li>
                {/each}
              </ul>
            {:else}
              <p class="muted">Tidak ada proyek dalam lingkup pengampuan.</p>
            {/if}
            <a class="btn btn-secondary btn-sm" href="/daftar-proyek?view=mahasiswa"><svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-left"/></svg>Kembali ke daftar mahasiswa</a>
          </div>
        </section>
      {:else}
        <div class="empty"><svg class="icon" aria-hidden="true"><use href="/icons.svg#users"/></svg><p>Mahasiswa tidak ditemukan dalam lingkup pengampuan.</p></div>
      {/if}
    {:else if rosterView}
      {#if !visibleStudents.length}
        <div class="empty">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#users"/></svg>
          <p>{students.length ? "Tidak ada mahasiswa yang cocok dengan kata kunci." : "Mahasiswa tidak ditemukan dalam lingkup pengampuan."}</p>
          {#if students.length}<button class="btn btn-secondary btn-sm" type="button" onclick={() => query = ""}>Reset pencarian</button>{/if}
        </div>
      {:else}
        <table class="table">
          <thead><tr><th scope="col">Mahasiswa</th><th scope="col">Email</th><th scope="col">Proyek</th><th scope="col">Status</th></tr></thead>
          <tbody>
            {#each visibleStudents as student (student.id)}
              <tr>
                <th scope="row" class="cell-nama">
                  <div class="student-cell">
                    <span class="avatar" aria-hidden="true">
                      {#if student.avatar_url}<img class="avatar-img" src={student.avatar_url} alt="">{:else}{studentInitials(student.nama)}{/if}
                    </span>
                    <a href={`/daftar-proyek?view=mahasiswa&student=${encodeURIComponent(student.id)}`}>{student.nama}</a>
                  </div>
                </th>
                <td data-label="Email">{student.email}</td>
                <td data-label="Proyek">
                  {#each student.proyek as project, index (project.id)}
                    {#if index}, {/if}<a href={`/proyek/${project.id}#anggota`}>{project.nama}</a>
                  {/each}
                </td>
                <td data-label="Status"><span class={student.status === "aktif" ? "badge badge-success" : "badge badge-error"}>{student.status === "aktif" ? "Aktif" : "Nonaktif"}</span></td>
              </tr>
            {/each}
          </tbody>
        </table>
      {/if}
    {:else if !projects.length}
      <div class="empty"><svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg><p>Belum ada proyek dari mahasiswa.</p></div>
    {:else if !visibleProjects.length}
      <div class="empty">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg><p>Tidak ada proyek yang cocok dengan filter atau kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={() => { filter = "semua"; sort = "deadline"; query = ""; }}>Reset filter</button>
      </div>
    {:else}
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Proyek</th>
            {#if isAdmin && coursesLoaded}<th scope="col">Mata kuliah</th>{/if}
            <th scope="col" class="col-progres">Progres</th><th scope="col">Tugas</th><th scope="col">Deadline</th><th scope="col">Status</th>{#if isAdmin}<th scope="col" aria-label="Aksi"></th>{/if}
          </tr>
        </thead>
        <tbody>
          {#each visibleProjects as project (project.id)}
            {@const status = projectStatus(project)}
            {@const currentCourseId = project.course_id ? Number(project.course_id) : null}
            <tr
              class="row-link"
              tabindex="0"
              aria-label={`Detail proyek ${project.nama}`}
              onclick={(event) => bukaDetail(event, project)}
              onkeydown={barisKeydown}
            >
              <th scope="row" class="cell-nama"><a class="row-main-link" href={projectHref(project.id)}>{project.nama}</a><small>{project.jumlah_anggota} anggota</small></th>
              {#if isAdmin && coursesLoaded}
                <td data-label="Mata kuliah">
                  <select
                    class="input"
                    aria-label={`Mata kuliah ${project.nama}`}
                    value={mappingSelection[project.id] ?? (currentCourseId == null ? "" : String(currentCourseId))}
                    disabled={mappingId === project.id}
                    onchange={(event) => mapProjectCourse(project, event)}
                  >
                    <option value="">Belum dipetakan (semua dosen)</option>
                    {#if currentCourseId !== null && !courseMap.has(currentCourseId)}
                      <option value={String(currentCourseId)} disabled>Mata kuliah #{currentCourseId} (Tidak tersedia)</option>
                    {/if}
                    {#each projectCourseOptions(project, courses) as course (course.id)}
                      <option value={String(course.id)} disabled={course.aktif === false}>
                        {course.kode} — {course.nama}{course.aktif === false ? " (Nonaktif)" : ` (${course.dosen_nama || "Belum ada dosen"})`}
                      </option>
                    {/each}
                  </select>
                </td>
              {/if}
              <td data-label="Progres">
                {#if project.progres_persen === null}
                  <span class="muted">Belum ada tugas</span>
                {:else}
                  <div class="project-progress">
                    <progress max="100" value={Math.max(0, Math.min(100, Number(project.progres_persen) || 0))} aria-label={`Progres ${project.nama}`}>{project.progres_persen}%</progress>
                    <span class="progress-val">{project.progres_persen}%</span>
                  </div>
                {/if}
              </td>
              <td data-label="Tugas">{project.tugas_selesai} dari {project.jumlah_tugas} selesai</td>
              <td data-label="Deadline">{dateLabel(project.deadline)}</td>
              <td data-label="Status"><span class={statusClass(status)}>{status.label}</span></td>
              {#if isAdmin}
                <td>
                  <MenuAksi
                    label={`Aksi proyek ${project.nama}`}
                    items={[
                      { label: "Alih ketua", icon: "users", aria: `Alihkan ketua proyek ${project.nama}`, onclick: () => openLeaderDialog(project) },
                    ]}
                  />
                </td>
              {/if}
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </section>
  <p class="hasil-info" aria-live="polite">
    {#if rosterView && studentId}
      {selectedStudent ? `${selectedStudent.proyek.length} proyek` : ""}
    {:else if rosterView}
      Menampilkan {visibleStudents.length} dari {students.length} mahasiswa
    {:else}
      Menampilkan {visibleProjects.length} dari {projects.length} proyek
    {/if}
  </p>
  {#if !rosterView}<p class="hasil-info">Dosen hanya memantau. Admin dapat memetakan mata kuliah serta mengalihkan ketua proyek.</p>{/if}

  <dialog class="dialog" bind:this={leaderDialog} aria-labelledby="judulAdminAlihKetua" aria-modal="true">
    <div class="dialog-head">
      <h2 id="judulAdminAlihKetua">Alihkan ketua proyek</h2>
      <button class="icon-btn" type="button" aria-label="Tutup" onclick={() => tutupDialog(leaderDialog)}><svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg></button>
    </div>
    <form novalidate onsubmit={submitLeaderTransfer}>
      <div class="dialog-body">
        {#if leaderError}<div class="alert alert-error" role="alert"><p>{leaderError}</p></div>{/if}
        <p>{leaderInfo}</p>
        {#if leaderCandidates.length}
          <div class="field">
            <label class="field-label" for="selectAdminKetuaBaru">Pilih ketua pengganti</label>
            <select class="input" id="selectAdminKetuaBaru" name="new_leader_id" required bind:value={replacementLeaderId}>
              {#each leaderCandidates as candidate (candidate.id)}
                <option value={String(candidate.id)}>{candidate.nama} ({candidate.email})</option>
              {/each}
            </select>
          </div>
        {/if}
      </div>
      <div class="dialog-foot">
        <button class="btn btn-secondary" type="button" onclick={() => tutupDialog(leaderDialog)}>Batal</button>
        <button class="btn btn-primary" type="submit" disabled={leaderLoading || leaderSaving || !leaderCandidates.length}>
          {leaderSaving ? "Mengalihkan..." : "Alihkan ketua"}
        </button>
      </div>
    </form>
  </dialog>

