<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";

  let { user } = $props();
  const FOCUS_LIMIT = 6;
  const PROJECT_LIMIT = 4;
  const REMINDER_LIMIT = 3;
  const taskStatuses = {
    belum_dimulai: "Belum dimulai",
    sedang_dikerjakan: "Sedang dikerjakan",
    selesai: "Selesai",
  };
  const notificationTypes = {
    terlambat: { label: "Terlambat", className: "badge-error", icon: "alert-triangle" },
    segera: { label: "Segera", className: "badge-warning", icon: "clock" },
    tanpa_pembaruan: { label: "Perlu update", className: "", icon: "info" },
  };

  let loading = $state(true);
  let error = $state("");
  let dashboard = $state(null);
  let focusTab = $state("semua");
  let showAllFocus = $state(false);
  let showAllIndividual = $state(false);

  let projects = $derived(Array.isArray(dashboard?.proyek) ? dashboard.proyek : []);
  let groupTasks = $derived(Array.isArray(dashboard?.tugas_saya) ? dashboard.tugas_saya : []);
  let individualTasks = $derived(Array.isArray(dashboard?.tugas_individu_segera) ? dashboard.tugas_individu_segera : []);
  let individualSummary = $derived(dashboard?.tugas_individu_ringkasan || null);
  let isEmpty = $derived(
    projects.length === 0 && groupTasks.length === 0 && individualTasks.length === 0 &&
    !(individualSummary && individualSummary.total > 0)
  );

  function isLate(task) {
    return task.persen < 100 && task.sisa_hari !== null && task.sisa_hari < 0;
  }

  function normalizeGroupTask(task) {
    const status = taskStatuses[task.status] || taskStatuses.belum_dimulai;
    return {
      source: "kelompok",
      title: task.judul,
      href: `/proyek/${task.project_id}#tugas`,
      sourceLabel: task.project_nama || "Proyek kelompok",
      detail: task.persen >= 100 ? "Selesai" : `${status} · ${task.persen}%`,
      date: task.deadline || "",
      time: "",
      remaining: typeof task.sisa_hari === "number" ? task.sisa_hari : null,
      late: task.project_status !== "arsip" && isLate(task),
      today: task.sisa_hari === 0 && task.persen < 100,
      done: task.persen >= 100,
    };
  }

  function normalizeIndividualTask(task) {
    const subtasks = task.subtugas_total > 0 ? `${task.subtugas_selesai}/${task.subtugas_total} langkah` : "";
    return {
      source: "individu",
      title: task.judul,
      href: "/tugas-individu",
      sourceLabel: task.mata_kuliah ? `Individu · ${task.mata_kuliah}` : "Tugas Individu",
      detail: subtasks,
      date: task.deadline_tanggal || "",
      time: task.deadline_waktu || "",
      remaining: typeof task.sisa_hari === "number" ? task.sisa_hari : null,
      late: Boolean(task.is_terlambat),
      today: Boolean(task.is_hari_ini),
      done: task.status === "selesai",
    };
  }

  function compareUrgency(a, b) {
    if (a.late !== b.late) return a.late ? -1 : 1;
    if (a.late && b.late && a.remaining !== b.remaining) return (a.remaining ?? 0) - (b.remaining ?? 0);
    if (Boolean(a.date) !== Boolean(b.date)) return a.date ? -1 : 1;
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    return String(a.title || "").localeCompare(String(b.title || ""));
  }

  let focusItems = $derived.by(() => {
    const groups = groupTasks.filter((task) => task.project_status !== "arsip");
    if (focusTab === "kelompok") return groups.map(normalizeGroupTask);
    if (focusTab === "individu") return individualTasks.map(normalizeIndividualTask);
    return [
      ...groups.filter((task) => task.persen < 100).map(normalizeGroupTask),
      ...individualTasks.map(normalizeIndividualTask),
    ].sort(compareUrgency);
  });

  let activeTasks = $derived(groupTasks.filter((task) => task.project_status !== "arsip"));
  let lateGroupCount = $derived(activeTasks.filter(isLate).length);
  let lateIndividualCount = $derived(
    typeof individualSummary?.terlambat === "number"
      ? individualSummary.terlambat
      : individualTasks.filter((task) => task.is_terlambat).length
  );
  let lateCount = $derived(lateGroupCount + lateIndividualCount);
  let lateHref = $derived(lateGroupCount > 0
    ? "/tugas-saya?filter=terlambat"
    : lateIndividualCount > 0 ? "/tugas-individu?status=terlambat" : "/tugas-saya");
  let weightedProgress = $derived.by(() => {
    const weight = groupTasks.reduce((sum, task) => sum + (Number(task.bobot) || 0), 0);
    if (!weight) return null;
    return Math.round(groupTasks.reduce((sum, task) =>
      sum + (Number(task.bobot) || 0) * (Number(task.persen) || 0), 0) / weight * 10) / 10;
  });

  function shortDate(value) {
    if (!value) return "Tanpa deadline";
    return new Date(`${value}T00:00:00Z`).toLocaleDateString("id-ID", {
      day: "2-digit", month: "short", year: "numeric", timeZone: "UTC",
    });
  }

  function statusForProject(project) {
    if (project.status === "arsip") return { label: "Diarsipkan", className: "badge-warning", icon: "folder", order: 4 };
    if (project.jumlah_tugas === 0) return { label: "Belum ada tugas", className: "", icon: "", order: 2 };
    if (project.tugas_terlambat > 0) return { label: `${project.tugas_terlambat} terlambat`, className: "badge-error", icon: "alert-triangle", order: 0 };
    if (project.tugas_selesai === project.jumlah_tugas) return { label: "Selesai", className: "badge-success", icon: "check", order: 3 };
    return { label: "Berjalan", className: "badge-info", icon: "", order: 1 };
  }

  let orderedProjects = $derived([...projects].sort((a, b) => statusForProject(a).order - statusForProject(b).order));
  let activeProjects = $derived(
    projects.filter((project) =>
      project.status !== "arsip" &&
      (project.jumlah_tugas === 0 || project.tugas_selesai < project.jumlah_tugas)
    ).length
  );

  function urgencyBadge(item) {
    if (item.done) return { label: "Selesai", className: "badge-success", icon: "check" };
    if (item.late) return {
      label: item.remaining !== null && item.remaining < 0 ? `Terlambat ${-item.remaining} hr` : "Terlambat",
      className: "badge-error",
      icon: "alert-triangle",
    };
    if (item.today) return { label: item.time ? `Hari ini · ${item.time}` : "Hari ini", className: "badge-warning", icon: "clock" };
    if (item.remaining === 1) return { label: item.time ? `Besok · ${item.time}` : "Besok", className: "badge-warning", icon: "clock" };
    if (item.remaining !== null && item.remaining <= 3) return { label: `${item.remaining} hr lagi`, className: "badge-warning", icon: "" };
    return { label: item.date ? shortDate(item.date) : "Tanpa deadline", className: "focus-due", icon: "" };
  }

  function reminderHref(reminder) {
    return typeof reminder.href === "string" && reminder.href.startsWith("/") && !reminder.href.startsWith("//")
      ? reminder.href
      : `/proyek/${reminder.project_id}`;
  }

  function openCreateProject() {
    window.dispatchEvent(new Event("kontribusiq:buka-dialog-proyek"));
  }

  function openJoinProject() {
    window.dispatchEvent(new Event("kontribusiq:buka-dialog-gabung"));
  }

  function applyDashboard(data) {
    dashboard = data;
    const notifications = Array.isArray(data.notifikasi) ? data.notifikasi : [];
    getRuntimeApi("Topbar").setPengingat?.(
      getRuntimeApi("Topbar").hitungBelumDibaca
        ? getRuntimeApi("Topbar").hitungBelumDibaca(notifications, user.id)
        : notifications.length
    );
    window.dispatchEvent(new Event("kontribusiq:dash-siap"));
  }

  async function load(force = false) {
    const cached = !force ? getRuntimeApi("Topbar").dashboardCache?.() : null;
    if (cached) applyDashboard(cached);
    loading = !cached;
    error = "";
    try {
      applyDashboard(await getRuntimeApi("Topbar").dashboard(force));
    } catch (loadError) {
      if (!cached) error = `Dashboard gagal dimuat: ${loadError.message || "Terjadi kesalahan."}`;
    } finally {
      loading = false;
    }
  }

  function selectFocusTab(tab) {
    focusTab = tab;
    showAllFocus = false;
    showAllIndividual = false;
  }

  onMount(() => {
    const joined = () => load(true);
    const created = () => {
      if (user.role === "mahasiswa" && user.peranNavigasi !== "ketua") {
        setTimeout(() => location.reload(), 600);
      } else {
        load(true);
      }
    };
    window.addEventListener("kontribusiq:proyek-digabung", joined);
    window.addEventListener("kontribusiq:proyek-dibuat", created);
    if (location.hash === "#proyek-baru") openCreateProject();
    load();
    return () => {
      window.removeEventListener("kontribusiq:proyek-digabung", joined);
      window.removeEventListener("kontribusiq:proyek-dibuat", created);
    };
  });
