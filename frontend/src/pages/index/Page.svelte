<script>
  import { onMount, mount, unmount, tick } from "svelte";
  import { slide } from "svelte/transition";
  import { approach, sceneProgress, activeScene, layoutBox, followPointer } from "./landing-motion.js";
  import Ripple from "./Ripple.svelte";
  import TeamSection from "./TeamSection.svelte";
  import { createMusic } from "./music.js";
  import { figure } from "./figures.js";

  const faqItems = [
    {
      question: "Apakah skor menentukan nilai akhir?",
      answer: "Tidak. Skor hanya rekomendasi untuk ditinjau; keputusan nilai akhir tetap ada pada dosen.",
    },
    {
      question: "Siapa yang melihat penilaian rekan?",
      answer: "Rata-rata penilaian rekan ditampilkan setelah minimal dua penilaian, dan pada kondisi tertentu disembunyikan untuk menjaga anonimitas.",
    },
    {
      question: "Bukti pekerjaan apa yang bisa dilampirkan?",
      answer: "Tautan URL (HTTP/HTTPS) atau screenshot gambar (PNG, JPG, WEBP maksimal 2 MB) dapat disertakan pada catatan progres.",
    },
    {
      question: "Laporan tersedia dalam format apa?",
      answer: "Ringkasan kontribusi dapat diunduh sebagai PDF atau Excel.",
    },
    {
      question: "Apakah bisa dipakai untuk tugas individu di luar proyek kelompok?",
      answer: "Bisa. Mahasiswa memiliki ruang Tugas Individu terpisah yang mendukung checklist sub-tugas, tautan referensi, pengulangan otomatis (harian, mingguan, bulanan), Mini-Kalender, papan Kanban drag-and-drop, dan ekspor kalender .ics.",
    },
    {
      question: "Apakah KontribusiQ bisa dipasang di HP seperti aplikasi?",
      answer: "Bisa. KontribusiQ sudah mendukung PWA (Progressive Web App), sehingga dapat dipasang ke layar utama HP maupun desktop langsung dari browser, lengkap dengan notifikasi pengingat tenggat.",
    },
    {
      question: "Bagaimana jika lupa kata sandi atau ingin mengubah tema?",
      answer: "Gunakan halaman Lupa Password untuk menerima tautan reset lewat email. Setelah masuk, Anda juga bisa memverifikasi email, mengatur foto profil dengan crop melingkar, serta memilih tema Terang, Warm Paper, atau Gelap di halaman Profil.",
    },
  ];

  const origin =
    typeof location !== "undefined" && /^https?:$/i.test(location.protocol) && location.hostname !== "localhost"
      ? location.origin
      : "https://kontribusiq.web.id";
  const graph = [
    {
      "@type": "SoftwareApplication",
      name: "KontribusiQ",
      url: `${origin}/`,
      image: `${origin}/og-image.png`,
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web, PWA (Android, iOS, Desktop)",
      inLanguage: "id-ID",
      description:
        "Ruang kerja akademik yang menyatukan proyek kelompok berbobot, rekomendasi skor kontribusi 40/20/40, laporan PDF/Excel, serta pengelola tugas individu mahasiswa.",
      offers: {
        "@type": "Offer",
        price: "0",
        priceCurrency: "IDR",
      },
      featureList: [
        "Pembagian tugas kelompok berbobot (1-10) dan penanggung jawab (PIC)",
        "Catatan progres dengan bukti tautan atau screenshot privat",
        "Rekomendasi skor kontribusi transparan 40% tugas, 20% ketepatan waktu, 40% penilaian rekan anonim",
        "Ekspor laporan kontribusi ke PDF dan Excel",
        "Pengelola Tugas Individu dengan Kanban, sub-tugas, jadwal berulang, dan ekspor kalender .ics",
        "Mode Demo interaktif tanpa perlu mendaftar akun",
      ],
    },
    {
      "@type": "WebSite",
      name: "KontribusiQ",
      url: `${origin}/`,
      inLanguage: "id-ID",
    },
  ];
  if (faqItems.length) {
    graph.push({
      "@type": "FAQPage",
      mainEntity: faqItems.map(({ question, answer }) => ({
        "@type": "Question",
        name: question,
        acceptedAnswer: { "@type": "Answer", text: answer },
      })),
    });
  }
  const structuredData = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c");

  const year = new Date().getFullYear();
  const media = (q) => typeof matchMedia === "function" && matchMedia(q).matches;
  const canHover = media("(hover:hover)");
  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

  const STATEMENT = "Pembagian kerja kelompok dan tenggat tugas pribadi sering tersebar di banyak percakapan. Tanpa catatan yang utuh, proses di balik hasil akhir sulit dipahami bersama. KontribusiQ menyatukan proyek kelompok, tugas individu, dan evaluasi dalam satu ruang kerja terstruktur.";
  const WORDS = STATEMENT.split(" ");
  const SKOR = [
    { label: "Penyelesaian tugas berbobot", w: 40 },
    { label: "Ketepatan waktu", w: 20 },
    { label: "Penilaian rekan", w: 40 },
  ];
  const FIGS = [0, 1, 2].map((i) => figure(i));

  // Kondisi layar dan preferensi pengguna. flat = tampilan ringkas (layar kecil atau reduced motion).
  let mobile = $state(media("(max-width:860px)"));
  let reduce = $state(media("(prefers-reduced-motion:reduce)"));
  const flat = $derived(mobile || reduce);

  let paused = $state(false);
  let navOpen = $state(false);
  let navIdx = $state(-1);
  let hovNav = $state(-1);
  let navGeom = $state([]);
  let indBox = $state(null);
  let headSx = $state(null);
  let hdSm = $state(false);
  let dkNav = $state(false);
  let dkCnt = $state(false);
  let pc = $state(null);
  let wordsOn = $state(0);
  let lnCount = $state(0);
  let revealed = $state({ pr: false, sk: false, fq: false, cta: false });
  let skQ = $state([null, null, null]);
  let skClip = $state(null);
  let ctaQr = $state(null);
  let gy = $state(null);
  let railP = $state(null);
  let heroG = $state(null);
  let heroRz = $state(null);
  let heroRx = $state(null);
  let heroRy = $state(null);
  let l3 = $state(Array.from({ length: 3 + faqItems.length }, () => ({ t: null, o: null })));
  let visible = $state(true);
  const still = $derived(reduce || paused || !visible || vidPhase !== "closed");
  let faqOpen = $state(faqItems.map(() => false));
  let faqExpanded = $state(faqItems.map(() => false));

  // Animasi peran dan figur: posisi kartu, rotasi kubus, goyangan dinding, dan tinggi batang skor.
  let pos = $state(0);
  let cpos = $state(null);
  let wy = $state(null);
  let bh = $state([null, null, null]);
  let hx = $state(0);
  let lastScore = -1;
  let tbBox = $state(null);
  let musOn = $state(false);
  let vidPhase = $state("closed");
  let vidErrShown = $state(false);

  let cur = $state(0);
  let stepIdx = $state(0);
  const navTargetIdx = $derived(hovNav >= 0 ? hovNav : navIdx);
  const indOn = $derived(navTargetIdx >= 0 && navGeom[navTargetIdx] ? 1 : 0);
  const vidCls = $derived(vidPhase === "open" ? "is-open" : vidPhase === "closing" ? "is-closing" : "");

  // Referensi DOM dan penampung non-reaktif.
  let heroEl, stmEl, ctaEl, peranEl, alurEl, mobNavEl, navBtn, playVidBtn, playVidMob;
  let vidEl, vidSkip, vidErrClose;
  let hPr, hSk, hFq, hCta;
  const secs = [];
  const navLinks = [];
  const tabBtns = [];
  const l3Els = [];
  const timers = [];
  let mounted = $state(false);
  let frameId = 0;
  let music = null;
  let vidScrollY = 0;
  let vidTrigger = null;
  let vidWasMusic = false;
  let vidCloseTimer = null;
  let rafA = 0;
  let rafB = 0;

  // Gaya dinamis: dihitung dari state, lalu diikat ke elemen lewat atribut style.
  function artCss(i) {
    const d = i - pos;
    const ad = Math.abs(d);
    // Pertahankan konteks 3D saat kartu aktif. Opacity di bawah 1 meratakan turunannya.
    const opacity = cl(1 - Math.max(0, ad - .55) * 1.82);
    return `transform:translateX(${d >= 0 ? d * 56 : d * 42}%) translateZ(${-ad * 240}px) rotateY(${-d * 38}deg) scale(${1 - ad * 0.1});opacity:${opacity};--dm:${Math.min(0.78, ad * 0.75)};z-index:${10 - Math.round(ad * 3)};pointer-events:${ad < 0.5 ? "auto" : "none"}`;
  }

  function measureTab() {
    const b = tabBtns[tab];
    if (b) tbBox = { w: b.offsetWidth, x: b.offsetLeft, y: b.offsetTop, h: b.offsetHeight };
  }

  function measureNav() {
    navGeom = navLinks.map((a) => ({ w: a.offsetWidth, x: a.offsetLeft }));
  }

  let layout;
  let teamOnly = false;
  let dirty = true;
  let visualY;
  let previousTime = 0;
  let destination = null;
  let selectedTab = $state(null);
  const tab = $derived(selectedTab ?? cur);

  function invalidate() {
    dirty = true;
    teamOnly = false;
    req();
  }

  function measureLayout() {
    const nav = [secs[0], secs[1], alurEl, peranEl, secs[4], secs[5]].map(layoutBox);
    layout = {
      nav, hero: layoutBox(heroEl), text: layoutBox(stmEl), cta: layoutBox(ctaEl),
      cards: l3Els.map(layoutBox), max: Math.max(1, document.documentElement.scrollHeight - innerHeight),
    };
    dirty = false;
  }

  function req() {
    if (!frameId && !document.hidden) frameId = requestAnimationFrame(frame);
  }

  function cardPose(i, top, vh) {
    const faq = i >= 3;
    const p = flat || paused ? 1 : cl((vh * (faq ? 1.05 : .98) - top) / (vh * (faq ? .22 : .45)));
    if (l3[i].progress === p) return;
    const q = 1 - p;
    l3[i] = {
      progress: p,
      t: !q ? "none" : faq
        ? `perspective(1100px) translateY(${q * 20}px) rotateX(${-q * 9}deg)`
        : `perspective(1200px) translateY(${q * 38}px) rotateX(${-q * 42}deg) translateZ(${-q * 90}px)`,
      o: .15 + .85 * cl(p * 1.4),
    };
  }

  function frame(now) {
    frameId = 0;
    if (!mounted || document.hidden) return;
    if (dirty) measureLayout();
    const { nav, hero, text, cta, cards, max } = layout;
    const [, score, steps, roles] = nav;
    const vh = innerHeight;
    const sy = scrollY;
    const dt = previousTime ? now - previousTime : 16;
    // Scroll native menentukan navigasi. Hanya visual lokal yang diredam.
    if (still || (mobile && sy >= hero.height) || visualY == null || Math.abs(sy - visualY) > vh || sy >= nav[5].top) {
      visualY = sy;
    } else {
      visualY = approach(visualY, sy, dt);
    }
    previousTime = visualY === sy ? 0 : now;
    if (visualY !== sy) req();

    const contains = (r, y) => r.top <= y && r.top + r.height > y;
    const progress = cl(sy / max);
    if (pc !== progress) {
      pc = progress;
      music?.bright(progress);
    }
    hdSm = sy > 40;
    navIdx = nav.findIndex(r => contains(r, sy + vh * .4));
    dkNav = contains(score, sy + 60) || contains(cta, sy + 60);
    dkCnt = contains(score, sy + vh - 30) || contains(cta, sy + vh - 30);

    const y = visualY;
    // Saat track Tim aktif, hanya bar progres dan navigasi global yang perlu diperbarui.
    if (y >= nav[5].top && teamOnly) return;
    teamOnly = y >= nav[5].top;
    if (y < hero.top + hero.height || paused || reduce) {
      const hp = paused || reduce ? 0 : cl(y / hero.height);
      heroG = 64 + hp * 130;
      heroRz = -38 + hp * 45;
    }
    const words = cl((y + vh * .82 - text.top) / (text.height + vh * .25));
    wordsOn = flat || paused ? WORDS.length : Math.round(words * WORDS.length);
    cards.forEach((r, i) => cardPose(i, r.top - y, vh));

    const sp = flat || paused ? 1 : cl((y + vh * .9 - score.top) / (vh * .9));
    if (sp !== lastScore) {
      lastScore = sp;
      skQ = SKOR.map((_, i) => cl(sp * 1.5 - i * .18));
      bh = skQ.map(v => Math.max(.001, v));
    }
    wy = flat || paused ? -30 : -42 + sp * 84;
    const inset = 1 - cl((y + vh - score.top) / (vh * .75));
    skClip = flat || paused || !inset ? null : `inset(${inset * 5}vw round ${inset * 44}px)`;
    ctaQr = flat || paused ? "0deg" : `${(1 - cl((y + vh - cta.top) / (vh * 1.1))) * 100}deg`;

    if (!flat) {
      const track = r => cl((y - r.top) / Math.max(1, r.height - vh));
      railP = track(steps);
      cpos = -90 * sceneProgress(railP * 4, 3);
      stepIdx = activeScene(-cpos / 90, stepIdx);
      const pp = track(roles);
      pos = sceneProgress(pp * 2.6, 2);
      cur = activeScene(pos, cur);
      gy = `${pp * 46}px`;
      if (destination !== null && Math.abs(sy - destination) < 2 && cur === selectedTab) releaseTab();
    }
  }

  function releaseTab() {
    destination = null;
    selectedTab = null;
  }

  function selectTab(i) {
    if (flat) {
      cur = pos = i;
      return;
    }
    const r = layoutBox(peranEl);
    destination = r.top + Math.max(0, r.height - innerHeight) * (i / 2.6 + .01);
    selectedTab = i;
    window.scrollTo({ top: destination, behavior: paused ? "instant" : "smooth" });
    req();
  }

  function tabKey(e) {
    const k = e.key;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(k)) return;
    const idx = tabBtns.findIndex((b) => b === document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    const next =
      k === "Home" ? 0 : k === "End" ? tabBtns.length - 1 : (idx + (k === "ArrowRight" ? 1 : -1) + tabBtns.length) % tabBtns.length;
    tabBtns[next].focus({ preventScroll: true });
    tabBtns[next].click();
  }

  function toggleNav() {
    navOpen = !navOpen;
  }

  function outsideNav(e) {
    if (!navOpen) return;
    if (mobNavEl?.contains(e.target) || navBtn?.contains(e.target)) return;
    navOpen = false;
  }

  function trackPointer(node, type) {
    $effect(() => {
      if (still || !canHover || (type === "card" && flat)) return;
      return followPointer(node, (x, y, w, h) => {
        switch (type) {
          case "header": headSx = 50 + x / w * 100; break;
          case "hero": heroRx = x / w * 18; heroRy = -y / h * 14; break;
          case "role": hx = x / w; break;
          case "card":
            node.style.rotate = x || y ? `${-y / h} ${x / w} 0 ${Math.hypot(x / w, y / h) * 7}deg` : "";
            break;
          case "button": node.style.translate = x || y ? `${x * .15}px ${y * .22}px` : ""; break;
        }
      });
    });
  }

  // Tetap buka elemen native selama outro agar klik kedua bisa membalik animasi.
  function faqClick(i, event) {
    event.preventDefault();
    const opening = !faqExpanded[i];
    faqExpanded = faqExpanded.map((_, j) => opening && j === i);
    if (opening) faqOpen[i] = true;
    if (still) faqOpen = [...faqExpanded];
  }

  function togglePause() {
    paused = !paused;
  }

  function toggleMusic() {
    if (music.on) {
      music.setMuted(true);
      music.stop();
    } else {
      music.setMuted(false);
      music.start();
    }
    musOn = music.on;
  }

  // Video intro: fase closed -> opening -> open -> closing -> closed.
  function showVidErr() {
    if (vidPhase === "closed" || vidPhase === "closing") return;
    vidErrShown = true;
    tick().then(() => vidErrClose?.focus({ preventScroll: true }));
  }

  async function openVideo(trigger) {
    if (vidPhase !== "closed") return;
    vidPhase = "opening";
    if (navOpen) navOpen = false;
    vidScrollY = scrollY;
    vidTrigger = trigger || document.activeElement;
    vidWasMusic = music.on;
    if (music.on) {
      music.stopNow();
      musOn = music.on;
    }
    vidErrShown = false;
    if (reduce || paused) {
      vidPhase = "open";
    } else {
      rafA = requestAnimationFrame(() => {
        rafB = requestAnimationFrame(() => {
          if (vidPhase === "opening") vidPhase = "open";
        });
      });
    }
    vidEl.muted = false;
    vidEl.volume = 1;
    try {
      vidEl.currentTime = 0;
    } catch (e) {}
    await tick();
    vidSkip?.focus({ preventScroll: true });
    const p = vidEl.play();
    if (p && typeof p.catch === "function") p.catch(() => showVidErr());
  }

  function closeVideo() {
    if (vidPhase !== "open" && vidPhase !== "opening") return;
    vidPhase = "closing";
    cancelAnimationFrame(rafA);
    cancelAnimationFrame(rafB);
    vidEl.pause();
    vidEl.muted = true;
    try {
      vidEl.currentTime = 0;
    } catch (e) {}
    const finish = () => {
      clearTimeout(vidCloseTimer);
      vidCloseTimer = null;
      vidPhase = "closed";
      vidErrShown = false;
      scrollTo({ top: vidScrollY, behavior: "instant" });
      const target =
        vidTrigger && vidTrigger.isConnected && !vidTrigger.closest("[hidden]") ? vidTrigger : playVidBtn;
      target?.focus?.({ preventScroll: true });
      if (vidWasMusic && !music.muted) {
        music.start();
        musOn = music.on;
      }
    };
    if (reduce || paused) finish();
    else vidCloseTimer = setTimeout(finish, 340);
  }

  function onKey(e) {
    if (["ArrowUp", "ArrowDown", "PageDown", "PageUp", "Home", "End", " "].includes(e.key)) releaseTab();
    if (navOpen && e.key === "Escape") {
      navOpen = false;
      navBtn?.focus();
    }
    if (vidPhase === "closed") return;
    if (e.key === "Escape") {
      e.preventDefault();
      closeVideo();
      return;
    }
    if (e.key === "Tab") {
      const focusables = [vidSkip, vidErrShown ? vidErrClose : null].filter(Boolean);
      if (!focusables.length) return;
      const idx = focusables.indexOf(document.activeElement);
      e.preventDefault();
      focusables[(idx + (e.shiftKey ? -1 : 1) + focusables.length) % focusables.length].focus();
    }
  }

  function onResize() {
    if (navOpen && !matchMedia("(max-width:1120px)").matches) navOpen = false;
    releaseTab();
    invalidate();
  }

  function fx(node) {
    trackPointer(node, "button");
    const ripple = (e) => {
      if (still || !e.detail) return;
      const r = node.getBoundingClientRect();
      const z = Math.max(r.width, r.height) * 2;
      const inst = mount(Ripple, {
        target: node,
        props: { size: z, x: e.clientX - r.left - z / 2, y: e.clientY - r.top - z / 2 },
      });
      setTimeout(() => unmount(inst), 620);
    };
    node.addEventListener("click", ripple);
    return {
      destroy() {
        node.removeEventListener("click", ripple);
      },
    };
  }

  // Sinkronkan kelas di elemen <html> dengan state. Kelas ini dipakai CSS editorial.css.
  $effect(() => {
    const h = document.documentElement;
    h.classList.toggle("flat", flat);
    h.classList.toggle("p3", !flat);
    h.classList.toggle("paused", paused);
    h.classList.toggle("vid-lock", vidPhase !== "closed");
    h.classList.toggle("motion-hidden", !visible || vidPhase !== "closed");
    invalidate();
  });

  $effect(() => {
    tab;
    flat;
    measureTab();
  });

  $effect(() => {
    const i = navTargetIdx;
    if (i >= 0 && navGeom[i]) indBox = navGeom[i];
  });

  onMount(() => {
    mounted = true;
    // Nilai awal animasi (null saat prerender agar tidak ada inline style).
    wy = -30;
    bh = [0.001, 0.001, 0.001];
    cpos = 0;
    const mqs = matchMedia("(max-width:860px)");
    const rmq = matchMedia("(prefers-reduced-motion:reduce)");
    const onMedia = () => {
      releaseTab();
      mobile = mqs.matches;
      reduce = rmq.matches;
      invalidate();
    };
    mqs.addEventListener("change", onMedia);
    rmq.addEventListener("change", onMedia);

    timers.push(setTimeout(() => (lnCount = 1), 80));
    timers.push(setTimeout(() => (lnCount = 2), 220));

    const keys = new Map([
      [hPr, "pr"],
      [hSk, "sk"],
      [hFq, "fq"],
      [hCta, "cta"],
    ]);
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            revealed[keys.get(e.target)] = true;
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.01, rootMargin: "0px 0px -24px 0px" }
    );
    for (const el of keys.keys()) io.observe(el);

    const layoutObserver = new ResizeObserver(invalidate);
    for (const el of [heroEl, ...secs.filter(Boolean), alurEl, peranEl, ctaEl, document.body]) {
      layoutObserver.observe(el);
    }
    const controls = new ResizeObserver(() => {
      measureTab();
      measureNav();
    });
    for (const el of [...tabBtns, ...navLinks, tabBtns[0].parentElement]) controls.observe(el);

    const activity = new IntersectionObserver(entries => {
      for (const entry of entries) entry.target.classList.toggle("in-view", entry.isIntersecting);
    });
    for (const el of [heroEl, alurEl, peranEl]) activity.observe(el);
    const visibility = () => {
      visible = !document.hidden;
      if (!visible) {
        cancelAnimationFrame(frameId);
        frameId = previousTime = 0;
      } else invalidate();
    };
    document.addEventListener("visibilitychange", visibility);
    visibility();

    music = createMusic({ onChange: () => (musOn = music.on) });
    music.setLevel(1.5);
    music.auto();

    const onLoad = () => {
      invalidate();
      measureTab();
      measureNav();
    };
    if (document.readyState === "complete") onLoad();
    else addEventListener("load", onLoad, { once: true });

    if ("serviceWorker" in navigator) {
      const register = () => navigator.serviceWorker.register("/sw.js").catch(() => {});
      if (document.readyState === "complete") register();
      else addEventListener("load", register, { once: true });
    }

    measureTab();
    measureNav();
    invalidate();

    // Prerender belum menerapkan tinggi bagian animasi desktop ketika browser
    // pertama kali menempatkan fragmen. Selaraskan posisi setelah layout aktif.
    const anchor = document.getElementById(location.hash.slice(1));
    const anchorFrame = anchor?.matches("main section") ? requestAnimationFrame(() => {
      if (location.hash === "#" + anchor.id) anchor.scrollIntoView({ behavior: "instant" });
    }) : 0;

    return () => {
      mounted = false;
      cancelAnimationFrame(anchorFrame);
      mqs.removeEventListener("change", onMedia);
      rmq.removeEventListener("change", onMedia);
      io.disconnect();
      timers.forEach(clearTimeout);
      clearTimeout(vidCloseTimer);
      cancelAnimationFrame(rafA);
      cancelAnimationFrame(rafB);
      cancelAnimationFrame(frameId);
      removeEventListener("load", onLoad);
      layoutObserver.disconnect();
      controls.disconnect();
      activity.disconnect();
      document.removeEventListener("visibilitychange", visibility);
      music?.dispose();
      const h = document.documentElement;
      h.classList.remove("flat", "p3", "paused", "vid-lock", "motion-hidden");
    };
  });
