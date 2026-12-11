<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { dialogProyek, tutupDialog } from "../dialog-proyek.svelte.js";
  import { muatUlangProyek, hapusCacheDashboard } from "../aksi-util.js";
  import { proyekShell } from "../shell.svelte.js";

  let dlg;
  let select;
  let pilihan = $state("");
  let pesan = $state("");
  let sibuk = $state(false);

  const kandidat = $derived(proyekShell.anggota.filter((a) => a.peran_proyek !== "ketua"));
  const buka = $derived(dialogProyek.jenis === "alih");

  $effect(() => {
    if (buka) {
      if (!dlg.open) {
        untrack(() => {
          pesan = "";
          sibuk = false;
          pilihan = dialogProyek.preselectId ? String(dialogProyek.preselectId) : "";
          dlg.showModal();
          select.focus();
        });
      }
    } else if (dlg.open) {
      dlg.close();
    }
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));

  async function kirim(e) {
    e.preventDefault();
    pesan = "";
    const newLeaderId = Number(pilihan);
    if (!newLeaderId) {
      pesan = "Pilih anggota yang akan menjadi ketua baru.";
      select.focus();
      return;
    }
    sibuk = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/leader`, {
        method: "PATCH",
        body: { new_leader_id: newLeaderId },
      });
      tutupDialog();
      hapusCacheDashboard();
      getRuntimeApi("UI").toast(`Jabatan ketua dialihkan ke ${res.leader.nama}.`, "success");
      await muatUlangProyek();
    } catch (err) {
      pesan = err.message;
    } finally {
      sibuk = false;
    }
  }
</script>

<dialog class="dialog" id="dlgAlihKetua" aria-labelledby="judulDlgAlihKetua" bind:this={dlg}
  onclose={() => { if (dialogProyek.jenis === "alih") tutupDialog(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgAlihKetua">Serahkan jabatan ketua</h2>
    <button class="icon-btn" id="tutupAlihKetua" type="button" aria-label="Tutup" onclick={() => tutupDialog()}><Ikon nama="x" /></button>
  </div>
  <form id="formAlihKetua" novalidate onsubmit={kirim}>
    <div class="dialog-body">
      <div id="pesanAlihKetua" role="alert">
        {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
      </div>
      <p id="infoAlihKetua">Pilih anggota kelompok yang akan menggantikan posisimu sebagai ketua proyek. Setelah dialihkan, peranmu akan berubah menjadi anggota biasa.</p>
      <div class="field">
        <label class="field-label" for="selectKetuaBaru">Ketua pengganti</label>
        <select class="input" id="selectKetuaBaru" name="new_leader_id" required bind:value={pilihan} bind:this={select}>
          <option value="">Pilih ketua pengganti...</option>
          {#each kandidat as k (k.id)}
            <option value={String(k.id)}>{`${k.nama} (${k.email})`}</option>
          {/each}
        </select>
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalAlihKetua" type="button" onclick={() => tutupDialog()}>Batal</button>
      <button class="btn btn-primary" id="simpanAlihKetua" type="submit" disabled={sibuk} aria-busy={sibuk ? "true" : undefined}>Alihkan ketua</button>
    </div>
  </form>
</dialog>
