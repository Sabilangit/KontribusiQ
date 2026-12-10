<script>
  let { id } = $props();
</script>

<div class="aksi">
  <a class="btn btn-secondary btn-sm" href={`/api/projects/${id}/report/pdf`}>
    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#download"/></svg>Unduh PDF
  </a>
  <a class="btn btn-secondary btn-sm" href={`/api/projects/${id}/report/excel`}>
    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#download"/></svg>Unduh Excel
  </a>
</div>
