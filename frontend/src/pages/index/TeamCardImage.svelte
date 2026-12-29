<script>
  let { preview, src, width, height, className } = $props();

  const previews = import.meta.glob("./team-previews/{anggota-*,press-*}.webp", {
    eager: true, query: "?inline", import: "default",
  });
  const thumbnail = $derived(previews[`./team-previews/${preview}.webp`]);
  let image = $state();
  let ready = $state(false);

  $effect(() => {
    const fullSize = image;
    const url = src;
    ready = false;
    if (!fullSize || !url) return;

    let current = true;
    fullSize.decode().then(
      () => { if (current) ready = true; },
      () => {},
    );
    return () => { current = false; };
  });
</script>

<span class="team-card-image {className}" class:is-ready={ready} aria-hidden="true">
  <img class="team-card-thumbnail" src={thumbnail} {width} {height} alt="" draggable="false" />
  {#if src}
    <img class="team-card-full-image" bind:this={image} {src} {width} {height}
      alt="" decoding="async" draggable="false" />
  {/if}
</span>
