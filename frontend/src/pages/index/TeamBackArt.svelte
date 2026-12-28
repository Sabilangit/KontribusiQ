<script>
  import TeamCardImage from "./TeamCardImage.svelte";

  let { memberId, active, prefetch, playing, reduce } = $props();

  const art = $derived(`/img/team/diorama/${memberId}`);
  const large = typeof window !== "undefined" &&
    window.matchMedia("(min-width: 800px)").matches && !navigator.connection?.saveData;
  const assetVersion = "loop2";
  const posterSize = $derived(large && active && reduce ? "" : "-small");
  const poster = $derived(prefetch || active ? `${art}${posterSize}.webp?v=${assetVersion}` : undefined);
  const movie = $derived(`${art}${large ? "-large" : ""}.mp4?v=${assetVersion}`);
  const hasPetals = $derived(memberId === "naila" || memberId === "raihan");
  let video = $state();
  let firstFrame = $state(false);

  $effect(() => {
    const player = video;
    firstFrame = false;
    if (!player?.requestVideoFrameCallback) return;
    const callback = player.requestVideoFrameCallback(() => { firstFrame = true; });
    return () => player.cancelVideoFrameCallback(callback);
  });

  $effect(() => {
    const player = video;
    if (!player || !playing) return;
    player.muted = true;
    player.play().catch(() => {});
    return () => player.pause();
  });
</script>

<span class="team-back-art" data-painting={memberId} data-live={String(playing)} aria-hidden="true">
  <TeamCardImage className="team-back-poster" preview={memberId} src={poster} width={540} height={736} />
  {#if active && !reduce}
    <video
      class="team-back-film"
      class:has-frame={firstFrame}
      bind:this={video}
      src={movie}
      onplaying={() => { if (!video?.requestVideoFrameCallback) firstFrame = true; }}
      onerror={() => { firstFrame = false; }}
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
