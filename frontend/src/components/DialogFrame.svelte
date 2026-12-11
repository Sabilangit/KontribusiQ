<script>
  let { id, labelledby, extraClass = "", dialog = $bindable(), children } = $props();
</script>

<dialog bind:this={dialog} {id} aria-labelledby={labelledby} aria-modal="true" class={"dialog " + extraClass}>
  {@render children()}
</dialog>
