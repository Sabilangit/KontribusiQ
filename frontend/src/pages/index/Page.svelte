<script>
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
      : "https://kontribusi-q.vercel.app";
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
</script>

<svelte:head>
  <svelte:element this={"script"} type="application/ld+json">{structuredData}</svelte:element>
</svelte:head>

<a class="skip-link" href="#konten">Lewati ke konten utama</a>
<div id="bar"></div><div id="cnt" aria-hidden="true">0 %</div>
<header class="hd"><a class="br" href="#start">Kontribusi<b>Q</b></a>
<nav aria-label="Navigasi utama"><a href="#masalah">Masalah</a><a href="#skor">Skor</a><a href="#alur">Cara kerja</a><a href="#peran">Peran</a><a href="#faq">FAQ</a><a href="demo.html">Demo</a><button class="bt vid-btn" id="playVidBtn" type="button" aria-haspopup="dialog" aria-controls="vidModal"><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg><span class="vid-lbl">Putar Video</span></button><a class="bt" href="masuk.html">Masuk</a><a class="bt p" href="daftar.html">Daftar</a></nav><div class="hd-ctl"><button class="ctl" id="mot" type="button" aria-pressed="false" aria-label="Jeda animasi"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="ps" d="M8 6v12M16 6v12"/><path class="pl-ico" d="M8 6l10 6-10 6z"/></svg></button><button class="ctl mus" id="mus" type="button" aria-pressed="false" aria-label="Putar musik"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/><path class="sl" d="M4 4l16 16"/></svg></button><button class="ctl nav-tog" id="navBtn" type="button" aria-expanded="false" aria-controls="mobNav" aria-label="Buka menu navigasi"><svg viewBox="0 0 24 24" aria-hidden="true"><path class="mn-o" d="M4 7h16M4 12h16M4 17h16"/><path class="mn-x" d="M6 6l12 12M18 6l-12 12"/></svg></button></div></header>
<nav class="mob-nav" id="mobNav" aria-label="Menu mobile" hidden>
  <div class="mob-links"><a href="#masalah">Masalah</a><a href="#skor">Skor</a><a href="#alur">Cara kerja</a><a href="#peran">Peran</a><a href="#faq">FAQ</a><a href="demo.html">Coba Demo</a></div>
  <div class="mob-acts"><button class="bt mob-vid" id="playVidMob" type="button" aria-haspopup="dialog" aria-controls="vidModal"><svg class="vid-ico" viewBox="0 0 24 24" aria-hidden="true"><polygon points="7 5 19 12 7 19 7 5"/></svg>Putar Video</button><button class="bt mob-mot" id="motMob" type="button" aria-pressed="false">Jeda animasi</button><div class="mob-auth"><a class="bt" href="masuk.html">Masuk</a><a class="bt p" href="daftar.html">Buat akun</a></div></div>
</nav>
<main id="konten">
<section class="hero" id="start"><div class="sc" aria-hidden="true"><div class="st3" id="st3"><div class="pl" data-st="--i:0;--f:100%"><div class="pl-hd"><span>Tugas</span><b class="pl-tag">Bobot 8</b></div><div class="pl-row">Rancangan sistem</div><div class="pl-meta">PIC: Raka · 100%</div></div><div class="pl" data-st="--i:1;--f:75%"><div class="pl-hd"><span>Individu</span><b class="pl-tag">Kanban · .ics</b></div><div class="pl-row">Resume Basis Data</div><div class="pl-meta">3/3 sub-tugas · Berulang</div></div><div class="pl" data-st="--i:2;--f:55%"><div class="pl-hd"><span>Bukti</span><b class="pl-tag">Screenshot</b></div><div class="pl-row">screenshot-ui.png</div><div class="pl-meta">PNG/JPG/WEBP · Tautan</div></div><div class="pl" data-st="--i:3;--f:88%"><div class="pl-hd"><span>Laporan</span><b class="pl-tag">Skor 88</b></div><div class="pl-row">40% Tugas · 20% Waktu · 40% Rekan</div><div class="pl-meta">Ekspor PDF / XLSX</div></div></div></div><div class="w">
  <p class="cap">Ruang kerja akademik · Proyek &amp; Tugas Individu</p>
  <h1 class="mega" id="mega" aria-label="Kontribusi tim terukur."><span class="ln"><span>Kontribusi tim</span></span><span class="ln"><span>terukur<b>.</b></span></span></h1>
  <div class="hb"><div><p><strong>Proyek kelompok transparan, tugas pribadi tetap terkendali.</strong> Bagi tugas berbobot dengan rekomendasi skor 40/20/40 dan ekspor PDF/Excel, sekaligus kelola tugas individu lewat Kanban, pengingat tenggat, dan kalender .ics.</p>
    <div class="acts"><a class="bt p" href="daftar.html">Buat akun</a><a class="bt" href="demo.html">Coba demo</a><a class="bt" href="masuk.html">Masuk</a></div></div>
    <div class="led" aria-label="Ringkasan progres tugas akademik"><div><span>Rancangan sistem · Bobot 8</span><span>100%</span></div><div><span>Tugas individu · 3/3 sub-tugas</span><span>Kanban</span></div><div><span>Dokumentasi · Diskusi &amp; bukti</span><span>75%</span></div></div></div>
