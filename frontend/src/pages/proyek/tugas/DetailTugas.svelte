<script>
  import { proyekShell } from "../shell.svelte.js";
  import { gantiTabDetail, tugasUi, tutupDetail } from "./tugas-state.svelte.js";
  import Ikon from "./Ikon.svelte";
  import PanduanTugas from "./PanduanTugas.svelte";
  import SubtaskCard from "./SubtaskCard.svelte";
  import LogProgres from "./LogProgres.svelte";
  import Diskusi from "./Diskusi.svelte";
  import Riwayat from "./Riwayat.svelte";

  const detail = $derived(tugasUi.detail);
  // Data diambil dari daftar tugas terbaru, jadi perubahan dari tabel ikut tampil.
  const t = $derived(detail ? proyekShell.tugas.find((x) => x.id === detail.id) : null);
  const JUDUL_KUNCI = { progres: "Progres", diskusi: "Diskusi", riwayat: "Riwayat" };
  const TABS_DETAIL = [
    { kunci: "progres", label: "Progres & Bukti", ikon: "clock" },
    { kunci: "diskusi", label: "Diskusi", ikon: "message-square" },
    { kunci: "riwayat", label: "Riwayat", ikon: "history" },
  ];
  const judul = $derived(t && detail ? `${JUDUL_KUNCI[detail.kunci] || ""} · ${t.judul}` : "");
  const jumlahKomentar = $derived(Number(t?.komentar_count) || 0);

  let dlg = $state(null);
  let lbDlg = $state(null);
  let lbUrl = $state("");
  let lbCaption = $state("");

  // Dialog terbuka saat ada detail yang dipilih dan tugasnya masih ada, dan tertutup sebaliknya.
  $effect(() => {
    if (!dlg) return;
    const adaTugas = Boolean(detail && t);
    if (adaTugas && !dlg.open) dlg.showModal();
    if (!adaTugas && dlg.open) dlg.close();
  });

  function bukaLightbox(url, caption) {
    lbUrl = url;
    lbCaption = caption || "Bukti screenshot";
    if (lbDlg && !lbDlg.open && typeof lbDlg.showModal === "function") lbDlg.showModal();
  }
</script>

<dialog class="dialog proj-task-detail-dialog" id="dlgDetailTugas" aria-labelledby="judulDlgDetailTugas"
  aria-modal="true" bind:this={dlg}
  onclick={(e) => { if (e.target === dlg) dlg.close(); }}
  onclose={tutupDetail}>
  <div class="dialog-head">
    <h2 id="judulDlgDetailTugas">{judul}</h2>
    <button class="icon-btn" id="tutupDetailTugas" type="button" aria-label="Tutup detail tugas"
      onclick={() => dlg.close()}>
      <Ikon nama="x" />
    </button>
  </div>
  <div class="dialog-body">
    <div id="isiDetailTugas">
      {#if detail && t}
        <div class="detail-tabs" role="tablist" aria-label="Bagian detail tugas">
          {#each TABS_DETAIL as tab (tab.kunci)}
            <button type="button" role="tab" class="detail-tab"
              aria-selected={String(detail.kunci === tab.kunci)}
              onclick={() => gantiTabDetail(tab.kunci)}>
              <Ikon nama={tab.ikon} />
              <span>{tab.label}</span>
              {#if tab.kunci === "diskusi" && jumlahKomentar > 0}
                <span class="tab-count">{jumlahKomentar}</span>
              {/if}
            </button>
          {/each}
        </div>
        {#key detail}
          <div class="detail">
            <SubtaskCard {t} />
            {#if detail.kunci === "progres"}
              <section id={"dp-" + t.id}>
                <h3>Lapor &amp; log progres</h3>
                <LogProgres {t} onGambar={bukaLightbox} />
              </section>
              <PanduanTugas raw={t.deskripsi} />
            {:else if detail.kunci === "diskusi"}
              <PanduanTugas raw={t.deskripsi} />
              <section id={"dd-" + t.id}>
                <h3>Diskusi tugas</h3>
                <Diskusi {t} />
              </section>
            {:else}
              <PanduanTugas raw={t.deskripsi} />
              <section id={"dr-" + t.id}>
                <h3>Riwayat perubahan tugas</h3>
                <Riwayat {t} />
              </section>
            {/if}
          </div>
        {/key}
      {/if}
    </div>
  </div>
</dialog>

<dialog class="lightbox-dialog" aria-label="Pratinjau screenshot bukti" bind:this={lbDlg}
  onclick={(e) => { if (e.target === lbDlg) lbDlg.close(); }}>
  <div class="lightbox-head">
    <span class="lightbox-cap">{lbCaption}</span>
    <div class="lightbox-acts">
      <a class="btn btn-secondary btn-sm" href={lbUrl} target="_blank" rel="noopener noreferrer">Buka tab baru</a>
      <button type="button" class="icon-btn" aria-label="Tutup pratinjau" onclick={() => lbDlg.close()}>
        <Ikon nama="x" />
      </button>
    </div>
  </div>
  <div class="lightbox-stage">
    {#if lbUrl}<img class="lightbox-img" alt="Pratinjau bukti screenshot penuh" src={lbUrl} />{/if}
  </div>
</dialog>
