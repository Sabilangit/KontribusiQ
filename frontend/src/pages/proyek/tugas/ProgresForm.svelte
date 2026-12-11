<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { tick, untrack } from "svelte";
  import { proyekShell } from "../shell.svelte.js";
  import { muatUtama } from "../aksi-tugas.svelte.js";
  import {
    MAKS_FILE,
    MAKS_FILE_PDF,
    PETA_GALAT_PROGRES,
    formatUkuran,
    rapikanTautan,
  } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";

  let { t, onSimpan = null } = $props();

  const fid = $derived("fp-" + t.id);
  const PRESET = [25, 50, 75, 100];

  const initialPersen = $derived(String(Number(t.persen) || 0));
  let persen = $state(untrack(() => initialPersen));
  let catatan = $state("");
  let bukti = $state("");
  let berkas = $state(null);
  let namaBerkas = $state("");
  let ukuranBerkas = $state("");
  let pratinjauPdf = $state(false);
  let pratinjauGambar = $state("");
  let galat = $state({});
  let pesanServer = $state("");
  let kirimSibuk = $state(false);
  let dragOver = $state(false);

  let elPersen = null;
  let elCatatan = null;
  let elBukti = null;
  let elGambar = null;

  const sliderNilai = $derived.by(() => {
    const n = Number(persen);
    return Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0;
  });

  const isPdfFile = (f) => Boolean(f && (f.type === "application/pdf" || /\.pdf$/i.test(f.name || "")));
  const isImgFile = (f) => Boolean(f && ["image/png", "image/jpeg", "image/webp"].includes(f.type));

  function ubahGalat(kolom, pesan) {
    const sisa = { ...galat };
    if (pesan) sisa[kolom] = pesan;
    else delete sisa[kolom];
    galat = sisa;
  }

  // Menampilkan galat per kolom. Kolom yang salah bergetar, dan fokus pindah ke kolom pertama bila diminta.
  async function tampilkanGalat(g, { fokus = true } = {}) {
    galat = g;
    await tick();
    const kolomEl = { persen: elPersen, catatan: elCatatan, bukti_url: elBukti, screenshot: elGambar };
    let pertama = null;
    for (const kolom of Object.keys(g)) {
      const input = kolomEl[kolom];
      if (!input) continue;
      getRuntimeApi("UI").picuAnimasi(input, "is-shake", 320);
      if (!pertama) pertama = input;
    }
    if (fokus && pertama) pertama.focus();
  }

  function pasangBerkas(file) {
    if (!file || typeof DataTransfer !== "function" || !elGambar) return;
    const dt = new DataTransfer();
    dt.items.add(file);
    elGambar.files = dt.files;
    elGambar.dispatchEvent(new Event("change"));
  }

  function hapusPratinjau() {
    berkas = null;
    namaBerkas = "";
    ukuranBerkas = "";
    pratinjauPdf = false;
    pratinjauGambar = "";
  }

  // Dipanggil saat file dipilih, dijatuhkan, atau ditempel. Memvalidasi tipe dan ukuran, lalu menampilkan pratinjau.
  function gantiBerkas() {
    ubahGalat("screenshot", null);
    const f = elGambar?.files?.[0];
    if (!f) {
      hapusPratinjau();
      return;
    }
    berkas = f;
    namaBerkas = f.name;
    ukuranBerkas = formatUkuran(f.size);
    pratinjauPdf = false;
    pratinjauGambar = "";

    const pdf = isPdfFile(f);
    const imgOk = isImgFile(f);
    if (!pdf && !imgOk) {
      tampilkanGalat({ screenshot: "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF." }, { fokus: false });
      return;
    }
    if (pdf && f.size > MAKS_FILE_PDF) {
      tampilkanGalat({ screenshot: "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB)." }, { fokus: false });
      return;
    }
    if (!pdf && f.size > MAKS_FILE) {
      tampilkanGalat({ screenshot: "Ukuran screenshot gambar maksimal 2 MB." }, { fokus: false });
      return;
    }
    if (pdf) {
      pratinjauPdf = true;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (elGambar?.files?.[0] !== f) return;
      pratinjauGambar = String(reader.result || "");
    };
    reader.readAsDataURL(f);
  }

  function hapusBerkas() {
    if (elGambar) elGambar.value = "";
    hapusPratinjau();
    ubahGalat("screenshot", null);
  }

  function tempelGambar(e) {
    const items = e.clipboardData && e.clipboardData.items;
    if (!items) return;
    for (const item of items) {
      if (item.kind === "file" && item.type && item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          pasangBerkas(file);
          getRuntimeApi("UI").toast("Screenshot dari clipboard berhasil ditempel.", "info");
          break;
        }
      }
    }
  }

  function jatuhkanBerkas(e) {
    e.preventDefault();
    dragOver = false;
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file) pasangBerkas(file);
  }

  async function kirim(e) {
    e.preventDefault();
    galat = {};
    pesanServer = "";

    const g = {};
    const angka = Number(persen);
    if (persen.trim() === "" || !Number.isInteger(angka) || angka < 0 || angka > 100) {
      g.persen = "Persentase harus bilangan bulat 0 sampai 100.";
    }
    if (!catatan.trim()) g.catatan = "Catatan progres wajib diisi.";
    const tautan = rapikanTautan(bukti);
    bukti = tautan;
    if (tautan && !/^https?:\/\/\S+$/i.test(tautan)) {
      g.bukti_url = "Tautan bukti harus diawali http:// atau https://.";
    }
    const f = elGambar?.files?.[0];
    if (f) {
      const pdf = isPdfFile(f);
      const imgOk = isImgFile(f);
      if (!pdf && !imgOk) {
        g.screenshot = "Lampiran bukti harus berupa gambar PNG/JPG/WEBP atau dokumen PDF.";
      } else if (pdf && f.size > MAKS_FILE_PDF) {
        g.screenshot = "Ukuran berkas bukti maksimal 5 MB (gambar maks. 2 MB, PDF maks. 5 MB).";
      } else if (!pdf && f.size > MAKS_FILE) {
        g.screenshot = "Ukuran screenshot gambar maksimal 2 MB.";
      }
    }
    if (Object.keys(g).length) {
      await tampilkanGalat(g);
      return;
    }

    const fd = new FormData();
    fd.append("persen", persen);
    fd.append("catatan", catatan);
    fd.append("bukti_url", tautan);
    if (f) fd.append("screenshot", f);

    kirimSibuk = true;
    try {
      const res = await fetch(`/api/projects/${proyekShell.id}/tasks/${t.id}/progress`, {
        method: "POST",
        headers: { "X-Requested-With": "fetch" },
        body: fd,
      });
      if (res.status === 401) {
        location.href = "/masuk.html?lanjut=1";
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Terjadi kesalahan.");
      if (angka === 100 && t.persen < 100 && typeof getRuntimeApi("UI").selebrasi === "function") {
        getRuntimeApi("UI").selebrasi("Selamat! Tugas selesai 100%.");
      } else {
        getRuntimeApi("UI").toast("Progres berhasil dikirim.", "success");
      }
      await muatUtama();
      onSimpan?.();
    } catch (err) {
      const kolom = PETA_GALAT_PROGRES[err.message];
      if (kolom) await tampilkanGalat({ [kolom]: err.message });
      else pesanServer = err.message;
    } finally {
      kirimSibuk = false;
    }
  }
</script>

{#snippet galatField(kolom)}
  {#if galat[kolom]}
    <p class="field-error" id={fid + "-galat-" + kolom}><Ikon nama="alert-circle" />{galat[kolom]}</p>
  {/if}
{/snippet}

<form class="form-progres" id={fid} novalidate onsubmit={kirim} onpaste={tempelGambar}>
  <div role="alert">
    {#if pesanServer}
      <div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesanServer}</p></div>
    {/if}
  </div>

  <div class="field">
    <label class="field-label" for={fid + "-persen"}>Persentase selesai (0 sampai 100)</label>
    <input class="input" id={fid + "-persen"} name="persen" type="number" inputmode="numeric"
      value={persen} bind:this={elPersen}
      aria-invalid={galat.persen ? "true" : undefined}
      aria-describedby={galat.persen ? fid + "-galat-persen" : undefined}
      oninput={(e) => (persen = e.currentTarget.value)} />
    <div class="progres-quick">
      <input class="progres-slider" type="range" min="0" max="100" step="5"
        value={sliderNilai} aria-label="Geser persentase selesai"
        oninput={(e) => (persen = e.currentTarget.value)} />
      <div class="progres-presets">
        {#each PRESET as val (val)}
          <button type="button" class="progres-preset" aria-pressed={String(Number(persen) === val)}
            onclick={() => (persen = String(val))}>{val}%</button>
        {/each}
      </div>
    </div>
    {@render galatField("persen")}
  </div>

  <div class="field">
    <label class="field-label" for={fid + "-catatan"}>Catatan progres</label>
    <textarea class="input" id={fid + "-catatan"} name="catatan" rows="3" maxlength="1000"
      bind:value={catatan} bind:this={elCatatan}
      aria-invalid={galat.catatan ? "true" : undefined}
      aria-describedby={galat.catatan ? fid + "-galat-catatan" : undefined}></textarea>
    {@render galatField("catatan")}
  </div>

  <div class="field">
    <label class="field-label" for={fid + "-bukti"}>Tautan bukti (opsional)</label>
    <input class="input" id={fid + "-bukti"} name="bukti_url" type="url"
      placeholder="https://... atau github.com/..."
      bind:value={bukti} bind:this={elBukti}
      aria-invalid={galat.bukti_url ? "true" : undefined}
      aria-describedby={galat.bukti_url ? fid + "-galat-bukti_url" : undefined}
      onblur={() => {
        const rapi = rapikanTautan(bukti);
        if (rapi !== bukti) bukti = rapi;
      }} />
    {@render galatField("bukti_url")}
  </div>

  <div class="field">
    <label class="field-label" for={fid + "-gambar"}>Screenshot atau Dokumen PDF (opsional)</label>
    <div role="presentation" class={"shot-dropzone" + (dragOver ? " is-dragover" : "")}
      ondragover={(e) => { e.preventDefault(); dragOver = true; }}
      ondragleave={() => (dragOver = false)}
      ondrop={jatuhkanBerkas}>
      <input class="input" id={fid + "-gambar"} name="screenshot" type="file"
        accept="image/png,image/jpeg,image/webp,application/pdf"
        aria-describedby={galat.screenshot ? fid + "-hint " + fid + "-galat-screenshot" : fid + "-hint"}
        bind:this={elGambar}
        aria-invalid={galat.screenshot ? "true" : undefined}
        onchange={gantiBerkas} />
      <span class="shot-drop-hint">Tarik gambar/PDF ke sini atau tekan Ctrl+V untuk tempel screenshot langsung.</span>
    </div>
    <div class="file-preview" hidden={!berkas}>
      {#if pratinjauGambar}
        <img class="file-preview-thumb" alt="Pratinjau screenshot" src={pratinjauGambar} />
      {/if}
      <span class="file-preview-pdf" hidden={!pratinjauPdf}><Ikon nama="file-text" />PDF</span>
      <div class="file-preview-meta"><strong>{namaBerkas}</strong><span>{ukuranBerkas}</span></div>
      <button class="btn btn-quiet btn-sm" type="button" onclick={hapusBerkas}>Hapus</button>
    </div>
    <p class="field-hint" id={fid + "-hint"}>PNG, JPG, WEBP (maks. 2 MB) atau dokumen PDF (maks. 5 MB).</p>
    {@render galatField("screenshot")}
  </div>

  <button class="btn btn-primary btn-sm" type="submit" disabled={kirimSibuk}
    aria-busy={kirimSibuk ? "true" : undefined}>Kirim progres</button>
</form>
