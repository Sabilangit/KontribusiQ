<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import { formatWaktu, inisial } from "./tugas-util.js";
  import Ikon from "./Ikon.svelte";
  import Skeleton from "../laporan/Skeleton.svelte";
  import Galat from "../laporan/Galat.svelte";
  import Kosong from "../laporan/Kosong.svelte";

  let { t } = $props();

  const arsip = $derived(proyekShell.project?.status === "arsip");
  const user = $derived(proyekShell.user);
  const bolehKirim = $derived(
    !arsip && ((user.role === "mahasiswa" && Boolean(proyekShell.project?.peran_proyek)) || user.role === "dosen")
  );
  const urlKomentar = $derived(`/api/projects/${proyekShell.id}/tasks/${t.id}/comments`);

  let status = $state("memuat");
  let komentar = $state([]);
  let galat = $state("");
  let teksBaru = $state("");
  let galatKirim = $state("");
  let kirimSibuk = $state(false);
  let elIsi = $state(null);

  async function muat() {
    try {
      const data = await api(urlKomentar);
      komentar = data.komentar;
      const targetTask = proyekShell.tugas.find((item) => item.id === t.id);
      if (targetTask) targetTask.komentar_count = komentar.length;
      status = "siap";
    } catch (e) {
      if (status === "siap") getRuntimeApi("UI").toast(e.message, "error");
      else {
        galat = e.message;
        status = "galat";
      }
    }
  }

  onMount(muat);

  async function hapusKomentar(c, tombol) {
    const ok = await getRuntimeApi("UI").konfirmasi({
      judul: "Hapus komentar?",
      pesan: "Komentar ini akan dihapus dari diskusi tugas.",
      labelYa: "Hapus",
      bahaya: true,
    });
    if (!ok) return;
    tombol.disabled = true;
    try {
      await api(`${urlKomentar}/${c.id}`, { method: "DELETE" });
      getRuntimeApi("UI").toast("Komentar dihapus.", "success");
      await muat();
    } catch (err) {
      getRuntimeApi("UI").toast(err.message, "error");
      tombol.disabled = false;
    }
  }

  async function kirimKomentar(e) {
    e.preventDefault();
    galatKirim = "";
    const teks = teksBaru.trim();
    if (!teks) {
      galatKirim = "Komentar wajib diisi.";
      elIsi?.focus();
      return;
    }
    kirimSibuk = true;
    try {
      await api(urlKomentar, { method: "POST", body: { isi: teks } });
      teksBaru = "";
      getRuntimeApi("UI").toast("Komentar terkirim.", "success");
      await muat();
    } catch (err) {
      galatKirim = err.message;
    } finally {
      kirimSibuk = false;
    }
  }

</script>

{#snippet avatar(c)}
  <span class={("avatar " + (typeof getRuntimeApi("UI").avatarTone === "function" ? getRuntimeApi("UI").avatarTone(c.author_nama) : "")).trim()} aria-hidden="true">
    {#if typeof c.author_avatar_url === "string" && c.author_avatar_url.startsWith("/") && !c.author_avatar_url.startsWith("//")}
      <img class="avatar-img" src={c.author_avatar_url} alt="" onerror={(e) => { e.currentTarget.replaceWith(document.createTextNode(inisial(c.author_nama))); }} />
    {:else}
      {inisial(c.author_nama)}
    {/if}
  </span>
{/snippet}

{#if status === "memuat"}
  <Skeleton jumlah={2} />
{:else if status === "galat"}
  <Galat pesan={galat} />
{:else}
  {#if komentar.length}
    <div class="comment-list">
      {#each komentar as c (c.id)}
        <div class="comment-item">
          {@render avatar(c)}
          <div class="comment-body">
            <div class="comment-head">
              <strong>{c.author_nama}</strong>
              {#if c.author_role === "dosen"}<span class="badge badge-info">Dosen</span>{/if}
              <small>{formatWaktu(c.created_at)}</small>
              {#if !arsip && (c.author_id === user.id || user.role === "admin")}
                <button type="button" class="btn btn-quiet btn-danger btn-sm" aria-label="Hapus komentar"
                  onclick={(e) => hapusKomentar(c, e.currentTarget)}>Hapus</button>
              {/if}
            </div>
            <p class="comment-text">{c.isi}</p>
          </div>
        </div>
      {/each}
    </div>
  {:else}
    <Kosong ikon="file-text" teks="Belum ada diskusi pada tugas ini." />
  {/if}

  {#if bolehKirim}
    <form class="comment-form" novalidate onsubmit={kirimKomentar}>
      <div role="alert">
        {#if galatKirim}<div class="alert alert-error"><Ikon nama="alert-circle" /><p>{galatKirim}</p></div>{/if}
      </div>
      <textarea class="input" name="isi" rows="2" maxlength="1000"
        placeholder="Tulis komentar, pertanyaan, atau arahan untuk tugas ini..."
        aria-label="Tulis komentar tugas" bind:value={teksBaru} bind:this={elIsi}></textarea>
      <div class="comment-form-actions">
        <button type="submit" class="btn btn-primary btn-sm" disabled={kirimSibuk}
          aria-busy={kirimSibuk ? "true" : undefined}>Kirim komentar</button>
      </div>
    </form>
  {/if}
{/if}
