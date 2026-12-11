<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount, tick, untrack } from "svelte";
  import { api } from "../../../lib/app.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { dialogProyek, tutupDialog } from "../dialog-proyek.svelte.js";
  import { muatUlangProyek } from "../aksi-util.js";
  import { proyekShell } from "../shell.svelte.js";

  const PETA_GALAT = {
    "Email anggota wajib diisi.": "email",
    "Tidak ada akun mahasiswa dengan email itu. Minta dia daftar dulu.": "email",
    "Tidak ada akun mahasiswa aktif dengan email itu. Minta dia daftar dulu.": "email",
    "Dia sudah jadi anggota proyek ini.": "email",
  };

  let dlg;
  let inputEmail;
  let email = $state("");
  let galat = $state({});
  let pesan = $state("");
  let sibuk = $state(false);

  const buka = $derived(dialogProyek.jenis === "tambah");

  $effect(() => {
    if (buka) {
      if (!dlg.open) {
        untrack(() => {
          email = "";
          galat = {};
          pesan = "";
          dlg.showModal();
          inputEmail.focus();
        });
      }
    } else if (dlg.open) {
      dlg.close();
    }
  });

  onMount(() => getRuntimeApi("UI").pasangDialog(dlg));

  // Menandai kolom salah dan menggetarkannya, lalu fokus ke kolom pertama.
  async function tampilkanGalat(g) {
    galat = g;
    await tick();
    getRuntimeApi("UI").picuAnimasi(inputEmail, "is-shake", 320);
    inputEmail.focus();
  }

  async function kirim(e) {
    e.preventDefault();
    galat = {};
    pesan = "";
    if (!email.trim()) {
      await tampilkanGalat({ email: "Email anggota wajib diisi." });
      return;
    }
    sibuk = true;
    try {
      const hasil = await api(`/api/projects/${proyekShell.id}/members`, { method: "POST", body: { email } });
      tutupDialog();
      getRuntimeApi("UI").toast(`${hasil.anggota.nama} berhasil ditambahkan.`, "success");
      await muatUlangProyek();
    } catch (err) {
      const kolom = PETA_GALAT[err.message];
      if (kolom) await tampilkanGalat({ [kolom]: err.message });
      else pesan = err.message;
    } finally {
      sibuk = false;
    }
  }
</script>

<dialog class="dialog" id="dlgAnggota" aria-labelledby="judulDlgAnggota" bind:this={dlg}
  onclose={() => { if (dialogProyek.jenis === "tambah") tutupDialog(); }}>
  <div class="dialog-head">
    <h2 id="judulDlgAnggota">Tambah anggota</h2>
    <button class="icon-btn" id="tutupAnggota" type="button" aria-label="Tutup" onclick={() => tutupDialog()}><Ikon nama="x" /></button>
  </div>
  <form id="formAnggota" novalidate onsubmit={kirim}>
    <div class="dialog-body">
      <div id="pesanAnggota" role="alert">
        {#if pesan}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{pesan}</p></div>{/if}
      </div>
      <div class="field">
        <label class="field-label" for="anggotaEmail">Email anggota</label>
        <input class="input" id="anggotaEmail" name="email" type="email" autocomplete="off" autocapitalize="off" spellcheck="false"
          aria-describedby={galat.email ? "hintAnggota formAnggota-galat-email" : "hintAnggota"}
          aria-invalid={galat.email ? "true" : undefined}
          required bind:value={email} bind:this={inputEmail} />
        <p class="field-hint" id="hintAnggota">Masukkan email akun mahasiswa yang sudah terdaftar.</p>
        {#if galat.email}<p class="field-error" id="formAnggota-galat-email"><Ikon nama="alert-circle" />{galat.email}</p>{/if}
      </div>
    </div>
    <div class="dialog-foot">
      <button class="btn btn-secondary" id="batalAnggota" type="button" onclick={() => tutupDialog()}>Batal</button>
      <button class="btn btn-primary" id="simpanAnggota" type="submit" disabled={sibuk} aria-busy={sibuk ? "true" : undefined}>Tambah anggota</button>
    </div>
  </form>
</dialog>
