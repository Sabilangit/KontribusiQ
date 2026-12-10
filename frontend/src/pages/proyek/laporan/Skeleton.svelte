<script>
  let { jumlah = 3 } = $props();
</script>

<div class="skeleton-list" aria-hidden="true">
  {#each Array.from({ length: jumlah }, (_, i) => i) as i (i)}
    <span class="skeleton"></span>
  {/each}
</div>
