<script>
  import { klampPersen } from "./laporan-util.js";

  let { persen, nama } = $props();
  const p = $derived(klampPersen(persen));
</script>

<div class="progress">
  <div class="progress-track" role="progressbar" aria-label={"Progres " + nama}
    aria-valuemin="0" aria-valuemax="100" aria-valuenow={String(p)}>
    <span class={"progress-fill" + (p >= 100 ? " done" : "")} style="width: {p}%"></span>
  </div>
  <span class="progress-val">{p}</span>
</div>
