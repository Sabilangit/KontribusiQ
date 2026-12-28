<script>
  let { memberId, playing, reduce } = $props();

  const art = $derived(`/img/team/diorama/${memberId}`);
  const large = typeof window !== "undefined" &&
    window.matchMedia("(min-width: 800px)").matches && !navigator.connection?.saveData;
  const assetVersion = "loop2";
  const poster = $derived(`${art}${large ? "" : "-small"}.webp?v=${assetVersion}`);
  const movie = $derived(`${art}${large ? "-large" : ""}.mp4?v=${assetVersion}`);
  const hasPetals = $derived(memberId === "naila" || memberId === "raihan");
  let video = $state();

  $effect(() => {
    const player = video;
    if (!player || !playing) return;
    player.muted = true;
    player.play().catch(() => {});
    return () => player.pause();
  });
</script>

<span class="team-back-art" data-painting={memberId} data-live={String(playing)} aria-hidden="true">
  {#if reduce}
    <img class="team-back-film" src={poster} width="810" height="1104" alt="" />
  {:else}
    <video
      class="team-back-film"
      bind:this={video}
      src={movie}
      poster={poster}
      preload="none"
      muted
      playsinline
      loop
      width="810"
      height="1104"
    ></video>
    <span class="team-paint-foil" style:--paint-foil={`url("${art}-foil.webp")`}></span>
    {#if hasPetals}
      <span class="team-paint-response team-paint-petals" style:--paint-petal={`url("${art}-particle.webp")`}>
        <i></i><i></i><i></i>
      </span>
    {:else}
      <span class="team-paint-response" class:team-paint-ripple={memberId === "sabil"}
        class:team-paint-iris={memberId === "ridho"}></span>
    {/if}
  {/if}
</span>
