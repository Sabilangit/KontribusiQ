<script>
  import { parsePanduanTugas } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";

  let { raw } = $props();
  const panduan = $derived(parsePanduanTugas(raw));
</script>

{#if panduan.structured}
  <div class="task-guide-card" role="region" aria-label="Panduan kerja tugas">
    <div class="task-guide-head">
      <span class="task-guide-title"><Ikon nama="clipboard-list" /><strong>Panduan kerja</strong></span>
      {#if panduan.langkah.length}
        <span class="task-guide-count">{panduan.langkah.length} langkah</span>
      {/if}
    </div>
    {#if panduan.intro.length}
      <p class="task-guide-intro">{panduan.intro.join(" ")}</p>
    {/if}
    {#if panduan.langkah.length}
      <ol class="task-guide-steps">
        {#each panduan.langkah as step, i (i)}
          <li>{step}</li>
        {/each}
      </ol>
    {/if}
    {#if panduan.targetSelesai || panduan.saranBukti}
      <div class="task-guide-meta">
        {#if panduan.targetSelesai}
          <div class="task-guide-chip is-target">
            <Ikon nama="check-circle" />
            <div class="task-guide-chip-body"><strong>Target selesai</strong><span>{panduan.targetSelesai}</span></div>
          </div>
        {/if}
        {#if panduan.saranBukti}
          <div class="task-guide-chip is-bukti">
            <Ikon nama="file-text" />
            <div class="task-guide-chip-body"><strong>Bukti disarankan</strong><span>{panduan.saranBukti}</span></div>
          </div>
        {/if}
      </div>
    {/if}
  </div>
{/if}
