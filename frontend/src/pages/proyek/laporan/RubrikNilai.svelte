<script>
  import { getOptionalRuntimeApi, getRuntimeApi } from "../../../lib/runtime-api.js";
  import { untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import { KRITERIA_RUBRIK, nilaiRubrikAwal, rataRubrik, teksSkor } from "./laporan-util.js";

  // Satu kartu penilaian rekan. Penilaian disimpan lewat API; catatan tetap anonim di server.
  let { r, arsip = false } = $props();

  const nilaiAwal = $derived(nilaiRubrikAwal(r));
  const skorAwal = $derived(r.skor);
  const catatanAwal = $derived(r.catatan || "");
  let nilai = $state(untrack(() => nilaiAwal));
  let skorTersimpan = $state(untrack(() => skorAwal));
  let catatan = $state(untrack(() => catatanAwal));
  // Setelah skor disentuh, ringkasan memakai rata-rata pilihan saat ini, bukan skor tersimpan.
  let tersentuh = $state(false);
  let sibuk = $state(false);
  const bintang = { kualitas: [], komunikasi: [], tanggung_jawab: [] };

  const rata = $derived(rataRubrik(nilai));
  const infoTeks = $derived(
    tersentuh
      ? rata === null ? "Pilih skor untuk semua kriteria" : teksSkor(rata)
      : teksSkor(skorTersimpan)
  );
  const noteId = $derived(`nilai-catatan-${r.id}`);

  function pilih(kunci, n, event) {
    if (arsip) return;
    nilai[kunci] = n;
    tersentuh = true;
    getOptionalRuntimeApi("UI")?.picuAnimasi?.(event.currentTarget, "is-pop", 260);
  }

  // Panah kiri/kanan (atau atas/bawah), Home, dan End memindahkan fokus antar bintang.
  function bintangKeydown(e, n, kunci) {
    let target = -1;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") target = Math.min(4, n);
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") target = Math.max(0, n - 2);
    else if (e.key === "Home") target = 0;
    else if (e.key === "End") target = 4;
    if (target >= 0) {
      e.preventDefault();
      bintang[kunci][target]?.focus();
    }
  }

  async function simpan() {
    if (rata === null) {
      getRuntimeApi("UI").toast(`Lengkapi skor 3 kriteria rubrik untuk ${r.nama} terlebih dahulu.`, "warning");
      return;
    }
    sibuk = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/ratings/${r.id}`, {
        method: "PUT",
        body: {
          rubrik: { ...nilai },
          catatan: catatan.trim(),
        },
      });
      skorTersimpan = res.skor;
      tersentuh = true;
      proyekShell.generasiNilai += 1;
      getRuntimeApi("UI").toast(`Penilaian (${res.skor}/5) untuk ${r.nama} tersimpan.`, "success");
    } catch (e) {
      getRuntimeApi("UI").toast(e.message, "error");
    } finally {
      sibuk = false;
    }
  }
</script>

<article class="nilai-baris rubrik-card">
  <div class="rubrik-card-head">
    <div>
      <strong>{r.nama}</strong>
      <span class="nilai-status tnum" aria-live="polite">{infoTeks}</span>
    </div>
    {#if skorTersimpan !== null}
      <span class="badge badge-success">Tersimpan</span>
    {/if}
  </div>

  <div class="rubrik-list">
    {#each KRITERIA_RUBRIK as krit (krit.key)}
      <div class="rubrik-row">
        <div class="rubrik-meta">
          <span class="rubrik-label">{krit.label}</span>
          <small class="rubrik-desc">{krit.desc}</small>
        </div>
        <div class="rubrik-ctrl">
          <div class="bintang-baris" role="group" aria-label={`${krit.label} untuk ${r.nama}`}>
            {#each [1, 2, 3, 4, 5] as n (n)}
              <button type="button"
                class={"bintang" + (nilai[krit.key] !== null && n <= nilai[krit.key] ? " aktif" : "")}
                aria-label={`Beri skor ${n} untuk ${krit.label} ${r.nama}`}
                aria-pressed={String(nilai[krit.key] === n)}
                disabled={arsip}
                bind:this={bintang[krit.key][n - 1]}
                onclick={(e) => pilih(krit.key, n, e)}
                onkeydown={(e) => bintangKeydown(e, n, krit.key)}>
                <svg class="icon" aria-hidden="true" focusable="false"><use href="/icons.svg#star"/></svg>
              </button>
            {/each}
          </div>
          <span class="rubrik-val tnum">{nilai[krit.key] ? `${nilai[krit.key]}/5` : "—"}</span>
        </div>
      </div>
    {/each}
  </div>

  <div class="rubrik-note-box">
    <div class="rubrik-note-head">
      <label class="field-label" for={noteId}>Catatan anonim <span class="opsional">(opsional)</span></label>
      <span class="rubrik-char-count tnum">{catatan.length}/300</span>
    </div>
    <textarea class="input rubrik-textarea" id={noteId} rows="2" maxlength="300"
      placeholder="Catatan masukan anonim untuk rekan ini (opsional, maks. 300 karakter)..."
      disabled={arsip} bind:value={catatan}></textarea>
  </div>

  {#if !arsip}
    <div class="rubrik-card-foot">
      <span class="rubrik-foot-hint">{rata === null ? "Pilih skor 1–5 untuk ketiga kriteria di atas." : `Rata-rata sementara: ${rata.toFixed(2)}/5`}</span>
      <button type="button" class="btn btn-primary btn-sm"
        disabled={sibuk} aria-busy={sibuk ? "true" : undefined} onclick={simpan}>
        {skorTersimpan !== null ? "Perbarui penilaian" : "Simpan penilaian"}
      </button>
    </div>
  {/if}
</article>
