<script>
  import { onMount, tick } from "svelte";
  import { fade } from "svelte/transition";
  import TeamPressFilm from "./TeamPressFilm.svelte";
  import TeamCardImage from "./TeamCardImage.svelte";
  import TeamWorkflowGuide from "./TeamWorkflowGuide.svelte";
  import TeamWorkflowCard from "./TeamWorkflowCard.svelte";
  import TeamCustomCard from "./TeamCustomCard.svelte";
  import { createTeamWorkflowAudio } from "./team-workflow-audio.js";
  import { activeScene } from "./landing-motion.js";
  import { attachLanyard } from "./lanyard.js";

  let { paused = false, reduce = false, section = $bindable() } = $props();

  const members = [
    {
      id: "naila", short: "Naila", name: "Naila Fauziah Hasanah", role: "Project Lead", portrait: "anggota-01.webp",
      contribution: "Menentukan prioritas dan membagi pekerjaan tim di setiap tahap proyek.",
      review: {
        from: "Ridho",
        role: "Software Engineer",
        quote: "Naila jaga ritme kerja tetap terukur—tiap target jelas PIC dan bobotnya sebelum mulai.",
      },
      links: [],
    },
    {
      id: "ridho", short: "Ridho", name: "Ahmad Ridho Ramadhan", role: "Software Engineer", portrait: "anggota-02.webp",
      contribution: "Menghubungkan antarmuka dengan server dan basis data KontribusiQ.",
      review: {
        from: "Sabil",
        role: "UI/UX Visual Designer",
        quote: "Detail kecil dari rancangan selalu dijaga Ridho sampai lolos build dan responsif di server.",
      },
      links: [],
    },
    {
      id: "sabil", short: "Sabil", name: "Sabil Ahmad", role: "UI/UX Visual Designer", portrait: "anggota-03.webp",
      contribution: "Merancang warna, tipografi, dan tata letak setiap halaman.",
      review: {
        from: "Raihan",
        role: "UI/UX Interaction Designer",
        quote: "Sabil nggak berhenti di 'kelihatan bagus'—setiap warna, kontras, dan tipografi punya alasan.",
      },
      links: [],
    },
    {
      id: "raihan", short: "Raihan", name: "Muhammad Raihan Suryadani", role: "UI/UX Interaction Designer", portrait: "anggota-04.webp",
      contribution: "Merancang alur dari membuat tugas sampai menilai kontribusi rekan.",
      review: {
        from: "Naila",
        role: "Project Lead",
        quote: "Raihan bikin alur rumit seperti skor 40/20/40 terasa ringan dan langsung dipahami mahasiswa.",
      },
      links: [],
    },
  ];
  const workflowLabels = ["Bagi tugas", "Catat progres", "Tinjau skor", "Ekspor laporan"];
  const line = "M50 100 C50 76 50 42 50 14 V-500";
  const lastScene = members.length + 1;
  const passes = [];
  const selectors = [];
  let stage;
  let frame = 0;
  let lastFrame = 0;
  let camera = 0;
  let cameraEntry = 0;
  let targetProgress = 0;
  let targetEntry = 0;
  let measure = true;
  let stageHeight = 0;
  let transitions = [];
  let wallLoaded = $state(false);
  let inRange = $state(false);
  let loadCardImages = $state(false);
  let mounted = $state(false);
  let scene = $state(0);
  let flipped = $state(false);
  let portraitLayout = $state(false);
  let openPress = $state(false);
  let pulled = $state();
  const playback = { time: 0 };
  const panorama = $derived(portraitLayout ? "tall" : "wide");
  let workflow = $state(false);
  let stageVisible = $state(false);
  let pageVisible = $state(true);
  let guideStep = $state(-1);
  let soundOn = $state(false);
  let soundLoading = $state(false);
  let soundError = $state(false);
  const sound = createTeamWorkflowAudio();
  const stepSounds = ["task", "evidence", "score", "report"];
  const pressStages = [
    "01 Naila · Memilih lembar kartu",
    "02 Ridho · Mengatur jalur cetak",
    "03 Sabil · Mencetak logo & warna",
    "04 Raihan · Memasang kait & tali",
  ];
  const pressCueMap = {
    paper: { station: 0, nudges: [[0, .22]] },
    pins: { station: 1, nudges: [[1, -.22]] },
    ink: { station: 2, nudges: [[2, .24]] },
    pull: { station: 3, nudges: [[2, .12], [3, -.16]] },
    lock: { station: 3, nudges: [[3, .26]] },
  };
  const sceneNav = [
    { label: "Tim", short: "Tim" },
    { label: "01 Naila", short: "01" },
    { label: "02 Ridho", short: "02" },
    { label: "03 Sabil", short: "03" },
    { label: "04 Raihan", short: "04" },
    { label: "Cetak Malam", short: "Cetak" },
  ];
  let pressStation = $state(-1);
  let customPhase = $state("closed");
  let printStepLabel = $state("");
  let printTimers = [];
  let guideJump = $state(null);
  let guideSeq = 0;
  let altScore = $state(false);
  let hasWaved = false;
  const guideCopy = [
    "Alya menangani riset referensi.",
    "Tautan hasil riset masuk ke catatan progres.",
    "Tiga komponen membentuk rekomendasi skor.",
    "Ringkasan kontribusi siap ditinjau.",
  ];
  const lanyards = [];
  const member = $derived(members[scene - 1]);
  const scrollDriven = $derived(mounted && !reduce);
  const moving = $derived(scrollDriven && !paused);
  const press = $derived(scene === lastScene && !workflow);
  const pressRunning = $derived(press && moving && pageVisible && stageVisible);
  const guideRunning = $derived(workflow && moving && stageVisible && pageVisible);
  const profileRunning = $derived(!!member && flipped && moving && stageVisible && pageVisible);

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

  function clearPrintTimers() {
    printTimers.forEach(clearTimeout);
    printTimers = [];
  }

  function closeCustomMaker() {
    clearPrintTimers();
    customPhase = "closed";
    printStepLabel = "";
  }

  function openCustomMaker() {
    openPress = false;
    pulled = undefined;
    clearPrintTimers();
    printStepLabel = "";
    customPhase = "form";
  }

  function startCustomPrint({ name }) {
    clearPrintTimers();
    openPress = false;
    pulled = undefined;
    if (reduce || paused || !moving) {
      printStepLabel = "";
      customPhase = "ready";
      return;
    }
    customPhase = "printing";
    const relay = [
      { at: 0, station: 0, cue: "paper", nudge: .42, label: `01 Naila · Menyiapkan lembar untuk ${name}...` },
      { at: 390, station: 1, cue: "pins", nudge: -.42, label: "02 Ridho · Mengatur jalur kartu #05..." },
      { at: 780, station: 2, cue: "ink", nudge: .45, label: "03 Sabil · Mencetak monogram & segel foil..." },
      { at: 1170, station: 3, cue: "lock", nudge: .48, label: "04 Raihan · Memasang kait lanyard #05..." },
    ];
    for (const step of relay) {
      printTimers.push(setTimeout(() => {
        if (customPhase !== "printing") return;
        pressStation = step.station;
        printStepLabel = step.label;
        lanyards[step.station]?.nudge(step.nudge, 3);
        if (soundOn) sound.cardCue(step.cue);
      }, step.at));
    }
    printTimers.push(setTimeout(() => {
      if (customPhase !== "printing") return;
      printStepLabel = "";
      customPhase = "ready";
    }, 1580));
  }

  function setScene(next) {
    if (next === scene) return;
    if (!next || next === lastScene) flipped = false;
    workflow = false;
    openPress = false;
    pulled = undefined;
    pressStation = -1;
    guideStep = -1;
    closeCustomMaker();

    // Keep the panorama mounted after its first use. Only playback follows the scene.
    if (next === lastScene) wallLoaded = true;
    scene = next;
  }

  function flip() {
    flipped = !flipped;
    if (soundOn && moving && stageVisible && pageVisible) sound.cardCue("flip");
    lanyards[scene - 1].nudge(flipped ? -1 : 1);
  }

  function stopTransitions() {
    for (const animation of transitions) animation.cancel();
    transitions = [];
  }

  // Hanya perpindahan diskret yang memakai animasi waktu. Ambil pose yang
  // sedang terlihat sebelum kelas berubah, termasuk saat arah dibalik.
  function blendLayout(duration, stagger = 0) {
    if (!moving || !stageVisible || !pageVisible) return;
    const poses = passes.map((rig) => {
      const tilt = rig.querySelector(".team-tilt");
      return { rig, tilt, transform: getComputedStyle(rig).transform, rotate: getComputedStyle(tilt).rotate };
    });
    stopTransitions();
    for (const [index, { rig, tilt, transform, rotate }] of poses.entries()) {
      const timing = { duration, delay: index * stagger, fill: "backwards", easing: "cubic-bezier(.22,.68,.18,1)" };
      // The implicit final keyframe follows the underlying scroll pose.
      transitions.push(rig.animate([{ offset: 0, transform }], timing),
        tilt.animate([{ offset: 0, rotate }], timing));
    }
  }

  function updateCamera(now) {
    frame = 0;
    if (!inRange || !pageVisible) return;
    if (measure) {
      measure = false;
      const bounds = section.getBoundingClientRect();
      const height = stageHeight || stage.offsetHeight;
      const distance = bounds.height - height;
      if (!scrollDriven || distance < 1) {
        camera = scene;
        cameraEntry = 0;
        arrange(scene);
        return;
      }
      targetProgress = Math.max(0, Math.min(lastScene, -bounds.top / distance * lastScene));
      targetEntry = Math.max(0, Math.min(1, bounds.top / height));
    }

    // Redaman eksponensial independen dari refresh rate. Jangan membaca
    // layout lagi selama sisa gerak setelah scroll berhenti.
    const dt = lastFrame ? Math.min(64, now - lastFrame) : 16;
    const weight = moving && stageVisible ? 1 - Math.exp(-dt / 45) : 1;
    camera += (targetProgress - camera) * weight;
    cameraEntry += (targetEntry - cameraEntry) * weight;
    if (Math.abs(targetProgress - camera) < .0005) camera = targetProgress;
    if (Math.abs(targetEntry - cameraEntry) < .0005) cameraEntry = targetEntry;

    // A small dead band prevents repeated scene changes near half steps.
    const next = moving ? activeScene(camera, scene) : Math.round(camera);
    if (next !== scene && (workflow || press || next === lastScene)) blendLayout(620);
    setScene(next);
    arrange(moving && !press ? camera : scene, moving ? cameraEntry : 0);
    const settling = camera !== targetProgress || cameraEntry !== targetEntry;
    lastFrame = settling ? now : 0;
    if (settling) frame = requestAnimationFrame(updateCamera);
  }

  function scheduleCamera() {
    measure = true;
    if (!frame && inRange && pageVisible) frame = requestAnimationFrame(updateCamera);
  }

  async function selectScene(next, keyboard) {
    const previous = scene;
    if (workflow || next !== previous || Math.abs(camera - next) > .01) {
      blendLayout(press || next === lastScene ? 720 : 520);
    }
    if (workflow && next === previous) workflow = false;
    setScene(next);
    camera = targetProgress = next;
    cameraEntry = targetEntry = lastFrame = 0;
    lanyards[next - 1]?.nudge(Math.sign(next - previous));
    const bounds = section.getBoundingClientRect();
    const distance = bounds.height - stage.offsetHeight;
    if (scrollDriven && distance >= 1) {
      // Sync the sticky track without visiting every intermediate profile.
      window.scrollTo({
        top: window.scrollY + bounds.top + distance * next / lastScene,
        behavior: "instant",
      });
    }
    arrange(next);
    if (keyboard) {
      await tick();
      const target = selectors[next - 1] ?? passes[previous - 1] ?? passes[0];
      target.focus({ preventScroll: true });
    }
  }

  function toggleWorkflow() {
    blendLayout(640, workflow ? 0 : 45);
    openPress = false;
    pulled = undefined;
    closeCustomMaker();
    workflow = !workflow;
    guideStep = -1;
    guideJump = null;
    altScore = false;
    if (workflow && moving && stageVisible && soundOn) sound.play("turn");
  }

  function selectGuideStep(step) {
    if (!workflow) return;
    if (step === 2 && guideStep === 2) {
      altScore = !altScore;
      lanyards[2]?.nudge(.22, 3);
      playGuideCue("score");
      return;
    }
    altScore = false;
    guideJump = { step, seq: ++guideSeq };
  }

  function playGuideCue(cue) {
    if (soundOn && guideRunning) sound.play(cue);
  }

  function showGuideStep(step) {
    guideStep = step;
    if (step >= 0) {
      lanyards[step].nudge(.24);
      playGuideCue(stepSounds[step]);
    }
  }

  async function toggleSound() {
    soundError = false;
    if (soundOn) {
      soundOn = false;
      sound.stop();
      sound.stopCards();
      return;
    }
    soundLoading = true;
    try {
      await sound.enable();
      soundOn = true;
      playGuideCue("turn");
    } catch {
      soundError = true;
    } finally {
      soundLoading = false;
    }
  }

  $effect(() => {
    if (!guideRunning || !soundOn) sound.stop();
    if (!moving || !stageVisible || !pageVisible || !soundOn || workflow) sound.stopCards();
  });

  $effect(() => {
    if (!pressRunning) pressStation = -1;
  });

  $effect(() => {
    if (hasWaved || !mounted || !moving || !stageVisible || scene !== 0 || workflow) return;
    hasWaved = true;
    const timers = members.map((_, index) => setTimeout(() => {
      if (moving && stageVisible && pageVisible && scene === 0 && !workflow) lanyards[index]?.nudge(.42 - index * .04, 3);
    }, 140 + index * 95));
    return () => timers.forEach(clearTimeout);
  });

  function filmCue(cue) {
    if (!pressRunning && !profileRunning) return;
    if (pressRunning && customPhase === "closed") {
      const hit = pressCueMap[cue];
      if (hit) {
        pressStation = hit.station;
        if (!pulled && !openPress) {
          for (const [idx, force] of hit.nudges) lanyards[idx]?.nudge(force, 3);
        }
      }
    }
    if (soundOn && customPhase === "closed") sound.cardCue(cue);
  }

  function togglePress() {
    openPress = !openPress;
    if (soundOn && pressRunning) sound.cardCue(openPress ? "drag" : "release");
  }

  function bump(index, direction, strength, depth = 0) {
    if (member || workflow || press || depth > 3) return;
    const neighbor = index + direction;
    if (portraitLayout && Math.floor(neighbor / 2) !== Math.floor(index / 2)) return;
    lanyards[neighbor]?.nudge(direction * strength, depth);
  }

  function swing(node, index) {
    const lanyard = attachLanyard(node, (keyboard) => {
      if (member) flip();
      else if (workflow) selectGuideStep(index);
      else selectScene(index + 1, keyboard);
    }, (direction, strength, depth) => bump(index, direction, strength, depth), (cue, rate) => {
      if (press) {
        if (cue === "drag") {
          openPress = false;
          pulled = members[index];
        }
        if (cue !== "drag" && pulled === members[index]) pulled = undefined;
      }
      if (cue !== "cancel" && soundOn && stageVisible && pageVisible && moving && !workflow) sound.cardCue(cue, rate);
    });
    lanyards[index] = lanyard;
    $effect(() => lanyard.enable(moving && stageVisible && pageVisible));
    return { destroy: lanyard.destroy };
  }

  $effect(() => {
    if (!moving || !stageVisible || !pageVisible) {
      pulled = undefined;
      stopTransitions();
    }
    if (mounted && moving) scheduleCamera();
    else if (mounted) {
      cancelAnimationFrame(frame);
      frame = lastFrame = 0;
      camera = scene;
      cameraEntry = 0;
      arrange(scene);
    }
  });

  onMount(() => {
    mounted = true;
    const layout = new ResizeObserver(([entry]) => {
      stageHeight = entry.contentRect.height;
      portraitLayout = entry.contentRect.width <= stageHeight * 1.1;
      scheduleCamera();
    });
    layout.observe(stage);
    const updatePageVisibility = () => { pageVisible = !document.hidden; };
    updatePageVisibility();
    document.addEventListener("visibilitychange", updatePageVisibility);
    const observer = new IntersectionObserver(([entry]) => {
      inRange = entry.isIntersecting;
      if (entry.isIntersecting) loadCardImages = true;
      scheduleCamera();
    }, { rootMargin: "400px 0px" });
    observer.observe(section);
    const guideObserver = new IntersectionObserver(([entry]) => {
      stageVisible = entry.isIntersecting;
    });
    guideObserver.observe(stage);
    window.addEventListener("scroll", scheduleCamera, { passive: true });
    window.addEventListener("resize", scheduleCamera);
    return () => {
      clearPrintTimers();
      stopTransitions();
      layout.disconnect();
      sound.destroy();
      document.removeEventListener("visibilitychange", updatePageVisibility);
      observer.disconnect();
      guideObserver.disconnect();
      window.removeEventListener("scroll", scheduleCamera);
      window.removeEventListener("resize", scheduleCamera);
      cancelAnimationFrame(frame);
    };
  });
