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
  {#if data.anggota.length}
    <div class="chart-grid">
      <KartuDonut {data} {tunggal} />
      <KartuBanding {data} {tunggal} />
    </div>
  {/if}
  <TabelKontribusi {data} />
{/if}
