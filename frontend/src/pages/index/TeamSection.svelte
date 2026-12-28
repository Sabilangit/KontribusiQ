<script>
  import { onMount, tick } from "svelte";
  import { attachLanyard } from "./lanyard.js";

  let { paused = false, reduce = false, section = $bindable() } = $props();

  const members = [
    { id: "naila", short: "Naila", name: "Naila Fauziah Hasanah", role: "Project Lead", portrait: "anggota-01.png",
      contribution: "Menentukan prioritas dan membagi pekerjaan tim di setiap tahap proyek." },
    { id: "ridho", short: "Ridho", name: "Ahmad Ridho Ramadhan", role: "Software Engineer", portrait: "anggota-02.png",
      contribution: "Menghubungkan antarmuka dengan server dan basis data KontribusiQ." },
    { id: "sabil", short: "Sabil", name: "Sabil Ahmad", role: "UI/UX Visual Designer", portrait: "anggota-03.png",
      contribution: "Merancang warna, tipografi, dan tata letak setiap halaman." },
    { id: "raihan", short: "Raihan", name: "Muhammad Raihan Suryadani", role: "UI/UX Interaction Designer", portrait: "anggota-04.png",
      contribution: "Merancang alur dari membuat tugas sampai menilai kontribusi rekan." },
  ];
  const line = "M50 100 C50 76 50 42 50 14 V-500";
  const lastScene = members.length + 1;
  const passes = [];
  const selectors = [];
  let stage;
  let frame = 0;
  let inRange = $state(false);
  let mounted = $state(false);
  let scene = $state(0);
  let flipped = $state(false);
  let panorama = $state(false);
  let night = $state(false);
  const lanyards = [];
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
    for (const [index, lanyard] of lanyards.entries()) {
      const offset = index + 1 - progress;
      const distance = Math.abs(offset);
      const focus = 1 - ease(distance);
      const away = Math.max(0, 1 - group - focus);
      lanyard.position(group, focus, Math.sign(offset) * away, ease(entry * (1 + index * .23)));
    }
  }

  function setScene(next) {
    if (next === scene) return;
    flipped = false;
    panorama = next === lastScene;
    night = false;

    scene = next;
  }

  function flip() {
    flipped = !flipped;
    lanyards[scene - 1].nudge(flipped ? -1 : 1);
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
    // Satukan kartu setelah empat potret kembali ke layar.
    const next = Math.round(progress);
    setScene(next === lastScene && progress < lastScene - .22 ? 0 : next);
    arrange(moving ? progress : scene, moving ? Math.max(0, bounds.top / stage.offsetHeight) : 0);
  }

  function scheduleCamera() {
    if (!frame && inRange) frame = requestAnimationFrame(updateCamera);
  }

  async function selectScene(next, keyboard) {
    const previous = scene;
    setScene(next);
    lanyards[next - 1]?.nudge(Math.sign(next - previous));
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

  function pan(event) {
    if (!moving || !panorama) return;
    const offset = event ? event.clientX / window.innerWidth * 2 - 1 : 0;
    for (const lanyard of lanyards) lanyard.pan(offset);
  }

  function togglePanorama() {
    panorama = !panorama;
    night = false;
  }

  function bump(index, direction, strength) {
    if (member || panorama) return;
    const neighbor = index + direction;
    const stacked = stage.clientWidth <= stage.clientHeight * 1.1;
    if (stacked && Math.floor(neighbor / 2) !== Math.floor(index / 2)) return;
    lanyards[neighbor]?.nudge(direction * strength);
  }

  function swing(node, index) {
    const lanyard = attachLanyard(node, (keyboard) => {
      if (member) flip();
      else selectScene(index + 1, keyboard);
    }, (direction, strength) => bump(index, direction, strength));
    lanyards[index] = lanyard;
    $effect(() => lanyard.enable(moving && inRange));
    return { destroy: lanyard.destroy };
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
  <div class="team-stage" role="presentation" onpointermove={pan} onpointerleave={() => pan()} class:is-profile={!!member} class:is-moving={moving}
    class:is-panorama={panorama} class:is-night={night} class:train-running={moving && inRange && panorama} bind:this={stage}>
    <div class="team-cast">
      {#each members as person, index (person.id)}
        {@const strap = "tali-" + person.id}
        <button
          type="button"
          class="team-rig"
          data-member={person.id}
          class:is-front={member === person}
          class:is-flipped={panorama || (member === person && flipped)}
          aria-label={member === person ? (flipped ? "Tampilkan foto " : "Balik kartu ") + person.short : `${person.name}, ${person.role}`}
          inert={!!member && member !== person}
          bind:this={passes[index]}
          use:swing={index}
        >
          <svg class="team-ribbon" viewBox="0 0 100 100" aria-hidden="true">
            <path d={line} stroke="#163b92" stroke-width="12" fill="none" />
            <path d={line} stroke="#a9c8ff" stroke-width="10" stroke-dasharray="1.3 1" fill="none" />
            <path id={strap} d={line} stroke="#1952eb" stroke-width="9" fill="none" />
            <text dy="2.4"><textPath href={"#" + strap} startOffset="9">KontribusiQ　 KontribusiQ　 KontribusiQ</textPath></text>
          </svg>
          <span class="team-swing" aria-hidden="true">
            <span class="team-clasp"></span>
            <span class="team-tilt">
              <span class="team-flip">
                <span class="team-pass">
                  <span class="team-print">
                    <span class="team-slot"></span>
                    <img class="team-mark" src="/logo.svg" alt="" width="28" height="28" draggable="false" />
                    <span class="team-number">0{index + 1}</span>
                    <img class="team-face" src={`/img/team/${person.portrait}`} alt="" width="682" height="1024" loading="lazy" decoding="async" draggable="false" />
                  </span>
                  <span class="team-seal">
                    <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linejoin="round" stroke-linecap="round">
                      {#if person.id === "naila"}
                        <path d="M7 27V6c6-5 11 5 19 0v13c-8 5-13-5-19 0" />
                      {:else if person.id === "ridho"}
                        <path d="m10 9-7 7 7 7m12-14 7 7-7 7M19 5 13 27" />
                      {:else if person.id === "sabil"}
                        <path d="m5 5 16 4 3 11-4 4-11-3L5 5l9 9m5 11 6-6 3 3-6 6z" />
                        <circle cx="16" cy="16" r="2.4"/>
                      {:else}
                        <path d="m6 5 21 10-9 3-3 9zM19 6l1-3m4 6 3-2M6 20l-3 1"/>
                      {/if}
                    </svg>
                  </span>
                  <span class="team-caption">
                    <span class="team-credit">{person.name}</span>
                    <span class="team-credit-role">{person.role}</span>
                  </span>
                </span>
                <span class="team-pass team-back">
                  <span class="team-slot"></span>
                  <span class="team-imprint">KontribusiQ <span>0{index + 1} / 04</span></span>
                  <svg viewBox="0 0 200 142" fill="none" stroke="currentColor" stroke-width="1.6">
                    {#if person.id === "naila"}
                      {#each Array(12) as _, i (i)}
                        <path transform={`translate(0 ${i * 5})`} d="M100 5 179 43 100 81 21 43Z" />
                      {/each}
                    {:else if person.id === "ridho"}
                      {#each Array(10) as _, i (i)}
                        <path transform={`translate(${i * 3.5} 0)`} d="M62 24 5 71 62 118 M107 24 164 71 107 118 M101 8 68 134" />
                      {/each}
                    {:else if person.id === "sabil"}
                      {#each Array(24) as _, i (i)}
                        <ellipse cx="100" cy="36" rx="16" ry="32" transform={`rotate(${i * 15} 100 71)`} />
                      {/each}
                    {:else}
                      {#each Array(13) as _, i (i)}
                        <path transform={`translate(${i * 5} ${-i * 2})`} d="M20 29 112 72 74 82 56 132Z" />
                      {/each}
                    {/if}
                  </svg>
                  <span class="team-note">{person.contribution}</span>
                  <span class="team-window">
                    <span class="team-city">
                      <span class="team-light"></span>
                      <span class="team-train"></span>
                      <span class="team-rails"></span>
                    </span>
                  </span>
                </span>
              </span>
            </span>
          </span>
        </button>
      {/each}
    </div>

    <div class="team-intro">
      <h2 id="tim-heading">{#if panorama}Empat peran. <span>Satu tim.</span>{:else}Di balik <span>KontribusiQ.</span>{/if}</h2>
      <div class="team-controls">
        <button type="button" class="team-action" onclick={togglePanorama} aria-pressed={panorama}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h7v16H3zM14 4h7v16h-7z" /></svg>
          {panorama ? "Lihat tim" : "Satukan kartu"}
        </button>
        {#if panorama}
          <button type="button" class="team-action" onclick={() => night = !night} aria-pressed={night}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {#if night}<circle cx="12" cy="12" r="5"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1"/>
              {:else}<path d="M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z"/>{/if}
            </svg>
            {night ? "Kembali ke senja" : "Lihat malam"}
          </button>
          <span class="team-reader" aria-live="polite">Empat kartu membentuk panorama Jakarta saat {night ? "malam" : "senja"} dengan kereta di depan Monas.</span>
        {:else}
          <button type="button" class="team-action" onclick={(event) => selectScene(1, event.detail === 0)}>
            Kenali tim
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7" /></svg>
          </button>
        {/if}
      </div>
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
        <div class="team-controls">
          <button type="button" class="team-action" onclick={flip}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 8V3m0 5h-5m5 0a9 9 0 1 0 .4 7" /></svg>
            {flipped ? "Lihat foto" : "Balik kartu"}
          </button>
          <button type="button" class="team-action" onclick={(event) => selectScene(0, event.detail === 0)}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12H4m7-7-7 7 7 7" /></svg>
            Semua anggota
          </button>
        </div>
        <span class="team-reader" aria-live="polite">{flipped ? member.contribution : ""}</span>
      </div>
    {/if}
  </div>
</section>
