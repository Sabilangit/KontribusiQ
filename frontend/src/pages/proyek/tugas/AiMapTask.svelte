<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { formatRentangTanggal, inisial } from "./tugas-util.js";

  // Kartu satu tugas draft, dipakai mode Roadmap (dengan PIC) dan Peta kerja (dengan badge tahap).
  let { d, mode = "roadmap", picNama = "", onPecah = null } = $props();

  const avatarTone = (nama) => (typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(nama) : "");
  const tagTahap = $derived(
    d.urutan_tahap && d.tahap
      ? `T${d.urutan_tahap} · ${d.tahap}`
      : d.tahap || (d.urutan_tahap ? `Tahap ${d.urutan_tahap}` : "")
  );
  const rentang = $derived(d.tanggal_mulai || d.deadline ? formatRentangTanggal(d.tanggal_mulai, d.deadline) : "");
</script>

<div class="ai-map-task">
  <div class="ai-map-task-head">
    <div class="ai-map-task-title">
      {#if mode === "peta" && tagTahap}<span class="ai-tahap-badge">{tagTahap}</span>{/if}
      {d.judul}
    </div>
    <div class="ai-map-task-meta">
      {#if mode === "roadmap"}
        <span class="kanban-pic">
          <span class={("avatar avatar-xs " + avatarTone(picNama)).trim()} aria-hidden="true">{inisial(picNama || "?")}</span>
          {picNama}
        </span>
        <span>· Bobot {d.bobot ?? 0}</span>
      {:else}
        <span>Bobot {d.bobot ?? 0}</span>
      {/if}
      {#if rentang}<span>· {rentang}</span>{/if}
    </div>
  </div>
  {#if Array.isArray(d.langkah) && d.langkah.length}
    <ol class="ai-map-steps">
      {#each d.langkah as s, i (i)}
        <li>{s}</li>
      {/each}
    </ol>
  {:else if d.deskripsi}
    <p class="ai-status-note">{d.deskripsi}</p>
  {/if}
  {#if d.target_selesai || d.saran_bukti || onPecah}
    <div class="ai-map-foot">
      <div class="ai-map-foot-info">
        {#if d.target_selesai}<span><strong>Target selesai: </strong>{d.target_selesai}</span>{/if}
        {#if d.saran_bukti}<span><strong>Bukti: </strong>{d.saran_bukti}</span>{/if}
      </div>
      {#if onPecah}
        <button type="button" class="btn btn-quiet btn-sm" onclick={(e) => onPecah(e.currentTarget)}>Pecah lagi (AI)</button>
      {/if}
    </div>
  {/if}
</div>
