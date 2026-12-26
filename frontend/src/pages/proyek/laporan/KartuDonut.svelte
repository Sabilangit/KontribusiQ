<script>
  import { rataRata } from "./laporan-util.js";

  // Donut komposisi 40/20/40. Tunggal = mahasiswa biasa, yang hanya melihat skornya sendiri.
  let { data, tunggal = false } = $props();

  const R = 50;
  const KELILING = 2 * Math.PI * R;

  const b = $derived(data.bobot);
  const avgTotal = $derived(rataRata(data.anggota.map((a) => a.skor_total)));
  const avgTugas = $derived(rataRata(data.anggota.map((a) => a.tugas.skor)));
  const avgWaktu = $derived(rataRata(data.anggota.map((a) => a.waktu.skor)));
  const avgNilai = $derived(
    rataRata(data.anggota.map((a) => (a.penilaian.tersembunyi_anonim ? null : a.penilaian.skor)))
  );

  const segs = $derived([
    { label: "Tugas", bobot: Number(b.tugas) || 0, skor: avgTugas, kelas: "donut-tugas", dot: "weight-tugas" },
    { label: "Ketepatan waktu", bobot: Number(b.waktu) || 0, skor: avgWaktu, kelas: "donut-waktu", dot: "weight-waktu" },
    { label: "Penilaian rekan", bobot: Number(b.penilaian) || 0, skor: avgNilai, kelas: "donut-nilai", dot: "weight-nilai" },
  ]);

  const adaRenormalisasi = $derived(segs.some((s) => s.skor === null));

  // Setiap busur mulai di ujung busur sebelumnya dan panjangnya sesuai skor rata-rata komponen.
  const busur = $derived.by(() => {
    const totalBobot = segs.reduce((s, x) => s + x.bobot, 0) || 100;
    let offset = 0;
    return segs.map((s) => {
      const porsiMax = (s.bobot / totalBobot) * KELILING;
      const terisi = s.skor === null ? 0 : (Math.max(0, Math.min(100, s.skor)) / 100) * porsiMax;
      const panjang = Math.max(0, terisi - 2);
      const arc = {
        kelas: "donut-seg " + s.kelas,
        dash: `${panjang.toFixed(2)} ${(KELILING - panjang).toFixed(2)}`,
        offset: (-offset).toFixed(2),
      };
      offset += porsiMax;
      return arc;
    });
  });
</script>

<section class="panel chart-card" aria-label="Komposisi skor 40/20/40">
  <div class="weight-head">
    <strong>Komposisi 40 / 20 / 40</strong>
    <span class="tnum">{tunggal ? "Skor saya" : "Rata-rata tim"}</span>
  </div>
  <div class="donut-wrap">
    <div class="donut-box">
      <svg class="donut-svg" viewBox="0 0 136 136" role="img"
        aria-label={`Komposisi skor rekomendasi ${avgTotal ?? 0} dari 100`}>
        <circle class="donut-track" cx="68" cy="68" r={R}></circle>
        {#each busur as arc, i (i)}
          <circle class={arc.kelas} cx="68" cy="68" r={R}
            stroke-dasharray={arc.dash} stroke-dashoffset={arc.offset}></circle>
        {/each}
      </svg>
      <div class="donut-center">
        <strong class="tnum">{avgTotal === null ? "—" : String(avgTotal)}</strong>
        <span>dari 100</span>
      </div>
    </div>
    <div class="donut-legend">
      {#each segs as s (s.label)}
        <div class="donut-leg-row">
          <span class="weight-leg-item">
            <span class={"weight-dot " + s.dot} aria-hidden="true"></span>{s.label} ({s.bobot}%)
          </span>
          <strong class="tnum">{s.skor === null ? "—" : String(s.skor)}</strong>
        </div>
      {/each}
    </div>
  </div>
  {#if adaRenormalisasi}
    <p class="donut-renorm-note">Sebagian komponen belum tersedia — bobot dinormalisasi otomatis ke komponen yang ada.</p>
  {/if}
  <details class="skor-rumus-details">
    <summary class="skor-rumus-summary">
      <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#info"/></svg>
      <span>Cara hitung skor 40 / 20 / 40</span>
    </summary>
    <div class="skor-rumus-body">
      <ul>
        <li><strong>Tugas ({b.tugas}%):</strong> rata-rata tertimbang <code>Σ(bobot × progres) / Σ(bobot)</code> pada seluruh tugas dengan PIC terkait.</li>
        <li><strong>Ketepatan waktu ({b.waktu}%):</strong> persentase tugas ber-deadline yang selesai pada atau sebelum tenggat.</li>
        <li><strong>Penilaian rekan ({b.penilaian}%):</strong> rata-rata rubrik 3 aspek (Kualitas, Komunikasi, Tanggung Jawab skala 1–5) dikonversi ke skala 100 (tampil bila memenuhi batas anonimitas).</li>
      </ul>
      <p>Jika ada komponen yang belum tersedia (mis. belum ada deadline atau penilaian rekan masih tersembunyi), bobot otomatis dinormalisasi ke komponen yang ada. Skor bersifat rekomendasi bagi dosen.</p>
    </div>
  </details>
</section>
