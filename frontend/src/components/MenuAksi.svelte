<script>
  import { onDestroy, tick } from "svelte";

  // Menu aksi baris tabel (kebab ⋮) bersama untuk halaman admin, mata kuliah,
  // dan daftar proyek — pola visual yang sama dengan menu tugas di proyek.
  // Menu diposisikan fixed dari rect tombol supaya tidak terpotong overflow
  // panel tabel dan tidak keluar viewport (baris terakhir membuka ke atas).
  // Animasi masuk dan keluar; klik luar / Escape menutup dengan animasi.
  let { label, items = [], disabled = false } = $props();

  const DURASI_KELUAR = 150;
  const LEBAR_MENU = 208;
  const uid = Math.random().toString(36).slice(2, 9);
  const menuId = `menu-aksi-${uid}`;
  const triggerId = `menu-aksi-tombol-${uid}`;

  let fase = $state("tertutup"); // tertutup | terbuka | menutup
  let tombol = $state(null);
  let menu = $state(null);
  let posisi = $state({ left: 0, top: 0, keAtas: false });
  let timer = null;

  const terbuka = $derived(fase === "terbuka");

  function gerakDikurangi() {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function hitungPosisi() {
    const rect = tombol.getBoundingClientRect();
    const tinggiMenu = Math.min(menu?.offsetHeight || items.length * 40 + 8, window.innerHeight - 16);
    const keAtas = window.innerHeight - rect.bottom < tinggiMenu + 12 && rect.top > tinggiMenu + 12;
    posisi = {
      left: Math.max(8, Math.min(rect.right - LEBAR_MENU, window.innerWidth - LEBAR_MENU - 8)),
      top: keAtas ? Math.max(8, rect.top - tinggiMenu - 6) : rect.bottom + 6,
      keAtas,
    };
  }

  async function buka(fokusPertama = false) {
    if (disabled || fase === "terbuka") return;
    clearTimeout(timer);
    // Hanya satu menu aksi terbuka dalam satu waktu.
    window.dispatchEvent(new CustomEvent("kontribusiq:menu-aksi-buka", { detail: uid }));
    fase = "terbuka";
    await tick();
    // Bisa saja sudah ditutup sebelum tick selesai; jangan posisikan atau
    // pindahkan fokus ke menu yang sedang menutup.
    if (fase !== "terbuka") return;
    hitungPosisi();
    if (fokusPertama) menu?.querySelector("[role='menuitem']:not([disabled])")?.focus();
  }

  function tutup(kembalikanFokus = false) {
    if (fase === "menutup") {
      // Item yang fokus akan unmount; kembalikan fokus sebelum hilang.
      if (kembalikanFokus) tombol?.focus();
      return;
    }
    if (fase !== "terbuka") return;
    if (kembalikanFokus) tombol?.focus();
    if (gerakDikurangi()) {
      fase = "tertutup";
      return;
    }
    fase = "menutup";
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (fase === "menutup") fase = "tertutup";
    }, DURASI_KELUAR);
  }

  function toggle() {
    if (terbuka) tutup();
    else void buka();
  }

  function pilih(item) {
    // Guard fase: Enter/Space berulang selama animasi keluar tidak boleh
    // memicu item dua kali.
    if (item.disabled || fase !== "terbuka") return;
    tutup();
    // Fokus kembali ke tombol sebelum aksi berjalan, supaya dialog yang
    // dibuka aksi mencatat tombol ini sebagai asal fokus, bukan body.
    tombol?.focus();
    item.onclick?.();
  }

  function pilihTautan(event, item) {
    if (item.disabled || fase !== "terbuka") {
      event.preventDefault();
      return;
    }
    tutup();
    // Navigasi penuh tidak butuh ini, tapi tautan yang dicegat router SPA
    // tetap meninggalkan fokus di tombol, bukan di item yang unmount.
    tombol?.focus();
  }

  function onDokumenKlik(event) {
    if (!terbuka) return;
    if (event.target.closest(`#${menuId}`) || event.target.closest(`#${triggerId}`)) return;
    tutup();
  }

  function onMenuLain(event) {
    if (event.detail !== uid) tutup();
  }

  function onGeser() {
    // Posisi fixed tidak mengikuti scroll; tutup agar tidak melayang lepas.
    tutup();
  }

  function onTombolKeydown(event) {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void buka(true);
    }
  }

  function onMenuKeydown(event) {
    const itemEls = [...menu.querySelectorAll("[role='menuitem']:not([disabled])")];
    const indeks = itemEls.indexOf(document.activeElement);
    if (event.key === "Escape") {
      event.preventDefault();
      tutup(true);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      itemEls[(indeks + 1) % itemEls.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      itemEls[(indeks - 1 + itemEls.length) % itemEls.length]?.focus();
    } else if (event.key === "Home") {
      event.preventDefault();
      itemEls[0]?.focus();
    } else if (event.key === "End") {
      event.preventDefault();
      itemEls[itemEls.length - 1]?.focus();
    } else if (event.key === "Tab") {
      tutup();
    }
  }

  onDestroy(() => clearTimeout(timer));
</script>

<svelte:document onclick={onDokumenKlik} />
<svelte:window onkontribusiq:menu-aksi-buka={onMenuLain} onresize={onGeser} onscroll={onGeser} />

<div class="row-action-menu">
  <button
    type="button"
    class="row-action-trigger"
    id={triggerId}
    aria-haspopup="menu"
    aria-expanded={terbuka}
    aria-controls={menuId}
    aria-label={label}
    {disabled}
    bind:this={tombol}
    onclick={toggle}
    onkeydown={onTombolKeydown}
  >
    <svg class="icon" aria-hidden="true"><use href="/icons.svg#more-vertical" /></svg>
  </button>
  {#if fase !== "tertutup"}
    <div
      class="row-action-pop"
      class:is-up={posisi.keAtas}
      class:is-closing={fase === "menutup"}
      id={menuId}
      role="menu"
      tabindex="-1"
      aria-labelledby={triggerId}
      style={`left:${posisi.left}px;top:${posisi.top}px`}
      bind:this={menu}
      onkeydown={onMenuKeydown}
    >
      {#each items as item (item.label)}
        {#if item.href}
          <a
            class="row-action-item"
            class:is-danger={item.danger}
            role="menuitem"
            href={item.href}
            aria-label={item.aria || item.label}
            aria-disabled={item.disabled || undefined}
            onclick={(event) => pilihTautan(event, item)}
          >
            <svg class="icon" aria-hidden="true"><use href={`/icons.svg#${item.icon}`} /></svg>
            <span>{item.label}</span>
            {#if item.aktif}<svg class="icon row-action-check" aria-hidden="true"><use href="/icons.svg#check" /></svg>{/if}
          </a>
        {:else}
          <button
            type="button"
            class="row-action-item"
            class:is-danger={item.danger}
            role="menuitem"
            aria-label={item.aria || item.label}
            disabled={item.disabled}
            onclick={() => pilih(item)}
          >
            <svg class="icon" aria-hidden="true"><use href={`/icons.svg#${item.icon}`} /></svg>
            <span>{item.label}</span>
            {#if item.aktif}<svg class="icon row-action-check" aria-hidden="true"><use href="/icons.svg#check" /></svg>{/if}
          </button>
        {/if}
      {/each}
    </div>
  {/if}
</div>
