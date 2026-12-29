<script>
  import { onMount, mount, unmount, tick } from "svelte";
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
  const clampIdx = (v, max) => Math.min(max, Math.max(0, Math.round(v)));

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
  let tiltMode = $state(Array.from({ length: 3 + faqItems.length }, () => null));
  let faqOpen = $state(faqItems.map(() => false));
  let faqFold = $state(faqItems.map(() => false));

  // Animasi peran dan figur: posisi kartu, rotasi kubus, goyangan dinding, dan tinggi batang skor.
  let pos = $state(0);
  let cpos = $state(null);
  let wy = $state(null);
  let bh = $state([null, null, null]);
  let hx = $state(0);
  let tab = $state(0);
  let tbBox = $state(null);
  let musOn = $state(false);
  let vidPhase = $state("closed");
  let vidErrShown = $state(false);

  const cur = $derived(clampIdx(pos, 2));
  const stepIdx = $derived(clampIdx(-cpos / 90, 3));
  const navTargetIdx = $derived(hovNav >= 0 ? hovNav : navIdx);
  const indOn = $derived(navTargetIdx >= 0 && navGeom[navTargetIdx] ? 1 : 0);
  const vidCls = $derived(vidPhase === "open" ? "is-open" : vidPhase === "closing" ? "is-closing" : "");

  // Referensi DOM dan penampung non-reaktif.
  let stmEl, ctaEl, peranEl, alurEl, mobNavEl, navBtn, playVidBtn, playVidMob;
  let vidEl, vidSkip, vidErrClose;
  let hPr, hSk, hFq, hCta;
  const secs = [];
  const navLinks = [];
  const tabBtns = [];
  const l3Els = [];
  const tilts = Array.from({ length: 3 + faqItems.length }, () => ({ tx: 0, ty: 0 }));
  const tiltTimers = [];
  const faqTimers = [];
  const timers = [];
  let tgt = 0;
  let ctgt = 0;
  let twy = -30;
  let tbh = [0.001, 0.001, 0.001];
  let mounted = $state(false);
  let scheduled = false;
  let frameId = 0;
  let running = false;
  let animId = 0;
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
    return `transform:translateX(${d >= 0 ? d * 56 : d * 42}%) translateZ(${-ad * 240}px) rotateY(${-d * 38}deg) scale(${1 - ad * 0.1});opacity:${ad < 0.5 ? 1 : Math.max(0, 1 - ad * 0.82)};--dm:${Math.min(0.78, ad * 0.75)};z-index:${10 - Math.round(ad * 3)};pointer-events:${ad < 0.5 ? "auto" : "none"};--fy:${-26 + hx * 60 - d * 30}deg`;
  }

  function tiltCss(i) {
    if (tiltMode[i] === "move") return "none";
    if (tiltMode[i] === "leave") return "transform .5s cubic-bezier(.16,1,.3,1)";
    return null;
  }

  function measureTab() {
    const b = tabBtns[tab];
    if (b) tbBox = { w: b.offsetWidth, x: b.offsetLeft };
  }

  function measureNav() {
    navGeom = navLinks.map((a) => ({ w: a.offsetWidth, x: a.offsetLeft }));
  }

  function req() {
    if (scheduled) return;
    scheduled = true;
    frameId = requestAnimationFrame(frame);
  }

  function kick() {
    if (running) return;
    running = true;
    animId = requestAnimationFrame(anim);
  }

  // Interpolasi posisi menuju target. Berhenti saat selisih kecil.
  function anim() {
    animId = 0;
    // Saat langsung membuka #tim, kubus dan grafik di atas sudah di luar layar.
    const settle = reduce || paused || navIdx === 5;
    const k = settle || flat ? 1 : 0.1;
    pos = pos + (tgt - pos) * k;
    wy = wy + (twy - wy) * k;
    cpos = cpos + (ctgt - cpos) * (settle ? 1 : 0.075);
    let m = Math.abs(tgt - pos) + Math.abs(twy - wy) + Math.abs(ctgt - cpos);
    const nb = bh.map((b, i) => b + (tbh[i] - b) * k);
    nb.forEach((b, i) => {
      m += Math.abs(tbh[i] - b);
    });
    bh = nb;
    if (m > 0.005) animId = requestAnimationFrame(anim);
    else running = false;
  }

  // Posisi dan gaya kartu FAQ/skor/bagian yang bergantung pada posisi gulir.
  // Dibaca dulu (tanpa menulis state), lalu semua state ditulis sekali.
  function l3Calc(i, r, vh) {
    if (reduce || paused || flat) return { t: "", o: 1 };
    const tl = tilts[i];
    const k = i >= 3;
    const p = k ? cl((vh * 1.05 - r.top) / (vh * 0.22)) : cl((vh * 0.98 - r.top) / (vh * 0.45));
    const q = 1 - p;
    const base = k
      ? `perspective(1100px) translateY(${q * 24}px) rotateX(${-q * 10}deg)`
      : `perspective(1200px) translateY(${q * 50}px) rotateX(${-q * 75}deg) translateZ(${-q * 140}px)`;
    return {
      t: `${base} rotateX(${tl.ty * -4}deg) rotateY(${tl.tx * 5}deg)`,
      o: 0.15 + 0.85 * cl(p * 1.4),
    };
  }

  function frame() {
    frameId = 0;
    scheduled = false;
    if (!mounted) return;
    const vh = innerHeight;
    const sy = scrollY;
    const max = Math.max(1, document.documentElement.scrollHeight - vh);
    const progress = cl(sy / max);
    const fl2 = flat;
    const teamRect = secs[5].getBoundingClientRect();
    pc = progress;
    // Saat tim sudah menutupi layar, animasi bagian sebelumnya sudah mencapai
    // posisi akhir. Tetap hitung satu frame penuh saat navigasi melompat ke sini.
    if (teamRect.top <= 0 && navIdx === 5 && !dkNav && !dkCnt) return;

    const stR = stmEl.getBoundingClientRect();
    const s0 = secs[1].getBoundingClientRect();
    const c0 = ctaEl.getBoundingClientRect();
    const p2 = !fl2 ? peranEl.getBoundingClientRect() : null;
    const pr = !fl2 ? alurEl.getBoundingClientRect() : null;
    const navRects = [
      ...[secs[0], secs[1], alurEl, peranEl, secs[4]].map((s) => s.getBoundingClientRect()),
      teamRect,
    ];
    const l3Rects = l3Els.map((el) => el.getBoundingClientRect());
    let navTarget = -1;
    navRects.forEach((nr, i) => {
      if (nr.top < vh * 0.4 && nr.bottom > vh * 0.4) navTarget = i;
    });

    const p = cl((vh * 0.82 - stR.top) / (stR.height + vh * 0.25));
    wordsOn = Math.round(p * WORDS.length);

    const sp = cl((vh * 0.9 - s0.top) / (vh * 0.9));
    const instant = fl2 || reduce || paused;
    const q = SKOR.map((_, i) => (instant ? 1 : cl(sp * 1.5 - i * 0.18)));
    skQ = q;
    tbh = q.map((v) => Math.max(0.001, v));

    const ek = cl((vh - s0.top) / (vh * 0.75));
    skClip = fl2 || paused ? null : `inset(${(1 - ek) * 5}vw round ${(1 - ek) * 44}px)`;
    ctaQr = fl2 || paused ? "0deg" : `${(1 - cl((vh - c0.top) / (vh * 1.1))) * 100}deg`;

    const on = (r, y) => r.top < y && r.bottom > y;
    dkNav = on(s0, 60) || on(c0, 60);
    dkCnt = on(s0, vh - 30) || on(c0, vh - 30);

    if (p2) {
      const pp = cl(-p2.top / (p2.height - vh));
      const t = Math.min(pp * 2.6, 2);
      const r = Math.round(t);
      tgt = r + (t - r) * 0.55;
      gy = `${pp * 260}px`;
    }
    twy = paused ? -30 : -42 + sp * 84;
    kick();

    l3 = l3Rects.map((r, i) => l3Calc(i, r, vh));
    hdSm = sy > 40;
    navIdx = navTarget;

    const hp = cl(sy / vh);
    heroG = 64 + hp * 130;
    heroRz = -38 + sy * 0.05;

    if (pr) {
      const pp = cl(-pr.top / (pr.height - vh));
      const xc = Math.min(pp * 4, 3);
      const r = Math.round(xc);
      ctgt = -(r + (xc - r) * 0.55) * 90;
      railP = pp;
    }
  }

  // Pilih tab peran. Di layar lebar, klik menggulir ke bagian peran; di layar kecil, langsung berpindah.
  function selectTab(i) {
    tab = i;
    if (!flat) {
      const r = peranEl.getBoundingClientRect();
      const top = r.top + scrollY;
      const h = r.height - innerHeight;
      scrollTo({ top: top + h * (i / 2.6 + 0.01), behavior: "smooth" });
    } else {
      pos = i;
      tgt = i;
    }
  }

  function tabKey(e) {
    const k = e.key;
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(k)) return;
    const idx = tabBtns.findIndex((b) => b === document.activeElement);
    if (idx < 0) return;
    e.preventDefault();
    const next =
      k === "Home" ? 0 : k === "End" ? tabBtns.length - 1 : (idx + (k === "ArrowRight" ? 1 : -1) + tabBtns.length) % tabBtns.length;
    tabBtns[next].focus();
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

  function headMove(e) {
    const r = e.currentTarget.getBoundingClientRect();
    headSx = ((e.clientX - r.left) / r.width) * 100;
  }

  function heroMove(e) {
    if (!canHover || paused) return;
    const r = e.currentTarget.getBoundingClientRect();
    heroRx = ((e.clientX - r.left) / r.width - 0.5) * 18;
    heroRy = ((e.clientY - r.top) / r.height - 0.5) * -14;
  }

  function peranMove(e) {
    if (!canHover || paused) return;
    const r = e.currentTarget.getBoundingClientRect();
    hx = (e.clientX - r.left) / r.width - 0.5;
  }

  function tiltMove(i, e) {
    if (!canHover || paused) return;
    const r = e.currentTarget.getBoundingClientRect();
    tilts[i] = {
      tx: ((e.clientX - r.left) / r.width - 0.5) * 2,
      ty: ((e.clientY - r.top) / r.height - 0.5) * 2,
    };
    tiltMode[i] = "move";
    req();
  }

  function tiltLeave(i) {
    if (!canHover) return;
    tilts[i] = { tx: 0, ty: 0 };
    tiltMode[i] = "leave";
    req();
    clearTimeout(tiltTimers[i]);
    tiltTimers[i] = setTimeout(() => {
      if (tiltMode[i] === "leave") tiltMode[i] = null;
    }, 520);
  }

  // FAQ: buka satu item dan tutup yang lain. Penutupan memainkan animasi lipat 430 ms sebelum benar-benar tertutup.
  function faqClose(i) {
    faqFold[i] = true;
    clearTimeout(faqTimers[i]);
    faqTimers[i] = setTimeout(() => {
      faqOpen[i] = false;
      faqFold[i] = false;
    }, 430);
  }

  function faqClick(i, e) {
    e.preventDefault();
    if (faqOpen[i]) {
      faqClose(i);
      return;
    }
    faqOpen.forEach((o, j) => {
      if (o && j !== i) faqClose(j);
    });
    faqOpen[i] = true;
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
    if (reduce) {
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
    if (reduce) finish();
    else vidCloseTimer = setTimeout(finish, 340);
  }

  function onKey(e) {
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

  function onScroll() {
    req();
    music?.bright(cl(scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight)));
  }

  function onResize() {
    if (navOpen && !matchMedia("(max-width:1120px)").matches) navOpen = false;
    req();
    requestAnimationFrame(() => {
      measureTab();
      measureNav();
    });
  }

  // Tombol: efek magnet saat kursor mendekat (hanya perangkat dengan hover, tanpa reduced motion) dan riak saat diklik.
  function fx(node) {
    const magnetic = (e) => {
      if (paused) return;
      const r = node.getBoundingClientRect();
      node.style.transform = `translate(${(e.clientX - r.left - r.width / 2) * 0.18}px,${(e.clientY - r.top - r.height / 2) * 0.3}px)`;
    };
    const leave = () => {
      node.style.transform = "";
    };
    const ripple = (e) => {
      const r = node.getBoundingClientRect();
      const z = Math.max(r.width, r.height) * 2;
      const inst = mount(Ripple, {
        target: node,
        props: { size: z, x: e.clientX - r.left - z / 2, y: e.clientY - r.top - z / 2 },
      });
      setTimeout(() => unmount(inst), 620);
    };
    if (canHover && !reduce) {
      node.addEventListener("mousemove", magnetic);
      node.addEventListener("mouseleave", leave);
    }
    node.addEventListener("click", ripple);
    return {
      destroy() {
        node.removeEventListener("mousemove", magnetic);
        node.removeEventListener("mouseleave", leave);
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
    req();
  });

  $effect(() => {
    cur;
    tab = cur;
  });

  $effect(() => {
    tab;
    flat;
    measureTab();
    measureNav();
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
      mobile = mqs.matches;
      reduce = rmq.matches;
      requestAnimationFrame(() => {
        measureTab();
        measureNav();
      });
      req();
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

    music = createMusic({ onChange: () => (musOn = music.on) });
    music.setLevel(1.5);
    music.auto();

    const onLoad = () => {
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
    req();

    // Prerender belum menerapkan tinggi bagian animasi desktop ketika browser
    // pertama kali menempatkan fragmen. Selaraskan posisi setelah layout aktif.
    const teamAnchorFrame = location.hash === "#tim" ? requestAnimationFrame(() => {
      if (location.hash === "#tim") secs[5]?.scrollIntoView({ behavior: "instant" });
    }) : 0;

    return () => {
      mounted = false;
      cancelAnimationFrame(teamAnchorFrame);
      mqs.removeEventListener("change", onMedia);
      rmq.removeEventListener("change", onMedia);
      io.disconnect();
      timers.forEach(clearTimeout);
      tiltTimers.forEach(clearTimeout);
      faqTimers.forEach(clearTimeout);
      clearTimeout(vidCloseTimer);
      cancelAnimationFrame(rafA);
      cancelAnimationFrame(rafB);
      cancelAnimationFrame(frameId);
      cancelAnimationFrame(animId);
      music?.dispose();
      const h = document.documentElement;
      h.classList.remove("flat", "p3", "paused", "vid-lock");
    };
  });
</script>

<svelte:window onscroll={onScroll} onresize={onResize} onkeydown={onKey} />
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
<header class="hd" role="presentation" class:over-team={navIdx === 5} class:dk={dkNav} class:sm={hdSm} style:--sx={headSx == null ? null : `${headSx}%`} onmousemove={headMove}><a class="br" href="#start" aria-label="KontribusiQ, kembali ke atas"><img class="br-logo" src="/logo.svg" alt="" width="28" height="28" /><span>Kontribusi<b>Q</b></span></a>
<nav aria-label="Navigasi utama"><i class="ind" class:on={indOn} style:width={indBox ? `${indBox.w}px` : null} style:transform={indBox ? `translateX(${indBox.x}px)` : null}></i><a href="#masalah" bind:this={navLinks[0]} onmouseenter={() => (hovNav = 0)} onmouseleave={() => (hovNav = -1)}>Masalah</a><a href="#skor" bind:this={navLinks[1]} onmouseenter={() => (hovNav = 1)} onmouseleave={() => (hovNav = -1)}>Skor</a><a href="#alur" bind:this={navLinks[2]} onmouseenter={() => (hovNav = 2)} onmouseleave={() => (hovNav = -1)}>Cara kerja</a><a href="#peran" bind:this={navLinks[3]} onmouseenter={() => (hovNav = 3)} onmouseleave={() => (hovNav = -1)}>Peran</a><a href="#faq" bind:this={navLinks[4]} onmouseenter={() => (hovNav = 4)} onmouseleave={() => (hovNav = -1)}>FAQ</a><a href="#tim" bind:this={navLinks[5]} onmouseenter={() => (hovNav = 5)} onmouseleave={() => (hovNav = -1)}>Tim</a><a href="demo" bind:this={navLinks[6]} onmouseenter={() => (hovNav = 6)} onmouseleave={() => (hovNav = -1)}>Demo</a><button class="bt vid-btn" id="playVidBtn" type="button" aria-haspopup="dialog" aria-controls="vidModal" bind:this={playVidBtn} onclick={(e) => openVideo(e.currentTarget)} use:fx><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg><span class="vid-lbl">Putar Video</span></button><a class="bt" href="masuk" use:fx>Masuk</a><a class="bt p" href="daftar" use:fx>Daftar</a></nav><div class="hd-ctl"><button class="ctl" id="mot" type="button" class:on={paused} aria-pressed={paused} aria-label={paused ? "Lanjutkan animasi" : "Jeda animasi"} onclick={togglePause}><svg viewBox="0 0 24 24" aria-hidden="true"><path class="ps" d="M8 6v12M16 6v12"/><path class="pl-ico" d="M8 6l10 6-10 6z"/></svg></button><button class="ctl mus" id="mus" type="button" class:on={musOn} aria-pressed={musOn} aria-label={musOn ? "Matikan musik" : "Putar musik"} onclick={toggleMusic}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="sl" d="M4 4l16 16"/></svg></button><button class="ctl nav-tog" id="navBtn" type="button" bind:this={navBtn} aria-expanded={navOpen} aria-controls="mobNav" aria-label={navOpen ? "Tutup menu navigasi" : "Buka menu navigasi"} onclick={toggleNav}><svg viewBox="0 0 24 24" aria-hidden="true"><path class="mn-o" d="M4 7h16M4 12h16M4 17h16"/><path class="mn-x" d="M6 6l12 12M18 6l-12 12"/></svg></button></div></header>
<nav class="mob-nav" class:dk={dkNav} id="mobNav" aria-label="Menu mobile" hidden={!navOpen} bind:this={mobNavEl}>
  <div class="mob-links"><a href="#masalah" onclick={() => (navOpen = false)}>Masalah</a><a href="#skor" onclick={() => (navOpen = false)}>Skor</a><a href="#alur" onclick={() => (navOpen = false)}>Cara kerja</a><a href="#peran" onclick={() => (navOpen = false)}>Peran</a><a href="#faq" onclick={() => (navOpen = false)}>FAQ</a><a href="#tim" onclick={() => (navOpen = false)}>Tim</a><a href="demo" onclick={() => (navOpen = false)}>Coba Demo</a></div>
  <div class="mob-acts"><button class="bt mob-vid" id="playVidMob" type="button" aria-haspopup="dialog" aria-controls="vidModal" bind:this={playVidMob} onclick={(e) => openVideo(e.currentTarget)} use:fx><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>Putar Video</button><button class="bt mob-mot" id="motMob" type="button" aria-pressed={paused} class:on={paused} onclick={togglePause} use:fx>{paused ? "Lanjutkan animasi" : "Jeda animasi"}</button><div class="mob-auth"><a class="bt" href="masuk" use:fx>Masuk</a><a class="bt p" href="daftar" use:fx>Buat akun</a></div></div>
</nav>
<main id="konten">
<section class="hero" id="start" role="presentation" onmousemove={heroMove}><div class="sc" aria-hidden="true"><div class="st3" id="st3" style:--g={heroG == null ? null : `${heroG}px`} style:--rz={heroRz == null ? null : `${heroRz}deg`} style:--rx={heroRx == null ? null : `${heroRx}deg`} style:--ry={heroRy == null ? null : `${heroRy}deg`}><div class="pl pl-0"><div class="pl-hd"><span>Tugas</span><b class="pl-tag">Bobot 8</b></div><div class="pl-row">Rancangan sistem</div><div class="pl-meta">PIC: Raka · 100%</div></div><div class="pl pl-1"><div class="pl-hd"><span>Individu</span><b class="pl-tag">Kanban · .ics</b></div><div class="pl-row">Resume Basis Data</div><div class="pl-meta">3/3 sub-tugas · Berulang</div></div><div class="pl pl-2"><div class="pl-hd"><span>Bukti</span><b class="pl-tag">Screenshot</b></div><div class="pl-row">screenshot-ui.png</div><div class="pl-meta">PNG/JPG/WEBP · Tautan</div></div><div class="pl pl-3"><div class="pl-hd"><span>Laporan</span><b class="pl-tag">Skor 88</b></div><div class="pl-row">40% Tugas · 20% Waktu · 40% Rekan</div><div class="pl-meta">Ekspor PDF / XLSX</div></div></div></div><div class="w">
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
    <div role="presentation" bind:this={l3Els[0]} style:transform={l3[0].t} style:opacity={l3[0].o} style:transition={tiltCss(0)} onmousemove={(e) => tiltMove(0, e)} onmouseleave={() => tiltLeave(0)}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg></span><h3>Pembagian tidak jelas</h3><p>Siapa mengerjakan apa mudah terlupakan saat hanya dibicarakan lewat chat.</p></div>
    <div role="presentation" bind:this={l3Els[1]} style:transform={l3[1].t} style:opacity={l3[1].o} style:transition={tiltCss(1)} onmousemove={(e) => tiltMove(1, e)} onmouseleave={() => tiltLeave(1)}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg></span><h3>Progres sulit dipantau</h3><p>Perkembangan, diskusi, dan hambatan tugas tidak selalu terlihat oleh seluruh tim.</p></div>
    <div role="presentation" bind:this={l3Els[2]} style:transform={l3[2].t} style:opacity={l3[2].o} style:transition={tiltCss(2)} onmousemove={(e) => tiltMove(2, e)} onmouseleave={() => tiltLeave(2)}><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></svg></span><h3>Kontribusi tak terlihat</h3><p>Hasil akhir kelompok belum tentu menggambarkan usaha setiap anggota.</p></div>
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
  <div class="tabs" role="tablist" tabindex="0" aria-label="Sorot peran" onkeydown={tabKey}><i class="tbi" style:width={tbBox ? `${tbBox.w}px` : null} style:transform={tbBox ? `translateX(${tbBox.x}px)` : null}></i><button class="tb" class:on={tab === 0} type="button" role="tab" aria-selected={tab === 0} data-t="0" bind:this={tabBtns[0]} onclick={() => selectTab(0)}>Mahasiswa</button><button class="tb" class:on={tab === 1} type="button" role="tab" aria-selected={tab === 1} data-t="1" bind:this={tabBtns[1]} onclick={() => selectTab(1)}>Ketua</button><button class="tb" class:on={tab === 2} type="button" role="tab" aria-selected={tab === 2} data-t="2" bind:this={tabBtns[2]} onclick={() => selectTab(2)}>Dosen</button></div>
  <div class="pm" id="pm" role="presentation" style:--gy={gy} onmousemove={peranMove}><div class="prm" id="prm"><article class="pa pa-k0" class:act={cur === 0} style={mounted ? artCss(0) : null}><span class="rb">PERAN 01</span><b class="pl2" aria-hidden="true">M</b><h3>Mahasiswa</h3><dl><dt>Fokus</dt><dd>Tugas proyek kelompok &amp; tugas individu sendiri</dd><dt>Bisa</dt><dd>Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</dd><dt>Catatan</dt><dd>Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</dd></dl><div class="fg3">{@render figParts(FIGS[0], 0)}</div></article><article class="pa pa-k1" class:act={cur === 1} style={mounted ? artCss(1) : null}><span class="rb">PERAN 02</span><b class="pl2" aria-hidden="true">K</b><h3>Ketua Kelompok</h3><dl><dt>Fokus</dt><dd>Jalannya proyek kelompok</dd><dt>Bisa</dt><dd>Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</dd><dt>Catatan</dt><dd>Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</dd></dl><div class="fg3">{@render figParts(FIGS[1], 1)}</div></article><article class="pa pa-k2" class:act={cur === 2} style={mounted ? artCss(2) : null}><span class="rb">PERAN 03</span><b class="pl2" aria-hidden="true">D</b><h3>Dosen</h3><dl><dt>Fokus</dt><dd>Proses kerja dan laporan</dd><dt>Bisa</dt><dd>Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</dd><dt>Catatan</dt><dd>Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</dd></dl><div class="fg3">{@render figParts(FIGS[2], 2)}</div></article></div></div>
</div></div><div class="w rtb"><table id="tb" class="t{tab}"><thead><tr><td></td><th scope="col" data-c="0">Mahasiswa</th><th scope="col" data-c="1">Ketua Kelompok</th><th scope="col" data-c="2">Dosen</th></tr></thead><tbody>
  <tr><th scope="row">Fokus</th><td data-c="0">Tugas proyek kelompok &amp; tugas individu sendiri</td><td data-c="1">Jalannya proyek kelompok</td><td data-c="2">Proses kerja dan laporan</td></tr>
  <tr><th scope="row">Bisa</th><td data-c="0">Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</td><td data-c="1">Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</td><td data-c="2">Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</td></tr>
  <tr><th scope="row">Catatan</th><td data-c="0">Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</td><td data-c="1">Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</td><td data-c="2">Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</td></tr></tbody></table></div></section>

<section class="fq" id="faq" bind:this={secs[4]}><div class="w w-faq"><h2 bind:this={hFq} class:in={revealed.fq}>{@render fwords(["Pertanyaan", "umum."], 0)}</h2>
  {#each faqItems as faq, i (faq.question)}
    <details bind:this={l3Els[3 + i]} open={faqOpen[i]} style:transform={l3[3 + i].t} style:opacity={l3[3 + i].o} style:transition={tiltCss(3 + i)} onmousemove={(e) => tiltMove(3 + i, e)} onmouseleave={() => tiltLeave(3 + i)}><summary onclick={(e) => faqClick(i, e)}>{faq.question}</summary><p class:fold={faqFold[i]}>{faq.answer}</p></details>
  {/each}
</div></section>

<section class="cta" bind:this={ctaEl} style:--qr={ctaQr}><div class="w"><h2 bind:this={hCta} class:in={revealed.cta}>{@render fwords(["Setiap", "kontribusi", "layak", "terlihat."], 0)}</h2><p>Bangun proses kerja kelompok yang transparan sekaligus jaga tugas individu tetap rapi dalam satu ruang kerja.</p><div class="acts"><a class="bt p" href="daftar" use:fx>Buat akun</a><a class="bt" href="demo" use:fx>Coba demo</a><a class="bt" href="masuk" use:fx>Masuk</a></div></div></section>
<TeamSection {paused} {reduce} bind:section={secs[5]} />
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