</script>

<svelte:window onscroll={req} onwheel={releaseTab} ontouchstart={releaseTab} onpointerdown={releaseTab} onresize={onResize} onkeydown={onKey} />
<svelte:document onclick={outsideNav} />

<svelte:head>
  <svelte:element this={"script"} type="application/ld+json">{structuredData}</svelte:element>
</svelte:head>

{#snippet fwords(words, base)}
  {#each words as w, i (i)}{#if i > 0} {/if}<span class="fw fd-{base + i}">{w}</span>{/each}
{/snippet}

{#snippet box(b, x, y, tr, kidId)}
  <div
    class="b3"
    data-k={kidId}
  >
    {#each b.faces as f, k (k)}
      <i
      >{#if b.eyes && k === 0}<u></u><u></u>{/if}</i>
    {/each}
  </div>
{/snippet}

{#snippet figParts(parts, fi)}
  {#each parts as p, pi (pi)}
    <div class="pt" class:sw={p.sw} data-f={`f${fi}-p${pi}`}>
      {@render box(p.box, null, null, p.z == null ? null : `translateZ(${p.z}px)`, null)}
      {#each p.kids as k, ki (ki)}
        {@render box(k.box, k.x, k.y, `translateZ(${k.z}px)`, `f${fi}-p${pi}k${ki}`)}
      {/each}
    </div>
  {/each}
{/snippet}

<a class="skip-link" href="#konten">Lewati ke konten utama</a>
<div id="bar" style:transform={pc == null ? null : `scaleX(${pc})`}></div><div id="cnt" aria-hidden="true" class:dk={dkCnt}>{Math.round(pc * 100)} %</div>
<header class="hd" role="presentation" class:over-team={navIdx === 5} class:dk={dkNav} class:sm={hdSm} style:--sx={headSx == null ? null : `${headSx}%`} use:trackPointer={"header"}><a class="br" href="#start" aria-label="KontribusiQ, kembali ke atas"><img class="br-logo" src="/logo.svg" alt="" width="28" height="28" /><span>Kontribusi<b>Q</b></span></a>
<nav aria-label="Navigasi utama"><i class="ind" class:on={indOn} style:transform={indBox ? `translateX(${indBox.x}px) scaleX(${indBox.w / 100})` : null}></i><a href="#masalah" bind:this={navLinks[0]} onmouseenter={() => (hovNav = 0)} onmouseleave={() => (hovNav = -1)}>Masalah</a><a href="#skor" bind:this={navLinks[1]} onmouseenter={() => (hovNav = 1)} onmouseleave={() => (hovNav = -1)}>Skor</a><a href="#alur" bind:this={navLinks[2]} onmouseenter={() => (hovNav = 2)} onmouseleave={() => (hovNav = -1)}>Cara kerja</a><a href="#peran" bind:this={navLinks[3]} onmouseenter={() => (hovNav = 3)} onmouseleave={() => (hovNav = -1)}>Peran</a><a href="#faq" bind:this={navLinks[4]} onmouseenter={() => (hovNav = 4)} onmouseleave={() => (hovNav = -1)}>FAQ</a><a href="#tim" bind:this={navLinks[5]} onmouseenter={() => (hovNav = 5)} onmouseleave={() => (hovNav = -1)}>Tim</a><a href="demo" bind:this={navLinks[6]} onmouseenter={() => (hovNav = 6)} onmouseleave={() => (hovNav = -1)}>Demo</a><button class="bt vid-btn" id="playVidBtn" type="button" aria-haspopup="dialog" aria-controls="vidModal" bind:this={playVidBtn} onclick={(e) => openVideo(e.currentTarget)} use:fx><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg><span class="vid-lbl">Putar Video</span></button><a class="bt" href="masuk" use:fx>Masuk</a><a class="bt p" href="daftar" use:fx>Daftar</a></nav><div class="hd-ctl"><button class="ctl" id="mot" type="button" class:on={paused} aria-pressed={paused} aria-label={paused ? "Lanjutkan animasi" : "Jeda animasi"} onclick={togglePause}><svg viewBox="0 0 24 24" aria-hidden="true"><path class="ps" d="M8 6v12M16 6v12"/><path class="pl-ico" d="M8 6l10 6-10 6z"/></svg></button><button class="ctl mus" id="mus" type="button" class:on={musOn} aria-pressed={musOn} aria-label={musOn ? "Matikan musik" : "Putar musik"} onclick={toggleMusic}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="sl" d="M4 4l16 16"/></svg></button><button class="ctl nav-tog" id="navBtn" type="button" bind:this={navBtn} aria-expanded={navOpen} aria-controls="mobNav" aria-label={navOpen ? "Tutup menu navigasi" : "Buka menu navigasi"} onclick={toggleNav}><svg viewBox="0 0 24 24" aria-hidden="true"><path class="mn-o" d="M4 7h16M4 12h16M4 17h16"/><path class="mn-x" d="M6 6l12 12M18 6l-12 12"/></svg></button></div></header>
<nav class="mob-nav" class:dk={dkNav} id="mobNav" aria-label="Menu mobile" hidden={!navOpen} inert={!navOpen} bind:this={mobNavEl}>
  <div class="mob-links"><a href="#masalah" onclick={() => (navOpen = false)}>Masalah</a><a href="#skor" onclick={() => (navOpen = false)}>Skor</a><a href="#alur" onclick={() => (navOpen = false)}>Cara kerja</a><a href="#peran" onclick={() => (navOpen = false)}>Peran</a><a href="#faq" onclick={() => (navOpen = false)}>FAQ</a><a href="#tim" onclick={() => (navOpen = false)}>Tim</a><a href="demo" onclick={() => (navOpen = false)}>Coba Demo</a></div>
  <div class="mob-acts"><button class="bt mob-vid" id="playVidMob" type="button" aria-haspopup="dialog" aria-controls="vidModal" bind:this={playVidMob} onclick={(e) => openVideo(e.currentTarget)} use:fx><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>Putar Video</button><button class="bt mob-mot" id="motMob" type="button" aria-pressed={paused} class:on={paused} onclick={togglePause} use:fx>{paused ? "Lanjutkan animasi" : "Jeda animasi"}</button><div class="mob-auth"><a class="bt" href="masuk" use:fx>Masuk</a><a class="bt p" href="daftar" use:fx>Buat akun</a></div></div>
</nav>
<main id="konten">
<section class="hero" id="start" role="presentation" bind:this={heroEl} use:trackPointer={"hero"}><div class="sc" aria-hidden="true"><div class="st3" id="st3" style:--rz={heroRz == null ? null : `${heroRz}deg`} style:--rx={heroRx == null ? null : `${heroRx}deg`} style:--ry={heroRy == null ? null : `${heroRy}deg`}><div class="pl pl-0"><div class="pl-hd"><span>Tugas</span><b class="pl-tag">Bobot 8</b></div><div class="pl-row">Rancangan sistem</div><div class="pl-meta">PIC: Raka · 100%</div></div><div class="pl pl-1" style:transform={heroG == null ? null : `translateZ(${heroG}px)`}><div class="pl-hd"><span>Individu</span><b class="pl-tag">Kanban · .ics</b></div><div class="pl-row">Resume Basis Data</div><div class="pl-meta">3/3 sub-tugas · Berulang</div></div><div class="pl pl-2" style:transform={heroG == null ? null : `translateZ(${2 * heroG}px)`}><div class="pl-hd"><span>Bukti</span><b class="pl-tag">Screenshot</b></div><div class="pl-row">screenshot-ui.png</div><div class="pl-meta">PNG/JPG/WEBP · Tautan</div></div><div class="pl pl-3" style:transform={heroG == null ? null : `translateZ(${3 * heroG}px)`}><div class="pl-hd"><span>Laporan</span><b class="pl-tag">Skor 88</b></div><div class="pl-row">40% Tugas · 20% Waktu · 40% Rekan</div><div class="pl-meta">Ekspor PDF / XLSX</div></div></div></div><div class="w">
  <p class="cap">Ruang kerja akademik · Proyek &amp; Tugas Individu</p>
  <h1 class="mega" id="mega" aria-label="Kontribusi tim terukur."><span class="ln" class:in={lnCount > 0}><span>Kontribusi tim</span></span><span class="ln" class:in={lnCount > 1}><span>terukur<b>.</b></span></span></h1>
  <div class="hb"><div><p><strong>Proyek kelompok transparan, tugas pribadi tetap terkendali.</strong> Bagi tugas berbobot dengan rekomendasi skor 40/20/40 dan ekspor PDF/Excel, sekaligus kelola tugas individu lewat Kanban, pengingat tenggat, dan kalender .ics.</p>
    <div class="acts"><a class="bt p" href="daftar" use:fx>Buat akun</a><a class="bt" href="demo" use:fx>Coba demo</a><a class="bt" href="masuk" use:fx>Masuk</a></div></div>
    <div class="led" aria-label="Ringkasan progres tugas akademik"><div><span>Rancangan sistem · Bobot 8</span><span>100%</span></div><div><span>Tugas individu · 3/3 sub-tugas</span><span>Kanban</span></div><div><span>Dokumentasi · Diskusi &amp; bukti</span><span>75%</span></div></div></div>
</div><span class="cue">Gulir ke bawah</span></section>

<section class="stm" id="masalah" bind:this={secs[0]}><div class="w">
  <h2 class="stm-h">Mengapa kerja kelompok sering tidak seimbang.</h2>
  <p id="stm" bind:this={stmEl}>{#each WORDS as w, i (i)}{#if i > 0} {/if}<span class="wd" class:on={i < wordsOn}>{w}</span>{/each}</p>
  <div class="iss">
    <div role="presentation" bind:this={l3Els[0]} style:transform={l3[0].t} style:opacity={l3[0].o} use:trackPointer={"card"}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg></span><h3>Pembagian tidak jelas</h3><p>Siapa mengerjakan apa mudah terlupakan saat hanya dibicarakan lewat chat.</p></div>
    <div role="presentation" bind:this={l3Els[1]} style:transform={l3[1].t} style:opacity={l3[1].o} use:trackPointer={"card"}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg></span><h3>Progres sulit dipantau</h3><p>Perkembangan, diskusi, dan hambatan tugas tidak selalu terlihat oleh seluruh tim.</p></div>
    <div role="presentation" bind:this={l3Els[2]} style:transform={l3[2].t} style:opacity={l3[2].o} use:trackPointer={"card"}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></svg></span><h3>Kontribusi tak terlihat</h3><p>Hasil akhir kelompok belum tentu menggambarkan usaha setiap anggota.</p></div>
  </div>
</div></section>

<section class="sk" id="skor" bind:this={secs[1]} style:clip-path={skClip}><div class="w g">
  <div><h2 bind:this={hSk} class:in={revealed.sk}>{@render fwords(["Tiga", "komponen."], 0)} <em>{@render fwords(["Satu", "rekomendasi."], 2)}</em></h2><p class="n">Rata-rata penilaian rekan tampil setelah minimal dua penilaian, dan pada kondisi tertentu disembunyikan untuk menjaga anonimitas. Skor memberi konteks, bukan keputusan akhir. Keputusan nilai akhir ada pada dosen.</p></div>
  <div>
    <div class="sc3" aria-hidden="true"><div class="world" id="world" style:transform={wy == null ? null : `rotateX(-22deg) rotateY(${wy}deg)`}><div class="flr"></div><div class="bx bx-l" style:--sy={bh[0] == null ? null : bh[0].toFixed(4)}><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div><div class="bx bx-c" style:--sy={bh[1] == null ? null : bh[1].toFixed(4)}><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div><div class="bx bx-r" style:--sy={bh[2] == null ? null : bh[2].toFixed(4)}><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div></div></div><div class="cms">{#each SKOR as s, i (s.label)}<div class="cm"><small>{s.label}</small><strong>{Math.round(s.w * skQ[i])}%</strong><div class="tr"><u style:transform={skQ[i] == null ? null : `scaleX(${(s.w * skQ[i]) / 40})`}></u></div></div>{/each}
  </div></div></div></section>

<section class="pin" id="alur" bind:this={alurEl}><div class="stg"><div class="w w-alur">
  <div class="stp" class:on={stepIdx === 0}><div class="num">01</div><div><span class="of">[ 01 / 04 ]</span><h3>Tugas dibagikan</h3><p>Ketua membuat tugas berbobot dengan penanggung jawab dan tenggat, sementara mahasiswa juga bisa mencatat tugas individunya.</p></div></div>
  <div class="stp" class:on={stepIdx === 1}><div class="num">02</div><div><span class="of">[ 02 / 04 ]</span><h3>Progres &amp; diskusi dicatat</h3><p>Penanggung jawab memperbarui persentase, berdiskusi langsung di tugas, dan menerima pengingat sebelum tenggat.</p></div></div>
  <div class="stp" class:on={stepIdx === 2}><div class="num">03</div><div><span class="of">[ 03 / 04 ]</span><h3>Bukti dilampirkan</h3><p>Tautan URL atau screenshot (PNG, JPG, WEBP) dapat menyertai catatan progres sebagai bukti kerja.</p></div></div>
  <div class="stp" class:on={stepIdx === 3}><div class="num">04</div><div><span class="of">[ 04 / 04 ]</span><h3>Ringkasan ditinjau</h3><p>Laporan PDF atau Excel membantu dosen meninjau kontribusi secara utuh dan objektif.</p></div></div>
  <div class="rail"><u style:transform={railP == null ? null : `scaleX(${railP})`}></u></div><div class="cb" aria-hidden="true"><div class="cube" style:transform={cpos == null ? null : `rotateX(-18deg) rotateY(${cpos}deg)`}><div class="f f-0">01</div><div class="f f-1">02</div><div class="f f-2">03</div><div class="f f-3">04</div><div class="f tp"></div></div></div>
</div></div></section>

<section class="pr" id="peran" bind:this={peranEl}><div class="rs"><div class="w">
  <h2 bind:this={hPr} class:in={revealed.pr}>{@render fwords(["Tanggung", "jawab", "yang", "jelas", "untuk", "setiap", "peran."], 0)}</h2>
  <div class="tabs" role="tablist" tabindex="0" aria-label="Sorot peran" onkeydown={tabKey}><i class="tbi" style:height={tbBox ? `${tbBox.h}px` : null} style:transform={tbBox ? `translate(${tbBox.x}px,${tbBox.y}px) scaleX(${tbBox.w / 100})` : null}></i><button class="tb" class:on={tab === 0} type="button" role="tab" aria-selected={tab === 0} data-t="0" bind:this={tabBtns[0]} onclick={() => selectTab(0)}>Mahasiswa</button><button class="tb" class:on={tab === 1} type="button" role="tab" aria-selected={tab === 1} data-t="1" bind:this={tabBtns[1]} onclick={() => selectTab(1)}>Ketua</button><button class="tb" class:on={tab === 2} type="button" role="tab" aria-selected={tab === 2} data-t="2" bind:this={tabBtns[2]} onclick={() => selectTab(2)}>Dosen</button></div>
  <div class="pm" id="pm" role="presentation" style:--gy={gy} use:trackPointer={"role"}><div class="prm" id="prm"><article class="pa pa-k0" class:act={cur === 0} style={mounted ? artCss(0) : null}><span class="rb">PERAN 01</span><b class="pl2" aria-hidden="true">M</b><h3>Mahasiswa</h3><dl><dt>Fokus</dt><dd>Tugas proyek kelompok &amp; tugas individu sendiri</dd><dt>Bisa</dt><dd>Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</dd><dt>Catatan</dt><dd>Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</dd></dl><div class="fg3" style:--fy={mounted ? `${-26 + hx * 60 - (0 - pos) * 30}deg` : null}>{@render figParts(FIGS[0], 0)}</div></article><article class="pa pa-k1" class:act={cur === 1} style={mounted ? artCss(1) : null}><span class="rb">PERAN 02</span><b class="pl2" aria-hidden="true">K</b><h3>Ketua Kelompok</h3><dl><dt>Fokus</dt><dd>Jalannya proyek kelompok</dd><dt>Bisa</dt><dd>Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</dd><dt>Catatan</dt><dd>Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</dd></dl><div class="fg3" style:--fy={mounted ? `${-26 + hx * 60 - (1 - pos) * 30}deg` : null}>{@render figParts(FIGS[1], 1)}</div></article><article class="pa pa-k2" class:act={cur === 2} style={mounted ? artCss(2) : null}><span class="rb">PERAN 03</span><b class="pl2" aria-hidden="true">D</b><h3>Dosen</h3><dl><dt>Fokus</dt><dd>Proses kerja dan laporan</dd><dt>Bisa</dt><dd>Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</dd><dt>Catatan</dt><dd>Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</dd></dl><div class="fg3" style:--fy={mounted ? `${-26 + hx * 60 - (2 - pos) * 30}deg` : null}>{@render figParts(FIGS[2], 2)}</div></article></div></div>
</div></div><div class="w rtb"><table id="tb" class="t{tab}"><thead><tr><td></td><th scope="col" data-c="0">Mahasiswa</th><th scope="col" data-c="1">Ketua Kelompok</th><th scope="col" data-c="2">Dosen</th></tr></thead><tbody>
  <tr><th scope="row">Fokus</th><td data-c="0">Tugas proyek kelompok &amp; tugas individu sendiri</td><td data-c="1">Jalannya proyek kelompok</td><td data-c="2">Proses kerja dan laporan</td></tr>
  <tr><th scope="row">Bisa</th><td data-c="0">Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</td><td data-c="1">Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</td><td data-c="2">Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</td></tr>
  <tr><th scope="row">Catatan</th><td data-c="0">Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</td><td data-c="1">Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</td><td data-c="2">Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</td></tr></tbody></table></div></section>

<section class="fq" id="faq" bind:this={secs[4]}><div class="w w-faq"><h2 bind:this={hFq} class:in={revealed.fq}>{@render fwords(["Pertanyaan", "umum."], 0)}</h2>
  {#each faqItems as faq, i (faq.question)}
    <details bind:this={l3Els[3 + i]} open={faqOpen[i]} style:transform={l3[3 + i].t}
      style:opacity={l3[3 + i].o} use:trackPointer={"card"}>
      <summary aria-expanded={faqExpanded[i]} onclick={(e) => faqClick(i, e)}>{faq.question}</summary>
      {#if faqExpanded[i]}
        <div transition:slide={{ duration: still ? 0 : 340 }}
          onoutroend={() => { if (!faqExpanded[i]) faqOpen[i] = false; }}>
          <p>{faq.answer}</p>
        </div>
      {/if}
    </details>
  {/each}
</div></section>

<section class="cta" bind:this={ctaEl} style:--qr={ctaQr}><div class="w"><h2 bind:this={hCta} class:in={revealed.cta}>{@render fwords(["Setiap", "kontribusi", "layak", "terlihat."], 0)}</h2><p>Bangun proses kerja kelompok yang transparan sekaligus jaga tugas individu tetap rapi dalam satu ruang kerja.</p><div class="acts"><a class="bt p" href="daftar" use:fx>Buat akun</a><a class="bt" href="demo" use:fx>Coba demo</a><a class="bt" href="masuk" use:fx>Masuk</a></div></div></section>
<TeamSection paused={paused || vidPhase !== "closed"} {reduce} bind:section={secs[5]} />
</main>
<footer><div class="w"><span>© <span id="yr">{year}</span> KontribusiQ. Ruang kerja akademik untuk proyek kelompok &amp; tugas individu.</span><span>Mendukung PWA · Dibuat untuk kolaborasi akademik.</span></div></footer>
<div class="vid-ov {vidCls}" id="vidModal" role="dialog" aria-modal="true" aria-label="Video intro cinematic KontribusiQ" hidden={vidPhase === "closed"}>
  <div class="vid-top">
    <span class="vid-brand" aria-hidden="true"><img class="br-logo" src="/logo.svg" alt="" width="24" height="24" /><span>Kontribusi<b>Q</b></span></span>
    <button class="vid-skip" id="vidSkip" type="button" bind:this={vidSkip} onclick={closeVideo}>Skip Intro</button>
  </div>
  <div class="vid-stage">
    <video class="vid-el" id="vidEl" preload="none" playsinline bind:this={vidEl} hidden={vidErrShown} onended={closeVideo} onerror={showVidErr}>
      <source src="/video/kontribusiq-intro.mp4" type="video/mp4" onerror={showVidErr} />
    </video>
    <div class="vid-err" id="vidErr" role="alert" hidden={!vidErrShown}>
      <p>Video intro tidak dapat diputar saat ini.</p>
      <button class="vid-skip" id="vidErrClose" type="button" bind:this={vidErrClose} onclick={closeVideo}>Kembali ke halaman</button>
    </div>
  </div>
</div>
