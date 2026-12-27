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
  const lastScene = members.length + 1;
  const passes = [];
  const selectors = [];
  let stage;
  let frame = 0;
  let inRange = false;
  let mounted = $state(false);
  let scene = $state(0);
  let flipped = $state(false);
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

  function setScene(next) {
    if (next === scene) return;
    flipped = false;
    lanyards[next - 1]?.nudge(Math.sign(next - scene));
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
    setScene(Math.round(progress));
    arrange(moving ? progress : scene, moving ? Math.max(0, bounds.top / stage.offsetHeight) : 0);
  }

  function scheduleCamera() {
    if (!frame && inRange) frame = requestAnimationFrame(updateCamera);
  }

  async function selectScene(next, keyboard) {
    const previous = scene;
    setScene(next);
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

  function swing(node, index) {
    const lanyard = attachLanyard(node, (keyboard) => member ? flip() : selectScene(index + 1, keyboard));
    lanyards[index] = lanyard;
    $effect(() => lanyard.enable(moving));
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
  <div class="team-stage" class:is-profile={!!member} class:is-moving={moving} bind:this={stage}>
    <div class="team-cast">
      {#each members as person, index (person.id)}
        {@const strap = "tali-" + person.id}
        <button
          type="button"
          class="team-rig"
          data-member={person.id}
          class:is-front={member === person}
          class:is-flipped={member === person && flipped}
          aria-label={member === person ? (flipped ? "Tampilkan foto " : "Balik kartu ") + person.short : `${person.name}, ${person.role}`}
          inert={!!member && member !== person}
          bind:this={passes[index]}
          use:swing={index}
        >
          <svg class="team-ribbon" viewBox="0 0 100 100" aria-hidden="true">
            <path id={strap} d="M50 100 C50 76 50 42 50 14 V-500" fill="none" />
            <use href={"#" + strap} stroke="#203a8215" stroke-width="13" x="1.5" y="1" />
            <use href={"#" + strap} stroke="#153984" stroke-width="12" />
            <use href={"#" + strap} stroke="#205aff" stroke-width="10.8" />
            <use href={"#" + strap} stroke="#c1d5ff" stroke-width="10" stroke-dasharray="1.3 1" />
            <use href={"#" + strap} stroke="#134ade" stroke-width="9" />
            <use href={"#" + strap} stroke="#ffffff25" stroke-width="11" stroke-dasharray=".32 .6" />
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
                    <img class="team-face" src={`/img/team/${person.portrait}`} alt="" width="682" height="1024" loading="lazy" decoding="async" draggable="false" />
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
                </span>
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
