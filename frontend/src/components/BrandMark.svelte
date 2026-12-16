<script>
  let { markClass = "" } = $props();
</script>

<span class={markClass ? `brand-mark ${markClass}` : "brand-mark"} aria-hidden="true">
  <img class="brand-logo" src="/logo.svg" alt="" width="32" height="32" />
</span>
<span class="brand-text">Kontribusi<span class="brand-q">Q</span></span>
