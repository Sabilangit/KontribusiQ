<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { bukaDialogTugas, salinRoadmapWa } from "../aksi-tugas.svelte.js";
  import { lihatDiTabel } from "./tugas-state.svelte.js";
  import {
    STATUS_TAHAP_META,
    STATUS_TUGAS,
    formatRentangTanggal,
    formatTanggalPendek,
    inisial,
    kelompokkanTahapRoadmap,
    parseIsoMs,
    ringkasDeskripsiTugas,
    terlambat,
  } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import Progres from "./Progres.svelte";

  let { tugas } = $props();

  // Roadmap memakai aturan peran ketua saja (tanpa cek arsip), sama seperti tampilan sebelumnya.
  const ketua = $derived(proyekShell.project?.peran_proyek === "ketua");
  const ringkasanAlur = $derived(String(proyekShell.project?.roadmap_ringkasan || "").trim());
  const avatarTone = (nama) => (typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(nama) : "");

  const model = $derived.by(() => {
    const namaMap = new Map(proyekShell.anggota.map((a) => [a.id, a.nama]));
    return kelompokkanTahapRoadmap(tugas, { hariIni: proyekShell.hariIni, namaMap });
  });
  const adaTahap = $derived(model.stages.some((s) => !s.isUnstaged));

  // Garis waktu ringkas di atas roadmap. Hanya tahap yang punya tanggal yang digambar.
  const gantt = $derived.by(() => {
    const bertanggal = model.stages.filter((s) => s.mulai && s.selesai);
    if (!bertanggal.length || !model.totalSpanDays) return null;
    const minMs = parseIsoMs(model.minDate);
    const total = model.totalSpanDays;
    const baris = bertanggal.map((st, idx) => {
      const sMs = parseIsoMs(st.mulai);
      const eMs = parseIsoMs(st.selesai);
      const startDay = Math.max(0, Math.round((sMs - minMs) / 86400000));
      const durDays = Math.max(1, Math.round((eMs - sMs) / 86400000) + 1);
      const leftPct = (startDay / total) * 100;
      const widthPct = Math.max(6, Math.min(100 - leftPct, (durDays / total) * 100));
      return {
        key: st.key,
        status: st.status,
        kode: st.urutan ? `T${st.urutan}` : `#${idx + 1}`,
        nama: st.nama,
        persen: st.persen,
        left: leftPct.toFixed(2) + "%",
        width: widthPct.toFixed(2) + "%",
        isiPersen: st.persen > 0 && st.persen < 100 ? Math.max(0, Math.min(100, st.persen)) + "%" : null,
        judulBatang: `${st.urutan ? `Tahap ${st.urutan} — ` : ""}${st.nama}: ${formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}`,
      };
    });
    const pills = model.stages.map((st, idx) => ({
      key: st.key,
      status: st.status,
      teks: `${st.urutan ? `T${st.urutan}` : `#${idx + 1}`} · ${st.nama}`,
      persen: st.persen,
    }));
    return { baris, pills };
  });

  function lompatKeTahap(key) {
    const el = document.getElementById(`rm-stage-${key}`);
    if (el && typeof el.scrollIntoView === "function") {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  function salinWa() {
    salinRoadmapWa(tugas);
  }

  function metaTahap(st) {
    return STATUS_TAHAP_META[st.status] || STATUS_TAHAP_META.belum_dimulai;
  }
</script>

<div class="rm-wrap">
  <div class="rm-head-strip">
    {#if ringkasanAlur}
      <p class="ai-strategy-note rm-strategy">{ringkasanAlur}</p>
    {:else}
      <p class="rm-strategy-empty">
        {adaTahap
          ? "Urutan pengerjaan kronologis yang tersinkron langsung dengan progres tiap tugas."
          : 'Tugas belum dikelompokkan ke tahap. Gunakan "Bantu bagi tugas" atau Ubah tugas untuk mengatur tahap roadmap.'}
      </p>
    {/if}
    <button type="button" class="btn btn-secondary btn-sm" onclick={salinWa}>Salin roadmap WA</button>
  </div>

  {#if gantt}
    <div class="rm-top-wrap">
      <section class="panel rm-overview" aria-label="Ringkasan linimasa proyek">
        <div class="rm-overview-head">
          <div class="rm-overview-title">
            <Ikon nama="calendar" />
            <strong>Linimasa Pengerjaan</strong>
            <span class="rm-overview-dates tnum">{formatRentangTanggal(model.minDate, model.maxDate, { denganDurasi: true })}</span>
          </div>
          {#if model.todayRatio !== null}
            <span class="rm-today-legend"><span class="rm-today-dot" aria-hidden="true"></span>Hari ini: {formatTanggalPendek(proyekShell.hariIni)}</span>
          {:else}
            <span class="rm-overview-span tnum">{gantt.baris.length} tahap</span>
          {/if}
        </div>
        <div class="rm-gantt-grid">
          {#each gantt.baris as b (b.key)}
            <div class="rm-gantt-row">
              <button type="button" class="rm-gantt-label" onclick={() => lompatKeTahap(b.key)}>
                <span class="rm-gantt-code tnum">{b.kode}</span>
                <span class="rm-gantt-name">{b.nama}</span>
              </button>
              <div class="rm-gantt-track">
                <span class={"rm-gantt-bar is-" + b.status} title={b.judulBatang} style="left: {b.left}; width: {b.width};">
                  {#if b.isiPersen}<span class="rm-gantt-fill" style="width: {b.isiPersen};"></span>{/if}
                </span>
                {#if model.todayRatio !== null}
                  <span class="rm-today-line" aria-hidden="true" style="left: {model.todayRatio.toFixed(2)}%;"></span>
                {/if}
              </div>
              <span class="rm-gantt-val tnum">{b.persen}%</span>
            </div>
          {/each}
        </div>
      </section>
      <nav class="rm-mobile-nav" aria-label="Lompat ke tahap roadmap">
        {#each gantt.pills as p (p.key)}
          <button type="button" class={"rm-mob-pill is-" + p.status} onclick={() => lompatKeTahap(p.key)}>
            <span class="rm-mob-dot" aria-hidden="true"></span>
            <span>{p.teks}</span>
            <span class="rm-mob-pct tnum">{p.persen}%</span>
          </button>
        {/each}
      </nav>
    </div>
  {/if}

  <ol class="rm-timeline">
    {#each model.stages as st, idx (st.key)}
      {@const meta = metaTahap(st)}
      <li class="rm-stage" id={"rm-stage-" + st.key}>
        <div class="rm-rail" aria-hidden="true">
          <span class={"rm-node-dot is-" + st.status}>{st.urutan ? String(st.urutan) : "•"}</span>
          {#if idx < model.stages.length - 1}<span class="rm-node-line"></span>{/if}
        </div>
        <section class={"panel rm-stage-card is-" + st.status}>
          <div class="rm-stage-head">
            <div class="rm-stage-title-wrap">
              {#if st.urutan}<span class="rm-stage-num">Tahap {st.urutan}</span>{/if}
              <h3>{st.nama}</h3>
              <span class={("badge " + meta.kelas).trim()}>{#if meta.ikon}<Ikon nama={meta.ikon} />{/if}{meta.label}</span>
            </div>
            <div class="rm-stage-prog"><Progres persen={st.persen} nama={st.nama} /></div>
          </div>
          <div class="rm-stage-meta">
            <span class="rm-stage-date tnum">
              <Ikon nama="calendar" />{formatRentangTanggal(st.mulai, st.selesai, { denganDurasi: true })}
            </span>
            {#if st.pics.length}
              <div class="rm-pic-group">
                {#each st.pics as p, i (i)}
                  <span class="rm-pic-chip">
                    <span class={("avatar avatar-xs " + avatarTone(p.nama)).trim()} aria-hidden="true">{inisial(p.nama || "?")}</span>
                    {p.nama}
                  </span>
                {/each}
              </div>
            {/if}
            <span class="rm-stage-count tnum">{st.tasks.length} tugas · bobot {st.totalBobot}</span>
          </div>
          {#if !st.isUnstaged}
            <div class="rm-dep-row">
              {#if st.prasyaratTerlambat.length}
                <span class="rm-dep-chip is-warn"><Ikon nama="alert-triangle" />Terdampak keterlambatan Tahap {st.prasyaratTerlambat.join(", ")}</span>
              {:else if st.prasyaratBelumSelesai.length}
                <span class="rm-dep-chip is-wait"><Ikon nama="clock" />Menunggu {st.prasyaratBelumSelesai.map((d) => `T${d.urutan} (${d.persen}%)`).join(", ")}</span>
              {:else if st.prasyarat.length}
                <span class="rm-dep-chip"><Ikon nama="git-branch" />Setelah Tahap {st.prasyarat.join(" & ")}</span>
              {:else}
                <span class="rm-dep-chip is-start">Tahap awal</span>
              {/if}
              {#if st.paralelDengan.length}
                <span class="rm-dep-chip is-parallel"><Ikon nama="layers" />Paralel dgn Tahap {st.paralelDengan.join(", ")}</span>
              {/if}
            </div>
          {/if}
          <div class="rm-task-list">
            {#each st.tasks as t (t.id)}
              {@const late = terlambat(t, proyekShell.hariIni)}
              {@const sTugas = STATUS_TUGAS[t.status] || STATUS_TUGAS.belum_dimulai}
              {@const deskRingkas = ringkasDeskripsiTugas(t.deskripsi)}
              <article class={"rm-task-row" + (late ? " is-late" : "") + (t.persen >= 100 ? " is-done" : "")}>
                <div class="rm-task-main">
                  <div class="rm-task-title-row">
                    <strong>{t.judul}</strong>
                    <span class="badge">Bobot {t.bobot}</span>
                    {#if late}
                      <span class="badge badge-error"><Ikon nama="alert-triangle" />Terlambat</span>
                    {:else}
                      <span class={("badge " + sTugas.kelas).trim()}>{#if sTugas.ikon}<Ikon nama={sTugas.ikon} />{/if}{sTugas.label}</span>
                    {/if}
                  </div>
                  {#if deskRingkas}<p class="rm-task-desc">{deskRingkas}</p>{/if}
                  <div class="rm-task-meta">
                    <span class="kanban-pic">
                      <span class={("avatar avatar-xs " + avatarTone(t.pic_nama)).trim()} aria-hidden="true">{inisial(t.pic_nama || "?")}</span>
                      {t.pic_nama || "—"}
                    </span>
                    <span class={"due" + (late ? " late" : "")}>
                      <Ikon nama={late ? "alert-triangle" : "calendar"} />{formatRentangTanggal(t.tanggal_mulai, t.deadline)}
                    </span>
                  </div>
                </div>
                <div class="rm-task-side">
                  <Progres persen={t.persen} nama={t.judul} />
                  <div class="rm-task-actions">
                    {#if ketua}
                      <button type="button" class="btn btn-quiet btn-sm" aria-label={"Ubah tugas " + t.judul}
                        onclick={() => bukaDialogTugas(t)}>Ubah</button>
                    {/if}
                    <button type="button" class="btn btn-quiet btn-sm" onclick={() => lihatDiTabel(t.id)}>
                      Detail &amp; Progres<Ikon nama="arrow-right" />
                    </button>
                  </div>
                </div>
              </article>
            {/each}
          </div>
        </section>
      </li>
    {/each}
  </ol>
</div>
