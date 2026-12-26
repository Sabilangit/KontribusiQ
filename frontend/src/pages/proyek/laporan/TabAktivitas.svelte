<script>
  import { untrack } from "svelte";
  import { api, emitUtEvent } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import Galat from "./Galat.svelte";
  import GrafikAktivitas from "./GrafikAktivitas.svelte";
  import Kosong from "./Kosong.svelte";
  import Skeleton from "./Skeleton.svelte";
  import UnduhLaporan from "./UnduhLaporan.svelte";
  import {
    JUMLAH_AKTIVITAS,
    LABEL_JENIS,
    formatHariAktivitas,
    inisialNama,
    klampPersen,
    tautanBuktiAman,
    teksAktivitas,
  } from "./laporan-util.js";

  // Isi tab Aktivitas: ringkasan KPI, grafik SVG tren & distribusi anggota, filter, dan timeline terkelompok per tanggal.
  let { aktif = false } = $props();

  let status = $state("memuat");
  let galat = $state("");
  let semua = $state([]);
  let anggotaProyek = $state([]);
  let tampil = $state(JUMLAH_AKTIVITAS);
  let versi = $state(0);
  let filterJenis = $state("semua");
  let filterAnggota = $state("semua");
  let kataKunci = $state("");
  let kunciMuat = null;
  let nomorMuat = 0;

  const daftarAktor = $derived.by(() => {
    const namaMap = Object.create(null);
    for (const m of anggotaProyek) if (m?.nama) namaMap[m.nama] = true;
    for (const a of semua) {
      if (a.oleh) namaMap[a.oleh] = true;
      else if (a.anggota_nama) namaMap[a.anggota_nama] = true;
    }
    return Object.keys(namaMap).sort((a, b) => a.localeCompare(b, "id"));
  });

  const hitungJenis = $derived.by(() => {
    const c = { semua: semua.length, progres: 0, tugas: 0, anggota: 0 };
    for (const a of semua) if (a.jenis in c) c[a.jenis]++;
    return c;
  });

  const tersaring = $derived.by(() => {
    const q = kataKunci.trim().toLowerCase();
    return semua.filter((a) => {
      if (filterJenis !== "semua" && a.jenis !== filterJenis) return false;
      const aktor = a.oleh || a.anggota_nama || "";
      if (filterAnggota !== "semua" && aktor !== filterAnggota) return false;
      if (q) {
        const hay = `${aktor} ${a.tugas || ""} ${a.ringkas || ""} ${a.catatan || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  const terlihat = $derived(tersaring.slice(0, tampil));
  const sisa = $derived(tersaring.length - tampil);

  const kelompokTanggal = $derived.by(() => {
    const groups = [];
    const byKey = Object.create(null);
    for (const item of terlihat) {
      const info = formatHariAktivitas(item.waktu);
      let g = byKey[info.key];
      if (!g) {
        g = { key: info.key, label: info.label, items: [] };
        byKey[info.key] = g;
        groups.push(g);
      }
      g.items.push({ ...item, _jam: info.jam });
    }
    return groups;
  });

  const filterAktif = $derived(filterJenis !== "semua" || filterAnggota !== "semua" || Boolean(kataKunci.trim()));

  function resetFilter() {
    filterJenis = "semua";
    filterAnggota = "semua";
    kataKunci = "";
    tampil = JUMLAH_AKTIVITAS;
  }

  function badgeJenisClass(jenis) {
    if (jenis === "progres") return "badge-primary";
    if (jenis === "tugas") return "badge-success";
    if (jenis === "anggota") return "badge-warning";
    return "";
  }

  $effect(() => {
    const kunci = `${proyekShell.generasi}:${versi}`;
    if (!aktif || kunci === kunciMuat) return;
    kunciMuat = kunci;
    untrack(() => muat());
  });

  async function muat() {
    const nomor = ++nomorMuat;
    status = "memuat";
    try {
      const lap = await api(`/api/projects/${proyekShell.id}/report`);
      if (nomor !== nomorMuat) return;
      semua = Array.isArray(lap.aktivitas) ? lap.aktivitas : [];
      anggotaProyek = Array.isArray(lap.kontribusi?.anggota) ? lap.kontribusi.anggota : [];
      tampil = JUMLAH_AKTIVITAS;
      status = "siap";
      emitUtEvent({ kind: "ui", action: "view_activity" });
    } catch (e) {
      if (nomor !== nomorMuat) return;
      galat = e.message;
      status = "galat";
    }
  }
</script>

<div class="panel-toolbar proj-report-toolbar">
  <UnduhLaporan id={proyekShell.id} />
</div>
<p class="panel-intro">
  Mencatat progres yang dikirim, perubahan tugas, dan anggota yang bergabung. Penilaian rekan tidak dicatat per orang.
</p>

{#if status === "memuat"}
  <Skeleton jumlah={4} />
{:else if status === "galat"}
  <Galat pesan={galat} onUlang={() => (versi += 1)} />
{:else if !semua.length}
  <div class="panel">
    <Kosong ikon="clock" teks="Belum ada aktivitas." />
  </div>
{:else}
  <GrafikAktivitas aktivitas={semua} anggota={anggotaProyek} />

  <section class="panel act-feed-panel" aria-label="Riwayat aktivitas proyek">
    <div class="act-toolbar">
      <div class="act-pills" role="group" aria-label="Filter jenis aktivitas">
        {#each [
          ["semua", "Semua"],
          ["progres", "Progres"],
          ["tugas", "Tugas"],
          ["anggota", "Anggota"],
        ] as [kunci, label] (kunci)}
          <button
            type="button"
            class="pill act-pill"
            aria-pressed={String(filterJenis === kunci)}
            onclick={() => {
              filterJenis = kunci;
              tampil = JUMLAH_AKTIVITAS;
            }}
          >
            {label} <span class="tnum">({hitungJenis[kunci]})</span>
          </button>
        {/each}
      </div>

      <div class="act-toolbar-controls">
        <div class="act-search">
          <label class="sr-only" for="cariAktivitas">Cari aktivitas</label>
          <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#search"/></svg>
          <input
            id="cariAktivitas"
            class="input act-search-input"
            type="search"
            placeholder="Cari tugas atau catatan..."
            bind:value={kataKunci}
            oninput={() => (tampil = JUMLAH_AKTIVITAS)}
          />
        </div>
        <label class="sr-only" for="filterAnggotaAktivitas">Filter anggota</label>
        <select
          id="filterAnggotaAktivitas"
          class="input act-member-select"
          bind:value={filterAnggota}
          onchange={() => (tampil = JUMLAH_AKTIVITAS)}
        >
          <option value="semua">Semua anggota</option>
          {#each daftarAktor as nama (nama)}
            <option value={nama}>{nama}</option>
          {/each}
        </select>
      </div>
    </div>

    {#if !tersaring.length}
      <div class="act-empty">
        <p>Tidak ada aktivitas yang cocok dengan filter saat ini.</p>
        {#if filterAktif}
          <button type="button" class="btn btn-secondary btn-sm" onclick={resetFilter}>Reset filter</button>
        {/if}
      </div>
    {:else}
      <div class="act-days">
        {#each kelompokTanggal as grup (grup.key)}
          <div class="act-day-group">
            <h3 class="act-day-head">{grup.label}</h3>
            <ol class="act-day-list">
              {#each grup.items as a, i (grup.key + "-" + i + "-" + a.waktu)}
                {@const aktor = a.oleh || a.anggota_nama || "Sistem"}
                {@const tautan = tautanBuktiAman(a.bukti_url)}
                <li class={"act-card is-" + (a.jenis || "lain")}>
                  <span class="act-card-dot" aria-hidden="true"></span>
                  <div class="act-card-head">
                    <div class="act-card-who">
                      <span class="avatar act-avatar" aria-hidden="true">{inisialNama(aktor)}</span>
                      <strong>{aktor}</strong>
                      <span class={"badge " + badgeJenisClass(a.jenis)}>{LABEL_JENIS[a.jenis] || a.jenis}</span>
                      {#if a.tugas}
                        <span class="act-task-ref">· {a.tugas}</span>
                      {/if}
                    </div>
                    <time class="act-time tnum">{a._jam}</time>
                  </div>

                  {#if a.jenis === "progres" && typeof a.persen === "number"}
                    {@const p = klampPersen(a.persen)}
                    <div class="act-progres-row">
                      <span class="badge badge-primary tnum">{p}%</span>
                      <div class="act-mini-track" aria-hidden="true">
                        <span class={"act-mini-fill" + (p >= 100 ? " done" : "")} style={`width: ${p}%`}></span>
                      </div>
                    </div>
                    {#if a.catatan}
                      <p class="act-card-body">{a.catatan}</p>
                    {/if}
                    {#if tautan || a.ada_screenshot}
                      <div class="act-chips">
                        {#if tautan}
                          <a class="act-chip act-chip-link" href={tautan.href} target="_blank" rel="noopener noreferrer">
                            <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#file-text"/></svg>
                            <span>{tautan.label}</span>
                            <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#arrow-right"/></svg>
                          </a>
                        {/if}
                        {#if a.ada_screenshot}
                          <span class="act-chip">
                            <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#camera"/></svg>
                            <span>Lampiran screenshot tersedia</span>
                          </span>
                        {/if}
                      </div>
                    {/if}
                  {:else if a.jenis === "tugas" && a.field}
                    {#if a.field === "dibuat"}
                      <p class="act-card-body">Membuat tugas: <strong>{a.nilai_baru || a.tugas}</strong></p>
                    {:else}
                      <div class="act-diff">
                        <span class="act-diff-label">Mengubah <strong>{a.field}</strong>:</span>
                        <span class="act-diff-old">{a.nilai_lama || "(kosong)"}</span>
                        <span class="act-diff-arrow" aria-hidden="true">→</span>
                        <span class="act-diff-new">{a.nilai_baru || "(kosong)"}</span>
                      </div>
                    {/if}
                  {:else}
                    <p class="act-card-body">{teksAktivitas(a)}</p>
                  {/if}
                </li>
              {/each}
            </ol>
          </div>
        {/each}
      </div>

      {#if tampil < tersaring.length}
        <div class="timeline-lagi">
          <button type="button" class="btn btn-secondary btn-sm" onclick={() => (tampil += JUMLAH_AKTIVITAS)}>
            Tampilkan {Math.min(JUMLAH_AKTIVITAS, sisa)} lagi (sisa {sisa})
          </button>
        </div>
      {/if}
    {/if}
  </section>
{/if}
