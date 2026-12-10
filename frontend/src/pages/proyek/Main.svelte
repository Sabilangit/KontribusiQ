
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/dashboard.html">Dashboard</a>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg>
      <span aria-current="page">{project?.nama || "Proyek"}</span>
    </nav>

    <div id="statusMuat" role="status"></div>

<script>
  import { onMount } from "svelte";

  let project = $state(null);
  let members = $state([]);
  let tasks = $state([]);
  let today = $state("");
  let projectStatus = $derived.by(() => {
    if (!tasks.length) return { label: "Belum ada tugas", className: "", icon: "" };
    if (tasks.some((task) => task.persen < 100 && task.deadline && task.deadline < today)) {
      return { label: "Ada keterlambatan", className: "badge-warning", icon: "alert-triangle" };
    }
    if (tasks.every((task) => task.persen >= 100)) return { label: "Selesai", className: "badge-success", icon: "check" };
    return { label: "Berjalan", className: "badge-info", icon: "" };
  });
  let completedTasks = $derived(tasks.filter((task) => task.persen >= 100).length);
  let weightedProgress = $derived.by(() => {
    const weight = tasks.reduce((sum, task) => sum + (Number(task.bobot) || 0), 0);
    if (!weight) return null;
    return Math.round(tasks.reduce((sum, task) =>
      sum + (Number(task.bobot) || 0) * (Number(task.persen) || 0), 0) / weight * 10) / 10;
  });

  function formatDate(value) {
    if (!value) return "Tanpa deadline";
    const [year, month, day] = value.split("-");
    return `${day}/${month}/${year}`;
  }

  onMount(() => {
    const handleProjectLoaded = (event) => {
      project = event.detail.project;
      members = event.detail.members;
      tasks = event.detail.tasks;
      today = event.detail.today;
    };
    window.addEventListener("kontribusiq:project-loaded", handleProjectLoaded);
    return () => window.removeEventListener("kontribusiq:project-loaded", handleProjectLoaded);
  });
