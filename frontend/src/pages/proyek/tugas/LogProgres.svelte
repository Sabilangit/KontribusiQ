<script>
  import { getRuntimeApi } from "../../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { proyekShell } from "../shell.svelte.js";
  import { api } from "../../../lib/app.js";
  import Skeleton from "../laporan/Skeleton.svelte";
  import Galat from "../laporan/Galat.svelte";
  import Kosong from "../laporan/Kosong.svelte";
  import ProgresForm from "./ProgresForm.svelte";
  import LogBaris from "./LogBaris.svelte";

  let { t, onGambar = null } = $props();

  const arsip = $derived(proyekShell.project?.status === "arsip");
  // Form progres hanya untuk PIC tugas, saat proyek tidak diarsipkan dan tidak sedang mode resources.
  const bolehForm = $derived(
    !arsip && proyekShell.action !== "resources" && proyekShell.user.role === "mahasiswa" && proyekShell.user.id === t.pic_id
  );

  let status = $state("memuat"); // "memuat" | "siap" | "galat"
  let logs = $state([]);
  let galat = $state("");

  // Pemuatan ulang setelah progres terkirim tidak menampilkan skeleton lagi.
  async function muatLog() {
    try {
      const { progres } = await api(`/api/projects/${proyekShell.id}/tasks/${t.id}/progress`);
      logs = progres;
      status = "siap";
    } catch (e) {
      if (status === "siap") getRuntimeApi("UI").toast(e.message, "error");
      else {
        galat = e.message;
        status = "galat";
      }
    }
  }

  onMount(muatLog);
</script>

{#if status === "memuat"}
  <Skeleton jumlah={3} />
{:else if status === "galat"}
  <Galat pesan={galat} />
{:else}
  {#if bolehForm}
    <ProgresForm {t} onSimpan={muatLog} />
  {/if}
  {#if logs.length}
    <div>
      {#each logs as l (l.id)}
        <LogBaris {l} taskId={t.id} {onGambar} />
      {/each}
    </div>
  {:else}
    <Kosong ikon="clock" teks="Belum ada log progres." />
  {/if}
{/if}
