
    <nav class="breadcrumb" aria-label="Breadcrumb">
      <a href="/dashboard">Dashboard</a>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg>
      <span aria-current="page">{project?.nama || "Proyek"}</span>
    </nav>

    <div id="statusMuat" role="status">
      {#if proyekShell.status === "memuat"}
        <div class="skeleton-list" aria-hidden="true">
          {#each [1, 2, 3, 4, 5, 6] as item (item)}<span class="skeleton"></span>{/each}
        </div>
        <span class="sr-only">Memuat detail proyek…</span>
      {:else if proyekShell.status === "galat" || proyekShell.status === "tanpa-id"}
        <div class="alert alert-error">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
          <p>{proyekShell.galat}</p>
          {#if proyekShell.status === "galat"}
            <button class="btn btn-secondary btn-sm" type="button" onclick={ulangMuat}>Coba lagi</button>
          {/if}
        </div>
      {/if}
    </div>

<script>
  import { onMount } from "svelte";
  import { LABEL_TAB, mulaiHalaman, proyekShell, setTab, tabAwal, ulangMuat } from "./shell.svelte.js";
  import { initTugasUi, tugasUi, tutupDetail } from "./tugas/tugas-state.svelte.js";
  import { bukaDialogTugas } from "./aksi-tugas.svelte.js";
  import { bukaDialog as bukaDialogProyek, dialogProyek, tutupDialog } from "./dialog-proyek.svelte.js";
  import { muatKomponenMalas, toastGagalMuat } from "./muat-malas.js";
  import TabTugas from "./tugas/TabTugas.svelte";
  import UnduhLaporan from "./laporan/UnduhLaporan.svelte";

  // Tab selain Tugas, dialog anggota/hapus, dan detail tugas dimuat malas
  // (chunk terpisah) saat pertama kali dibuka, lalu tetap terpasang seperti
  // sebelumnya. Deep link hash tab tetap bekerja: tab aktif awal langsung
  // memicu pemuatan chunk-nya. Hanya Tab Tugas yang ikut muatan awal.
  const PEMUAT_TAB = {
    penilaian: () => import("./laporan/TabPenilaian.svelte"),
    kontribusi: () => import("./laporan/TabKontribusi.svelte"),
    aktivitas: () => import("./laporan/TabAktivitas.svelte"),
    anggota: () => import("./anggota/TabAnggota.svelte"),
    pengaturan: () => import("./pengaturan/TabPengaturan.svelte"),
  };
  const PEMUAT_DIALOG = {
    tambah: () => import("./anggota/DialogTambahAnggota.svelte"),
    keluarkan: () => import("./anggota/DialogKeluarkanAnggota.svelte"),
    alih: () => import("./anggota/DialogAlihKetua.svelte"),
    hapus: () => import("./pengaturan/DialogHapusProyek.svelte"),
  };
  const TAB_IKON = {
    tugas: "clipboard-list",
    anggota: "users",
    penilaian: "star",
    kontribusi: "bar-chart-2",
    aktivitas: "history",
    pengaturan: "settings",
  };
  let komponenTab = $state({});
  let galatTab = $state({});
  let komponenDialog = $state({});
  let KomponenDetail = $state(null);
  let hintDitutup = $state(false);

  // Chunk malas gagal muat tidak boleh jadi skeleton abadi/dialog mati:
  // tab menampilkan keadaan galat + coba lagi, dialog/detail toast galat dan
  // state buka/jenis direset agar klik berikutnya mencoba memuat lagi.
  $effect(() => {
    const k = proyekShell.tabAktif;
    if (proyekShell.status === "siap" && PEMUAT_TAB[k] && !komponenTab[k] && !galatTab[k]) {
      muatKomponenMalas(`tab:${k}`, PEMUAT_TAB[k], {
        sukses: (komponen) => { komponenTab = { ...komponenTab, [k]: komponen }; },
        gagal: () => { galatTab = { ...galatTab, [k]: true }; },
      });
    }
  });
  function cobaLagiTab(k) {
    galatTab = { ...galatTab, [k]: false };
  }
  $effect(() => {
    const jenis = dialogProyek.jenis;
    if (jenis && PEMUAT_DIALOG[jenis] && !komponenDialog[jenis]) {
      muatKomponenMalas(`dialog:${jenis}`, PEMUAT_DIALOG[jenis], {
        sukses: (komponen) => { komponenDialog = { ...komponenDialog, [jenis]: komponen }; },
        gagal: () => {
          toastGagalMuat("Gagal memuat dialog. Periksa koneksi lalu coba lagi.");
          if (dialogProyek.jenis === jenis) tutupDialog();
        },
      });
    }
  });
  $effect(() => {
    const detail = tugasUi.detail;
    if (detail && !KomponenDetail) {
      muatKomponenMalas("detail-tugas", () => import("./tugas/DetailTugas.svelte"), {
        sukses: (komponen) => { KomponenDetail = komponen; },
        gagal: () => {
          toastGagalMuat("Gagal memuat detail tugas. Periksa koneksi lalu coba lagi.");
          if (tugasUi.detail === detail) tutupDetail();
        },
      });
    }
  });

  // Data proyek dipegang shell.svelte.js; di sini hanya dibaca.
  const project = $derived(proyekShell.project);
  const members = $derived(proyekShell.anggota);
  const tasks = $derived(proyekShell.tugas);
  const today = $derived(proyekShell.hariIni);
  const bolehUnduhLaporan = $derived(
    Boolean(proyekShell.user && project && (proyekShell.user.role !== "mahasiswa" || project.peran_proyek === "ketua"))
  );
  let lateTasksCount = $derived(
    tasks.filter((task) => task.persen < 100 && task.deadline && task.deadline < today).length
  );
  let projectStatus = $derived.by(() => {
    if (!tasks.length) return { label: "Belum ada tugas", className: "", icon: "" };
    if (lateTasksCount > 0) {
      return { label: `${lateTasksCount} terlambat`, className: "badge-error", icon: "alert-triangle" };
    }
    if (tasks.every((task) => task.persen >= 100)) return { label: "Selesai", className: "badge-success", icon: "check" };
    return { label: "Berjalan", className: "badge-info", icon: "" };
  });
  let peranHintKey = $derived(
    proyekShell.user?.role === "dosen"
      ? "dosen"
      : project?.peran_proyek === "ketua"
        ? "ketua"
        : project?.peran_proyek === "anggota"
          ? "anggota"
          : ""
  );
  let teksHintPeran = $derived.by(() => {
    if (peranHintKey === "ketua") {
      return "Tips Ketua: Atur tugas lewat tampilan Tabel, Kanban, Roadmap, atau Bantu bagi tugas; undang rekan di tab Anggota; dan unduh laporan PDF/Excel di kanan atas.";
    }
    if (peranHintKey === "anggota") {
      return "Tips Anggota: Klik baris tugas atau tombol Lapor progres untuk kirim progres & bukti, beri penilaian rekan di tab Penilaian, dan pantau skormu di tab Kontribusi.";
    }
    if (peranHintKey === "dosen") {
      return "Tips Dosen: Klik ikon diskusi pada baris tugas untuk memberi arahan, tinjau derivasi skor 40/20/40 di tab Kontribusi, dan unduh laporan PDF/Excel di kanan atas.";
    }
    return "";
  });
  function kunciHint(peran) {
    return `kontribusiq-proj-hint-v1-${peran}`;
  }
  $effect(() => {
    if (!peranHintKey) return;
    try {
      hintDitutup = localStorage.getItem(kunciHint(peranHintKey)) === "1";
    } catch {
      hintDitutup = false;
    }
  });
  function tutupHintPeran() {
    hintDitutup = true;
    if (!peranHintKey) return;
    try {
      localStorage.setItem(kunciHint(peranHintKey), "1");
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  }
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

  // Tombol tab: panah kiri/kanan, Home, End memindahkan fokus dan tab aktif.
  function tombolTabKeydown(e) {
    const tabs = [...e.currentTarget.querySelectorAll("[role=tab]")];
    const i = tabs.indexOf(document.activeElement);
    if (i < 0) return;
    let j = null;
    if (e.key === "ArrowRight") j = (i + 1) % tabs.length;
    else if (e.key === "ArrowLeft") j = (i - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") j = 0;
    else if (e.key === "End") j = tabs.length - 1;
    if (j === null) return;
    e.preventDefault();
    tabs[j].focus();
    setTab(tabs[j].id.replace("tab-", ""));
  }

  onMount(() => {
    const ketikaHashBerubah = () => {
      if (proyekShell.status === "siap") setTab(tabAwal());
    };
    window.addEventListener("hashchange", ketikaHashBerubah);
    mulaiHalaman().then(() => {
      // Tautan ?action= hanya dijalankan sekali setelah data pertama siap, dan hanya untuk ketua.
      if (proyekShell.status !== "siap" || proyekShell.project?.peran_proyek !== "ketua") return;
      if (proyekShell.action === "add-task") bukaDialogTugas(null);
      if (proyekShell.action === "invite") bukaDialogProyek("tambah");
    });
    // Filter awal dibaca dari ?filter= oleh mulaiHalaman; tampilan tersimpan dibaca dari penyimpanan lokal.
    initTugasUi(proyekShell.filterAwal);
    return () => window.removeEventListener("hashchange", ketikaHashBerubah);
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
        {#if bolehUnduhLaporan}
          <div class="proj-head-actions">
            <UnduhLaporan id={proyekShell.id} />
          </div>
        {/if}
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

    <div id="tabsWrap" hidden={proyekShell.status !== "siap"}>
      {#if teksHintPeran && !hintDitutup}
        <div class="proj-role-hint" role="note">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#info"/></svg>
          <p>{teksHintPeran}</p>
          <button type="button" class="icon-btn proj-role-hint-close" aria-label="Tutup panduan singkat proyek" onclick={tutupHintPeran}>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#x"/></svg>
          </button>
        </div>
      {/if}
      <div class="tablist-wrap">
        <div class="tablist" role="tablist" tabindex="0" aria-label="Bagian proyek" id="tablist" onkeydown={tombolTabKeydown}>
          {#each proyekShell.tabsTersedia as k (k + ":" + proyekShell.versi)}
            <button role="tab" type="button" class="tab" id={"tab-" + k}
              aria-controls={"panel-" + k} aria-selected={String(proyekShell.tabAktif === k)}
              tabindex={proyekShell.tabAktif === k ? 0 : -1} onclick={() => setTab(k)}>
              {#if TAB_IKON[k]}<svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + TAB_IKON[k]}/></svg>{/if}
              <span>{LABEL_TAB[k]}</span>
              {#if k === "tugas"}<span class="tab-count">{proyekShell.tugas.length}</span>{:else if k === "anggota"}<span class="tab-count">{proyekShell.anggota.length}</span>{/if}
            </button>
          {/each}
        </div>
      </div>
      <div id="tabpanels">
        {#each proyekShell.tabsTersedia as k (k + ":" + proyekShell.versi)}
          <div role="tabpanel" id={"panel-" + k} class="tabpanel" aria-labelledby={"tab-" + k} tabindex="0" hidden={proyekShell.tabAktif !== k}>
            {#if k === "tugas"}
              <TabTugas />
            {:else if komponenTab[k]}
              {@const KompTab = komponenTab[k]}
              {#if k === "penilaian" || k === "kontribusi" || k === "aktivitas"}
                <KompTab aktif={proyekShell.tabAktif === k} />
              {:else}
                <KompTab />
              {/if}
            {:else if galatTab[k] && proyekShell.tabAktif === k}
              <div class="alert alert-error">
                <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
                <p>Gagal memuat tab ini. Periksa koneksi lalu coba lagi.</p>
                <button class="btn btn-secondary btn-sm" type="button" onclick={() => cobaLagiTab(k)}>Coba lagi</button>
              </div>
            {:else if proyekShell.tabAktif === k}
              <div class="skeleton-list" aria-hidden="true">
                {#each [1, 2, 3] as item (item)}<span class="skeleton"></span>{/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>

    <!-- Dialog anggota dan hapus proyek dirender di sini, di luar panel tab, agar tetap bisa dibuka dari tab mana pun.
         Komponennya dimuat malas saat pertama dibuka, lalu tetap terpasang. -->
    {#each Object.entries(komponenDialog) as [jenis, KompDialog] (jenis)}
      <KompDialog />
    {/each}

    {#if KomponenDetail}
      <KomponenDetail />
    {/if}
  
