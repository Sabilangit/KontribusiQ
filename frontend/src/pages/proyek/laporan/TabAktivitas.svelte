<script>
  import { untrack } from "svelte";
  import { api, emitUtEvent } from "../../../lib/app.js";
  import { proyekShell } from "../shell.svelte.js";
  import Galat from "./Galat.svelte";
  import Kosong from "./Kosong.svelte";
  import Skeleton from "./Skeleton.svelte";
  import UnduhLaporan from "./UnduhLaporan.svelte";
  import { JUMLAH_AKTIVITAS, LABEL_JENIS, formatWaktu, teksAktivitas } from "./laporan-util.js";

  // Isi tab Aktivitas: log progres, perubahan tugas, dan anggota yang bergabung.
  let { aktif = false } = $props();

  let status = $state("memuat");
  let galat = $state("");
  let semua = $state([]);
  let tampil = $state(JUMLAH_AKTIVITAS);
  let versi = $state(0);
  let kunciMuat = null;
  let nomorMuat = 0;

  const terlihat = $derived(semua.slice(0, tampil));
  const sisa = $derived(semua.length - tampil);

  $effect(() => {
    const kunci = `${proyekShell.generasi}:${versi}`;
    if (!aktif || kunci === kunciMuat) return;
    kunciMuat = kunci;
    untrack(() => muat());
  });

  async function muat() {
    const nomor = ++nomorMuat;
    status = "memuat";
    try {
      const lap = await api(`/api/projects/${proyekShell.id}/report`);
      if (nomor !== nomorMuat) return;
      semua = lap.aktivitas;
      tampil = JUMLAH_AKTIVITAS;
      status = "siap";
      emitUtEvent({ kind: "ui", action: "view_activity" });
    } catch (e) {
      if (nomor !== nomorMuat) return;
      galat = e.message;
      status = "galat";
    }
  }
</script>

<div class="panel-toolbar proj-report-toolbar">
  <UnduhLaporan id={proyekShell.id} />
</div>
<p class="panel-intro">
  Mencatat progres yang dikirim, perubahan tugas, dan anggota yang bergabung. Penilaian rekan tidak dicatat per orang.
</p>

{#if status === "memuat"}
  <Skeleton jumlah={4} />
{:else if status === "galat"}
  <Galat pesan={galat} onUlang={() => (versi += 1)} />
{:else if !semua.length}
  <div class="panel">
    <Kosong ikon="clock" teks="Belum ada aktivitas." />
  </div>
{:else}
  <ol class="timeline">
    {#each terlihat as a, i (i)}
      <li>
        <time>{formatWaktu(a.waktu)}</time>
        <div class="timeline-isi">
          <span class="badge">{LABEL_JENIS[a.jenis] || a.jenis}</span>{teksAktivitas(a)}
        </div>
      </li>
    {/each}
  </ol>
  <div class="timeline-lagi">
    {#if tampil < semua.length}
      <button type="button" class="btn btn-secondary btn-sm" onclick={() => (tampil += JUMLAH_AKTIVITAS)}>
        Tampilkan {Math.min(JUMLAH_AKTIVITAS, sisa)} lagi (sisa {sisa})
      </button>
    {/if}
  </div>
{/if}
