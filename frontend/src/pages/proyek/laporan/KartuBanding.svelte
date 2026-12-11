<script>
  import { hitungSegmenAnggota, rataRata } from "./laporan-util.js";

  // Perbandingan skor total antar anggota. Mahasiswa biasa (tunggal) hanya melihat rincian skornya sendiri.
  let { data, tunggal = false } = $props();

  const b = $derived(data.bobot);
  const saya = $derived(tunggal && data.anggota.length === 1 ? data.anggota[0] : null);

  const barisSaya = $derived(
    saya
      ? [
          { label: `Tugas (${b.tugas}%)`, skor: saya.tugas.skor, kelas: "weight-tugas", ket: `${saya.tugas.jumlah} tugas` },
          { label: `Ketepatan waktu (${b.waktu}%)`, skor: saya.waktu.skor, kelas: "weight-waktu", ket: `${saya.waktu.tepat} tepat, ${saya.waktu.terlambat} telat` },
          {
            label: `Penilaian rekan (${b.penilaian}%)`,
            skor: saya.penilaian.tersembunyi_anonim ? null : saya.penilaian.skor,
            kelas: "weight-nilai",
            ket: saya.penilaian.tersembunyi_anonim ? "disembunyikan (anonim)" : `${saya.penilaian.jumlah_penilai} penilai`,
          },
        ].map((item) => ({ ...item, lebar: (item.skor === null ? 0 : Math.max(0, Math.min(100, item.skor))) + "%" }))
      : []
  );

  // Diurutkan dari skor tertinggi; anggota tanpa skor di bawah dan diurutkan menurut nama.
  const urut = $derived(
    [...data.anggota].sort((x, y) => {
      if (x.skor_total === null && y.skor_total === null) return x.nama.localeCompare(y.nama, "id");
      if (x.skor_total === null) return 1;
      if (y.skor_total === null) return -1;
      return y.skor_total - x.skor_total || x.nama.localeCompare(y.nama, "id");
    })
  );
  const avg = $derived(rataRata(urut.map((a) => a.skor_total)));
  const avgKlamp = $derived(avg === null ? null : Math.max(0, Math.min(100, avg)) + "%");

  let terbuka = $state([]);

  function bukaDetail(i) {
    terbuka[i] = !terbuka[i];
  }

  function teksDetail(a) {
    const segs = hitungSegmenAnggota(a, b);
    return segs.length
      ? segs.map((s) => `${s.label}: ${s.skor} (${s.porsi} poin)`).join(" · ")
      : "Belum ada komponen skor yang tercatat.";
  }
</script>

{#if saya}
  <section class="panel chart-card" aria-label="Rincian komponen kontribusi">
    <div class="weight-head">
      <strong>Rincian komponen saya</strong>
      <span class="tnum">{saya.skor_total === null ? "Belum lengkap" : `Total ${saya.skor_total}`}</span>
    </div>
    <div class="cmp-list">
      {#each barisSaya as item (item.label)}
        <div class="cmp-row">
          <div class="cmp-meta">
            <strong>{item.label}</strong>
            <span class="cmp-val tnum">{item.skor === null ? "—" : `${item.skor}`}</span>
          </div>
          <div class="cmp-track">
            <span class={"cmp-seg " + item.kelas} style="width: {item.lebar}"></span>
          </div>
          <small class="muted">{item.ket}</small>
        </div>
      {/each}
    </div>
  </section>
{:else}
  <section class="panel chart-card" aria-label="Perbandingan kontribusi anggota">
    <div class="weight-head">
      <strong>Perbandingan kontribusi anggota</strong>
      <span class="tnum">{avg === null ? `${urut.length} anggota` : `Rata-rata ${avg}`}</span>
    </div>
    <div class="cmp-list">
      {#each urut as a, i (i)}
        {@const segs = hitungSegmenAnggota(a, b)}
        <div class="cmp-row">
          <button type="button" class="cmp-row-btn" aria-expanded={String(Boolean(terbuka[i]))}
            onclick={() => bukaDetail(i)}>
            <div class="cmp-meta">
              <span class="cmp-name">
                <strong>{a.nama}</strong>
                {#if a.peran_proyek === "ketua"}<span class="badge badge-primary">Ketua</span>{/if}
              </span>
              <span class="cmp-val tnum">{a.skor_total === null ? "—" : String(a.skor_total)}</span>
            </div>
            <div class="cmp-track">
              {#each segs as seg (seg.kunci)}
                <span class={"cmp-seg " + seg.kelas}
                  title={`${seg.label}: ${seg.skor} (kontribusi ${seg.porsi} poin)`}
                  style="width: {Math.max(0, Math.min(100, seg.porsi))}%"></span>
              {/each}
              {#if avgKlamp !== null}
                <span class="cmp-avg-line" title={`Rata-rata kelompok: ${avg}`} aria-hidden="true"
                  style="left: {avgKlamp}"></span>
              {/if}
            </div>
          </button>
          <div class="cmp-detail" hidden={!terbuka[i]}>{teksDetail(a)}</div>
        </div>
      {/each}
    </div>
    <div class="weight-legend">
      <span class="weight-leg-item"><span class="weight-dot weight-tugas" aria-hidden="true"></span>Tugas {b.tugas}%</span>
      <span class="weight-leg-item"><span class="weight-dot weight-waktu" aria-hidden="true"></span>Waktu {b.waktu}%</span>
      <span class="weight-leg-item"><span class="weight-dot weight-nilai" aria-hidden="true"></span>Rekan {b.penilaian}%</span>
    </div>
  </section>
{/if}