</div><span class="cue">Gulir ke bawah</span></section>

<section class="stm" id="masalah"><div class="w">
  <h2 class="stm-h">Mengapa kerja kelompok sering tidak seimbang.</h2>
  <p id="stm">Pembagian kerja kelompok dan tenggat tugas pribadi sering tersebar di banyak percakapan. Tanpa catatan yang utuh, proses di balik hasil akhir sulit dipahami bersama. KontribusiQ menyatukan proyek kelompok, tugas individu, dan evaluasi dalam satu ruang kerja terstruktur.</p>
  <div class="iss">
    <div class="rv"><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01"/></svg></span><h3>Pembagian tidak jelas</h3><p>Siapa mengerjakan apa mudah terlupakan saat hanya dibicarakan lewat chat.</p></div>
    <div class="rv"><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 12h4l3-7 4 14 3-7h4"/></svg></span><h3>Progres sulit dipantau</h3><p>Perkembangan, diskusi, dan hambatan tugas tidak selalu terlihat oleh seluruh tim.</p></div>
    <div class="rv"><span class="iss-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.5"/></svg></span><h3>Kontribusi tak terlihat</h3><p>Hasil akhir kelompok belum tentu menggambarkan usaha setiap anggota.</p></div>
  </div>
</div></section>

<section class="sk" id="skor"><div class="w g">
  <div><h2>Tiga komponen. <em>Satu rekomendasi.</em></h2><p class="n">Rata-rata penilaian rekan tampil setelah minimal dua penilaian, dan pada kondisi tertentu disembunyikan untuk menjaga anonimitas. Skor memberi konteks, bukan keputusan akhir. Keputusan nilai akhir ada pada dosen.</p></div>
  <div>
    <div class="sc3" aria-hidden="true"><div class="world" id="world"><div class="flr"></div><div class="bx" data-st="--bx:-1;--bh-k:1"><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div><div class="bx" data-st="--bx:0;--bh-k:.5"><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div><div class="bx" data-st="--bx:1;--bh-k:1"><i class="bf b-f"></i><i class="bf b-b"></i><i class="bf b-l"></i><i class="bf b-r"></i><i class="bf b-t"></i></div></div></div><div class="cms"><div class="cm" data-w="40"><small>Penyelesaian tugas berbobot</small><strong>40%</strong><div class="tr"><u></u></div></div>
    <div class="cm" data-w="20"><small>Ketepatan waktu</small><strong>20%</strong><div class="tr"><u></u></div></div>
    <div class="cm" data-w="40"><small>Penilaian rekan</small><strong>40%</strong><div class="tr"><u></u></div></div>
  </div></div></div></section>

<section class="pin" id="alur"><div class="stg"><div class="w" data-st="position:relative;height:100%;width:min(1240px,100% - 3rem)">
  <div class="stp on"><div class="num">01</div><div><span class="of">[ 01 / 04 ]</span><h3>Tugas dibagikan</h3><p>Ketua membuat tugas berbobot dengan penanggung jawab dan tenggat, sementara mahasiswa juga bisa mencatat tugas individunya.</p></div></div>
  <div class="stp"><div class="num">02</div><div><span class="of">[ 02 / 04 ]</span><h3>Progres &amp; diskusi dicatat</h3><p>Penanggung jawab memperbarui persentase, berdiskusi langsung di tugas, dan menerima pengingat sebelum tenggat.</p></div></div>
  <div class="stp"><div class="num">03</div><div><span class="of">[ 03 / 04 ]</span><h3>Bukti dilampirkan</h3><p>Tautan URL atau screenshot (PNG, JPG, WEBP) dapat menyertai catatan progres sebagai bukti kerja.</p></div></div>
  <div class="stp"><div class="num">04</div><div><span class="of">[ 04 / 04 ]</span><h3>Ringkasan ditinjau</h3><p>Laporan PDF atau Excel membantu dosen meninjau kontribusi secara utuh dan objektif.</p></div></div>
  <div class="rail"><u id="rail"></u></div><div class="cb" aria-hidden="true"><div class="cube" id="cube"><div class="f" data-st="transform:rotateY(0deg) translateZ(var(--h))">01</div><div class="f" data-st="transform:rotateY(90deg) translateZ(var(--h))">02</div><div class="f" data-st="transform:rotateY(180deg) translateZ(var(--h))">03</div><div class="f" data-st="transform:rotateY(270deg) translateZ(var(--h))">04</div><div class="f tp"></div></div></div>
