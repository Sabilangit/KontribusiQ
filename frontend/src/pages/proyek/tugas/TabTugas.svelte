<script>
  import { onDestroy } from "svelte";
  import { proyekShell } from "../shell.svelte.js";
  import { bukaDialogAiTugas, bukaDialogTugas } from "../aksi-tugas.svelte.js";
  import { aturTampilan, tugasUi } from "./tugas-state.svelte.js";
  import { terlambat } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import TabelTugas from "./TabelTugas.svelte";
  import Kosong from "../laporan/Kosong.svelte";
  import { muatKomponenMalas } from "../muat-malas.js";

  const project = $derived(proyekShell.project);
  const ketua = $derived(project?.peran_proyek === "ketua");
  const arsip = $derived(project?.status === "arsip");

  // Kanban dan Roadmap dimuat malas saat pertama dipilih (termasuk dari
  // tampilan tersimpan), lalu komponennya disimpan agar pindah tampilan
  // berikutnya tanpa jeda muat. Tabel adalah tampilan bawaan muatan awal.
  let KomponenKanban = $state(null);
  let KomponenRoadmap = $state(null);
  let galatTampilan = $state({});
  // Gagal muat chunk tampilan: keadaan galat + coba lagi, bukan skeleton abadi.
  $effect(() => {
    if (tugasUi.view === "kanban" && !KomponenKanban && !galatTampilan.kanban) {
      muatKomponenMalas("kanban", () => import("./KanbanTugas.svelte"), {
        sukses: (komponen) => { KomponenKanban = komponen; },
        gagal: () => { galatTampilan = { ...galatTampilan, kanban: true }; },
      });
    }
    if (tugasUi.view === "roadmap" && !KomponenRoadmap && !galatTampilan.roadmap) {
      muatKomponenMalas("roadmap", () => import("./RoadmapTugas.svelte"), {
        sukses: (komponen) => { KomponenRoadmap = komponen; },
        gagal: () => { galatTampilan = { ...galatTampilan, roadmap: true }; },
      });
    }
  });
  function cobaLagiTampilan(view) {
    galatTampilan = { ...galatTampilan, [view]: false };
  }

  const tampilanPilihan = [
    { kunci: "tabel", label: "Tabel", ikon: "table", judul: "Tampilan Tabel daftar tugas" },
    { kunci: "kanban", label: "Kanban", ikon: "folder-kanban", judul: "Papan status Kanban (drag & drop)" },
    { kunci: "roadmap", label: "Roadmap", ikon: "git-branch", judul: "Linimasa tahapan pengerjaan (Roadmap)" },
  ];

  function cocokFilter(t) {
    const f = tugasUi.filter;
    const q = tugasUi.query;
    const statusCocok = f === "semua" || (f === "terlambat" ? terlambat(t, proyekShell.hariIni) : t.status === f);
    if (!statusCocok) return false;
    if (!q) return true;
    return [t.judul, t.deskripsi, t.pic_nama].some((nilai) => String(nilai || "").toLocaleLowerCase("id").includes(q));
  }

  const tugasTampil = $derived(proyekShell.tugas.filter(cocokFilter));
  const pesanKosong = $derived(
    proyekShell.tugas.length
      ? "Tidak ada tugas yang cocok dengan pencarian dan filter ini."
      : ketua ? "Belum ada tugas. Tambahkan tugas pertama untuk membagi pekerjaan." : "Belum ada tugas."
  );

  // Panel filter: terlihat (tidak hidden), terbuka (data-open), dan tombolnya sedang ditekan (aria-expanded).
  let panelTerlihat = $state(false);
  let panelTerbuka = $state(false);
  let filterAktif = $state(false);
  let timerTutup = null;
  let pembungkusEl = null;
  let tombolFilterEl = null;
  let selectEl = null;

  // Nilai awal kotak cari diambil dari keadaan tersimpan. Setelah itu input dikendalikan browser.
  let cariTeks = $state(tugasUi.query);

  function bukaFilter() {
    clearTimeout(timerTutup);
    panelTerlihat = true;
    panelTerbuka = false;
    filterAktif = true;
    requestAnimationFrame(() => {
      if (panelTerlihat) panelTerbuka = true;
    });
    requestAnimationFrame(() => selectEl?.focus());
  }

  function tutupFilter(kembalikanFokus = false) {
    clearTimeout(timerTutup);
    if (panelTerlihat) {
      panelTerbuka = false;
      timerTutup = setTimeout(() => {
        if (!panelTerbuka) panelTerlihat = false;
      }, 180);
    }
    filterAktif = false;
    if (kembalikanFokus) tombolFilterEl?.focus();
  }

  function klikTombolFilter() {
    if (filterAktif) tutupFilter();
    else bukaFilter();
  }

  // Klik di luar pembungkus filter atau di luar menu aksi menutup keduanya.
  function klikDokumen(e) {
    if (filterAktif && pembungkusEl && !pembungkusEl.contains(e.target)) tutupFilter();
    if (tugasUi.menu !== null && !(e.target instanceof Element && e.target.closest(".action-menu"))) {
      tugasUi.menu = null;
    }
  }

  function tekanEsc(e) {
    if (e.key !== "Escape" || tugasUi.menu === null) return;
    const id = tugasUi.menu;
    tugasUi.menu = null;
    document.getElementById("task-action-trigger-" + id)?.focus();
  }

  function ubahCari(e) {
    cariTeks = e.currentTarget.value;
    tugasUi.query = cariTeks.trim().toLocaleLowerCase("id");
  }

  onDestroy(() => clearTimeout(timerTutup));
