<script>
  let { running, onstep, onfootstep } = $props();

  const assemblyTime = 940;
  const travelTime = 980;
  const stationTime = travelTime + 1330;
  const stops = 4;
  const exitTime = 1040;
  const cycle = assemblyTime + stops * stationTime + exitTime;

  let guide;
  let sprite;
  let spriteFrame = -1;
  let previousX;
  let previousOpacity;
  let elapsed = 0;
  let activeStep = -1;
  let footfall = -1;

  // The atlas is 8 × 4. Frames 0–7 walk, 8–15 point, 16–23 celebrate, 24 rest.
  function draw(frame, x, opacity) {
    if (frame !== spriteFrame) {
      spriteFrame = frame;
      const column = frame % 8;
      const row = Math.floor(frame / 8);
      sprite.style.transform = `translate3d(${column * -12.5}%, ${row * -25}%, 0)`;
    }
    if (x !== previousX) {
      previousX = x;
      guide.style.transform = `translate3d(calc(var(--guide-gap) * ${x}), 0, 0)`;
    }
    if (opacity !== previousOpacity) {
      previousOpacity = opacity;
      guide.style.opacity = opacity;
    }
  }

  function select(step) {
    if (activeStep === step) return;
    activeStep = step;
    onstep(step);
  }

  const ease = (t) => t * t * (3 - 2 * t);
  function walk(ms) {
    const frame = Math.floor(ms / 62);
    const nextFootfall = Math.floor(frame / 4);
    if (footfall !== nextFootfall) {
      footfall = nextFootfall;
      onfootstep();
    }
    return frame % 8;
  }

  function animate() {
    const time = (elapsed % cycle) - assemblyTime;
    if (time < 0) {
      select(-1);
      draw(24, -2.45, 0);
      return;
    }

    const index = Math.floor(time / stationTime);
    if (index >= stops) {
      const exit = time - stops * stationTime;
      select(-1);
      draw(walk(exit), 1.5 + ease(exit / exitTime), 1 - ease(exit / exitTime));
      return;
    }

    const arrival = time - stationTime * index - travelTime;
    const station = index - 1.5;
    if (arrival < 0) {
      const distance = (arrival + travelTime) / travelTime;
      select(-1);
      draw(walk(arrival + travelTime), station - 1 + ease(distance), index === 0 ? Math.min(1, 3 * distance) : 1);
      return;
    }

    footfall = -1;
    const gesture = Math.floor(arrival / 85);
    select(arrival >= 155 ? index : -1);
    draw(gesture >= 8 ? 24 : (index === 3 ? 16 : 8) + gesture, station, 1);
  }

  $effect(() => {
    if (!running) return;
    let request;
    let last;
    function frame(now) {
      if (last !== undefined) elapsed += now - last;
      last = now;
      animate();
      request = requestAnimationFrame(frame);
    }
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  });
</script>

<div class="team-guide-track" aria-hidden="true">
  <span class="team-guide-markers"><i></i><i></i><i></i><i></i></span>
  <span class="team-guide" bind:this={guide}>
    <span class="team-guide-shadow"></span>
    <span class="team-guide-pose">
      <img
        bind:this={sprite}
        class="team-guide-sprite"
        src="/img/team/kontribusiq-guide.webp"
        alt=""
        width="1408"
        height="704"
        decoding="async"
        draggable="false"
      />
    </span>
  </span>
</div>
