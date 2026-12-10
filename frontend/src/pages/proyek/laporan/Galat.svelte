<script>
  let { pesan, onUlang = null } = $props();
</script>

<div class="alert alert-error">
  <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-circle"/></svg>
  <p>{pesan}</p>
  {#if onUlang}
    <button type="button" class="btn btn-secondary btn-sm" onclick={onUlang}>Coba lagi</button>
  {/if}
</div>
