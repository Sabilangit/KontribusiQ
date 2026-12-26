<script>
  import ProgresBar from "./ProgresBar.svelte";
  import { kategoriSkor } from "./laporan-util.js";

  let { data } = $props();
  const b = $derived(data.bobot);

  let urutMode = $state("desc");
  let terbuka = $state({});

  const anggotaUrut = $derived.by(() => {
    const list = [...(data.anggota || [])];
    if (urutMode === "name") {
      return list.sort((x, y) => String(x.nama || "").localeCompare(String(y.nama || ""), "id"));
    }
    return list.sort((x, y) => {
      if (x.skor_total === null && y.skor_total === null) return String(x.nama || "").localeCompare(String(y.nama || ""), "id");
      if (x.skor_total === null) return 1;
      if (y.skor_total === null) return -1;
      const diff = urutMode === "asc" ? x.skor_total - y.skor_total : y.skor_total - x.skor_total;
      return diff || String(x.nama || "").localeCompare(String(y.nama || ""), "id");
    });
  });

  function rowKey(a, i) {
    return a.id !== undefined && a.id !== null ? String(a.id) : `${a.nama}-${i}`;
  }

  function punyaDetail(a) {
    const hidden = Boolean(a.penilaian?.tersembunyi_anonim);
    const hasNotes = !hidden && Array.isArray(a.penilaian?.catatan_anonim) && a.penilaian.catatan_anonim.length > 0;
    const hasRubrik = !hidden && Boolean(a.penilaian?.rubrik_rata_rata);
    const hasWarn = !hidden && Boolean(a.penilaian?.perlu_diperiksa);
    return hasNotes || hasRubrik || hasWarn;
  }

  function jumlahCatatan(a) {
    if (a.penilaian?.tersembunyi_anonim) return 0;
    return Array.isArray(a.penilaian?.catatan_anonim) ? a.penilaian.catatan_anonim.length : 0;
  }

  function toggleRow(key) {
    terbuka = { ...terbuka, [key]: !terbuka[key] };
  }

  function ketNilai(a) {
    if (a.penilaian.tersembunyi_anonim) return "disembunyikan (menjaga anonimitas)";
    if (a.penilaian.rata_rata === null) return `${a.penilaian.jumlah_penilai} penilai (minimal ${data.min_penilai})`;
    return `rata-rata ${a.penilaian.rata_rata.toFixed(2)} dari 5, ${a.penilaian.jumlah_penilai} penilai`;
  }
</script>

