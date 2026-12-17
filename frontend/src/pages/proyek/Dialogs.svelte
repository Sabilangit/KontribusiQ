<script>
  // Dialog tugas (tambah dan ubah) serta Bantu Bagi Tugas. Dibuka lewat
  // aksi-tugas.svelte.js; komponennya dimuat malas (chunk terpisah) saat
  // pertama dibuka, lalu tetap terpasang agar animasi tutup tidak berubah.
  import { dialogAiTugas, dialogTugas } from "./aksi-tugas.svelte.js";

  let KomponenDialogTugas = $state(null);
  let KomponenDialogAi = $state(null);

  $effect(() => {
    if (dialogTugas.buka && !KomponenDialogTugas) {
      import("./tugas/DialogTugas.svelte").then((m) => { KomponenDialogTugas = m.default; });
    }
  });
  $effect(() => {
    if (dialogAiTugas.buka && !KomponenDialogAi) {
      import("./tugas/DialogAiTugas.svelte").then((m) => { KomponenDialogAi = m.default; });
    }
  });
</script>

{#if KomponenDialogTugas}
  <KomponenDialogTugas />
{/if}
{#if KomponenDialogAi}
  <KomponenDialogAi />
{/if}
