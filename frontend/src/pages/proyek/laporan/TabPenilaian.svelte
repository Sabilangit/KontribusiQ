<script>
  import { untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import Galat from "./Galat.svelte";
  import Kosong from "./Kosong.svelte";
  import RubrikNilai from "./RubrikNilai.svelte";
  import Skeleton from "./Skeleton.svelte";

  // Isi tab Penilaian. Memuat daftar rekan saat tab aktif; muat ulang bila data proyek berubah.
  let { aktif = false } = $props();

  let status = $state("memuat");
  let galat = $state("");
  let rekan = $state([]);
  let versi = $state(0);
  let kunciMuat = null;
  let nomorMuat = 0;

  const arsip = $derived(proyekShell.project?.status === "arsip");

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
      const { rekan: daftar } = await api(`/api/projects/${proyekShell.id}/ratings/mine`);
      if (nomor !== nomorMuat) return;
      rekan = daftar;
      status = "siap";
    } catch (e) {
      if (nomor !== nomorMuat) return;
      galat = e.message;
      status = "galat";
    }
  }
</script>

<p class="panel-intro">
  {arsip
    ? "Proyek ini sudah diarsipkan sehingga penilaian rekan bersifat hanya-baca."
    : "Penilaianmu anonim: rekanmu tidak akan tahu siapa yang memberi skor atau menulis catatan. Nilai 3 aspek rubrik (1–5) dan tambahkan masukan konstruktif bila perlu."}
</p>

{#if status === "memuat"}
  <Skeleton jumlah={3} />
{:else if status === "galat"}
  <Galat pesan={galat} onUlang={() => (versi += 1)} />
{:else if rekan.length}
  <div class="nilai-list">
    {#each rekan as r (r.id)}
      <RubrikNilai {r} {arsip} />
    {/each}
  </div>
{:else}
  <div class="panel">
    <Kosong ikon="users" teks="Belum ada rekan lain di proyek ini." />
  </div>
{/if}
