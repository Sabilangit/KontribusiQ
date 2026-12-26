<script>
  import { onMount, tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import {
    ind,
    resetIndividu,
    muat,
    muatSaranMataKuliah,
    ubahStatusTugas,
    toggleSelesai,
    hapusTugas,
    toggleSubtugasInline,
    bukaDialogTambah,
    bukaDialogEdit,
  } from "./individu.svelte.js";
  import {
    FILTER,
    KOLOM_KANBAN,
    LABEL_PENGULANGAN,
    LABEL_PRIORITAS,
    LABEL_STATUS,
    VIEW_KEY,
    bangunEventIcs,
    formatCountdown,
    statusKalender,
    tautanAman,
    tgl,
    urutkan,
  } from "./individu-utils.js";

  const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
  const HARI_SINGKAT = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];

  const params = new URLSearchParams(typeof window === "undefined" ? "" : location.search);
  const statusAwal = params.get("status");
  const sekarang = new Date();
  const hariIniLokal = `${sekarang.getFullYear()}-${String(sekarang.getMonth() + 1).padStart(2, "0")}-${String(sekarang.getDate()).padStart(2, "0")}`;

  // Membersihkan sisa data halaman sebelumnya sebelum data baru dimuat.
  resetIndividu();

  function bacaView() {
    if (typeof window === "undefined") return "tabel";
    try {
      return localStorage.getItem(VIEW_KEY) === "kanban" ? "kanban" : "tabel";
    } catch {
      return "tabel";
    }
  }

  let navigasiPeran = $state("");
  let statusFilter = $state(FILTER.some((f) => f.key === statusAwal) ? statusAwal : "semua");
  let prioritasFilter = $state("semua");
  let urutan = $state("deadline_asc");
  let cari = $state("");
  let view = $state(bacaView());

  let filterTerbuka = $state(false);
  let filterTampil = $state(false);
  let filterAnimasi = $state(false);
  let filterBox;
  let filterTimer = null;

  let menuId = $state(null);
  let menuTerbuka = $state(false);
  let menuAnimasi = $state(false);
  let menuTimer = null;

  let dragId = $state(null);
  let dropKey = $state(null);

  let calTahun = $state(sekarang.getFullYear());
  let calBulan = $state(sekarang.getMonth());
  let calPilih = $state(null);
  let calTerbuka = $state(typeof window === "undefined" ? true : window.innerWidth >= 768);
  let kalenderSinkron = false;
  let kpiSudahAnimasi = false;

  const q = $derived(cari.trim().toLowerCase());
  const filterAktif = $derived(statusFilter !== "semua" || prioritasFilter !== "semua" || urutan !== "deadline_asc");
  const hariIniIso = $derived(ind.hariIni || hariIniLokal);

  const statusHitung = $derived(FILTER.map((f) => ({ ...f, jumlah: ind.tasks.filter(f.uji).length })));

  const daftarTampil = $derived.by(() => {
    const uji = FILTER.find((f) => f.key === statusFilter)?.uji ?? (() => true);
    const hasil = ind.tasks.filter((t) => {
      if (!uji(t)) return false;
      if (prioritasFilter !== "semua" && t.prioritas !== prioritasFilter) return false;
      if (q) {
        const hay = `${t.judul} ${t.mata_kuliah || ""} ${t.deskripsi || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return urutkan(hasil, urutan);
  });

  const kolomKanban = $derived(
    KOLOM_KANBAN.map((kol) => ({ ...kol, daftar: daftarTampil.filter((t) => t.status === kol.kunci) }))
  );

  const kpi = $derived.by(() => {
    const semua = ind.tasks;
    const r = ind.summary || {
      total: semua.length,
      belum_dikerjakan: semua.filter((t) => t.status === "belum_dikerjakan").length,
      sedang_dikerjakan: semua.filter((t) => t.status === "sedang_dikerjakan").length,
      selesai: semua.filter((t) => t.status === "selesai").length,
      terlambat: semua.filter((t) => t.is_terlambat).length,
      segera: semua.filter((t) => t.is_segera).length,
    };
    return [
      { key: "total", label: "Total tugas", ikon: "clipboard-list", nilai: r.total, tone: "" },
      { key: "belum", label: "Belum dikerjakan", ikon: "clock", nilai: r.belum_dikerjakan, tone: "" },
      { key: "sedang", label: "Sedang dikerjakan", ikon: "file-text", nilai: r.sedang_dikerjakan, tone: "" },
      { key: "selesai", label: "Selesai", ikon: "check-circle", nilai: r.selesai, tone: "success" },
      { key: "terlambat", label: "Terlambat", ikon: "alert-triangle", nilai: r.terlambat, tone: r.terlambat > 0 ? "alert" : "" },
      { key: "segera", label: "Segera (≤3 hari)", ikon: "bell", nilai: r.segera, tone: r.segera > 0 ? "warn" : "" },
    ];
  });

  // Tugas per tanggal deadline untuk kalender.
  const perTanggal = $derived.by(() => {
    const peta = new SvelteMap();
    for (const t of ind.tasks) {
      if (!t.deadline_tanggal) continue;
      if (!peta.has(t.deadline_tanggal)) peta.set(t.deadline_tanggal, []);
      peta.get(t.deadline_tanggal).push(t);
    }
    return peta;
  });

  const hariKalender = $derived.by(() => {
    const awal = new Date(Date.UTC(calTahun, calBulan, 1));
    const offset = (awal.getUTCDay() + 6) % 7;
    const jumlah = new Date(Date.UTC(calTahun, calBulan + 1, 0)).getUTCDate();
    const sel = [];
    for (let i = 0; i < offset; i++) sel.push({ key: `kosong-${i}`, kosong: true });
    for (let d = 1; d <= jumlah; d++) {
      const iso = `${calTahun}-${String(calBulan + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      sel.push({ key: iso, kosong: false, day: d, iso, list: perTanggal.get(iso) || [] });
    }
    return sel;
  });

  const agenda = $derived(
    calPilih
      ? perTanggal.get(calPilih) || []
      : ind.tasks
          .filter((t) => t.status !== "selesai" && (t.is_terlambat || t.sisa_hari <= 7))
          .slice(0, 5)
  );

  const agendaJudul = $derived(calPilih ? `Deadline ${tgl(calPilih)}` : "Deadline terdekat (7 hari & terlambat)");

  // Server menentukan bulan awal kalender lewat hari_ini; sinkronisasi hanya dilakukan sekali.
  $effect(() => {
    if (ind.hariIni && !kalenderSinkron) {
      kalenderSinkron = true;
      const [y, m] = ind.hariIni.split("-").map(Number);
      if (y && m) {
        calTahun = y;
        calBulan = m - 1;
      }
    }
  });

  function gantiBulan(selisih) {
    const d = new Date(Date.UTC(calTahun, calBulan + selisih, 1));
    calTahun = d.getUTCFullYear();
    calBulan = d.getUTCMonth();
  }

  function keHariIni() {
    const [y, m] = hariIniIso.split("-").map(Number);
    calTahun = y;
    calBulan = m - 1;
    calPilih = null;
  }

  function pilihTanggal(iso) {
    calPilih = calPilih === iso ? null : iso;
  }

  function ringkasAgenda(t) {
    const cd = formatCountdown(t);
    return [t.mata_kuliah || null, tgl(t.deadline_tanggal) + (t.deadline_waktu ? ` · ${t.deadline_waktu}` : ""), cd.teks]
      .filter(Boolean)
      .join(" · ");
  }

  function selesaiCount(t) {
    return (t.subtugas || []).filter((s) => s.selesai).length;
  }

  function kelasBaris(t) {
    if (t.status === "selesai") return "row-done";
    if (t.is_terlambat) return "row-late";
    if (t.is_segera) return "row-soon";
    return "";
  }

  function kelasKartu(t) {
    return "ind-card" + (t.status === "selesai" ? " is-done" : t.is_terlambat ? " is-late" : t.is_segera ? " is-soon" : "");
  }

  function aturView(v) {
    view = v;
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  }

  function resetFilter() {
    statusFilter = "semua";
    prioritasFilter = "semua";
    urutan = "deadline_asc";
    cari = "";
  }

  // Panel filter: buka dan tutup dengan animasi, lalu sembunyikan setelah transisi selesai.
  function bukaFilter() {
    clearTimeout(filterTimer);
    filterTampil = true;
    filterTerbuka = true;
    filterAnimasi = false;
    requestAnimationFrame(() => {
      filterAnimasi = true;
    });
    requestAnimationFrame(() => {
      (filterBox?.querySelector("#pillsStatus [aria-pressed='true']") || filterBox?.querySelector("#filterPrioritas"))?.focus();
    });
  }

  function tutupFilter(kembalikanFokus = false) {
    clearTimeout(filterTimer);
    filterTerbuka = false;
    filterAnimasi = false;
    filterTimer = setTimeout(() => {
      if (!filterTerbuka) filterTampil = false;
    }, 180);
    if (kembalikanFokus) filterBox?.querySelector("#btnFilter")?.focus();
  }

  function toggleFilter() {
    if (filterTerbuka) tutupFilter();
    else bukaFilter();
  }

  // Menu aksi per baris tabel. Hanya satu menu yang terbuka pada satu waktu.
  function bukaMenu(id) {
    clearTimeout(menuTimer);
    menuId = id;
    menuTerbuka = true;
    menuAnimasi = false;
    requestAnimationFrame(() => {
      if (menuId === id) menuAnimasi = true;
    });
    tick().then(() => document.querySelector(`#task-actions-${id} .action-menu-item`)?.focus());
  }

  function tutupMenu(kembalikanFokus = false) {
    const id = menuId;
    if (id === null) return;
    clearTimeout(menuTimer);
    menuTerbuka = false;
    menuAnimasi = false;
    menuTimer = setTimeout(() => {
      if (!menuTerbuka) menuId = null;
    }, 160);
    if (kembalikanFokus) document.getElementById(`task-action-trigger-${id}`)?.focus();
  }

  function toggleMenu(id) {
    if (menuId === id && menuTerbuka) tutupMenu();
    else bukaMenu(id);
  }

  function onDokumenKlik(event) {
    if (filterTerbuka && !event.target.closest(".project-filter")) tutupFilter();
    if (menuTerbuka && !event.target.closest(".task-action-menu")) tutupMenu();
  }

  function onDokumenTombol(event) {
    if (event.key !== "Escape") return;
    if (menuTerbuka) tutupMenu(true);
  }

  function mulaiSeret(event, t) {
    dragId = t.id;
    if (event.dataTransfer) {
      event.dataTransfer.effectAllowed = "move";
      event.dataTransfer.setData("text/plain", String(t.id));
    }
  }

  function selesaiSeret() {
    dragId = null;
    dropKey = null;
  }

  function jatuhkan(event, kol) {
    event.preventDefault();
    dropKey = null;
    const id = dragId ?? Number(event.dataTransfer?.getData("text/plain"));
    const target = ind.tasks.find((item) => item.id === Number(id));
    if (target && target.status !== kol.kunci) ubahStatusTugas(target, kol.kunci);
  }

  function ekspor() {
    const aktif = ind.tasks.filter((t) => t.status !== "selesai" && t.deadline_tanggal);
    if (!aktif.length) {
      getRuntimeApi("UI").toast("Tidak ada tugas individu aktif dengan deadline untuk diekspor.", "info");
      return;
    }
    const events = bangunEventIcs(aktif);
    const komponen = getRuntimeApi("K");
    if (typeof komponen.eksporIcs === "function") {
      komponen.eksporIcs("tugas-individu-kontribusiq.ics", events);
      getRuntimeApi("UI").toast(`${events.length} jadwal deadline diekspor ke file .ics.`, "success");
    }
  }

  // Angka KPI dihitung naik sekali saat pertama tampil, lalu hanya diperbarui.
  function angkaKpi(node, nilai) {
    if (!kpiSudahAnimasi && Number.isInteger(Number(nilai))) {
      getRuntimeApi("UI").hitungAngka(node, Number(nilai));
    } else {
      node.textContent = String(nilai);
    }
    queueMicrotask(() => {
      kpiSudahAnimasi = true;
    });
    return {
      update(v) {
        node.textContent = String(v);
      },
    };
  }

  async function muatAwal() {
    try {
      const user = await getRuntimeApi("Topbar").pasang({ aktif: "tugas-individu" });
      if (user.role !== "mahasiswa") {
        location.replace("/dashboard");
        return;
      }
      navigasiPeran = user.peranNavigasi;
      await Promise.all([muat(), muatSaranMataKuliah()]);
      if (params.get("action") === "add") bukaDialogTambah();
    } catch (e) {
      ind.loading = false;
      ind.loadError = "Tugas individu gagal dimuat: " + e.message;
    }
  }

  onMount(() => {
    void muatAwal();
    return () => {
      clearTimeout(filterTimer);
      clearTimeout(menuTimer);
    };
  });
</script>

<svelte:document onclick={onDokumenKlik} onkeydown={onDokumenTombol} />

<nav class="crumbs" aria-label="Breadcrumb">
  <span id="crumbRuang">{navigasiPeran === "ketua" ? "Ruang Ketua / Mahasiswa" : "Ruang mahasiswa"}</span><span aria-hidden="true">/</span><span aria-current="page">Tugas Individu</span>
</nav>

<div class="head-row head-row-individu">
  <div>
    <h1 class="dash-title">Tugas individu.</h1>
    <p class="dash-lead">Catat, atur tenggat, dan pantau tugas akademik pribadimu secara mandiri.</p>
  </div>
  <div class="head-actions-individu">
    <button class="btn btn-secondary btn-sm" id="btnEksporIcs" type="button" onclick={ekspor}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#download"/></svg>Ekspor .ics
    </button>
    <button class="btn btn-primary" id="btnTambahTugas" type="button" onclick={bukaDialogTambah}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#plus"/></svg>Tambah tugas
    </button>
  </div>
</div>

<div id="statusMuat" role="status">
  {#if ind.loadError}
    <div class="alert alert-error">
      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-circle"/></svg>
      <p>{ind.loadError}</p>
      <button class="btn btn-secondary btn-sm" type="button" onclick={() => muat()}>Coba lagi</button>
    </div>
  {/if}
</div>

<dl class="kpis kpis-individu" id="kpis" aria-label="Ringkasan tugas individu">
  {#if ind.loaded}
    {#each kpi as k (k.key)}
      <div class="kpi {k.tone ? 'kpi-' + k.tone : ''}">
        <div class="kpi-top">
          <dt>{k.label}</dt>
          <span class="kpi-ico" aria-hidden="true"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#{k.ikon}"/></svg></span>
        </div>
        <dd use:angkaKpi={k.nilai}></dd>
      </div>
    {/each}
  {/if}
</dl>

<section class="panel cal-panel" id="kalenderDeadline" aria-label="Kalender deadline tugas individu" hidden={ind.tasks.length === 0}>
  <div class="cal-toggle-bar">
    <span class="cal-toggle-title">
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#calendar"/></svg>
      Kalender &amp; deadline terdekat
    </span>
    <button class="btn btn-quiet btn-sm" type="button" aria-expanded={calTerbuka} onclick={() => (calTerbuka = !calTerbuka)}>
      {calTerbuka ? "Sembunyikan kalender" : "Tampilkan kalender"}
    </button>
  </div>
  {#if calTerbuka}
  <div class="cal-grid-wrap">
    <div class="cal-box">
      <div class="cal-head">
        <strong>{NAMA_BULAN[calBulan]} {calTahun}</strong>
        <div class="cal-nav">
          <button class="btn btn-quiet btn-sm" type="button" onclick={keHariIni}>Hari ini</button>
          <button class="icon-btn" type="button" aria-label="Bulan sebelumnya" onclick={() => gantiBulan(-1)}>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-left"/></svg>
          </button>
          <button class="icon-btn" type="button" aria-label="Bulan berikutnya" onclick={() => gantiBulan(1)}>
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#chevron-right"/></svg>
          </button>
        </div>
      </div>
      <div class="cal-weekdays" aria-hidden="true">
        {#each HARI_SINGKAT as hari (hari)}<span>{hari}</span>{/each}
      </div>
      <div class="cal-days">
        {#each hariKalender as hari (hari.key)}
          {#if hari.kosong}
            <span class="cal-day is-empty" aria-hidden="true"></span>
          {:else}
            <button
              type="button"
              class="cal-day"
              class:is-today={hari.iso === hariIniIso}
              class:is-selected={calPilih === hari.iso}
              aria-label={`${hari.day} ${NAMA_BULAN[calBulan]} ${calTahun}${hari.list.length ? `, ${hari.list.length} tugas individu` : ""}`}
              aria-pressed={calPilih === hari.iso}
              onclick={() => pilihTanggal(hari.iso)}
            >
              {hari.day}
              <span class="cal-dots" aria-hidden="true">
                {#each hari.list.slice(0, 3) as t, index (`${hari.iso}-${t.id}-${index}`)}
                  <span class="cal-dot cal-dot-{statusKalender(t)}"></span>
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
        <h2>{agendaJudul}</h2>
        {#if calPilih}
          <button class="btn btn-quiet btn-sm" type="button" onclick={() => { calPilih = null; }}>Lihat terdekat</button>
        {/if}
      </div>
      {#if agenda.length}
        <div class="cal-agenda-list">
          {#each agenda as t (t.id)}
            {@const st = statusKalender(t)}
            {@const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang}
            <button type="button" class="cal-task cal-task-{st}" aria-label={`Ubah tugas individu ${t.judul}`} onclick={() => bukaDialogEdit(t)}>
              <div class="cal-task-info">
                <strong>{t.judul}</strong>
                <small>{ringkasAgenda(t)}</small>
              </div>
              <span class="badge {prio.kelas}">{prio.label}</span>
            </button>
          {/each}
        </div>
      {:else}
        <p class="muted">{calPilih ? "Tidak ada deadline tugas individu di tanggal ini." : "Tidak ada tugas individu yang terlambat atau jatuh tempo dalam 7 hari ke depan."}</p>
      {/if}
    </div>
  </div>
  {/if}
</section>

<div class="toolbar">
  <div class="project-filter" bind:this={filterBox}>
    <button
      class:is-active={filterAktif}
      class="icon-btn project-filter-trigger"
      id="btnFilter"
      type="button"
      aria-label={filterAktif ? "Filter tugas aktif" : "Buka filter tugas"}
      aria-expanded={filterTerbuka}
      aria-controls="panelFilter"
      onclick={toggleFilter}
    >
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter"/></svg>
    </button>
    <div
      class="project-filter-panel"
      id="panelFilter"
      role="group"
      aria-label="Filter tugas individu"
      aria-hidden={!filterTerbuka}
      data-open={filterAnimasi ? "true" : "false"}
      hidden={!filterTampil}
      inert={!filterTerbuka}
      onkeydown={(e) => { if (e.key === "Escape") tutupFilter(true); }}
    >
      <div class="filter-pills" id="pillsStatus" role="group" aria-label="Filter berdasarkan status">
        {#each statusHitung as f (f.key)}
          <button type="button" class="pill filter-choice" aria-pressed={statusFilter === f.key} onclick={() => { statusFilter = f.key; }}>
            <span class="filter-choice-label">{f.label}</span><span class="filter-choice-count">{f.jumlah}</span>
          </button>
        {/each}
      </div>
      <div class="filter-field">
        <label for="filterPrioritas">Prioritas</label>
        <select class="input" id="filterPrioritas" aria-label="Filter prioritas" bind:value={prioritasFilter}>
          <option value="semua">Semua prioritas</option>
          <option value="tinggi">Prioritas tinggi</option>
          <option value="sedang">Prioritas sedang</option>
          <option value="rendah">Prioritas rendah</option>
        </select>
      </div>
      <div class="filter-field">
        <label for="urutkan">Urutkan</label>
        <select class="input" id="urutkan" aria-label="Urutkan tugas" bind:value={urutan}>
          <option value="deadline_asc">Deadline terdekat</option>
          <option value="created_desc">Terbaru dibuat</option>
          <option value="created_asc">Terlama dibuat</option>
        </select>
      </div>
    </div>
  </div>
  <div class="search">
    <label class="sr-only" for="cari">Cari tugas individu</label>
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
    <input class="input" id="cari" type="search" placeholder="Cari judul, mata kuliah, atau catatan..." autocomplete="off" bind:value={cari}>
  </div>
  <div class="view-seg" role="group" aria-label="Tampilan daftar tugas">
    <button class="view-seg-btn" id="btnViewTabel" type="button" aria-pressed={view === "tabel"} onclick={() => aturView("tabel")}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#table"/></svg>Tabel
    </button>
    <button class="view-seg-btn" id="btnViewKanban" type="button" aria-pressed={view === "kanban"} onclick={() => aturView("kanban")}>
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#folder-kanban"/></svg>Kanban
    </button>
  </div>
</div>

<section class="panel table-panel individual-task-panel" aria-label="Daftar tugas individu">
  <div id="daftar">
    {#if !ind.tasks.length}
      {#if ind.loading}
        <div class="panel-body">
          <div class="skeleton-list" aria-hidden="true">
            {#each [1, 2, 3, 4] as n (n)}<span class="skeleton"></span>{/each}
          </div>
        </div>
      {:else if !ind.loadError}
        <div class="empty">
          <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#check-square"/></svg>
          <p>Belum ada tugas individu. Mulai catat tugas pribadimu agar tenggat selalu terpantau.</p>
          <button class="btn btn-primary btn-sm" type="button" onclick={bukaDialogTambah}>
            <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#plus"/></svg>Tambah tugas pertama
          </button>
        </div>
      {/if}
    {:else if !daftarTampil.length}
      <div class="empty">
        <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#search"/></svg>
        <p>Tidak ada tugas individu yang cocok dengan filter atau kata kunci.</p>
        <button class="btn btn-secondary btn-sm" type="button" onclick={resetFilter}>Reset filter</button>
      </div>
    {:else if view === "kanban"}
      <div class="ind-kanban">
        {#each kolomKanban as kol (kol.kunci)}
          <section
            class="ind-kanban-col"
            class:is-drop-target={dropKey === kol.kunci}
            aria-label="Kolom {kol.judul}"
            ondragover={(e) => { e.preventDefault(); dropKey = kol.kunci; }}
            ondragleave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) dropKey = null; }}
            ondrop={(e) => jatuhkan(e, kol)}
          >
            <div class="ind-kanban-head">
              <h3>{kol.judul}</h3>
              <span class="badge">{kol.daftar.length}</span>
            </div>
            <div class="ind-kanban-body">
              {#if !kol.daftar.length}
                <p class="ind-kanban-empty">Tarik kartu ke sini atau belum ada tugas.</p>
              {:else}
                {#each kol.daftar as t (t.id)}
                  {@const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang}
                  {@const cd = formatCountdown(t)}
                  {@const subList = Array.isArray(t.subtugas) ? t.subtugas : []}
                  <article
                    class={kelasKartu(t)}
                    class:is-dragging={dragId === t.id}
                    draggable="true"
                    data-task-id={t.id}
                    ondragstart={(e) => mulaiSeret(e, t)}
                    ondragend={selesaiSeret}
                  >
                    <div class="ind-card-top">
                      <span class="ind-card-title">{t.judul}</span>
                      <span class="badge {prio.kelas}">{prio.label}</span>
                    </div>
                    <div class="ind-card-tags">
                      {#if t.mata_kuliah}<span class="individu-course">{t.mata_kuliah}</span>{/if}
                      {#if LABEL_PENGULANGAN[t.pengulangan]}
                        <span class="badge badge-primary"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#history"/></svg>{LABEL_PENGULANGAN[t.pengulangan]}</span>
                      {/if}
                      {#if subList.length}<span class="badge">{selesaiCount(t)}/{subList.length} langkah</span>{/if}
                    </div>
                    <div>
                      <div class="deadline-main">
                        {tgl(t.deadline_tanggal)}{#if t.deadline_waktu}<span class="deadline-time"> · {t.deadline_waktu}</span>{/if}
                      </div>
                      <span class="due {cd.kelas}"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#{cd.ikon}"/></svg>{cd.teks}</span>
                    </div>
                    <div class="ind-card-foot">
                      <button
                        type="button"
                        class="btn btn-quiet btn-sm"
                        aria-label="{kol.nextLabel} {t.judul}"
                        disabled={ind.busy[`status-${t.id}`]}
                        aria-busy={ind.busy[`status-${t.id}`] ? "true" : undefined}
                        onclick={() => ubahStatusTugas(t, kol.next)}
                      >{kol.nextLabel}</button>
                      <button type="button" class="btn btn-quiet btn-sm" onclick={() => bukaDialogEdit(t)}>Ubah</button>
                    </div>
                  </article>
                {/each}
              {/if}
            </div>
          </section>
        {/each}
      </div>
    {:else}
      <table class="table">
        <thead>
          <tr>
            <th scope="col">Tugas</th>
            <th scope="col">Deadline</th>
            <th scope="col">Prioritas</th>
            <th scope="col">Status</th>
            <th scope="col" aria-label="Tindakan"></th>
          </tr>
        </thead>
        <tbody>
          {#each daftarTampil as t (t.id)}
            {@const prio = LABEL_PRIORITAS[t.prioritas] || LABEL_PRIORITAS.sedang}
            {@const stEfektif = LABEL_STATUS[t.status_efektif] || LABEL_STATUS.belum_dikerjakan}
            {@const stAsli = LABEL_STATUS[t.status] || LABEL_STATUS.belum_dikerjakan}
            {@const cd = formatCountdown(t)}
            {@const subList = Array.isArray(t.subtugas) ? t.subtugas : []}
            {@const menuBuka = menuId === t.id && menuTerbuka}
            <tr class={kelasBaris(t)}>
              <th scope="row" class="cell-nama">
                <div class="individu-title">
                  <strong>{t.judul}</strong>
                  {#if t.mata_kuliah}<span class="individu-course">{t.mata_kuliah}</span>{/if}
                  {#if LABEL_PENGULANGAN[t.pengulangan]}
                    <span class="badge badge-primary"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#history"/></svg>{LABEL_PENGULANGAN[t.pengulangan]}</span>
                  {/if}
                </div>
                {#if t.deskripsi}<p class="individu-desc">{t.deskripsi}</p>{/if}
                {#if tautanAman(t)}
                  <div class="individu-extras">
                    <a class="individu-link" href={t.tautan_url} target="_blank" rel="noopener noreferrer">
                      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#arrow-right"/></svg>Buka tautan referensi
                    </a>
                  </div>
                {/if}
                {#if subList.length}
                  <details class="subtask-details">
                    <summary class:is-complete={selesaiCount(t) === subList.length}>
                      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#check-square"/></svg>{selesaiCount(t)}/{subList.length} langkah
                    </summary>
                    <ul class="subtask-inline-list">
                      {#each subList as s (s.id)}
                        <li class="subtask-inline-item" class:is-checked={s.selesai}>
                          <input
                            type="checkbox"
                            aria-label="Langkah {s.teks}"
                            checked={Boolean(s.selesai)}
                            disabled={ind.busy[`sub-${t.id}-${s.id}`]}
                            onchange={(e) => toggleSubtugasInline(t, s.id, e.currentTarget.checked, e.currentTarget)}
                          />
                          <span>{s.teks}</span>
                        </li>
                      {/each}
                    </ul>
                  </details>
                {/if}
              </th>
              <td data-label="Deadline">
                <div>
                  <div class="deadline-main">
                    {tgl(t.deadline_tanggal)}{#if t.deadline_waktu}<span class="deadline-time"> · {t.deadline_waktu}</span>{/if}
                  </div>
                  <span class="due {cd.kelas}"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#{cd.ikon}"/></svg>{cd.teks}</span>
                </div>
              </td>
              <td data-label="Prioritas"><span class="badge {prio.kelas}">{prio.label}</span></td>
              <td data-label="Status">
                <div class="status-stack">
                  <span class="badge {stEfektif.kelas}">
                    {#if stEfektif.ikon}<svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#{stEfektif.ikon}"/></svg>{/if}{stEfektif.label}
                  </span>
                  {#if t.is_terlambat}<span class="status-sub">{stAsli.label}</span>{/if}
                </div>
              </td>
              <td class="cell-aksi">
                <div class="action-menu task-action-menu">
                  <button
                    type="button"
                    id="task-action-trigger-{t.id}"
                    class="icon-btn task-action-trigger"
                    aria-label="Aksi tugas {t.judul}"
                    aria-haspopup="menu"
                    aria-expanded={menuBuka}
                    aria-controls="task-actions-{t.id}"
                    onclick={() => toggleMenu(t.id)}
                  >
                    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#more-vertical"/></svg>
                  </button>
                  <div
                    id="task-actions-{t.id}"
                    class="action-menu-pop"
                    role="menu"
                    aria-labelledby="task-action-trigger-{t.id}"
                    aria-hidden={!menuBuka}
                    data-open={menuId === t.id && menuAnimasi ? "true" : "false"}
                    hidden={menuId !== t.id}
                    inert={!menuBuka}
                  >
                    <button
                      type="button"
                      role="menuitem"
                      class="action-menu-item"
                      disabled={ind.busy[`status-${t.id}`]}
                      onclick={() => { tutupMenu(); toggleSelesai(t); }}
                    >
                      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#{t.status === 'selesai' ? 'history' : 'check'}"/></svg>
                      <span class="action-menu-lbl">{t.status === "selesai" ? "Buka lagi" : "Selesaikan"}</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="action-menu-item"
                      onclick={() => { tutupMenu(); bukaDialogEdit(t); }}
                    >
                      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#settings"/></svg>
                      <span class="action-menu-lbl">Ubah</span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      class="action-menu-item is-danger"
                      disabled={ind.busy[`hapus-${t.id}`]}
                      onclick={() => { tutupMenu(); hapusTugas(t); }}
                    >
                      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#x"/></svg>
                      <span class="action-menu-lbl">Hapus</span>
                    </button>
                  </div>
                </div>
              </td>
            </tr>
          {/each}
        </tbody>
      </table>
    {/if}
  </div>
</section>
<p class="hasil-info" id="hasil" aria-live="polite">
  {ind.tasks.length ? `Menampilkan ${daftarTampil.length} dari ${ind.tasks.length} tugas individu` : ""}
</p>