</script>

    {#if project}
    <header class="proj-head">
      <div class="proj-head-top">
        <div class="proj-title">
          <h1>{project.nama}</h1>
          <div class="proj-badges">
            {#if project.status === "arsip"}
              <span class="badge badge-warning"><svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg>Diarsipkan</span>
            {:else}
              <span class={"badge " + projectStatus.className}>
                {#if projectStatus.icon}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + projectStatus.icon}/></svg>{/if}
                {projectStatus.label}
              </span>
            {/if}
            {#if project.peran_proyek}
              <span class={"badge " + (project.peran_proyek === "ketua" ? "badge-primary" : "")}>{project.peran_proyek === "ketua" ? "Ketua" : "Anggota"}</span>
            {/if}
          </div>
        </div>
      </div>
      {#if project.status === "arsip"}
      <div class="alert alert-warning proj-archive-banner" role="status">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg>
        <p>Proyek ini diarsipkan (hanya-baca). Seluruh data, skor kontribusi, dan laporan tetap tersimpan tanpa dapat diubah.</p>
      </div>
      {/if}
      {#if project.deskripsi}<p class="proj-desc">{project.deskripsi}</p>{/if}
      <div class="proj-progress">
        <p class="proj-progress-label">Progres proyek</p>
        {#if weightedProgress === null}
          <span class="muted">Belum ada tugas</span>
        {:else}
          <div class="progress">
            <div class="progress-track" role="progressbar" aria-label={"Progres " + project.nama} aria-valuemin="0" aria-valuemax="100" aria-valuenow={weightedProgress}>
              <span class={"progress-fill" + (weightedProgress >= 100 ? " done" : "")} style={"width:" + weightedProgress + "%"}></span>
            </div>
            <span class="progress-val">{weightedProgress}%</span>
          </div>
        {/if}
      </div>
      <ul class="proj-meta">
        {#if project.course_kode || project.course_nama}
          <li><svg class="icon" aria-hidden="true"><use href="/icons.svg#book-open"/></svg>{[project.course_kode, project.course_nama].filter(Boolean).join(" · ")}</li>
        {/if}
        <li><svg class="icon" aria-hidden="true"><use href="/icons.svg#clock"/></svg>Deadline: {formatDate(project.deadline)}</li>
        <li><svg class="icon" aria-hidden="true"><use href="/icons.svg#users"/></svg>{members.length} anggota</li>
        <li><svg class="icon" aria-hidden="true"><use href="/icons.svg#file-text"/></svg>{tasks.length} tugas, {completedTasks} selesai</li>
      </ul>
    </header>
    {/if}

    <div id="tabsWrap" hidden>
      <div class="tablist" role="tablist" aria-label="Bagian proyek" id="tablist"></div>
      <div id="tabpanels"></div>
    </div>

    <!-- Isi tab Pengaturan. Disimpan tersembunyi, lalu dipasang ke panel Pengaturan oleh proyek.js. -->
    <div id="projSettingsStash" hidden>
      <div class="proj-settings" id="projSettingsRoot">
        <form class="panel proj-settings-form" id="formEditProyek" novalidate aria-labelledby="hDetailProyek">
          <div class="proj-settings-head">
            <h2 id="hDetailProyek">Detail proyek</h2>
            <p>Ubah isinya langsung, lalu tekan Simpan perubahan.</p>
          </div>
          <div id="pesanEditProyek" role="alert"></div>
          <div class="field">
            <label class="field-label" for="editProyekNama">Nama proyek</label>
            <input class="input" id="editProyekNama" name="nama" type="text" maxlength="100" autocomplete="off" required>
          </div>
          <div class="field">
            <label class="field-label" for="editProyekDeskripsi">Deskripsi <span class="opsional">(opsional)</span></label>
            <textarea class="input" id="editProyekDeskripsi" name="deskripsi" rows="3" maxlength="2000"></textarea>
          </div>
          <div class="form-row">
            <div class="field">
              <label class="field-label" for="editProyekDeadline">Deadline <span class="opsional">(opsional)</span></label>
              <input class="input" id="editProyekDeadline" name="deadline" type="date">
            </div>
            <div class="field">
              <label class="field-label" for="editProyekCourse">Mata kuliah <span class="opsional">(opsional)</span></label>
              <select class="input" id="editProyekCourse" name="course_id">
                <option value="">Belum dipilih</option>
              </select>
            </div>
          </div>
          <div class="proj-settings-foot">
            <button class="btn btn-primary" id="simpanEditProyek" type="submit">Simpan perubahan</button>
          </div>
        </form>

        <section class="panel proj-actions" id="projActions" aria-labelledby="hTindakanProyek">
          <h2 id="hTindakanProyek">Tindakan proyek</h2>
          <div class="proj-action-row" id="rowEksporIcsProyek" hidden>
            <div class="proj-action-copy">
              <strong>Ekspor kalender</strong>
              <p>Simpan deadline proyek dan tugas ke file .ics.</p>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnEksporIcsProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#calendar"/></svg>Ekspor .ics
            </button>
          </div>
          <div class="proj-action-row" id="rowArsipProyek" hidden>
            <div class="proj-action-copy">
              <strong id="judulArsipProyek">Arsipkan proyek</strong>
              <p id="infoArsipProyek">Proyek jadi hanya-baca. Data dan nilai tetap tersimpan.</p>
            </div>
            <button class="btn btn-secondary btn-sm" id="btnArsipProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder"/></svg><span id="labelArsipProyek">Arsipkan proyek</span>
            </button>
          </div>
          <div class="proj-action-row" id="rowKeluarProyek" hidden>
            <div class="proj-action-copy">
              <strong>Keluar proyek</strong>
              <p>Kamu tidak lagi punya akses ke proyek ini.</p>
            </div>
            <button class="btn btn-quiet btn-danger btn-sm" id="btnKeluarProyek" type="button">
              <svg class="icon" aria-hidden="true"><use href="/icons.svg#log-out"/></svg>Keluar proyek
            </button>
          </div>
        </section>

        <div class="proj-danger-zone" id="projDangerZone" hidden>
          <div class="proj-danger-copy">
            <strong>Hapus proyek</strong>
            <p>Salah membuat proyek? Hapus proyek ini beserta seluruh tugas, progres, diskusi, dan kode undangan secara permanen.</p>
          </div>
          <button class="btn btn-quiet btn-danger btn-sm" id="btnBukaHapusProyek" type="button">Hapus proyek</button>
        </div>

        <div class="proj-settings-empty" id="projSettingsKosong" hidden>
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#check-circle"/></svg>
          <p>Tidak ada pengaturan untuk peran akun ini.</p>
        </div>
      </div>
    </div>

    <dialog class="dialog proj-task-detail-dialog" id="dlgDetailTugas" aria-labelledby="judulDlgDetailTugas" aria-modal="true">
      <div class="dialog-head">
        <h2 id="judulDlgDetailTugas">Detail tugas</h2>
        <button class="icon-btn" id="tutupDetailTugas" type="button" aria-label="Tutup detail tugas">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
        </button>
      </div>
      <div class="dialog-body">
        <div id="isiDetailTugas"></div>
      </div>
    </dialog>
  
