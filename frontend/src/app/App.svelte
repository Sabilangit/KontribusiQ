<svelte:options runes />

<script>
  // Kerangka bersama halaman aplikasi (SPA): tautan lewati-konten, wadah topbar, area utama, dan dialog halaman.
  // Isi <main> dan dialog diganti router saat pindah halaman; sisanya tetap.
  import { app } from "./state.svelte.js";
</script>

<a class="skip-link" href="#konten">Lewati ke konten utama</a>
<div id="topbar"></div>
<main class="page" id="konten"><app.Main /></main>
<app.Dialogs />
