
<script>
  import { getRuntimeApi } from "../../lib/runtime-api.js";
  import { onMount } from "svelte";
  import { PERAN_DATA } from "./panduan-data.js";

  let userRole = $state("");
  let navigationRole = $state("");
  let availableRoles = $state([]);
  let activeRole = $state("");
  let query = $state("");

  let activeData = $derived(availableRoles.find((role) => role.kunci === activeRole) || null);
  let filteredSteps = $derived(
    (activeData?.langkah || []).filter((step) => {
      const term = query.trim().toLowerCase();
      if (!term) return true;
      return [step.judul, step.isi, step.tip, ...(step.poin || [])].join(" ").toLowerCase().includes(term);
    })
  );
  let roomLabel = $derived(
    !userRole
      ? "Bantuan"
      : userRole === "admin"
      ? "Administrasi"
      : userRole === "dosen"
        ? "Ruang dosen"
        : navigationRole === "ketua"
          ? "Ruang Ketua / Mahasiswa"
          : "Ruang mahasiswa"
  );
  let pageTitle = $derived(
    !userRole
      ? "Panduan lengkap KontribusiQ."
      : userRole === "admin"
      ? "Panduan lengkap Admin."
      : userRole === "dosen"
        ? "Panduan lengkap Dosen."
        : navigationRole === "ketua"
          ? "Panduan lengkap Ketua & Mahasiswa."
          : "Panduan lengkap Mahasiswa."
  );

  onMount(() => {
    void getRuntimeApi("Topbar").pasang({ aktif: "panduan", konteks: ["Bantuan", "Panduan Lengkap"] }).then((user) => {
      userRole = user.role;
      navigationRole = user.peranNavigasi;
      if (user.role === "admin") availableRoles = [PERAN_DATA.admin];
      else if (user.role === "dosen") availableRoles = [PERAN_DATA.dosen];
      else if (user.peranNavigasi === "ketua") availableRoles = [PERAN_DATA.ketua, PERAN_DATA.mahasiswa];
      else availableRoles = [PERAN_DATA.mahasiswa];
      activeRole = availableRoles[0].kunci;
    });
  });
