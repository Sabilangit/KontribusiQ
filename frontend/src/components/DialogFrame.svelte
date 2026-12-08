<script>
  let { id, labelledby, extraClass = "", children } = $props();
</script>

<dialog {id} aria-labelledby={labelledby} aria-modal="true" class={"dialog " + extraClass}>
  {@render children()}
</dialog>
