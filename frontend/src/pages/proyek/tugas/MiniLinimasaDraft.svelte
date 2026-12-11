<script>
  import Ikon from "./Ikon.svelte";
  import { formatRentangTanggal, parseIsoMs } from "./tugas-util.js";

  // Linimasa ringkas di atas pratinjau roadmap draft. Hanya tahap yang punya tanggal yang digambar.
  let { model } = $props();

  const bertanggal = $derived(model.stages.filter((s) => s.mulai && s.selesai));

  const baris = $derived.by(() => {
    if (!bertanggal.length || !model.totalSpanDays) return null;
    const minMs = parseIsoMs(model.minDate);
    const total = model.totalSpanDays;
    return bertanggal.map((st, idx) => {
      const sMs = parseIsoMs(st.mulai);
      const eMs = parseIsoMs(st.selesai);
      const startDay = Math.max(0, Math.round((sMs - minMs) / 86400000));
      const durDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const leftPct = (startDay / total) * 100;
      const widthPct = Math.max(6, Math.min(100 - leftPct, (durDays / total) * 100));
      return {
        key: st.key,
        kode: st.urutan ? `T${st.urutan}` : `#${idx + 1}`,
        nama: st.nama,
        left: leftPct.toFixed(2) + "%",
        width: widthPct.toFixed(2) + "%",
        judul: `${st.urutan ? `Tahap ${st.urutan} — ` : ""}${st.nama}: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`,
        rentang: formatRentangTanggal(st.mulai, st.selesai),
      };
    });
  });

  const pills = $derived(
    model.stages.map((st, idx) => ({
      key: st.key,
      kode: st.urutan ? `T${st.urutan}` : `#${idx + 1}`,
      nama: st.nama,
    }))
  );

  const rentangProyek = $derived(formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true }));

  function lompatKeTahap(key) {
    const el = document.getElementById(`rm-draft-stage-${key}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
</script>

{#if baris}
  <div class="rm-top-wrap">
    <section class="panel rm-overview" aria-label="Ringkasan linimasa proyek">
      <div class="rm-overview-head">
        <div class="rm-overview-title">
          <Ikon nama="calendar" />
          <strong>Linimasa Pengerjaan</strong>
          <span class="rm-overview-dates tnum">{rentangProyek}</span>
        </div>
        <span class="rm-overview-span tnum">{bertanggal.length} tahap</span>
      </div>
      <div class="rm-gantt-grid">
        {#each baris as b (b.key)}
          <div class="rm-gantt-row">
            <button type="button" class="rm-gantt-label" onclick={() => lompatKeTahap(b.key)}>
              <span class="rm-gantt-code tnum">{b.kode}</span>
              <span class="rm-gantt-name">{b.nama}</span>
            </button>
            <div class="rm-gantt-track">
              <span class="rm-gantt-bar is-draft" title={b.judul} style="left: {b.left}; width: {b.width}"></span>
            </div>
            <span class="rm-gantt-val tnum">{b.rentang}</span>
          </div>
        {/each}
      </div>
    </section>
    <nav class="rm-mobile-nav" aria-label="Lompat ke tahap roadmap">
      {#each pills as p (p.key)}
        <button type="button" class="rm-mob-pill is-draft" onclick={() => lompatKeTahap(p.key)}>
          <span class="rm-mob-dot" aria-hidden="true"></span>
          <span>{p.kode} · {p.nama}</span>
        </button>
      {/each}
    </nav>
  </div>
{/if}
