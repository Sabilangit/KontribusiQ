<script>
  import TeamCardImage from "./TeamCardImage.svelte";

  let { name, prefetch, active, running, oncue, resume } = $props();
  const base = $derived("/img/team/press/" + name);
  const group = $derived(name === "wide" || name === "tall");
  let player = $state();
  let visible = $state(false);

  // Cue times follow the edit. The full film starts halfway through the print cycle.
  const beats = {
    group: [[.55, "ink"], [2.4, "pull"], [3.38, "lock"], [6.34, "paper"], [8.66, "pins"], [11.58, "ink"]],
    naila: [[1.84, "paper"]],
    ridho: [[2.1, "pins"]],
    sabil: [[.18, "ink"], [2.48, "ink"]],
    raihan: [[2.69, "lock"]],
  };

  $effect(() => {
    const video = player;
    if (!video) return;
    visible = false;
    if (resume?.time) video.currentTime = resume.time;
    return () => {
      if (resume && video.readyState >= 2) resume.time = video.currentTime;
    };
  });

  $effect(() => {
    const video = player;
    if (!video || !running) return;
    const cues = beats[group ? "group" : name];
    let last = video.currentTime;
    let frame;
    function present(time) {
      if (video.readyState < 2 || video.seeking) return;
      visible = true;
      if (time < last) last = -1;
      for (const [at, cue] of cues) {
        if (last < at && at <= time && time - at < .28) oncue(cue);
      }
      last = time;
    }
    function tick(_, metadata) {
      present(metadata.mediaTime);
      frame = video.requestVideoFrameCallback(tick);
    }
    const fallback = () => present(video.currentTime);
    if (video.requestVideoFrameCallback) frame = video.requestVideoFrameCallback(tick);
    else {
      video.addEventListener("playing", fallback);
      video.addEventListener("timeupdate", fallback);
    }
    video.muted = true;
    video.play().catch(() => {});
    return () => {
      if (frame !== undefined) video.cancelVideoFrameCallback(frame);
      video.removeEventListener("timeupdate", fallback);
      video.removeEventListener("playing", fallback);
      video.pause();
    };
  });
</script>

<span class="press-screen" class:press-wall={group} aria-hidden="true">
  <TeamCardImage className="press-still" preview={"press-" + name}
    src={prefetch || active ? base + ".webp" : undefined}
    width={name === "wide" ? 1600 : 400} height={544} />
  {#if active}
    <video bind:this={player} muted playsinline loop preload="none" class:has-frame={visible}
      onerror={() => visible = false} src={base + ".mp4"}></video>
  {/if}
</span>
