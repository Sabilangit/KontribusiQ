<script>
  let { ikon, teks } = $props();
</script>

<div class="empty">
  <svg class="icon" aria-hidden="true" focusable="false"><use href={"/icons.svg#" + ikon}/></svg>
  <p>{teks}</p>
</div>
