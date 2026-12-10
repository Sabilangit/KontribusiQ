<script>
  let { persen, nama, satuan = "%" } = $props();
  const p = $derived(Math.max(0, Math.min(100, Number(persen) || 0)));
</script>

<div class="progress">
  <div class="progress-track" role="progressbar" aria-label={"Progres " + nama}
    aria-valuemin="0" aria-valuemax="100" aria-valuenow={String(p)}>
    <span class={"progress-fill" + (p >= 100 ? " done" : "")} style="width: {p}%"></span>
  </div>
  <span class="progress-val">{p}{satuan}</span>
</div>