</div></div></section>

<section class="pr" id="peran"><div class="rs"><div class="w">
  <h2>Tanggung jawab yang jelas untuk setiap peran.</h2>
  <div class="tabs" role="tablist" aria-label="Sorot peran"><button class="tb on" type="button" role="tab" aria-selected="true" data-t="0">Mahasiswa</button><button class="tb" type="button" role="tab" aria-selected="false" data-t="1">Ketua</button><button class="tb" type="button" role="tab" aria-selected="false" data-t="2">Dosen</button></div>
  <div class="pm" id="pm"><div class="prm" id="prm"><article class="pa act" data-st="--k:0"><b class="pl2" aria-hidden="true">M</b><h3>Mahasiswa</h3><dl><dt>Fokus</dt><dd>Tugas proyek kelompok &amp; tugas individu sendiri</dd><dt>Bisa</dt><dd>Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</dd><dt>Catatan</dt><dd>Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</dd></dl></article><article class="pa" data-st="--k:1"><b class="pl2" aria-hidden="true">K</b><h3>Ketua Kelompok</h3><dl><dt>Fokus</dt><dd>Jalannya proyek kelompok</dd><dt>Bisa</dt><dd>Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</dd><dt>Catatan</dt><dd>Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</dd></dl></article><article class="pa" data-st="--k:2"><b class="pl2" aria-hidden="true">D</b><h3>Dosen</h3><dl><dt>Fokus</dt><dd>Proses kerja dan laporan</dd><dt>Bisa</dt><dd>Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</dd><dt>Catatan</dt><dd>Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</dd></dl></article></div></div>
</div></div><div class="w rtb"><table id="tb"><thead><tr><td></td><th scope="col" data-c="0">Mahasiswa</th><th scope="col" data-c="1">Ketua Kelompok</th><th scope="col" data-c="2">Dosen</th></tr></thead><tbody>
  <tr><th scope="row">Fokus</th><td data-c="0">Tugas proyek kelompok &amp; tugas individu sendiri</td><td data-c="1">Jalannya proyek kelompok</td><td data-c="2">Proses kerja dan laporan</td></tr>
  <tr><th scope="row">Bisa</th><td data-c="0">Mencatat progres berbukti, berdiskusi di tugas, menilai rekan, serta mengelola tugas individu (Kanban, sub-tugas, berulang, ekspor .ics)</td><td data-c="1">Membuat proyek, menambah anggota, membagikan tugas berbobot, memantau diskusi &amp; bukti progres, serta mengekspor laporan</td><td data-c="2">Memantau pekerjaan kelompok dan meninjau laporan kontribusi PDF atau Excel</td></tr>
  <tr><th scope="row">Catatan</th><td data-c="0">Penilaian rekan dijaga anonimitasnya; pengingat tenggat tersedia di browser</td><td data-c="1">Tugas punya bobot, tenggat, dan log aktivitas yang tercatat</td><td data-c="2">Skor 40/20/40 hanya rekomendasi; keputusan nilai akhir tetap pada dosen</td></tr></tbody></table></div></section>

<section class="fq" id="faq"><div class="w" data-st="max-width:900px"><h2>Pertanyaan umum.</h2>
  {#each faqItems as faq (faq.question)}
    <details><summary>{faq.question}</summary><p>{faq.answer}</p></details>
  {/each}
</div></section>

<section class="cta"><div class="w"><h2>Setiap kontribusi layak terlihat.</h2><p>Bangun proses kerja kelompok yang transparan sekaligus jaga tugas individu tetap rapi dalam satu ruang kerja.</p><div class="acts"><a class="bt p" href="daftar.html">Buat akun</a><a class="bt" href="demo.html">Coba demo</a><a class="bt" href="masuk.html">Masuk</a></div></div></section>
</main>
<footer><div class="w"><span>© <span id="yr">2026</span> KontribusiQ. Ruang kerja akademik untuk proyek kelompok &amp; tugas individu.</span><span>Mendukung PWA · Dibuat untuk kolaborasi akademik.</span></div></footer>
<div class="vid-ov" id="vidModal" role="dialog" aria-modal="true" aria-label="Video intro cinematic KontribusiQ" hidden>
  <div class="vid-top">
    <span class="vid-brand" aria-hidden="true">Kontribusi<b>Q</b></span>
    <button class="vid-skip" id="vidSkip" type="button">Skip Intro</button>
  </div>
  <div class="vid-stage">
    <video class="vid-el" id="vidEl" preload="none" playsinline>
      <source src="/video/kontribusiq-intro.mp4" type="video/mp4">
    </video>
    <div class="vid-err" id="vidErr" role="alert" hidden>
      <p>Video intro tidak dapat diputar saat ini.</p>
      <button class="vid-skip" id="vidErrClose" type="button">Kembali ke halaman</button>
    </div>
  </div>
</div>
