<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { dialogProyek, tutupDialog } from "../dialog-proyek.svelte.js";
  import { hapusCacheDashboard } from "../aksi-util.js";
  import { proyekShell } from "../shell.svelte.js";

  let dlg;
  let inputNama = $state(null);
  let batalEl;
  let perluKetik = $state(false);
  let namaBuka = $state("");
  let infoTeks = $state("");
  let ketikan = $state("");
  let pesan = $state("");
  let sibuk = $state(false);

  const namaProyek = $derived(String(proyekShell.project?.nama || "").trim());
  // Tombol hapus aktif bila nama tidak perlu diketik, atau nama yang diketik sama dengan judul proyek.
  const cocok = $derived(!perluKetik || (namaProyek !== "" && ketikan.trim() === namaProyek));
  const buka = $derived(dialogProyek.jenis === "hapus");

  $effect(() => {
    if (buka) {
      if (!dlg.open) untrack(() => siapkanDanBuka());
    } else if (dlg.open) {
      dlg.close();
    }
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));

  function siapkanDanBuka() {
    const p = proyekShell.project;
    if (!p) {
      tutupDialog();
      return;
    }
    ketikan = "";
    pesan = "";
    sibuk = false;
    namaBuka = p.nama;
    const jmlAnggota = proyekShell.anggota.length;
    const jmlTugas = proyekShell.tugas.length;
    perluKetik = jmlAnggota > 1 || jmlTugas > 0;
    infoTeks = perluKetik
      ? `Proyek "${p.nama}" saat ini memiliki ${jmlAnggota} anggota dan ${jmlTugas} tugas. ` +
        `Seluruh tugas, log progres, diskusi, penilaian, dan kode undangan akan dihapus permanen dan tidak bisa dikembalikan.`
      : `Proyek "${p.nama}" belum memiliki tugas atau anggota lain. Proyek ini akan dihapus permanen dan tidak bisa dikembalikan.`;
    dlg.showModal();
    if (perluKetik) inputNama.focus();
    else batalEl.focus();
  }

  async function kirim(e) {
    e.preventDefault();
    pesan = "";
    if (perluKetik && ketikan.trim() !== namaProyek) {
      pesan = "Nama proyek belum sesuai. Ketik persis seperti judul proyek untuk menghapus.";
      inputNama.focus();
      return;
    }
    sibuk = true;
    try {
      await api(`/api/projects/${proyekShell.id}`, { method: "DELETE" });
      tutupDialog();
      hapusCacheDashboard();
      getRuntimeApi("UI").toast("Proyek berhasil dihapus.", "success");
      location.replace("/proyek");
    } catch (err) {
      pesan = err.message;
      sibuk = false;
    }
  }
</script>

<dialog class="dialog" id="dlgHapusProyek" aria-labelledby="judulDlgHapusProyek" bind:this={dlg}
  onclose={() => { if (dialogProyek.jenis === "hapus") tutupDialog(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgHapusProyek">Hapus proyek permanen?</h2>
    <button class="icon-btn" id="tutupHapusProyek" type="button" aria-label="Tutup" onclick={() => tutupDialog()}><Ikon nama="x" /></button>
  </div>
  <form id="formHapusProyek" novalidate onsubmit={kirim}>
    <div class="dialog-body">
      <div id="pesanHapusProyek" role="alert">
        {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
      </div>
      <p class="proj-delete-warn" id="infoHapusProyek">{infoTeks}</p>
      {#if perluKetik}
        <div class="field" id="grupKonfirmasiNamaProyek">
          <label class="field-label" for="inputKonfirmasiNamaProyek">Ketik nama proyek <strong id="labelNamaKonfirmasiProyek">{`"${namaBuka}"`}</strong> untuk melanjutkan</label>
          <input class="input" id="inputKonfirmasiNamaProyek" name="konfirmasi_nama" type="text" autocomplete="off"
            placeholder={namaBuka} bind:value={ketikan} bind:this={inputNama} />
        </div>
      {/if}
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalHapusProyek" type="button" bind:this={batalEl} onclick={() => tutupDialog()}>Batal</button>
      <button class="btn btn-danger" id="konfirmasiHapusProyek" type="submit" disabled={!cocok || sibuk}>Ya, hapus proyek</button>
    </div>
  </form>
</dialog>
