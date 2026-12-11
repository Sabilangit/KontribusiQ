<script>
  // Kerangka bersama halaman aplikasi: tautan lewati-konten, wadah topbar, dan area utama.
  let { children, dialogs } = $props();
</script>

<a class="skip-link" href="#konten">Lewati ke konten utama</a>
<div id="topbar"></div>
<main class="page" id="konten">{@render children?.()}</main>
{@render dialogs?.()}
