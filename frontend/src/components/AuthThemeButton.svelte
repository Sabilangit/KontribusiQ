<script>
  import { getRuntimeApi } from "../lib/runtime-api.js";
  import { onMount } from "svelte";

  let dark = $state(false);

  onMount(() => {
    const sync = () => { dark = getRuntimeApi("UI").getTheme() === "dark"; };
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
  onclick={() => getRuntimeApi("UI").toggleTheme()}
>
  <svg class="icon" aria-hidden="true"><use href={dark ? "/icons.svg#sun" : "/icons.svg#moon"}/></svg>
  {dark ? "Terang" : "Gelap"}
</button>
