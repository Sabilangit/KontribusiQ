<script>
  import ProgresBar from "./ProgresBar.svelte";

  let { data } = $props();
  const b = $derived(data.bobot);

  function ketNilai(a) {
    if (a.penilaian.tersembunyi_anonim) return "disembunyikan (menjaga anonimitas)";
    if (a.penilaian.rata_rata === null) return `${a.penilaian.jumlah_penilai} penilai (minimal ${data.min_penilai})`;
    return `rata-rata ${a.penilaian.rata_rata.toFixed(2)} dari 5, ${a.penilaian.jumlah_penilai} penilai`;
  }
</script>

<div class="panel table-panel">
  <table class="table">
    <thead>
      <tr>
        <th scope="col">Anggota</th>
        <th scope="col">Tugas ({b.tugas}%)</th>
        <th scope="col">Ketepatan waktu ({b.waktu}%)</th>
        <th scope="col">Penilaian rekan ({b.penilaian}%)</th>
        <th scope="col" class="col-total">Skor total</th>
      </tr>
    </thead>
    <tbody>
      {#each data.anggota as a, i (i)}
        <tr>
          <th scope="row" class="cell-nama">
            <strong>{a.nama}</strong>
            {#if a.peran_proyek === "ketua"}<span class="badge badge-primary">Ketua</span>{/if}
            {#if a.penilaian.perlu_diperiksa}
              <span class="badge badge-warning"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-triangle"/></svg>Perlu diperiksa</span>
            {/if}
            {#if a.penilaian.perlu_diperiksa}
              <p class="note warn">
                <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-triangle"/></svg>Penilaian rekan sangat berbeda satu sama lain (selisih skor 3 atau lebih). Mohon diperiksa.
              </p>
            {/if}
            {#if a.tugas.jumlah === 0}<p class="note">Belum punya tugas sebagai PIC.</p>{/if}
            {#if !a.lengkap}<p class="note">Data belum lengkap, skor dihitung dari komponen yang tersedia.</p>{/if}
            {#if Array.isArray(a.penilaian.catatan_anonim) && a.penilaian.catatan_anonim.length}
              <div class="anon-notes-box">
                <span class="anon-notes-label"><svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#message-square"/></svg>Catatan anonim rekan:</span>
                <ul class="anon-notes-list">
                  {#each a.penilaian.catatan_anonim as teks, i (i)}
                    <li>"{teks}"</li>
                  {/each}
                </ul>
              </div>
            {/if}
          </th>
          <td data-label={`Tugas (${b.tugas}%)`}>
            <div class="skor-sel">
              <strong>{a.tugas.skor === null ? "—" : String(a.tugas.skor)}</strong>
              <small>{a.tugas.jumlah} tugas</small>
            </div>
          </td>
          <td data-label={`Ketepatan waktu (${b.waktu}%)`}>
            <div class="skor-sel">
              <strong>{a.waktu.skor === null ? "—" : String(a.waktu.skor)}</strong>
              <small>{a.waktu.tepat} tepat, {a.waktu.terlambat} terlambat</small>
            </div>
          </td>
          <td data-label={`Penilaian rekan (${b.penilaian}%)`}>
            <div class="skor-sel">
              <strong>{a.penilaian.skor === null ? "—" : String(a.penilaian.skor)}</strong>
              <small>{ketNilai(a)}</small>
              {#if a.penilaian.rubrik_rata_rata}
                <div class="rubrik-pills">
                  <span class="rubrik-pill tnum">Kualitas {a.penilaian.rubrik_rata_rata.kualitas}</span>
                  <span class="rubrik-pill tnum">Komunikasi {a.penilaian.rubrik_rata_rata.komunikasi}</span>
                  <span class="rubrik-pill tnum">Tanggung jawab {a.penilaian.rubrik_rata_rata.tanggung_jawab}</span>
                </div>
              {/if}
            </div>
          </td>
          <td data-label="Skor total" class="col-total">
            {#if a.skor_total === null}
              <span class="muted">—</span>
            {:else}
              <ProgresBar persen={a.skor_total} nama={"skor total " + a.nama} />
            {/if}
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