<div class="panel table-panel">
  <div class="contrib-table-head">
    <h3>Rincian Skor per Anggota</h3>
    {#if (data.anggota || []).length > 1}
      <div class="contrib-sort-wrap">
        <label for="urutKontribusi">Urutkan:</label>
        <select id="urutKontribusi" class="input contrib-sort-select" bind:value={urutMode}>
          <option value="desc">Skor tertinggi</option>
          <option value="asc">Skor terendah</option>
          <option value="name">Nama A–Z</option>
        </select>
      </div>
    {/if}
  </div>
  <table class="table contrib-table">
    <thead>
      <tr>
        <th scope="col">Anggota</th>
        <th scope="col">Tugas ({b.tugas}%)</th>
        <th scope="col">Ketepatan waktu ({b.waktu}%)</th>
        <th scope="col">Penilaian rekan ({b.penilaian}%)</th>
        <th scope="col" class="col-total">Skor total</th>
        <th scope="col" class="col-detail">Detail</th>
      </tr>
    </thead>
    <tbody>
      {#each anggotaUrut as a, i (rowKey(a, i))}
        {@const key = rowKey(a, i)}
        {@const tier = kategoriSkor(a.skor_total)}
        {@const notesCount = jumlahCatatan(a)}
        {@const canExpand = punyaDetail(a)}
        {@const isOpen = Boolean(terbuka[key])}
        <tr>
          <th scope="row" class="cell-nama">
            <div class="contrib-name-row">
              <strong>{a.nama}</strong>
              {#if a.peran_proyek === "ketua"}<span class="badge badge-primary">Ketua</span>{/if}
              {#if !a.penilaian.tersembunyi_anonim && a.penilaian.perlu_diperiksa}
                <span class="badge badge-warning">
                  <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-triangle"/></svg>Perlu diperiksa
                </span>
              {/if}
            </div>
            {#if !a.penilaian.tersembunyi_anonim && a.penilaian.rubrik_rata_rata}
              <p class="contrib-rubrik-mini tnum">
                Kualitas {a.penilaian.rubrik_rata_rata.kualitas} · Kom {a.penilaian.rubrik_rata_rata.komunikasi} · TJ {a.penilaian.rubrik_rata_rata.tanggung_jawab}
              </p>
            {/if}
            {#if a.tugas.jumlah === 0}<p class="note">Belum punya tugas sebagai PIC.</p>{/if}
            {#if !a.lengkap}<p class="note">Data belum lengkap, bobot dinormalisasi.</p>{/if}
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
              <strong>{a.penilaian.tersembunyi_anonim || a.penilaian.skor === null ? "—" : String(a.penilaian.skor)}</strong>
              <small>{ketNilai(a)}</small>
            </div>
          </td>
          <td data-label="Skor total" class="col-total">
            {#if a.skor_total === null}
              <span class="muted">—</span>
            {:else}
              <div class="contrib-total-cell">
                <ProgresBar persen={a.skor_total} nama={"skor total " + a.nama} tierClass={tier.barClass} />
                <span class={"contrib-tier-tag " + tier.barClass}>{tier.label}</span>
              </div>
            {/if}
          </td>
          <td data-label="Detail" class="col-detail">
            {#if canExpand}
              <button
                type="button"
                class="btn btn-secondary btn-sm contrib-expand-btn"
                aria-expanded={String(isOpen)}
                onclick={() => toggleRow(key)}
              >
                {#if isOpen}
                  Tutup
                {:else if notesCount > 0}
                  Catatan ({notesCount})
                {:else}
                  Rubrik
                {/if}
                <svg class={"icon" + (isOpen ? " is-flipped" : "")} aria-hidden="true" focusable="false">
                  <use href="/icons.svg#chevron-down"/>
                </svg>
              </button>
            {:else}
              <span class="muted">—</span>
            {/if}
          </td>
        </tr>

        {#if canExpand && isOpen}
          <tr class="contrib-expand-row">
            <td colspan="6">
              <div class="contrib-drawer">
                {#if !a.penilaian.tersembunyi_anonim && a.penilaian.perlu_diperiksa}
                  <div class="alert alert-warning contrib-drawer-warn">
                    <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#alert-triangle"/></svg>
                    <p>Penilaian rekan sangat berbeda satu sama lain (selisih skor 3 atau lebih). Mohon diperiksa.</p>
                  </div>
                {/if}
                <div class="contrib-drawer-grid">
                  {#if !a.penilaian.tersembunyi_anonim && a.penilaian.rubrik_rata_rata}
                    {@const rb = a.penilaian.rubrik_rata_rata}
                    <div class="contrib-drawer-card">
                      <h4>Rincian Rubrik 3 Aspek (1–5)</h4>
                      <div class="contrib-rubrik-bars">
                        {#each [
                          ["Kualitas Hasil", rb.kualitas, "weight-tugas"],
                          ["Komunikasi", rb.komunikasi, "weight-waktu"],
                          ["Tanggung Jawab", rb.tanggung_jawab, "weight-nilai"],
                        ] as [lbl, val, cls] (lbl)}
                          <div class="contrib-rb-item">
                            <span class="contrib-rb-label">{lbl}</span>
                            <div class="contrib-rb-track" aria-hidden="true">
                              <span class={"contrib-rb-fill " + cls} style={`width: ${Math.max(0, Math.min(100, (Number(val) / 5) * 100))}%`}></span>
                            </div>
                            <strong class="tnum">{val}</strong>
                          </div>
                        {/each}
                      </div>
                    </div>
                  {/if}

                  {#if notesCount > 0}
                    <div class="contrib-drawer-card">
                      <h4>
                        <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#message-square"/></svg>
                        Catatan Anonim Rekan ({notesCount})
                      </h4>
                      <ul class="anon-notes-list">
                        {#each a.penilaian.catatan_anonim as teks, idxNote (idxNote)}
                          <li>"{teks}"</li>
                        {/each}
                      </ul>
                    </div>
                  {/if}
                </div>
              </div>
            </td>
          </tr>
        {/if}
      {/each}
    </tbody>
  </table>
</div>
