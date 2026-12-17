<script>
  import { onDestroy } from "svelte";

  // Tombol filter + panel popover bersama (pola admin dari PR #13):
  // buka dan tutup dengan animasi, klik luar / Escape menutup.
  let { label, aktif = false, children } = $props();

  const uid = Math.random().toString(36).slice(2, 9);
  const panelId = `panel-filter-${uid}`;

  let terbuka = $state(false);
  let tampil = $state(false);
  let animasi = $state(false);
  let box;
  let timer = null;
  let rafAnimasi = null;
  let rafFokus = null;

  function batalkanRaf() {
    if (rafAnimasi !== null) cancelAnimationFrame(rafAnimasi);
    if (rafFokus !== null) cancelAnimationFrame(rafFokus);
    rafAnimasi = null;
    rafFokus = null;
  }

  function buka() {
    clearTimeout(timer);
    batalkanRaf();
    tampil = true;
    terbuka = true;
    animasi = false;
    rafAnimasi = requestAnimationFrame(() => {
      rafAnimasi = null;
      if (!terbuka) return;
      animasi = true;
    });
    rafFokus = requestAnimationFrame(() => {
      rafFokus = null;
      if (!terbuka) return;
      (box?.querySelector("[aria-pressed='true']") || box?.querySelector(".project-filter-panel button"))?.focus();
    });
  }

  function tutup(kembalikanFokus = false) {
    clearTimeout(timer);
    batalkanRaf();
    terbuka = false;
    animasi = false;
    timer = setTimeout(() => {
      if (!terbuka) tampil = false;
    }, 180);
    if (kembalikanFokus) box?.querySelector(".project-filter-trigger")?.focus();
  }

  function toggle() {
    if (terbuka) tutup();
    else buka();
  }

  function onDokumenKlik(event) {
    if (terbuka && !box?.contains(event.target)) tutup();
  }

  function onDokumenKeydown(event) {
    // Escape menutup dari mana pun fokusnya, bukan hanya di dalam panel.
    if (terbuka && event.key === "Escape") tutup(true);
  }

  onDestroy(() => {
    clearTimeout(timer);
    batalkanRaf();
  });
</script>

<svelte:document onclick={onDokumenKlik} onkeydown={onDokumenKeydown} />

<div class="project-filter" bind:this={box}>
  <button
    class:is-active={aktif}
    class="icon-btn project-filter-trigger"
    type="button"
    aria-label={aktif ? `${label} aktif` : label}
    aria-haspopup="true"
    aria-expanded={terbuka}
    aria-controls={panelId}
    onclick={toggle}
  >
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#filter" /></svg>
  </button>
  <div
    class="project-filter-panel"
    id={panelId}
    role="group"
    aria-label={label}
    aria-hidden={!terbuka}
    data-open={animasi ? "true" : "false"}
    hidden={!tampil}
    inert={!terbuka}
  >
    {@render children()}
  </div>
</div>
