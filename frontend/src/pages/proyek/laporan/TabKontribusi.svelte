<script>
  import { untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import Galat from "./Galat.svelte";
  import KartuBanding from "./KartuBanding.svelte";
  import KartuDonut from "./KartuDonut.svelte";
  import Skeleton from "./Skeleton.svelte";
  import TabelKontribusi from "./TabelKontribusi.svelte";
  import UnduhLaporan from "./UnduhLaporan.svelte";
  import { hitungKeseimbanganTim, hitungProfilRubrik, kategoriSkor } from "./laporan-util.js";

  // Isi tab Kontribusi. Mahasiswa biasa (bukan ketua) hanya melihat skornya sendiri dan tidak
  // bisa mengunduh laporan.
  let { aktif = false } = $props();

  let status = $state("memuat");
  let galat = $state("");
  let data = $state(null);
  let versi = $state(0);
  let kunciMuat = null;
  let nomorMuat = 0;

  const tunggal = $derived(
    proyekShell.user?.role === "mahasiswa" && proyekShell.project?.peran_proyek !== "ketua"
  );

  const timStat = $derived(data?.anggota?.length ? hitungKeseimbanganTim(data.anggota) : null);
  const tierTim = $derived(timStat ? kategoriSkor(timStat.rata) : null);
  const profilRubrik = $derived(data?.anggota?.length ? hitungProfilRubrik(data.anggota) : null);

  // Dimuat ulang saat data proyek berubah atau setelah ada penilaian rekan yang disimpan.
  $effect(() => {
    const kunci = `${proyekShell.generasi}:${proyekShell.generasiNilai}:${versi}`;
    if (!aktif || kunci === kunciMuat) return;
    kunciMuat = kunci;
    untrack(() => muat());
  });

  async function muat() {
    const nomor = ++nomorMuat;
    status = "memuat";
    try {
      const hasil = await api(`/api/projects/${proyekShell.id}/contribution`);
      if (nomor !== nomorMuat) return;
      data = hasil;
      status = "siap";
    } catch (e) {
      if (nomor !== nomorMuat) return;
      galat = e.message;
      status = "galat";
    }
  }
</script>

<div class="panel-toolbar proj-report-toolbar">
  <div class="aksi">
    <button type="button" class="btn btn-secondary btn-sm" onclick={() => (versi += 1)}>Hitung ulang</button>
    {#if !tunggal}
      <UnduhLaporan id={proyekShell.id} />
    {/if}
  </div>
</div>

{#if status === "memuat"}
  <Skeleton jumlah={4} />
{:else if status === "galat"}
  <Galat pesan={galat} onUlang={() => (versi += 1)} />
{:else if status === "siap"}
  <div class="alert alert-info kontribusi-info">
    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#info"/></svg>
    <p>{data.catatan}</p>
  </div>

  {#if !tunggal && timStat}
    <div class="rep-kpis" aria-label="Ringkasan kontribusi tim">
      <div class="panel rep-kpi">
        <span class="rep-kpi-label">Rata-rata Skor Tim</span>
        <strong class={"rep-kpi-val tnum " + (tierTim?.barClass || "")}>
          {timStat.rata === null ? "—" : timStat.rata.toFixed(1)}
          {#if timStat.rata !== null}<small>/ 100</small>{/if}
        </strong>
        <span class="rep-kpi-sub">
          {timStat.rata === null ? "Belum ada skor tercatat" : `Kategori: ${tierTim.label}`}
        </span>
      </div>
      <div class="panel rep-kpi">
        <span class="rep-kpi-label">Keseimbangan Tim</span>
        <strong class={"rep-kpi-val rep-kpi-val-sm is-" + timStat.tone}>{timStat.label}</strong>
        <span class="rep-kpi-sub tnum">
          {timStat.rentang !== null
            ? `Rentang ${timStat.min.toFixed(1)} – ${timStat.max.toFixed(1)} (selisih ${timStat.rentang} poin)`
            : "Butuh minimal 2 anggota berskor"}
        </span>
      </div>
      <div class="panel rep-kpi">
        <span class="rep-kpi-label">Kelengkapan Data</span>
        <strong class="rep-kpi-val tnum">{timStat.lengkapCount} / {timStat.totalAnggota}</strong>
        <span class="rep-kpi-sub">Anggota dengan 3/3 komponen lengkap</span>
      </div>
      <div class="panel rep-kpi">
        <span class="rep-kpi-label">Perlu Diperiksa</span>
        <strong class={"rep-kpi-val tnum" + (timStat.perluCount > 0 ? " is-error" : " is-success")}>
          {timStat.perluCount}
        </strong>
        <span class="rep-kpi-sub">
          {#if timStat.perluCount > 0}
            {timStat.perluNama.join(", ")}{timStat.perluCount > 2 ? ` +${timStat.perluCount - 2} lainnya` : ""}
          {:else}
            Tidak ada skor rendah / selisih tajam
          {/if}
        </span>
      </div>
    </div>
  {/if}

  {#if data.anggota.length}
    <div class="chart-grid">
      <KartuDonut {data} {tunggal} />
      <KartuBanding {data} {tunggal} />
    </div>

    {#if profilRubrik}
      <section class="panel rubric-profile-card" aria-label="Profil rubrik penilaian rekan 3 aspek">
        <div class="weight-head">
          <div>
            <strong>Profil Rubrik Penilaian Rekan (3 Aspek)</strong>
            <p class="rep-chart-sub">
              Rata-rata kolaborasi {tunggal ? "saya" : `dari ${profilRubrik.count} anggota yang memenuhi batas anonimitas`} (skala 1–5)
            </p>
          </div>
          <span class="badge">Skala 1 – 5</span>
        </div>
        <div class="rubric-profile-bars">
          {#each [
            { label: "Kualitas Hasil", val: profilRubrik.kualitas, cls: "weight-tugas" },
            { label: "Komunikasi & Kerja Sama", val: profilRubrik.komunikasi, cls: "weight-waktu" },
            { label: "Tanggung Jawab & Inisiatif", val: profilRubrik.tanggung_jawab, cls: "weight-nilai" },
          ] as item (item.label)}
            {@const pct = item.val ? Math.max(0, Math.min(100, (item.val / 5) * 100)) : 0}
            <div class="rubric-bar-row">
              <div class="rubric-bar-meta">
                <span>{item.label}</span>
                <strong class="tnum">{item.val === null ? "—" : `${item.val.toFixed(2)} / 5.0`}</strong>
              </div>
              <div class="cmp-track" aria-hidden="true">
                <span class={"cmp-seg " + item.cls} style={`width: ${pct}%`}></span>
              </div>
            </div>
          {/each}
        </div>
      </section>
    {/if}
  {/if}

  <TabelKontribusi {data} />
{/if}