</script>

    <nav class="crumbs" aria-label="Breadcrumb">
      <span id="crumbRuang">{roomLabel}</span><span aria-hidden="true">/</span><span aria-current="page">Panduan Lengkap</span>
    </nav>

    <div class="guide-hero">
      <div>
        <h1 class="dash-title" id="guideTitle">{pageTitle}</h1>
        <p class="dash-lead" id="guideLead">{activeData ? "Pilih kartu mana saja lalu klik 'Mulai Simulasi Tur' untuk langsung dipandu dengan sorotan interaktif di halaman aslinya." : "Pelajari alur kerja langkah demi langkah dan coba simulasi interaktif di setiap kartu."}</p>
      </div>
      <div class="guide-hero-actions">
        <a class="btn btn-primary btn-sm" href="/dashboard.html?tour=1">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#book-open"/></svg>Putar Tur Singkat
        </a>
        <a class="btn btn-secondary btn-sm" href="/dashboard.html">
          <svg class="icon" aria-hidden="true"><use href="/icons.svg#layout-dashboard"/></svg>Ke Dashboard
        </a>
      </div>
    </div>

    <div class="guide-controls">
      {#if availableRoles.length > 1}
        <div class="guide-tabs" id="guideTabs" role="group" aria-label="Pilih peran panduan">
          {#each availableRoles as role (role.kunci)}
            <button class="guide-tab" type="button" aria-pressed={activeRole === role.kunci} onclick={() => { activeRole = role.kunci; }}>
              <svg class="icon" aria-hidden="true"><use href={"/icons.svg#" + role.ikon}/></svg>{role.label}
            </button>
          {/each}
        </div>
      {/if}
      <div class="guide-search">
        <label class="sr-only" for="cariPanduan">Cari topik panduan</label>
        <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
        <input bind:value={query} class="input" id="cariPanduan" type="search" placeholder="Cari topik (mis. kode undangan, Kanban, .ics, email, PWA, 40/20/40)..." autocomplete="off">
      </div>
    </div>

    <div id="guideBanner">
      {#if activeData}
        <div class="guide-role-banner">
          <div><h2>{activeData.judul}</h2><p>{activeData.ringkas}</p></div>
          <a class="btn btn-primary btn-sm" href={activeData.aksiHref}>{activeData.aksiLabel}<svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-right"/></svg></a>
        </div>
      {/if}
    </div>
    <section class="guide-steps" id="guideSteps" aria-live="polite">
      {#if activeData && filteredSteps.length === 0}
        <div class="panel guide-empty">
          <div class="empty">
            <svg class="icon" aria-hidden="true"><use href="/icons.svg#search"/></svg>
            <p>Tidak ada topik panduan yang cocok dengan kata kunci tersebut.</p>
            <button class="btn btn-secondary btn-sm" type="button" onclick={() => { query = ""; }}>Reset pencarian</button>
          </div>
        </div>
      {:else}
        {#each filteredSteps as step, index (step.judul)}
          <article class="guide-step">
            <div class="guide-step-head"><span class="guide-num" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span><h3>{step.judul}</h3></div>
            <p>{step.isi}</p>
            <ul class="guide-bullets">{#each step.poin || [] as point (point)}<li>{point}</li>{/each}</ul>
            <div class="guide-step-foot">
              {#if step.tip}<p class="guide-tip">{step.tip}</p>{/if}
              <a class="btn btn-secondary btn-sm guide-sim-btn" href={step.tourUrl}>
                <svg class="icon" aria-hidden="true"><use href="/icons.svg#book-open"/></svg>Mulai Simulasi Tur
                <svg class="icon" aria-hidden="true"><use href="/icons.svg#arrow-right"/></svg>
              </a>
            </div>
          </article>
        {/each}
      {/if}
    </section>

    <div class="guide-extra-grid">
      <section class="panel guide-formula" aria-labelledby="judulRumus">
        <h2 id="judulRumus">Cara kerja skor rekomendasi 40 / 20 / 40</h2>
        <p class="panel-sub">Skor kontribusi dihitung dari tiga komponen objektif untuk membantu evaluasi yang adil. Nilai akhir tetap diputuskan oleh dosen.</p>
        <div class="formula-bars">
          <div class="formula-row">
            <div class="formula-row-head"><span>Penyelesaian tugas berbobot</span><span class="tnum">40%</span></div>
            <div class="formula-track"><span class="formula-fill formula-fill-40-blue"></span></div>
          </div>
          <div class="formula-row">
            <div class="formula-row-head"><span>Ketepatan waktu deadline</span><span class="tnum">20%</span></div>
            <div class="formula-track"><span class="formula-fill formula-fill-20-green"></span></div>
          </div>
          <div class="formula-row">
            <div class="formula-row-head"><span>Penilaian rekan (anonim)</span><span class="tnum">40%</span></div>
            <div class="formula-track"><span class="formula-fill formula-fill-40-amber"></span></div>
          </div>
        </div>
        <p class="guide-tip"><strong>Jika sebagian komponen belum tersedia:</strong> misalnya belum ada minimal 2 penilai rekan, sistem menormalkan bobot dari komponen yang sudah ada dan memberi penanda bahwa data belum lengkap.</p>
      </section>

      <section class="panel guide-formula guide-shortcuts" aria-labelledby="judulShortcut">
        <h2 id="judulShortcut">Pintasan & fitur produktivitas</h2>
        <p class="panel-sub">Gunakan pintasan berikut agar kerja di KontribusiQ makin cepat.</p>
        <ul class="shortcut-list">
          <li class="shortcut-item">
            <span>Buka Command Palette (lompat halaman & cari cepat)</span>
            <span class="shortcut-keys"><kbd>Ctrl</kbd><kbd>K</kbd></span>
          </li>
          <li class="shortcut-item">
            <span>Ganti tema (Terang, Warm Paper, Gelap) &amp; warna aksen</span>
            <span class="shortcut-keys"><kbd>Ikon Bulan</kbd><kbd>Profil</kbd></span>
          </li>
          <li class="shortcut-item">
            <span>Ekspor tenggat tugas ke Google / Apple Calendar</span>
            <span class="shortcut-keys"><kbd>Ekspor .ics</kbd></span>
          </li>
          <li class="shortcut-item">
            <span>Pasang KontribusiQ ke layar utama HP / desktop (PWA)</span>
            <span class="shortcut-keys"><kbd>Pasang Aplikasi</kbd></span>
          </li>
          <li class="shortcut-item">
            <span>Navigasi antar langkah saat Tur Singkat aktif</span>
            <span class="shortcut-keys"><kbd>←</kbd><kbd>→</kbd><kbd>Esc</kbd></span>
          </li>
          <li class="shortcut-item">
            <span>Perkecil / perlebar sidebar navigasi</span>
            <span class="shortcut-keys"><kbd>‹</kbd></span>
          </li>
        </ul>
      </section>
    </div>

    <section class="panel guide-faq" aria-labelledby="judulFaq">
      <h2 id="judulFaq">Pertanyaan yang sering diajukan</h2>
      <details>
        <summary>Apakah skor kontribusi otomatis menjadi nilai akhir mata kuliah?</summary>
        <p>Tidak. Skor 40/20/40 hanya rekomendasi berbasis data tugas, ketepatan waktu, dan penilaian rekan. Keputusan nilai akhir sepenuhnya berada di tangan dosen pengampu.</p>
      </details>
      <details>
        <summary>Bagaimana cara gabung proyek kelompok menggunakan kode undangan?</summary>
        <p>Minta <strong>kode undangan 6 karakter</strong> atau tautan undangan dari ketua kelompok (tersedia di tab <strong>Anggota</strong> halaman proyek). Klik <strong>Gabung via kode</strong> di Dashboard atau Proyek Saya, masukkan kodenya, dan kamu langsung masuk sebagai anggota.</p>
      </details>
      <details>
        <summary>Apakah teman kelompok bisa tahu siapa yang memberi nilai bintang?</summary>
        <p>Tidak. Penilaian rekan bersifat anonim. Rata-rata baru ditampilkan setelah minimal 2 penilaian masuk, dan pada kelompok kecil (3 orang) rata-rata disembunyikan bagi ketua/anggota agar tidak bisa ditebak dari selisih nilai.</p>
      </details>
      <details>
        <summary>Mengapa PIC (penanggung jawab) tugas tidak bisa diganti?</summary>
        <p>Untuk menjaga akurasi riwayat kontribusi, PIC terkunci setelah progres pertama dikirim atau ketika tugas sudah berstatus selesai (100%). Pergantian PIC setelah ada progres hanya diizinkan bila PIC lama sudah nonaktif/dipromosikan.</p>
      </details>
      <details>
        <summary>Format bukti pekerjaan apa saja yang didukung saat kirim progres?</summary>
        <p>Kamu bisa melampirkan tautan bukti (diawali <code>http://</code> atau <code>https://</code>) dan/atau mengunggah screenshot berformat <strong>PNG, JPG, atau WEBP</strong> dengan ukuran maksimal <strong>2 MB</strong>, serta berdiskusi langsung di kolom komentar tiap tugas.</p>
      </details>
      <details>
        <summary>Apakah bisa mengelola tugas pribadi, Kanban, dan sinkron ke kalender HP?</summary>
        <p>Bisa. Buka menu <strong>Tugas Individu</strong> untuk mencatat tugas kuliah mandiri lengkap dengan checklist sub-tugas, tautan referensi, pengulangan otomatis (harian/mingguan/bulanan), Mini-Kalender, papan <strong>Kanban drag-and-drop</strong>, dan tombol <strong>Ekspor .ics</strong> ke Google atau Apple Calendar.</p>
      </details>
      <details>
        <summary>Bagaimana cara ganti email, verifikasi email, atau aktifkan pengingat email harian?</summary>
        <p>Buka halaman <strong>Profil</strong> → klik <strong>Ganti email</strong> (wajib konfirmasi password) lalu klik <strong>Verifikasi email</strong> dan buka tautan di kotak masuk. Setelah terverifikasi, aktifkan toggle <strong>Pengingat email harian</strong> untuk menerima ringkasan tenggat otomatis tiap pagi (07.00 WITA). Jika lupa sandi, gunakan tautan <strong>Lupa password</strong> di halaman Masuk.</p>
      </details>
      <details>
        <summary>Apakah KontribusiQ bisa dipasang di HP seperti aplikasi (PWA)?</summary>
        <p>Bisa. KontribusiQ mendukung <strong>PWA (Progressive Web App)</strong> — gunakan tombol <strong>Pasang Aplikasi</strong> di menu akun bila muncul, atau pilih <em>Tambahkan ke Layar Utama / Add to Home Screen</em> dari browser HP agar mudah dibuka kapan saja.</p>
      </details>
      <details>
        <summary>Bagaimana cara mengulang Tur Singkat interaktif?</summary>
        <p>Klik nama akunmu di pojok kanan atas lalu pilih <strong>Tur Singkat</strong>, atau tekan <strong>Ctrl+K</strong> lalu ketik <em>panduan</em>.</p>
      </details>
    </section>
  