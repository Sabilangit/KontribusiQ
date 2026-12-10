<script>
  let { nama, kelas = "" } = $props();
</script>

<svg class={("icon " + kelas).trim()} aria-hidden="true" focusable="false"><use href={"/icons.svg#" + nama} /></svg>
