<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { dialogProyek, tutupDialog } from "../dialog-proyek.svelte.js";
  import { muatUlangProyek } from "../aksi-util.js";
  import { proyekShell } from "../shell.svelte.js";

  let dlg;
  let selectPengganti = $state(null);
  let target = $state(null);
  let tugasAktif = $state([]);
  let kandidat = $state([]);
  let penggantiId = $state("");
  let pesan = $state("");
  let sibuk = $state(false);

  const buka = $derived(dialogProyek.jenis === "keluarkan");

  $effect(() => {
    if (buka) {
      if (!dlg.open) {
        untrack(() => siapkanDanBuka(dialogProyek.anggota));
      }
    } else if (dlg.open) {
      dlg.close();
    }
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));

  function siapkanDanBuka(anggota) {
    if (!anggota) {
      tutupDialog();
      return;
    }
    target = anggota;
    pesan = "";
    sibuk = false;
    tugasAktif = proyekShell.tugas.filter((t) => t.pic_id === anggota.id && t.status !== "selesai");
    kandidat = proyekShell.anggota.filter((a) => a.id !== anggota.id);
    penggantiId = kandidat.length ? String(kandidat[0].id) : "";
    dlg.showModal();
  }

  async function kirim(e) {
    e.preventDefault();
    if (!target) return;
    pesan = "";
    const body = {};
    if (tugasAktif.length > 0) {
      if (!penggantiId) {
        pesan = "Pilih PIC pengganti terlebih dahulu.";
        selectPengganti.focus();
        return;
      }
      body.reassign_to = Number(penggantiId);
    }
    sibuk = true;
    try {
      const res = await api(`/api/projects/${proyekShell.id}/members/${target.id}`, { method: "DELETE", body });
      const nama = target.nama;
      tutupDialog();
      const extra = res.reassigned_tasks ? ` (${res.reassigned_tasks} tugas dialihkan)` : "";
      getRuntimeApi("UI").toast(`${nama} dikeluarkan dari proyek${extra}.`, "success");
      await muatUlangProyek();
    } catch (err) {
      pesan = err.message;
    } finally {
      sibuk = false;
    }
  }
</script>

<dialog class="dialog" id="dlgKeluarkanAnggota" aria-labelledby="judulDlgKeluarkan" bind:this={dlg}
  onclose={() => { if (dialogProyek.jenis === "keluarkan") tutupDialog(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgKeluarkan">Keluarkan anggota</h2>
    <button class="icon-btn" id="tutupKeluarkan" type="button" aria-label="Tutup" onclick={() => tutupDialog()}><Ikon nama="x" /></button>
  </div>
  <form id="formKeluarkanAnggota" novalidate onsubmit={kirim}>
    <div class="dialog-body">
      <div id="pesanKeluarkan" role="alert">
        {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
      </div>
      <p id="infoKeluarkan">{target ? `Yakin ingin mengeluarkan ${target.nama} (${target.email}) dari proyek ini?` : ""}</p>
      {#if tugasAktif.length > 0}
        <div id="blokAlihPicKeluarkan">
          <div class="alert alert-warning">
            <Ikon nama="alert-triangle" />
            <p id="ringkasanTugasKeluarkan">{`${target.nama} masih menjadi PIC untuk ${tugasAktif.length} tugas aktif. Pilih pengganti PIC sebelum mengeluarkan.`}</p>
          </div>
          <ul class="member-task-preview" id="daftarTugasKeluarkan">
            {#each tugasAktif as t (t.id)}
              <li>{`${t.judul} (${t.persen}%)`}</li>
            {/each}
          </ul>
          <div class="field">
            <label class="field-label" for="selectPenggantiPic">Alihkan PIC tugas aktif ke</label>
            <select class="input" id="selectPenggantiPic" name="reassign_to" required bind:value={penggantiId} bind:this={selectPengganti}>
              {#each kandidat as k (k.id)}
                <option value={String(k.id)}>{`${k.nama}${k.peran_proyek === "ketua" ? " (Ketua)" : ""}`}</option>
              {/each}
            </select>
          </div>
        </div>
      {/if}
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalKeluarkan" type="button" onclick={() => tutupDialog()}>Batal</button>
      <button class="btn btn-danger" id="simpanKeluarkan" type="submit" disabled={sibuk} aria-busy={sibuk ? "true" : undefined}>Keluarkan anggota</button>
    </div>
  </form>
</dialog>
