<script>
  import { onMount, tick } from "svelte";

  let { paused = false, reduce = false, section = $bindable() } = $props();

  const members = [
    { id: "naila", short: "Naila", name: "Naila Fauziah Hasanah", role: "Project Lead", portrait: "anggota-01.png" },
    { id: "ridho", short: "Ridho", name: "Ahmad Ridho Ramadhan", role: "Software Engineer", portrait: "anggota-02.png" },
    { id: "sabil", short: "Sabil", name: "Sabil Ahmad", role: "UI/UX Visual Designer", portrait: "anggota-03.png" },
    { id: "raihan", short: "Raihan", name: "Muhammad Raihan Suryadani", role: "UI/UX Interaction Designer", portrait: "anggota-04.png" },
  ];
  const lastScene = members.length + 1;
  const passes = [];
  const selectors = [];
  let stage;
  let frame = 0;
  let inRange = false;
  let mounted = $state(false);
  let scene = $state(0);
  const member = $derived(members[scene - 1]);
  const scrollDriven = $derived(mounted && !reduce);
  const moving = $derived(scrollDriven && !paused);

  // Beri jeda di setiap profil agar nama tetap terbaca di sela transisi.
  function ease(value) {
    const t = Math.max(0, Math.min(1, (value - 0.15) / 0.7));
    return t * t * (3 - 2 * t);
  }

  function arrange(progress, entry = 0) {
    const group = 1 - ease(Math.min(progress, lastScene - progress));
    for (const [index, pass] of passes.entries()) {
      const offset = index + 1 - progress;
      const distance = Math.abs(offset);
      const focus = 1 - ease(distance);
      const away = Math.max(0, 1 - group - focus);
      pass.style.setProperty("--entry", ease(entry + index * entry * 0.23));
      pass.style.setProperty("--focus", focus);
      pass.style.setProperty("--away", away);
      pass.style.setProperty("--turn", Math.sign(offset) * away);
    }
  }

  function updateCamera() {
    frame = 0;
    const bounds = section.getBoundingClientRect();
    const distance = bounds.height - stage.offsetHeight;
    if (!scrollDriven || distance < 1) {
      arrange(scene);
      return;
    }
    const progress = Math.max(0, Math.min(lastScene, -bounds.top / distance * lastScene));
    scene = Math.round(progress);
    arrange(moving ? progress : scene, moving ? Math.max(0, bounds.top / stage.offsetHeight) : 0);
  }

  function scheduleCamera() {
    if (!frame && inRange) frame = requestAnimationFrame(updateCamera);
  }

  async function selectScene(next, keyboard) {
    const previous = scene;
    scene = next;
    const bounds = section.getBoundingClientRect();
    const distance = bounds.height - stage.offsetHeight;
    if (scrollDriven && distance >= 1) {
      window.scrollTo({
        top: window.scrollY + bounds.top + distance * next / lastScene,
        behavior: "instant",
      });
    }
    arrange(next);
    if (keyboard) {
      await tick();
      const target = next ? selectors[next - 1] : passes[previous - 1] ?? passes[0];
      target.focus({ preventScroll: true });
    }
  }

  // Pangkal tali menjadi titik putar. Saat dilepas, simpangan mereda seperti bandul.
  function swing(node, index) {
    let drag = null;
    let suppressClick = false;
    let release;
    const pivot = node.querySelector(".team-swing");
    const plastic = node.querySelector(".team-pass");
    const reset = () => {
      plastic.style.removeProperty("--tilt");
      plastic.style.removeProperty("--pitch");
      plastic.style.removeProperty("--shine-x");
    };

    function start(event) {
      if (!moving || !event.isPrimary || event.button !== 0) return;
      release?.cancel();
      suppressClick = false;
      drag = { x: event.clientX, angle: 0 };
      node.setPointerCapture(event.pointerId);
    }

    function move(event) {
      if (!moving || !event.isPrimary) return;
      if (drag) {
        const delta = event.clientX - drag.x;
        if (Math.abs(delta) > 6) suppressClick = true;
        drag.angle = Math.max(-22, Math.min(22, -delta / node.offsetWidth * 32));
        pivot.style.transform = `rotateZ(${drag.angle}deg)`;
        plastic.style.setProperty("--tilt", `${drag.angle * 1.4}deg`);
        plastic.style.setProperty("--shine-x", `${50 - drag.angle * 2}%`);
      } else if (event.pointerType === "mouse") {
        const rect = node.getBoundingClientRect();
        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;
        plastic.style.setProperty("--tilt", `${(x - 0.5) * 22}deg`);
        plastic.style.setProperty("--pitch", `${(0.5 - y) * 15}deg`);
        plastic.style.setProperty("--shine-x", `${x * 100}%`);
      }
    }

    function end() {
      if (!drag) return;
      const angle = drag.angle;
      drag = null;
      pivot.style.removeProperty("transform");
      if (angle && moving) {
        release = pivot.animate(
          [1, -.44, .19, -.075, .025, 0].map(factor => ({
            transform: `rotateZ(${angle * factor}deg)`,
            easing: "ease-in-out",
          })),
          { duration: 1200 }
        );
      }
      reset();
    }

    function activate(event) {
      if (!suppressClick || event.detail === 0) selectScene(member ? 0 : index + 1, event.detail === 0);
      suppressClick = false;
    }

    node.addEventListener("pointerdown", start);
    node.addEventListener("pointermove", move);
    node.addEventListener("pointerleave", reset);
    node.addEventListener("lostpointercapture", end);
    node.addEventListener("click", activate);
    $effect(() => {
      if (!moving) {
        release?.cancel();
        end();
        reset();
      }
    });
    return {
      destroy() {
        release?.cancel();
        node.removeEventListener("pointerdown", start);
        node.removeEventListener("pointermove", move);
        node.removeEventListener("pointerleave", reset);
        node.removeEventListener("lostpointercapture", end);
        node.removeEventListener("click", activate);
      },
    };
  }

  $effect(() => {
    if (mounted && moving) scheduleCamera();
    else if (mounted) arrange(scene);
  });

  onMount(() => {
    mounted = true;
    const observer = new IntersectionObserver(([entry]) => {
      inRange = entry.isIntersecting;
      scheduleCamera();
    }, { rootMargin: "400px 0px" });
    observer.observe(section);
    window.addEventListener("scroll", scheduleCamera, { passive: true });
    window.addEventListener("resize", scheduleCamera);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", scheduleCamera);
      window.removeEventListener("resize", scheduleCamera);
      cancelAnimationFrame(frame);
    };
  });