</script>

{#snippet soundControl(compact)}
  <button type="button" class="team-action team-sound" class:team-compact-sound={compact} onclick={toggleSound} aria-pressed={soundOn}
    disabled={soundLoading} aria-label={soundOn ? "Matikan efek suara" : "Aktifkan efek suara"}
    title={soundOn ? "Matikan efek suara" : "Aktifkan efek suara"}>
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 9v6h4l5 4V5L7 9z" />
      {#if soundOn}<path d="M16 9a4.5 4.5 0 0 1 0 6m2.5-8.5a8 8 0 0 1 0 11" />
      {:else}<path d="m16 10 5 5m0-5-5 5" />{/if}
    </svg>
    {#if !compact}{soundLoading ? "Memuat suara" : soundOn ? "Suara aktif" : "Aktifkan suara"}{/if}
  </button>
  {#if soundError}<span class="team-sound-error" role="status">Efek suara belum bisa dimuat.</span>{/if}
{/snippet}

<section class="team-section" id="tim" aria-labelledby="tim-heading" class:team-track={scrollDriven} bind:this={section}>
  <div class="team-stage" class:is-profile={!!member} class:is-moving={moving}
    class:is-workflow={workflow} class:is-press={press} class:is-open={openPress}
    class:has-custom-overlay={customPhase === "form" || customPhase === "ready"}
    class:is-printing-custom={customPhase === "printing"} bind:this={stage}>
    <div class="team-cast">
      {#each members as person, index (person.id)}
        {@const strap = "tali-" + person.id}
        <button
          type="button"
          class="team-rig"
          data-member={person.id}
          class:is-front={member === person}
          class:is-guided={workflow && guideStep === index}
          class:is-press-beat={press && pressStation === index}
          class:is-flipped={press || workflow || (member === person && flipped)}
          aria-label={workflow
            ? `Langkah ${index + 1}: ${workflowLabels[index]}`
            : member === person
              ? (flipped ? "Tampilkan foto " : "Balik kartu ") + person.short
              : `${person.name}, ${person.role}`}
          inert={!!member && member !== person}
          bind:this={passes[index]}
          use:swing={index}
        >
          <svg class="team-ribbon" viewBox="0 0 100 100" aria-hidden="true">
            <defs>
              <linearGradient id={strap + "-weave"} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0.6" y2="1.2" spreadMethod="repeat">
                <stop stop-color="#1946bf" />
                <stop offset=".48" stop-color="#306aff" />
                <stop offset="1" stop-color="#1845bc" />
              </linearGradient>
            </defs>
            <path d={line} stroke="#163b92" stroke-width="12" fill="none" />
            <path d={line} stroke="#a9c8ff" stroke-width="10" stroke-dasharray="1.3 1" fill="none" />
            <path id={strap} d={line} stroke={"url(#" + strap + "-weave)"} stroke-width="9" fill="none" />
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
                    <TeamCardImage className="team-face" preview={person.portrait.replace(".webp", "")}
                      src={loadCardImages || member === person ? `/img/team/${person.portrait}` : undefined}
                      width={682} height={1024} />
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
                  <TeamPressFilm name={person.id} active={member === person && !reduce}
                    prefetch={loadCardImages} running={member === person && profileRunning} oncue={filmCue} />
                  <span class="press-cover">
                    <TeamCardImage className="press-housing" preview={"press-" + person.id + "-cover"}
                      src={loadCardImages || press || member === person ? "/img/team/press/" + person.id + "-cover.webp" : undefined}
                      width={400} height={544} />
                    <span class="press-name">{person.short}</span>
                  </span>
                  <TeamWorkflowCard {index} {altScore} />
                </span>
              </span>
            </span>
          </span>
        </button>
      {/each}
      {#if wallLoaded}
        {#key panorama}
          <TeamPressFilm name={panorama} prefetch={true} active={!reduce} running={pressRunning}
            oncue={filmCue} resume={playback} />
        {/key}
      {/if}
      {#if workflow}
        <TeamWorkflowGuide
          running={guideRunning}
          jump={guideJump}
          currentStep={guideStep}
          onselect={selectGuideStep}
          onstep={showGuideStep}
          onfootstep={() => playGuideCue("footstep")}
        />
      {/if}
    </div>

    <div class="team-intro" inert={!!member}>
      {#if press}
        <h2 id="tim-heading">Cetak <span>Malam</span></h2>
        <p class="team-reader">Film empat mesin. Naila memilih lembar kartu, Ridho mengatur jalurnya,
          Sabil mencetak logo, dan Raihan memasang kait.</p>
        <p class="press-note">
          {#if customPhase === "printing"}<span class="press-note-live">{printStepLabel || "Menyiapkan cetak kartu #05..."}</span>
          {:else if pulled}{pulled.short} · {pulled.contribution}
          {:else if pressStation >= 0}<span class="press-note-live">{pressStages[pressStation]}</span>{#if !openPress && !reduce} <span class="press-note-hint">· Tarik kartu untuk mengintip</span>{/if}
          {:else if openPress}Empat mesin mencetak satu kartu KontribusiQ.
          {:else if reduce}Dari baki kertas hingga pemasangan kait kartu tim.
          {:else}Tarik kartu untuk mengintip mesin di baliknya.{/if}
        </p>
        <div class="team-controls">
          <button type="button" class="team-action team-action-mint" onclick={openCustomMaker} disabled={customPhase === "printing"}>
            Cetak kartumu
          </button>
          <button type="button" class="team-action" onclick={togglePress} aria-pressed={openPress} disabled={customPhase === "printing"}>
            {openPress ? "Tutup mesin" : "Buka mesin"}
          </button>
          <button type="button" class="team-action" onclick={(event) => selectScene(0, event.detail === 0)}>Lihat tim</button>
          <button type="button" class="team-action" onclick={toggleWorkflow}>Alur kerja</button>
          {#if !reduce}{@render soundControl(true)}{/if}
        </div>
      {:else}
        {#if workflow}<p class="team-work-example">
          {#if guideStep === 2}{altScore ? "Skor Deni (68) ditandai perlu ditinjau · Klik kartu untuk kembali ke Alya." : "Skor Alya (92) dari bobot 40/20/40 · Klik kartu #3 untuk bandingkan."}
          {:else}{guideCopy[guideStep] ?? "Klik kartu atau titik langkah untuk memandu karakter."}{/if}
        </p>{/if}
        <h2 id="tim-heading">{#if workflow}Dari tugas <span>ke laporan.</span>{:else}Di balik <span>KontribusiQ.</span>{/if}</h2>
        <div class="team-controls">
          {#if !workflow}
            <button type="button" class="team-action" onclick={(event) => selectScene(lastScene, event.detail === 0)}>Satukan kartu</button>
          {/if}
          <button type="button" class="team-action" onclick={toggleWorkflow} aria-pressed={workflow}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h7v16H3zM14 4h7v16h-7z" /></svg>
            {workflow ? (scene === lastScene ? "Cetak Malam" : "Lihat tim") : "Lihat alur kerja"}
          </button>
          {#if workflow}
            {#if !reduce}
              {@render soundControl(false)}
            {/if}
            <p class="team-reader" aria-live="polite">
              Contoh alur proyek kelompok. Tetapkan penanggung jawab dan bobot tugas. Catat progres dan lampirkan bukti.
              Tinjau rekomendasi skor dari tugas berbobot, ketepatan waktu, dan penilaian rekan dengan bobot 40, 20, dan 40 persen.
              Unduh ringkasan kontribusi sebagai PDF atau Excel.
            </p>
          {:else}
            <button type="button" class="team-action" onclick={(event) => selectScene(1, event.detail === 0)}>
              Kenali tim
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v17m-7-7 7 7 7-7" /></svg>
            </button>
            {#if !reduce}{@render soundControl(true)}{/if}
          {/if}
        </div>
      {/if}
    </div>

    {#if member}
      <div class="team-details" transition:fade={{ duration: moving ? 160 : 0 }}>
        <div class="team-profiles" aria-live="polite" aria-atomic="true">
          {#each members as person (person.id)}
            <div class="team-profile" class:is-current={member === person} inert={member !== person} aria-hidden={member !== person}>
              <h3>{person.name}</h3>
              <p>{person.role}</p>
              <div class="team-contribution">{person.contribution}</div>
              <figure class="team-peer">
                <span class="team-peer-tag">Kata Rekan · 40%</span>
                <blockquote>“{person.review.quote}”</blockquote>
                <figcaption>— {person.review.from}, {person.review.role}</figcaption>
              </figure>
              {#if person.links?.length}
                <div class="team-links">
                  {#each person.links as link (link.href)}
                    <a href={link.href} target="_blank" rel="noopener noreferrer">{link.label}</a>
                  {/each}
                </div>
              {/if}
            </div>
          {/each}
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
          {#if !reduce && (flipped || soundOn)}{@render soundControl(true)}{/if}
        </div>
      </div>
    {/if}
    {#if press && customPhase !== "closed"}
      <TeamCustomCard
        phase={customPhase}
        moving={moving && stageVisible && pageVisible}
        {reduce}
        onclose={closeCustomMaker}
        onprint={startCustomPrint}
        onedit={openCustomMaker}
        oncue={(cue, rate) => { if (soundOn && moving && stageVisible && pageVisible) sound.cardCue(cue, rate); }}
      />
    {/if}

    <nav class="team-rail" aria-label="Navigasi adegan tim">
      {#each sceneNav as item, i (item.label)}
        <button
          type="button"
          class="team-rail-dot"
          aria-label={item.label}
          aria-current={!workflow && scene === i ? "step" : undefined}
          onclick={(event) => selectScene(i, event.detail === 0)}
        >
          <span class="team-rail-tip" aria-hidden="true">{item.label}</span>
          <i aria-hidden="true"></i>
        </button>
      {/each}
    </nav>
  </div>
</section>
