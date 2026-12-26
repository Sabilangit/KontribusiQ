<script>
  import { hitungStatAktivitas } from "./laporan-util.js";

  let { aktivitas = [], anggota = [] } = $props();

  const stat = $derived(hitungStatAktivitas(aktivitas, anggota));
  const maxDay = $derived(Math.max(2, ...stat.trenHarian.map((d) => d.total)));
  const yTicks = $derived([maxDay, Math.round(maxDay * 0.66), Math.round(maxDay * 0.33), 0]);
  const maxActor = $derived(Math.max(1, ...stat.perAnggota.map((m) => m.total)));

  const CHART_TOP = 18;
  const CHART_BOTTOM = 122;
  const CHART_H = CHART_BOTTOM - CHART_TOP;
  const BAR_W = 28;

  const bars = $derived(
    stat.trenHarian.map((day, idx) => {
      const x = 44 + idx * 52;
      const hProgres = (day.progres / maxDay) * CHART_H;
      const hTugas = (day.tugas / maxDay) * CHART_H;
      const hAnggota = (day.anggota / maxDay) * CHART_H;
      const yProgres = CHART_BOTTOM - hProgres;
      const yTugas = yProgres - hTugas;
      const yAnggota = yTugas - hAnggota;
      return {
        ...day,
        x,
        cx: x + BAR_W / 2,
        hProgres,
        hTugas,
        hAnggota,
        yProgres,
        yTugas,
        yAnggota,
      };
    })
  );
</script>

<div class="rep-kpis" aria-label="Ringkasan aktivitas proyek">
  <div class="panel rep-kpi">
    <span class="rep-kpi-label">Total Aktivitas</span>
    <strong class="rep-kpi-val tnum">{stat.total}</strong>
    <span class="rep-kpi-sub is-success">{stat.mingguIni} aktivitas 7 hari terakhir</span>
  </div>
  <div class="panel rep-kpi">
    <span class="rep-kpi-label">Update Progres</span>
    <strong class="rep-kpi-val tnum is-primary">{stat.progresCount}</strong>
    <span class="rep-kpi-sub">{stat.denganBuktiCount} dengan bukti / screenshot</span>
  </div>
  <div class="panel rep-kpi">
    <span class="rep-kpi-label">Perubahan Tugas</span>
    <strong class="rep-kpi-val tnum is-success">{stat.tugasCount}</strong>
    <span class="rep-kpi-sub">Buat, ubah status, PIC &amp; jadwal</span>
  </div>
  <div class="panel rep-kpi">
    <span class="rep-kpi-label">Keaktifan Anggota</span>
    <strong class="rep-kpi-val tnum">{stat.aktifCount} / {stat.totalAnggota || 0}</strong>
    <span class={"rep-kpi-sub" + (stat.pasifCount > 0 ? " is-warning" : " is-success")}>
      {stat.pasifCount > 0 ? `${stat.pasifCount} anggota belum tercatat` : "Semua anggota tercatat aktif"}
    </span>
  </div>
</div>

<div class="act-charts">
  <section class="panel chart-card" aria-label="Tren aktivitas 7 hari">
    <div class="weight-head">
      <div>
        <strong>Tren Aktivitas 7 Hari</strong>
        <p class="rep-chart-sub">Memantau ritme kerja tim (rutin vs kebut semalam)</p>
      </div>
      <div class="act-chart-legend">
        <span class="weight-leg-item"><span class="weight-dot weight-tugas" aria-hidden="true"></span>Progres</span>
        <span class="weight-leg-item"><span class="weight-dot weight-waktu" aria-hidden="true"></span>Tugas</span>
        <span class="weight-leg-item"><span class="weight-dot weight-nilai" aria-hidden="true"></span>Anggota</span>
      </div>
    </div>
    <svg class="act-trend-svg" viewBox="0 0 420 150" role="img" aria-label="Grafik batang bertumpuk tren aktivitas 7 hari">
      {#each yTicks as tick, idx (idx)}
        {@const y = CHART_TOP + (idx / 3) * CHART_H}
        <line
          x1="30"
          y1={y}
          x2="408"
          y2={y}
          class={idx === 3 ? "act-axis-base" : "act-axis-grid"}
        />
        <text x="22" y={y + 4} text-anchor="end" class="act-axis-label">{tick}</text>
      {/each}

      {#each bars as b (b.key)}
        <g>
          <title>{`${b.label}: ${b.total} aktivitas (${b.progres} progres, ${b.tugas} tugas, ${b.anggota} anggota)`}</title>
          {#if b.hAnggota > 0.5}
            <rect x={b.x} y={b.yAnggota} width={BAR_W} height={Math.max(2, b.hAnggota - 1)} rx="3" class="act-bar-anggota" />
          {/if}
          {#if b.hTugas > 0.5}
            <rect x={b.x} y={b.yTugas} width={BAR_W} height={Math.max(2, b.hTugas - 1)} rx="2" class="act-bar-tugas" />
          {/if}
          {#if b.hProgres > 0.5}
            <rect x={b.x} y={b.yProgres} width={BAR_W} height={Math.max(2, b.hProgres)} rx="2" class="act-bar-progres" />
          {/if}
          <text
            x={b.cx}
            y="140"
            text-anchor="middle"
            class={"act-axis-label" + (b.isLatest ? " is-latest" : "")}
          >
            {b.label}
          </text>
        </g>
      {/each}
    </svg>
  </section>

  <section class="panel chart-card" aria-label="Distribusi aktivitas per anggota">
    <div class="weight-head">
      <div>
        <strong>Distribusi per Anggota</strong>
        <p class="rep-chart-sub">Jumlah log progres &amp; perubahan tugas tercatat</p>
      </div>
    </div>
    <div class="act-member-bars">
      {#each stat.perAnggota as m (m.nama)}
        {@const pct = m.total > 0 ? Math.max(8, Math.round((m.total / maxActor) * 100)) : 0}
        {@const low = m.total <= 1}
        <div class="act-member-row">
          <div class="act-member-meta">
            <span class={"act-member-name" + (low ? " is-warning" : "")}>
              {m.nama}
              {#if m.peran === "ketua"}<span class="badge badge-primary">Ketua</span>{/if}
            </span>
            <strong class={"tnum" + (low ? " is-warning" : "")}>{m.total} log</strong>
          </div>
          <div class="act-member-track" aria-hidden="true">
            <span
              class={"act-member-fill" + (low ? " is-warning" : pct >= 70 ? " is-primary" : " is-success")}
              style={`width: ${pct}%`}
            ></span>
          </div>
        </div>
      {/each}
    </div>
  </section>
</div>
