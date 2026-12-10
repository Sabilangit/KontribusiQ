<script>
  import { proyekShell } from "../shell.svelte.js";
  import { formatWaktu } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import KartuTautan from "./KartuTautan.svelte";

  let { l, taskId, onGambar = null } = $props();

  const urlGambar = $derived(`/api/projects/${proyekShell.id}/tasks/${taskId}/progress/${l.id}/file`);
  const adaShot = $derived(Number(l.ada_screenshot) === 1 || l.ada_screenshot === true);
  const isPdf = $derived(l.bukti_jenis === "pdf" || l.bukti_format === "pdf");
  let gagalMuat = $state(false);

  // Klik biasa membuka pratinjau di dalam halaman. Klik dengan tombol modifier tetap membuka tab baru.
  function klikGambar(e) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    if (typeof HTMLDialogElement === "undefined") return;
    e.preventDefault();
    onGambar?.(urlGambar, `${l.pengirim} · ${l.persen}%`);
  }
</script>

<div class="log-baris">
  <div class="log-atas">
    <strong>{l.pengirim}</strong>
    <span class="badge">{l.persen}%</span>
  </div>
  <p>{l.catatan}</p>
  <KartuTautan rawUrl={l.bukti_url} serverMeta={l.bukti_meta} />
  {#if adaShot}
    {#if isPdf}
      <a class="proof-doc-card" href={urlGambar} target="_blank" rel="noopener noreferrer">
        <span class="proof-doc-icon" aria-hidden="true"><Ikon nama="file-text" /></span>
        <span class="proof-doc-body">
          <strong>{l.bukti_nama || "Dokumen bukti.pdf"}</strong>
          <small>Lampiran PDF · Klik untuk membuka atau mengunduh</small>
        </span>
        <span class="btn btn-secondary btn-sm"><Ikon nama="download" />Buka PDF</span>
      </a>
    {:else if gagalMuat}
      <p class="shot-err">Gambar bukti tidak dapat dimuat.</p>
    {:else}
      <a href={urlGambar} target="_blank" rel="noopener noreferrer" onclick={klikGambar}>
        <img class="shot shot-zoomable" src={urlGambar} alt="Screenshot bukti progres"
          loading="lazy" title="Klik untuk perbesar" onerror={() => (gagalMuat = true)} />
      </a>
    {/if}
  {/if}
  <small>{formatWaktu(l.created_at)}</small>
</div>
