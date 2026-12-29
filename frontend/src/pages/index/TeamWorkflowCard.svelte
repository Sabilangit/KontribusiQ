<script>
  let { index, altScore = false } = $props();

  const steps = [
    { title: "Bagi tugas", detail: "Tetapkan PIC dan bobot pekerjaan." },
    { title: "Catat progres", detail: "Sertakan bukti pekerjaan." },
    { title: "Tinjau skor", detail: "Lihat rekomendasi skor kontribusi." },
    { title: "Ekspor laporan", detail: "Simpan ringkasan kontribusi." },
  ];
  const step = $derived(steps[index]);
</script>

<span class="team-work-card">
  <span class="team-work-title">{step.title}</span>

  <span class="team-work-art">
    {#if index === 0}
      <span class="team-work-paper team-work-task">
        <span class="team-work-check"><span>✓</span></span>
        <span class="team-work-label">Riset referensi</span>
        <span class="team-work-meta">PIC&nbsp; · &nbsp;Alya</span>
        <span class="team-work-meta">Bobot&nbsp; · &nbsp;3</span>
      </span>
    {:else if index === 1}
      <span class="team-work-paper team-work-evidence">
        <span class="team-work-label">Catatan riset</span>
        <span class="team-work-lines"></span>
        <span class="team-work-attachment">
          <span class="team-work-link-icon"></span> Bukti tautan
        </span>
      </span>
    {:else if index === 2}
      <span class="team-work-chart" class:is-alt-score={altScore}>
        <span class="team-work-metric"><span>Tugas</span><b>{altScore ? "26/40" : "37/40"}</b><i></i></span>
        <span class="team-work-metric"><span>Ketepatan waktu</span><b>{altScore ? "12/20" : "19/20"}</b><i></i></span>
        <span class="team-work-metric"><span>Penilaian rekan</span><b>{altScore ? "30/40" : "36/40"}</b><i></i></span>
        <span class="team-work-score-pill">
          <span>{altScore ? "Deni · Perlu ditinjau" : "Alya · Kontribusi aktif"}</span>
          <b>{altScore ? "68" : "92"}</b>
        </span>
      </span>
    {:else}
      <span class="team-work-printer">
        <span class="team-work-paper team-work-report">
          <span class="team-work-label">Ringkasan proyek</span>
          <span class="team-work-table"></span>
          <span class="team-work-formats"><b>PDF</b><b>Excel</b></span>
        </span>
      </span>
    {/if}
  </span>

  <span class="team-work-route">
    <span class="team-work-signal"></span>
  </span>
  <span class="team-work-detail">{step.detail}</span>
</span>
