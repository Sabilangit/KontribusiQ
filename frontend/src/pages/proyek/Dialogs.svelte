<script>
  // Dialog tugas (tambah dan ubah) serta Bantu Bagi Tugas. Dibuka lewat
  // aksi-tugas.svelte.js; komponennya dimuat malas (chunk terpisah) saat
  // pertama dibuka, lalu tetap terpasang agar animasi tutup tidak berubah.
  import { dialogAiTugas, dialogTugas, tutupDialogAiTugas, tutupDialogTugas } from "./aksi-tugas.svelte.js";
  import { muatKomponenMalas, toastGagalMuat } from "./muat-malas.js";

  let KomponenDialogTugas = $state(null);
  let KomponenDialogAi = $state(null);

  // Gagal muat chunk: toast galat dan state buka direset (bila sesi yang sama
  // masih terbuka) agar klik berikutnya mencoba memuat lagi, bukan dialog
  // yang tidak pernah muncul.
  $effect(() => {
    const sesi = dialogTugas.sesi;
    if (dialogTugas.buka && !KomponenDialogTugas) {
      muatKomponenMalas("dialog-tugas", () => import("./tugas/DialogTugas.svelte"), {
        sukses: (komponen) => { KomponenDialogTugas = komponen; },
        gagal: () => {
          toastGagalMuat("Gagal memuat dialog tugas. Periksa koneksi lalu coba lagi.");
          if (dialogTugas.buka && dialogTugas.sesi === sesi) tutupDialogTugas();
        },
      });
    }
  });
  $effect(() => {
    const sesi = dialogAiTugas.sesi;
    if (dialogAiTugas.buka && !KomponenDialogAi) {
      muatKomponenMalas("dialog-ai-tugas", () => import("./tugas/DialogAiTugas.svelte"), {
        sukses: (komponen) => { KomponenDialogAi = komponen; },
        gagal: () => {
          toastGagalMuat("Gagal memuat dialog Bantu bagi tugas. Periksa koneksi lalu coba lagi.");
          if (dialogAiTugas.buka && dialogAiTugas.sesi === sesi) tutupDialogAiTugas();
        },
      });
    }
  });
</script>

{#if KomponenDialogTugas}
  <KomponenDialogTugas />
{/if}
{#if KomponenDialogAi}
  <KomponenDialogAi />
{/if}