</script>

<svelte:document onclick={klikDokumen} onkeydown={tekanEsc} />

<div class="panel-toolbar proj-task-toolbar">
  <div class="proj-task-controls">
    <div class="proj-task-search-tools">
      <div class="project-filter" bind:this={pembungkusEl}>
        <button type="button" class={"icon-btn project-filter-trigger" + (tugasUi.filter !== "semua" ? " is-active" : "")}
          aria-label="Buka filter tugas" aria-expanded={String(filterAktif)} aria-controls="filterTugasProyek"
          bind:this={tombolFilterEl} onclick={klikTombolFilter}>
          <Ikon nama="filter" />
        </button>
        <div class="project-filter-panel proj-task-filter-panel" id="filterTugasProyek" role="group"
          aria-label="Filter tugas proyek" aria-hidden={filterAktif ? "false" : "true"}
          data-open={panelTerbuka ? "true" : "false"} hidden={!panelTerlihat} inert={!filterAktif}
          onkeydown={(e) => { if (e.key === "Escape") tutupFilter(true); }}>
          <div class="filter-field">
            <label for="filterTugasProyekStatus">Status</label>
            <select class="input" id="filterTugasProyekStatus" aria-label="Filter status tugas"
              bind:this={selectEl} value={tugasUi.filter}
              onchange={(e) => {
                tugasUi.filter = e.currentTarget.value;
              }}>
              <option value="semua">Semua tugas</option>
              <option value="belum_dimulai">Belum dikerjakan</option>
              <option value="sedang_dikerjakan">Sedang dikerjakan</option>
              <option value="selesai">Selesai</option>
              <option value="terlambat">Terlambat</option>
            </select>
          </div>
        </div>
      </div>
      <div class="search proj-task-search">
        <Ikon nama="search" />
        <input class="input" type="search" value={cariTeks} placeholder="Cari tugas atau PIC..."
          autocomplete="off" aria-label="Cari tugas atau PIC" oninput={ubahCari} />
      </div>
    </div>
    <div class="view-seg" role="group" aria-label="Mode tampilan tugas">
      {#each tampilanPilihan as p (p.kunci)}
        <button type="button" class="view-seg-btn" title={p.judul} aria-pressed={String(tugasUi.view === p.kunci)}
          onclick={() => aturTampilan(p.kunci)}><Ikon nama={p.ikon} /><span>{p.label}</span></button>
      {/each}
    </div>
  </div>
  <div class="proj-task-actions">
    {#if ketua && !arsip}
      <button type="button" class="btn btn-secondary btn-sm btn-ai-assist" id="btnBantuBagiTugas"
        title="Asisten pembagian tugas otomatis berbasis AI"
        onclick={() => bukaDialogAiTugas()}><Ikon nama="sparkles" />Bantu bagi tugas</button>
      <button type="button" class="btn btn-primary btn-sm" onclick={() => bukaDialogTugas(null)}>
        <Ikon nama="plus" />Tambah tugas
      </button>
    {/if}
  </div>
</div>

<div class="proj-task-results">
  {#if tugasTampil.length}
    {#if tugasUi.view === "roadmap" && KomponenRoadmap}
      <KomponenRoadmap tugas={tugasTampil} />
    {:else if tugasUi.view === "kanban" && KomponenKanban}
      <KomponenKanban tugas={tugasTampil} />
    {:else if tugasUi.view === "tabel"}
      <TabelTugas tugas={tugasTampil} />
    {:else if galatTampilan[tugasUi.view]}
      <div class="alert alert-error">
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#alert-circle"/></svg>
        <p>Gagal memuat tampilan ini. Periksa koneksi lalu coba lagi.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={() => cobaLagiTampilan(tugasUi.view)}>Coba lagi</button>
      </div>
    {:else}
      <div class="skeleton-list" aria-hidden="true">
        {#each [1, 2, 3] as item (item)}<span class="skeleton"></span>{/each}
      </div>
    {/if}
  {:else}
    <div class="panel">
      <Kosong ikon={proyekShell.tugas.length ? "search" : "file-text"} teks={pesanKosong} />
    </div>
  {/if}
</div>
