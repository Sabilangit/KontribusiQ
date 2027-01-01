<script>
  let { running, onstep, onfootstep, jump = null, currentStep = -1, onselect } = $props();

  const assemblyTime = 940;
  const travelTime = 980;
  const stationTime = travelTime + 1330;
  const stops = 4;
  const exitTime = 1040;
  const cycle = assemblyTime + stops * stationTime + exitTime;
  const stopLabels = ["1. Bagi tugas", "2. Catat progres", "3. Tinjau skor", "4. Ekspor laporan"];

  let guide;
  let sprite;
  let spriteFrame = -1;
  let previousX;
  let previousOpacity;
  let currentX = -2.45;
  let currentOpacity = 0;
  let facingLeft = $state(false);
  let elapsed = 0;
  let activeStep = -1;
  let footfall = -1;
  let manual = null;

  // The atlas is 8 × 4. Frames 0–7 walk, 8–15 point, 16–23 celebrate, 24 rest.
  function draw(frame, x, opacity) {
    currentX = x;
    currentOpacity = opacity;
    if (!sprite || !guide) return;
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
    if (manual) {
      const dt = elapsed - manual.started;
      if (dt < manual.walkMs) {
        const p = ease(dt / manual.walkMs);
        const nextX = manual.fromX + (manual.toX - manual.fromX) * p;
        const op = manual.opacity + (1 - manual.opacity) * Math.min(1, p * 3);
        draw(walk(dt), nextX, op);
        return;
      }
      facingLeft = false;
      const arrival = dt - manual.walkMs;
      if (arrival < manual.holdMs) {
        footfall = -1;
        const gesture = Math.floor(arrival / 85);
        if (!manual.triggered && arrival >= 80) {
          manual.triggered = true;
          select(manual.step);
        }
        draw(gesture >= 8 ? 24 : (manual.step === 3 ? 16 : 8) + gesture, manual.toX, 1);
        return;
      }
      elapsed = assemblyTime + (manual.step + 1) * stationTime;
      manual = null;
    }

    const time = (elapsed % cycle) - assemblyTime;
    if (time < 0) {
      facingLeft = false;
      select(-1);
      draw(24, -2.45, 0);
      return;
    }

    const index = Math.floor(time / stationTime);
    if (index >= stops) {
      facingLeft = false;
      const exit = time - stops * stationTime;
      select(-1);
      draw(walk(exit), 1.5 + ease(exit / exitTime), 1 - ease(exit / exitTime));
      return;
    }

    const arrival = time - stationTime * index - travelTime;
    const station = index - 1.5;
    if (arrival < 0) {
      facingLeft = false;
      const distance = (arrival + travelTime) / travelTime;
      select(-1);
      draw(walk(arrival + travelTime), station - 1 + ease(distance), index === 0 ? Math.min(1, 3 * distance) : 1);
      return;
    }

    footfall = -1;
    facingLeft = false;
    const gesture = Math.floor(arrival / 85);
    select(arrival >= 155 ? index : -1);
    draw(gesture >= 8 ? 24 : (index === 3 ? 16 : 8) + gesture, station, 1);
  }

  $effect(() => {
    const req = jump;
    if (!req || req.step < 0 || req.step >= stops) return;
    const toX = req.step - 1.5;
    if (!running) {
      facingLeft = false;
      draw(req.step === 3 ? 20 : 12, toX, 1);
      select(req.step);
      return;
    }
    const visibleNow = currentOpacity > 0;
    const fromX = visibleNow ? currentX : toX - 1;
    const walkMs = Math.max(240, Math.min(920, Math.abs(toX - fromX) * 520));
    facingLeft = toX < fromX - .01;
    manual = { fromX, toX, step: req.step, started: elapsed, walkMs, holdMs: 2600, opacity: currentOpacity, triggered: false };
    select(-1);
  });

  $effect(() => {
    if (!running) return;
    let request;
    let last;
    function frame(now) {
      if (last !== undefined) elapsed += Math.min(64, now - last);
      last = now;
      animate();
      request = requestAnimationFrame(frame);
    }
    request = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(request);
  });
</script>

<div class="team-guide-track">
  <div class="team-guide-markers" role="group" aria-label="Pilih langkah alur kerja">
    {#each stopLabels as label, i (label)}
      <button
        type="button"
        class="team-guide-stop"
        class:is-active={currentStep === i}
        aria-label={label}
        aria-pressed={currentStep === i}
        onclick={() => onselect?.(i)}
      >
        <i aria-hidden="true"></i>
        <span aria-hidden="true">0{i + 1}</span>
      </button>
    {/each}
  </div>
  <span class="team-guide" bind:this={guide} aria-hidden="true">
    <span class="team-guide-shadow"></span>
    <span class="team-guide-pose" class:is-facing-left={facingLeft}>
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