</script>

<div class="dash-head">
  <div>
    <h1 class="dash-title">{new Date().getHours() < 11 ? "Selamat pagi" : new Date().getHours() < 15 ? "Selamat siang" : new Date().getHours() < 18 ? "Selamat sore" : "Selamat malam"}, {String(user.nama || "Teman").trim().split(/\s+/)[0]}.</h1>
    <p class="dash-lead">Ringkasan proyek kelompok dan tugasmu hari ini.</p>
  </div>
  <div class="dash-head-actions">
    <button class="btn btn-secondary" id="btnGabungKode" type="button" onclick={openJoinProject}><svg class="icon" aria-hidden="true"><use href="/icons.svg#users"/></svg>Gabung kode</button>
    <button class="btn btn-primary" id="btnProyekBaru" type="button" onclick={openCreateProject}><svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Proyek baru</button>
  </div>
</div>

{#if loading && !dashboard}
  <div class="status-loading" role="status">Memuat dashboard…</div>
{:else if error && !dashboard}
  <div class="alert alert-error" role="alert">
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
    <p>{error}</p><button class="btn btn-secondary btn-sm" type="button" onclick={() => load(true)}>Coba lagi</button>
  </div>
{:else if isEmpty}
  <section class="panel onboard-card" id="dashOnboarding" aria-labelledby="hOnboard">
    <div class="onboard-head">
      <span class="badge badge-primary">Langkah awal</span>
      <h2 id="hOnboard">Mulai ruang kerjamu di KontribusiQ</h2>
      <p class="panel-sub">Belum ada proyek kelompok atau tugas aktif. Pilih cara mulai di bawah ini:</p>
    </div>
    <div class="onboard-grid">
      <button type="button" class="onboard-item onboard-item-primary" onclick={openCreateProject}>
        <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#plus"/></svg></span>
        <strong>Buat Proyek Kelompok</strong>
        <span>Jadi ketua, undang teman lewat kode 6 karakter, dan bagi tugas berbobot.</span>
      </button>
      <button type="button" class="onboard-item" onclick={openJoinProject}>
        <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#users"/></svg></span>
        <strong>Gabung via Kode Undangan</strong>
        <span>Masukkan kode 6 karakter dari ketua kelompok untuk langsung bergabung.</span>
      </button>
      <a class="onboard-item" href="/tugas-individu?action=add">
        <span class="onboard-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#check-square"/></svg></span>
        <strong>Catat Tugas Individu</strong>
        <span>Kelola tugas kuliah pribadi dengan sub-tugas, Kanban, dan pengingat.</span>
      </a>
    </div>
  </section>
{:else}
  {#if error}<div class="alert alert-warning" role="status">{error}</div>{/if}
  <div class="kpis" aria-label="Ringkasan utama">
    <a class="kpi kpi-link" href="/proyek?status=berjalan">
      <div class="kpi-top"><span class="kpi-label">Proyek aktif</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#folder"/></svg></span></div>
      <div class="kpi-val">{activeProjects}</div><span class="kpi-sub">{projects.length} total proyek</span>
    </a>
    <a class="kpi kpi-link" href="/tugas-saya">
      <div class="kpi-top"><span class="kpi-label">Tugas kelompok</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#clipboard-list"/></svg></span></div>
      <div class="kpi-val">{activeTasks.filter((task) => task.persen < 100).length}</div><span class="kpi-sub">{groupTasks.filter((task) => task.persen >= 100).length} dari {groupTasks.length} selesai</span>
    </a>
    <a class={"kpi kpi-link" + (lateCount > 0 ? " kpi-alert" : "")} href={lateHref}>
      <div class="kpi-top"><span class="kpi-label">Terlambat</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#alert-triangle"/></svg></span></div>
      <div class="kpi-val">{lateCount}</div><span class="kpi-sub">{lateCount > 0 ? "Segera tindak lanjuti" : "Semua tepat waktu"}</span>
    </a>
    <div class="kpi kpi-progress" id="progresSaya">
      <div class="kpi-top"><span class="kpi-label">Progres pekerjaanmu</span><span class="kpi-ico" aria-hidden="true"><svg class="icon"><use href="/icons.svg#bar-chart-2"/></svg></span></div>
      <div class="kpi-val">{weightedProgress === null ? "—" : `${weightedProgress}%`}</div>
      <div class="progress-track kpi-track" role="progressbar" aria-label="Rata-rata progres tugas kelompok" aria-valuemin="0" aria-valuemax="100" aria-valuenow={weightedProgress ?? 0}>
        <span class={"progress-fill" + (weightedProgress !== null && weightedProgress >= 100 ? " done" : "")} style={"width:" + (weightedProgress ?? 0) + "%"}></span>
      </div>
      <span class="kpi-sub kpi-note-hint" title="Progres menunjukkan kemajuan pekerjaanmu. Skor kontribusi 40/20/40 dihitung terpisah sebagai rekomendasi.">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>Bukan skor kontribusi 40/20/40
      </span>
    </div>
  </div>

  <div class="dash-cols">
    <section class="panel" aria-labelledby="hTugas">
      <div class="panel-head dash-focus-head">
        <div><h2 id="hTugas">Fokus &amp; deadline terdekat</h2><p class="panel-sub">Urutan pekerjaan berdasarkan tenggat paling dekat</p></div>
        <div class="focus-tabs" role="tablist" aria-label="Saring jenis tugas">
          {#each [{ id: "semua", label: "Semua" }, { id: "kelompok", label: "Kelompok" }, { id: "individu", label: "Individu" }] as tab (tab.id)}
            <button class="focus-tab" type="button" role="tab" aria-selected={focusTab === tab.id} onclick={() => selectFocusTab(tab.id)}>{tab.label}</button>
          {/each}
        </div>
      </div>
      <div class="panel-body">
        {#if focusTab === "individu" && !focusItems.length}
          <div class="empty"><svg class="icon"><use href="/icons.svg#check-square"/></svg><p>{individualSummary?.selesai > 0 ? "Semua tugas individumu sudah selesai." : "Belum ada tugas individu aktif."}</p><a class="btn btn-secondary btn-sm" href="/tugas-individu?action=add">Tambah tugas individu</a></div>
        {:else if focusTab === "kelompok" && !focusItems.length}
          <div class="empty"><svg class="icon"><use href="/icons.svg#file-text"/></svg><p>Belum ada tugas kelompok yang diberikan kepadamu.</p></div>
        {:else if focusTab === "semua" && !focusItems.length}
          <div class="empty"><svg class="icon"><use href="/icons.svg#check-circle"/></svg><p>{groupTasks.length ? "Semua tugas aktif sudah selesai." : "Belum ada tugas aktif untuk dikerjakan."}</p><a class="btn btn-secondary btn-sm" href="/tugas-individu?action=add">Tambah tugas individu</a></div>
        {:else}
          {#each (focusTab === "individu" ? (showAllIndividual ? focusItems : focusItems.slice(0, FOCUS_LIMIT)) : (showAllFocus ? focusItems : focusItems.slice(0, FOCUS_LIMIT))) as item, index (`${item.source}-${item.title}-${index}`)}
            {@const state = urgencyBadge(item)}
            <a class="focus-item" href={item.href}>
              <div class="focus-item-main">
                <strong>{item.title}</strong>
                <div class="focus-item-meta">
                  <span class={"focus-source " + (item.source === "individu" ? "is-individu" : "is-kelompok")}>{item.sourceLabel}</span>
                  {#if item.detail}<span>{item.detail}</span>{/if}
                  {#if item.date}<span>{item.time ? `${shortDate(item.date)} · ${item.time}` : shortDate(item.date)}</span>{/if}
                </div>
              </div>
              <div class="focus-item-end"><span class={"badge " + state.className}>{#if state.icon}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + state.icon}/></svg>{/if}{state.label}</span></div>
            </a>
          {/each}
          {#if focusItems.length > FOCUS_LIMIT}
            {@const showAll = focusTab === "individu" ? showAllIndividual : showAllFocus}
            <button class="btn btn-quiet btn-sm lipat" type="button" aria-expanded={showAll} onclick={() => focusTab === "individu" ? showAllIndividual = !showAllIndividual : showAllFocus = !showAllFocus}>
              {showAll ? "Tampilkan lebih sedikit" : `Tampilkan semua (${focusItems.length})`}
            </button>
          {/if}
        {/if}
      </div>
      <div class="panel-foot"><a class="dash-foot-link" href="/tugas-saya">Semua tugas kelompok →</a><a class="dash-foot-link" href="/tugas-individu">Kelola tugas individu →</a></div>
    </section>

    <div class="dash-side">
      <section class="panel" id="daftarProyek" aria-labelledby="hProyek">
        <div class="panel-head">
          <h2 id="hProyek">Proyek kamu</h2>
          <div class="panel-head-acts">
            <button class="btn btn-quiet btn-sm" type="button" onclick={openJoinProject}>Gabung kode</button>
            <a class="btn btn-quiet btn-sm" href="/proyek">Lihat semua</a>
          </div>
        </div>
        <div class="panel-body">
          {#if !orderedProjects.length}
            <div class="empty"><svg class="icon"><use href="/icons.svg#folder"/></svg><p>Belum ada proyek kelompok.</p><button class="btn btn-primary btn-sm" type="button" onclick={openCreateProject}><svg class="icon"><use href="/icons.svg#plus"/></svg>Buat proyek pertama</button></div>
          {:else}
            {#each orderedProjects.slice(0, PROJECT_LIMIT) as project (project.id)}
              {@const status = statusForProject(project)}
              <a class={"proj-card" + (project.status === "arsip" ? " is-archived" : "")} href={"/proyek/" + project.id}>
                <div class="proj-card-top"><strong>{project.nama}</strong><div class="proj-card-badges">{#if project.peran_proyek === "ketua"}<span class="badge badge-primary">Ketua</span>{/if}<span class={"badge " + status.className}>{#if status.icon}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + status.icon}/></svg>{/if}{status.label}</span></div></div>
                {#if project.progres_persen === null}<p class="proj-card-empty">Belum ada tugas</p>{:else}<div class="progress"><div class="progress-track" role="progressbar" aria-label={"Progres " + project.nama} aria-valuemin="0" aria-valuemax="100" aria-valuenow={project.progres_persen}><span class={"progress-fill" + (project.progres_persen >= 100 ? " done" : "")} style={"width:" + project.progres_persen + "%"}></span></div><span class="progress-val">{project.progres_persen}%</span></div>{/if}
                <div class="proj-card-meta"><span>{project.tugas_selesai}/{project.jumlah_tugas} tugas · {project.jumlah_anggota} anggota</span><span>{shortDate(project.deadline)}</span></div>
              </a>
            {/each}
            {#if orderedProjects.length > PROJECT_LIMIT}<a class="btn btn-quiet btn-sm lipat" href="/proyek">Lihat semua ({orderedProjects.length} proyek)</a>{/if}
          {/if}
        </div>
      </section>

      <section class="panel" aria-labelledby="hPerhatian">
        <div class="panel-head"><div class="panel-head-title"><h2 id="hPerhatian">Perlu perhatian</h2>{#if dashboard.notifikasi?.length}<span class="badge badge-error">{dashboard.notifikasi.length} pengingat</span>{/if}</div><a class="btn btn-quiet btn-sm" href="/notifikasi">Semua</a></div>
        <div class="panel-body">
          {#if dashboard.notifikasi?.length}
            {#each dashboard.notifikasi.slice(0, REMINDER_LIMIT) as reminder, index (`${reminder.id || reminder.project_id}-${reminder.jenis}-${index}`)}
              {@const type = notificationTypes[reminder.jenis] || notificationTypes.tanpa_pembaruan}
              <a class={"rem-item rem-" + (reminder.jenis || "tanpa_pembaruan")} href={reminderHref(reminder)}>
                <span class={"badge " + type.className}><svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + type.icon}/></svg>{type.label}</span>
                <span class="rem-text">{reminder.pesan}</span>
              </a>
            {/each}
            {#if dashboard.notifikasi.length > REMINDER_LIMIT}<a class="btn btn-quiet btn-sm lipat" href="/notifikasi">Lihat semua ({dashboard.notifikasi.length} pengingat)</a>{/if}
          {:else}
            <div class="rem-ok"><svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg><span>Semua tugas aman — tidak ada pengingat mendesak.</span></div>
          {/if}
        </div>
      </section>
    </div>
  </div>
{/if}