</script>

<section class="team-section" id="tim" aria-labelledby="tim-heading" class:team-track={scrollDriven} bind:this={section}>
  <div class="team-stage" class:is-profile={!!member} class:is-moving={moving} bind:this={stage}>
    <div class="team-cast">
      {#each members as person, index (person.id)}
        <button
          type="button"
          class="team-rig"
          data-member={person.id}
          class:is-front={member === person}
          aria-label={member === person ? "Kembali ke semua anggota" : `${person.name}, ${person.role}`}
          inert={!!member && member !== person}
          bind:this={passes[index]}
          use:swing={index}
        >
          <span class="team-swing" aria-hidden="true">
            <span class="team-ribbon">
              <span>KontribusiQ</span>
              <span>KontribusiQ</span>
            </span>
            <span class="team-clasp"></span>
            <span class="team-pass">
              <span class="team-print">
                <span class="team-slot"></span>
                <img class="team-mark" src="/logo.svg" alt="" width="28" height="28" draggable="false" />
                <img class="team-face" src={`/img/team/${person.portrait}`} alt="" width="682" height="1024" loading="lazy" decoding="async" draggable="false" />
              </span>
              <span class="team-caption">
                <span class="team-credit">{person.name}</span>
                <span class="team-credit-role">{person.role}</span>
              </span>
            </span>
          </span>
        </button>
      {/each}
    </div>

    <div class="team-intro">
      <h2 id="tim-heading">Di balik <span>KontribusiQ.</span></h2>
      <button type="button" class="team-action" onclick={(event) => selectScene(1, event.detail === 0)}>
        Kenali tim
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7" /></svg>
      </button>
    </div>

    {#if member}
      <div class="team-details">
        <div aria-live="polite" aria-atomic="true">
          {#key member.id}
            <div class="team-profile">
              <h3>{member.name}</h3>
              <p>{member.role}</p>
            </div>
          {/key}
        </div>
        <nav class="team-roster" aria-label="Pilih anggota tim">
          {#each members as person, index (person.id)}
            <button type="button" aria-current={member === person ? "true" : undefined}
              bind:this={selectors[index]} onclick={() => selectScene(index + 1)}>{person.short}</button>
          {/each}
        </nav>
        <button type="button" class="team-action" onclick={(event) => selectScene(0, event.detail === 0)}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H4m7-7-7 7 7 7" /></svg>
          Semua anggota
        </button>
      </div>
    {/if}
  </div>
</section>
