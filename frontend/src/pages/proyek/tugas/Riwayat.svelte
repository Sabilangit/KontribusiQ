<script>
  import { onMount } from "svelte";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import { formatWaktu } from "./tugas-util.js";
  import Skeleton from "../laporan/Skeleton.svelte";
  import Galat from "../laporan/Galat.svelte";
  import Kosong from "../laporan/Kosong.svelte";

  let { t } = $props();

  let status = $state("memuat");
  let riwayat = $state([]);
  let galat = $state("");

  function teksRiwayat(r) {
    if (r.field === "dibuat") return `${r.diubah_oleh} membuat tugas: ${r.nilai_baru}`;
    return `${r.diubah_oleh} mengubah ${r.field} dari "${r.nilai_lama || "(kosong)"}" menjadi "${r.nilai_baru || "(kosong)"}"`;
  }

  onMount(async () => {
    try {
      const data = await api(`/api/projects/${proyekShell.id}/tasks/${t.id}/history`);
      riwayat = data.riwayat;
      status = "siap";
    } catch (e) {
      galat = e.message;
      status = "galat";
    }
  });
</script>

{#if status === "memuat"}
  <Skeleton jumlah={3} />
{:else if status === "galat"}
  <Galat pesan={galat} />
{:else if riwayat.length}
  {#each riwayat as r, i (i)}
    <p class="riwayat-baris">{teksRiwayat(r)}<small>{formatWaktu(r.waktu)}</small></p>
  {/each}
{:else}
  <Kosong ikon="history" teks="Belum ada riwayat perubahan tugas." />
{/if}
