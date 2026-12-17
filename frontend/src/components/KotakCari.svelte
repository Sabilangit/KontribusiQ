<script>
  import { onDestroy } from "svelte";

  // Kotak pencarian bersama: tombol bersihkan muncul dan hilang dengan
  // animasi, fokus input bertransisi halus (CSS .search di daftar.css).
  let {
    value = $bindable(""),
    id,
    label,
    placeholder,
    oninput,
    onclear,
  } = $props();

  let input;
  let meninggalkan = $state(false);
  let timer = null;

  function bersihkan() {
    if (!value || meninggalkan) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const selesai = () => {
      meninggalkan = false;
      value = "";
      onclear?.();
      input?.focus();
    };
    if (reduced) {
      selesai();
      return;
    }
    meninggalkan = true;
    timer = setTimeout(selesai, 140);
  }

  onDestroy(() => clearTimeout(timer));
</script>

<div class="search">
  <label class="sr-only" for={id}>{label}</label>
  <svg class="icon" aria-hidden="true"><use href="/icons.svg#search" /></svg>
  <input
    bind:this={input}
    bind:value
    class="input"
    {id}
    type="search"
    {placeholder}
    autocomplete="off"
    oninput={(event) => oninput?.(event.currentTarget.value)}
  >
  {#if value}
    <button
      class="search-clear"
      class:is-leaving={meninggalkan}
      type="button"
      aria-label="Bersihkan pencarian"
      onclick={bersihkan}
    >
      <svg class="icon" aria-hidden="true"><use href="/icons.svg#x" /></svg>
    </button>
  {/if}
</div>
