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

  function buka() {
    clearTimeout(timer);
    tampil = true;
    terbuka = true;
    animasi = false;
    requestAnimationFrame(() => {
      animasi = true;
    });
    requestAnimationFrame(() => {
      (box?.querySelector("[aria-pressed='true']") || box?.querySelector(".project-filter-panel button"))?.focus();
    });
  }

  function tutup(kembalikanFokus = false) {
    clearTimeout(timer);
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

  onDestroy(() => clearTimeout(timer));
</script>

<svelte:document onclick={onDokumenKlik} />

<div class="project-filter" bind:this={box}>
  <button
    class:is-active={aktif}
    class="icon-btn project-filter-trigger"
    type="button"
    aria-label={aktif ? `${label} aktif` : label}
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
    onkeydown={(e) => { if (e.key === "Escape") tutup(true); }}
  >
    {@render children()}
  </div>
</div>
