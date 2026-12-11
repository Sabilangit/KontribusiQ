<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { proyekShell } from "../shell.svelte.js";
  import { inisial } from "../tugas/tugas-util.js";
  import Ikon from "../tugas/Ikon.svelte";
  import { bukaAlihKetua, bukaDialog } from "../dialog-proyek.svelte.js";
  import KartuUndangan from "./KartuUndangan.svelte";

  const LABEL_PERAN = { ketua: "Ketua", anggota: "Anggota" };

  // Avatar yang gagal dimuat diganti inisial nama.
  let avatarGagal = $state({});

  const arsip = $derived(proyekShell.project?.status === "arsip");
  const ketua = $derived(proyekShell.project?.peran_proyek === "ketua" && !arsip);
  const adaKandidatKetua = $derived(proyekShell.anggota.some((a) => a.peran_proyek !== "ketua"));

  function tonAvatar(nama) {
    return typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(nama) : "";
  }

  function avatarValid(url) {
    return typeof url === "string" && url.startsWith("/") && !url.startsWith("//");
  }
</script>

{#if ketua}
  <div class="panel-toolbar proj-member-toolbar">
    <div class="aksi">
      {#if adaKandidatKetua}
        <button type="button" class="btn btn-secondary btn-sm" id="btnBukaAlihKetua" onclick={() => bukaAlihKetua(null)}>Serahkan ketua</button>
      {/if}
      <button type="button" class="btn btn-primary btn-sm" onclick={() => bukaDialog("tambah")}><Ikon nama="plus" />Tambah anggota</button>
    </div>
  </div>
  <KartuUndangan />
{/if}

<div class="member-list">
  {#each proyekShell.anggota as a (a.id)}
    <div class="member-row">
      <span class={("avatar " + tonAvatar(a.nama)).trim()} aria-hidden="true">
        {#if avatarValid(a.avatar_url) && !avatarGagal[a.id]}
          <img class="avatar-img" src={a.avatar_url} alt="" onerror={() => (avatarGagal = { ...avatarGagal, [a.id]: true })} />
        {:else}
          {inisial(a.nama)}
        {/if}
      </span>
      <div class="member-info">
        <strong>{a.nama}</strong>
        <small>{a.email}</small>
      </div>
      <span class={("badge " + (a.peran_proyek === "ketua" ? "badge-primary" : "")).trim()}>{LABEL_PERAN[a.peran_proyek] || a.peran_proyek}</span>
      {#if ketua && a.peran_proyek !== "ketua"}
        <div class="member-actions">
          <button type="button" class="btn btn-quiet btn-sm" aria-label={`Jadikan ${a.nama} ketua proyek`} onclick={() => bukaAlihKetua(a.id)}>Jadikan ketua</button>
          <button type="button" class="btn btn-quiet btn-danger btn-sm" aria-label={`Keluarkan ${a.nama} dari proyek`} onclick={() => bukaDialog("keluarkan", { anggota: a })}>Keluarkan</button>
        </div>
      {/if}
    </div>
  {/each}
</div>
