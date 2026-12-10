<script>
  import { onMount } from "svelte";

  let dark = $state(false);

  onMount(() => {
    const sync = () => { dark = window.UI.getTheme() === "dark"; };
    sync();
    window.addEventListener("kontribusiq:theme", sync);
    return () => window.removeEventListener("kontribusiq:theme", sync);
  });
</script>

<button
  class="btn btn-quiet btn-sm"
  type="button"
  aria-label="Ganti tema gelap atau terang"
  aria-pressed={dark}
  onclick={() => window.UI.toggleTheme()}
>
  <svg class="icon" aria-hidden="true"><use href={dark ? "/icons.svg#sun" : "/icons.svg#moon"}/></svg>
  {dark ? "Terang" : "Gelap"}
</button>
