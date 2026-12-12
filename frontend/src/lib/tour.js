import { getOptionalRuntimeApi, registerRuntimeApi } from "./runtime-api.js";
/* Tur interaktif Blueprint Spotlight untuk pengguna baru (berbasis peran). */
(() => {
  const PREFIX = "kontribusiq-tour-v1-";
  let aktifLayer = null;

  function kunciSelesai(user) {
    return PREFIX + (user && user.id ? user.id : "guest");
  }

  function sudahSelesai(user) {
    try {
      return localStorage.getItem(kunciSelesai(user)) === "1";
    } catch {
      return false;
    }
  }

  function tandaiSelesai(user) {
    try {
      localStorage.setItem(kunciSelesai(user), "1");
    } catch {
      // Abaikan bila localStorage tidak tersedia.
    }
  }

  function buatLangkah(user) {
    const namaDepan = String(user.nama || "Pengguna").trim().split(/\s+/)[0];
    const peran = user.role === "dosen"
      ? "dosen"
      : user.role === "admin"
        ? "admin"
        : user.peranNavigasi === "ketua"
          ? "ketua"
          : "mahasiswa";

    if (peran === "dosen") {
      return [
        {
          badge: "Panduan Dosen",
          hero: "/logo.svg",
          judul: `Selamat datang, ${namaDepan}!`,
          isi: "KontribusiQ membantu Anda memantau proses kerja tiap kelompok secara transparan. Skor 40/20/40 hanya rekomendasi — keputusan nilai akhir tetap berada di tangan dosen.",
          chips: ["40% Tugas", "20% Ketepatan Waktu", "40% Penilaian Rekan"],
        },
        {
          badge: "Navigasi",
          target: ".sidebar",
          judul: "Pusat Navigasi Pengampu",
          isi: "Akses cepat ke Dashboard, Daftar Proyek, Daftar Mahasiswa, hingga Laporan Kontribusi untuk meninjau grafik dan mengunduh PDF/Excel.",
        },
        {
          badge: "Pemantauan",
          target: ".kpis",
          judul: "Ringkasan Status Kelas",
          isi: "Lihat total proyek, tugas, tingkat penyelesaian, dan jumlah kelompok yang perlu perhatian dalam sekali pandang.",
        },
        {
          badge: "Deteksi Dini",
          target: ".dash-cols",
          judul: "Kelompok Perlu Perhatian & Aktivitas",
          isi: "Kelompok dengan tugas melewati deadline langsung disorot di sini agar Anda bisa meninjau bukti progres sebelum tenggat akhir.",
        },
        {
          badge: "Produktivitas",
          target: ".app-search",
          fallbackTarget: ".cmd-trigger",
          judul: "Pencarian Cepat, Pengingat Email & Tema",
          isi: "Ketik di kotak pencarian atau tekan Ctrl+K (⌘K) untuk mencari mahasiswa, proyek, dan lompat halaman secara instan. Di halaman Profil Anda juga bisa memverifikasi email, mengaktifkan pengingat email harian otomatis, memilih 3 tema tampilan, serta memasang aplikasi (PWA).",
        },
      ];
    }

    if (peran === "admin") {
      return [
        {
          badge: "Panduan Admin",
          hero: "/logo.svg",
          judul: `Halo, ${namaDepan}!`,
          isi: "Dari ruang administrasi ini Anda mengelola akun pengguna, mata kuliah, pemetaan proyek ke dosen pengampu, serta pengaturan hak akses sistem.",
          chips: ["Kelola Pengguna", "Mata Kuliah", "Hak Akses"],
        },
        {
          badge: "Navigasi",
          target: ".sidebar",
          judul: "Menu Administrasi",
          isi: "Gunakan sidebar untuk menambah akun dosen, memetakan proyek ke mata kuliah aktif, atau menonaktifkan akun dengan pengalihan ketua otomatis.",
        },
        {
          badge: "Statistik",
          target: ".kpis",
          judul: "Ringkasan Sistem",
          isi: "Pantau jumlah mahasiswa, dosen, proyek aktif, dan mata kuliah yang terdaftar secara langsung.",
        },
        {
          badge: "Produktivitas",
          target: ".app-search",
          fallbackTarget: ".cmd-trigger",
          judul: "Lompat Cepat dengan Ctrl+K",
          isi: "Gunakan kotak pencarian atau tekan Ctrl+K kapan saja untuk berpindah halaman, mencari pengguna/proyek, atau mengganti tema Editorial Night.",
        },
      ];
    }

    const labelPeran = peran === "ketua" ? "Panduan Ketua" : "Panduan Mahasiswa";
    return [
      {
        badge: labelPeran,
        hero: "/logo.svg",
        judul: `Selamat datang, ${namaDepan}!`,
        isi: "Di KontribusiQ, setiap kerja kelompok tercatat rapi dengan bukti progres dan penilaian rekan yang anonim supaya kontribusi tiap anggota terlihat adil.",
        chips: ["40% Tugas Berbobot", "20% Ketepatan Waktu", "40% Penilaian Rekan"],
      },
      {
        badge: "Navigasi",
        target: ".sidebar",
        judul: "Proyek, Tugas Kelompok & Individu",
        isi: "Buka Proyek Saya untuk kerja kelompok, Tugas Kelompok untuk semua tugas proyekmu (PIC), atau Tugas Individu untuk tugas kuliah pribadi lengkap dengan sub-tugas, jadwal berulang, papan Kanban drag-and-drop, dan ekspor kalender .ics.",
      },
      {
        badge: "Ringkasan",
        target: ".kpis",
        judul: "Kartu KPI Dapat Diklik",
        isi: "Kartu angka ini merangkum proyek aktif, tugas kelompokmu, peringatan terlambat (semuanya bisa diklik langsung ke daftarnya), serta rata-rata progres pekerjaanmu.",
      },
      {
        badge: "Kolaborasi",
        target: "#btnProyekBaru",
        fallbackTarget: "#daftarProyek",
        judul: "Buat Proyek, Gabung Kode & Diskusi",
        isi: "Klik Proyek baru untuk membentuk kelompok (atau Gabung kode untuk masuk pakai kode 6 karakter dari ketua). Di dalam proyek, kamu bisa melapor progres berbukti, berdiskusi langsung di tiap tugas, dan menilai rekan secara anonim.",
      },
      {
        badge: "Tips Cepat",
        target: ".app-search",
        fallbackTarget: ".cmd-trigger",
        judul: "Cari / Ctrl+K, Pengingat Harian & PWA",
        isi: "Gunakan kotak pencarian atau tekan Ctrl+K (⌘K) untuk lompat cepat ke mana saja. Di halaman Profil kamu bisa ganti/verifikasi email, aktifkan pengingat email harian (07.00 WITA), pilih 3 tema, dan pasang KontribusiQ sebagai aplikasi (PWA) di HP!",
      },
    ];
  }

  function cariTarget(step) {
    const selectors = [step.target, step.fallbackTarget].filter(Boolean);
    for (const sel of selectors) {
      const node = document.querySelector(sel);
      if (!node || node.hidden || node.inert) continue;
      const style = window.getComputedStyle(node);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = node.getBoundingClientRect();
      // Pastikan elemen benar-benar terlihat di layar (bukan laci sidebar tersembunyi di luar viewport).
      if (rect.width > 0 && rect.height > 0 && rect.right > 0 && rect.left < window.innerWidth) {
        return node;
      }
    }
    return null;
  }

  function luasTumpangTindih(a, b) {
    const x = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
    const y = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
    return x * y;
  }

  function posisikanKartu(card, spotRect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 639) return; // Mobile memakai bottom sheet via CSS.

    const pad = 16;
    const gap = 16;
    const cw = Math.min(card.offsetWidth || 360, vw - pad * 2);
    const ch = Math.min(vh - pad * 2, card.offsetHeight || 240);
    const clampLeft = (x) => Math.max(pad, Math.min(vw - cw - pad, x));
    const clampTop = (y) => Math.max(pad, Math.min(vh - ch - pad, y));

    if (!spotRect) {
      card.style.left = `${Math.round(clampLeft((vw - cw) / 2))}px`;
      card.style.top = `${Math.round(clampTop((vh - ch) / 2))}px`;
      return;
    }

    const lebarDominan = spotRect.width > vw * 0.5;
    const calon = [
      // Bawah target (tengah horizontal sejajar target)
      {
        prioritas: lebarDominan ? 1 : 2,
        left: clampLeft(spotRect.left + (spotRect.width - cw) / 2),
        top: clampTop(spotRect.bottom + gap),
        cocok: spotRect.bottom + gap + ch <= vh - pad,
      },
      // Kanan target
      {
        prioritas: lebarDominan ? 3 : 1,
        left: clampLeft(spotRect.right + gap),
        top: clampTop(spotRect.top),
        cocok: spotRect.right + gap + cw <= vw - pad,
      },
      // Atas target
      {
        prioritas: lebarDominan ? 2 : 3,
        left: clampLeft(spotRect.left + (spotRect.width - cw) / 2),
        top: clampTop(spotRect.top - gap - ch),
        cocok: spotRect.top - gap - ch >= pad,
      },
      // Kiri target
      {
        prioritas: 4,
        left: clampLeft(spotRect.left - gap - cw),
        top: clampTop(spotRect.top),
        cocok: spotRect.left - gap - cw >= pad,
      },
      // Sudut layar (fallback bila target sangat besar — tidak pernah menumpuk di tengah!)
      { prioritas: 5, left: vw - cw - pad, top: vh - ch - pad, cocok: false },
      { prioritas: 6, left: vw - cw - pad, top: pad + 68, cocok: false },
      { prioritas: 7, left: pad, top: vh - ch - pad, cocok: false },
      { prioritas: 8, left: pad, top: pad + 68, cocok: false },
    ];

    let terbaik = null;
    for (const c of calon) {
      const cardRect = { left: c.left, top: c.top, right: c.left + cw, bottom: c.top + ch };
      const overlap = luasTumpangTindih(cardRect, spotRect);
      if (
        !terbaik ||
        overlap < terbaik.overlap ||
        (overlap === terbaik.overlap && c.prioritas < terbaik.prioritas)
      ) {
        terbaik = { ...c, overlap };
      }
    }

    card.style.left = `${Math.round(terbaik.left)}px`;
    card.style.top = `${Math.round(terbaik.top)}px`;
  }

  function gulirTargetCerdas(target) {
    if (!target) return;
    const rect = target.getBoundingClientRect();
    const vh = window.innerHeight;
    const headerH = 84;
    // Untuk elemen tinggi/lebar, posisikan di dekat bagian atas agar ruang bawah terbuka lebar untuk kartu panduan.
    const lebarDominan = rect.width > window.innerWidth * 0.5;
    if (lebarDominan) {
      const targetY = window.scrollY + rect.top - headerH;
      window.scrollTo({ top: Math.max(0, targetY), behavior: "auto" });
      return;
    }
    if (rect.top < headerH || rect.bottom > vh - 24) {
      if (typeof target.scrollIntoView === "function") {
        target.scrollIntoView({ behavior: "auto", block: "nearest", inline: "nearest" });
      }
    }
  }

  const PANDUAN_DETAIL = {
    "mhs-kpi": [
      {
        badge: "Simulasi · Dashboard",
        target: "#kpis",
        judul: "1. Kartu Ringkasan KPI",
        isi: "Empat kartu ini merangkum jumlah proyek aktif, total tugas yang kamu pegang (PIC), tugas selesai, dan jumlah tugas terlambat secara real-time.",
      },
      {
        badge: "Simulasi · Fokus",
        target: "#daftarTugasSaya",
        judul: "2. Fokus & Deadline Terdekat",
        isi: "Semua tugas kelompok dan individumu dikumpulkan dalam satu daftar terurut dari tenggat terdekat, lengkap dengan filter Semua, Kelompok, dan Individu.",
      },
      {
        badge: "Simulasi · Pengingat",
        target: "#daftarPerhatian",
        judul: "3. Daftar Perlu Perhatian",
        isi: "Peringatan keterlambatan, deadline mepet (≤3 hari), atau tugas yang lama belum diperbarui langsung terkumpul di panel ringkas ini.",
      },
      {
        badge: "Simulasi · Progres",
        target: "#progresSaya",
        fallbackTarget: "#kpis",
        judul: "4. Progres vs Skor Kontribusi",
        isi: "Kartu ini menampilkan rata-rata progres berbobot tugasmu. Ingat: progres berbeda dengan skor kontribusi 40/20/40 yang juga memperhitungkan ketepatan waktu dan penilaian rekan.",
      },
    ],
    "mhs-kalender": [
      {
        badge: "Simulasi · Kalender",
        target: "#kalenderDeadline",
        fallbackTarget: "#daftar",
        judul: "1. Mini-Kalender Deadline Interaktif",
        isi: "Titik warna pada tanggal menunjukkan status deadline: merah (terlambat), kuning (mepet ≤3 hari), biru (terjadwal), dan hijau (selesai). Klik tanggal untuk melihat tugas di hari itu.",
      },
      {
        badge: "Simulasi · Filter",
        target: "#btnFilter",
        judul: "2. Filter Status Cepat",
        isi: "Buka filter untuk menyaring status tugas, mengatur prioritas, atau mengubah urutan deadline.",
      },
      {
        badge: "Simulasi · Pencarian",
        target: "#cari",
        judul: "3. Cari Tugas atau Proyek",
        isi: "Ketik judul tugas atau nama proyek untuk menemukan pekerjaan tertentu dalam sekejap.",
      },
      {
        badge: "Simulasi · Daftar",
        target: "#daftar",
        judul: "4. Buka Tugas Langsung",
        isi: "Klik tombol 'Buka tugas' di baris mana saja untuk langsung melompat ke halaman proyek dan mengirim catatan progres.",
      },
    ],
    "mhs-individu": [
      {
        badge: "Simulasi · Tugas Individu",
        target: "#btnTambahTugas",
        judul: "1. Catat Tugas, Sub-Tugas & Jadwal Berulang",
        isi: "Klik tombol ini untuk menambah tugas kuliah pribadi lengkap dengan mata kuliah, deadline, prioritas, tautan referensi, checklist sub-tugas, dan pengulangan otomatis (harian/mingguan/bulanan).",
      },
      {
        badge: "Simulasi · Kanban",
        target: ".view-seg",
        fallbackTarget: "#daftar",
        judul: "2. Pindah Mode Tabel ↔ Kanban",
        isi: "Beralih ke tampilan Kanban untuk menyeret kartu tugas (drag-and-drop) antar kolom status Belum dimulai, Sedang dikerjakan, dan Selesai.",
      },
      {
        badge: "Simulasi · Kalender & .ics",
        target: "#btnEksporIcs",
        fallbackTarget: "#kalenderDeadline",
        judul: "3. Ekspor Tenggat ke Google / Apple Calendar",
        isi: "Klik 'Ekspor .ics' untuk mengunduh jadwal tugas individumu ke kalender HP/laptop, atau klik tanggal pada Mini-Kalender untuk melihat tenggat hari tersebut.",
      },
    ],
    "mhs-gabung": [
      {
        badge: "Simulasi · Kode Undangan",
        target: "#btnGabungKode",
        fallbackTarget: ".head-actions",
        judul: "1. Klik Gabung via Kode",
        isi: "Klik tombol ini lalu masukkan kode undangan 6 karakter dari ketua kelompok untuk langsung bergabung tanpa menunggu ditambah manual.",
      },
      {
        badge: "Simulasi · Daftar Proyek",
        target: "#daftar",
        judul: "2. Proyek Langsung Muncul di Sini",
        isi: "Setelah berhasil bergabung, proyek langsung terbuka dan muncul di daftar proyekmu sebagai Anggota. Tautan undangan (?kode=...) juga otomatis membuka kotak gabung ini.",
      },
    ],
    "mhs-progres": [
      {
        badge: "Simulasi · Kirim Progres",
        target: "#daftar",
        judul: "1. Pilih Proyek Kelompokmu",
        isi: "Klik nama proyek atau tombol 'Detail' pada proyek tempat kamu ditugaskan sebagai PIC untuk masuk ke ruang kerja proyek.",
      },
      {
        badge: "Simulasi · Bukti & Diskusi",
        target: "#daftar",
        judul: "2. Isi Progres, Bukti & Diskusi per Tugas",
        isi: "Di dalam tab Tugas (tersedia mode Tabel & Kanban), klik 'Detail' pada tugasmu lalu masukkan persentase 0–100%, tautan bukti atau screenshot PNG/JPG/WEBP maks. 2 MB, dan gunakan kolom Diskusi Tugas untuk berkoordinasi.",
      },
      {
        badge: "Simulasi · Selesai 100%",
        target: "#pillsPeran",
        fallbackTarget: "#daftar",
        judul: "3. Aturan Kunci PIC & Capaian 100%",
        isi: "Begitu progres pertama dikirim, PIC terkunci demi akurasi riwayat. Saat kamu mengirim progres 100%, tugas otomatis berstatus Selesai!",
      },
    ],
    "mhs-nilai": [
      {
        badge: "Simulasi · Penilaian Anonim",
        target: "#daftar",
        judul: "1. Masuk ke Proyek Kelompok",
        isi: "Pilih proyek yang ingin kamu nilai dari daftar ini, lalu buka tab 'Penilaian' di bagian atas halaman detail proyek.",
      },
      {
        badge: "Simulasi · Skala Bintang",
        target: "#daftar",
        judul: "2. Pilih Bintang 1–5 untuk Tiap Rekan",
        isi: "Klik bintang 1 (Sangat kurang) sampai 5 (Sangat baik) untuk masing-masing rekan kelompok. Nilai bisa diperbarui kapan saja sebelum proyek berakhir.",
      },
      {
        badge: "Simulasi · Perlindungan Anonim",
        target: ".sidebar",
        judul: "3. Identitas Penilai Dijaga Sistem",
        isi: "Temanmu tidak pernah tahu siapa yang memberi nilai. Pada kelompok 3 orang, rata-rata disembunyikan bagi mahasiswa agar tidak bisa ditebak dari selisih skor.",
      },
    ],
    "mhs-skor": [
      {
        badge: "Simulasi · Skor 40/20/40",
        target: "#daftar",
        judul: "1. Buka Proyek & Tab Kontribusi",
        isi: "Klik salah satu proyekmu lalu pilih tab 'Kontribusi' untuk melihat ringkasan skor rekomendasi pribadimu.",
      },
      {
        badge: "Simulasi · Grafik Donut",
        target: "#daftar",
        judul: "2. Baca Grafik Donut 40 / 20 / 40",
        isi: "Grafik menampilkan komposisi 40% Tugas Berbobot, 20% Ketepatan Waktu, dan 40% Penilaian Rekan lengkap dengan rincian per komponen.",
      },
      {
        badge: "Simulasi · Batas Akses",
        target: ".sidebar",
        judul: "3. Privasi Skor Anggota",
        isi: "Anggota hanya melihat skor miliknya sendiri, sedangkan perbandingan seluruh anggota kelompok dilihat oleh Ketua dan Dosen Pengampu.",
      },
    ],
    "ketua-proyek": [
      {
        badge: "Simulasi · Buat Proyek",
        target: "#btnProyekBaru",
        fallbackTarget: "#daftarProyek",
        judul: "1. Klik Tombol Proyek Baru",
        isi: "Gunakan tombol ini untuk membuat proyek kelompok baru. Kamu sebagai pembuat proyek otomatis ditetapkan menjadi Ketua Kelompok.",
      },
      {
        badge: "Simulasi · Daftar Proyek",
        target: "#daftarProyek",
        judul: "2. Kelola Proyek dari Tabel",
        isi: "Proyek yang baru dibuat langsung muncul di sini dengan lencana 'Ketua'. Pilih mata kuliah yang tepat saat membuat proyek agar terpantau dosen pengampu.",
      },
      {
        badge: "Simulasi · Pintasan Cepat",
        target: ".app-search",
        fallbackTarget: ".cmd-trigger",
        judul: "3. Buat Proyek via Ctrl+K",
        isi: "Dari halaman mana saja, tekan Ctrl+K lalu pilih 'Buat proyek baru' untuk langsung membuka formulir proyek baru.",
      },
    ],
    "ketua-anggota": [
      {
        badge: "Simulasi · Proyek Dikelola",
        target: "#pillsPeran",
        judul: "1. Filter Proyek Sebagai Ketua",
        isi: "Filter 'Sebagai ketua' menampilkan khusus proyek yang kamu pimpin agar cepat ditemukan.",
      },
      {
        badge: "Simulasi · Anggota & Kode Undangan",
        target: "#daftar",
        judul: "2. Buka Proyek → Tab Anggota",
        isi: "Klik detail proyek lalu buka tab 'Anggota'. Kamu bisa klik 'Buat kode undangan' untuk membagikan kode 6 karakter / tautan ke grup chat, atau klik 'Tambah anggota' secara manual lewat email.",
      },
      {
        badge: "Simulasi · Siap Bagi Tugas",
        target: "#daftar",
        judul: "3. Reset/Nonaktifkan Kode & Pilih PIC",
        isi: "Kode undangan bisa di-reset atau dinonaktifkan kapan saja. Begitu anggota bergabung, mereka otomatis muncul di pilihan PIC saat kamu membagi tugas.",
      },
    ],
    "ketua-tugas": [
      {
        badge: "Simulasi · Bagi Tugas",
        target: "#daftar",
        judul: "1. Buka Proyek → Tab Tugas",
        isi: "Pilih proyek yang kamu kelola lalu masuk ke tab 'Tugas' dan klik tombol 'Tambah tugas'.",
      },
      {
        badge: "Simulasi · Bobot & Deadline",
        target: "#daftar",
        judul: "2. Atur Bobot (1–10) & PIC",
        isi: "Bobot tugas menentukan besar pengaruhnya terhadap komponen 40% Tugas. Tetapkan PIC dan deadline yang jelas untuk tiap pekerjaan.",
      },
      {
        badge: "Simulasi · Aturan Kunci PIC",
        target: "#filterStatus",
        fallbackTarget: "#daftar",
        judul: "3. Penguncian PIC Otomatis",
        isi: "PIC masih bisa diganti selama progres belum masuk. Setelah PIC mengirim progres pertama, PIC terkunci agar riwayat kontribusi tetap akurat.",
      },
    ],
    "ketua-grafik": [
      {
        badge: "Simulasi · Grafik Tim",
        target: "#daftar",
        judul: "1. Buka Proyek → Tab Kontribusi",
        isi: "Masuk ke detail proyek lalu buka tab 'Kontribusi' untuk melihat Grafik Donut 40/20/40 dan Grafik Perbandingan Anggota.",
      },
      {
        badge: "Simulasi · Garis Rata-Rata",
        target: "#daftar",
        judul: "2. Deteksi Ketimpangan Lebih Cepat",
        isi: "Garis vertikal pada grafik perbandingan menandai rata-rata skor kelompok sehingga anggota yang tertinggal langsung terlihat.",
      },
      {
        badge: "Simulasi · Riwayat Aktivitas",
        target: "#urut",
        fallbackTarget: "#daftar",
        judul: "3. Pantau Tab Aktivitas",
        isi: "Buka tab 'Aktivitas' di dalam proyek untuk melihat kronologi pengiriman progres, perubahan tugas, dan anggota yang bergabung.",
      },
    ],
    "ketua-ekspor": [
      {
        badge: "Simulasi · Ekspor Laporan",
        target: "#daftar",
        judul: "1. Buka Proyek → Tab Kontribusi / Aktivitas",
        isi: "Pilih proyek dari daftar ini lalu buka tab 'Kontribusi' atau 'Aktivitas' di halaman detail proyek.",
      },
      {
        badge: "Simulasi · PDF & Excel",
        target: "#daftar",
        judul: "2. Unduh Laporan PDF atau Excel",
        isi: "Klik tombol 'Unduh PDF' untuk lampiran laporan akhir/presentasi, atau 'Unduh Excel' (.xlsx) untuk rekap angka komponen tiap anggota.",
      },
    ],
    "dosen-dash": [
      {
        badge: "Simulasi · Ringkasan Dosen",
        target: ".kpis",
        judul: "1. Kartu Ringkasan Pengampuan",
        isi: "Pantau total proyek dalam mata kuliah Anda, jumlah tugas, tugas selesai, dan kelompok yang perlu perhatian.",
      },
      {
        badge: "Simulasi · Deteksi Dini",
        target: "#hKelompok",
        fallbackTarget: ".dash-cols",
        judul: "2. Kelompok & Status Proyek",
        isi: "Kelompok yang melewati deadline langsung disorot di bagian atas, diikuti kartu ringkas proyek berjalan agar progres kelas selalu terlihat.",
      },
      {
        badge: "Simulasi · Aktivitas Terbaru",
        target: "#hAktivitas",
        fallbackTarget: ".dash-cols",
        judul: "3. Pantau Aktivitas Terbaru",
        isi: "Panel ini menampilkan pembaruan progres dan perubahan tugas terbaru dari kelompok yang Anda ampu.",
      },
    ],
    "dosen-daftar": [
      {
        badge: "Simulasi · Filter Proyek",
        target: "#pillsStatus",
        judul: "1. Saring Status Kelompok",
        isi: "Gunakan filter Berjalan, Ada keterlambatan, Selesai, atau Belum ada tugas untuk fokus pada kelompok tertentu.",
      },
      {
        badge: "Simulasi · Pencarian",
        target: "#cari",
        judul: "2. Cari Kelompok dengan Cepat",
        isi: "Ketik nama proyek untuk langsung menemukan kelompok yang ingin ditinjau.",
      },
      {
        badge: "Simulasi · Daftar Mahasiswa",
        target: ".sidebar",
        judul: "3. Lihat Daftar Mahasiswa",
        isi: "Gunakan menu 'Daftar Mahasiswa' di sidebar untuk melihat profil serta daftar proyek tiap mahasiswa dalam lingkup pengampuan Anda.",
      },
    ],
    "dosen-grafik": [
      {
        badge: "Simulasi · Grafik 40/20/40",
        target: "#daftar",
        judul: "1. Pilih Kelompok untuk Ditinjau",
        isi: "Klik salah satu proyek pada tabel lalu buka tab 'Kontribusi' untuk melihat Grafik Donut 40/20/40 dan grafik batang perbandingan anggota.",
      },
      {
        badge: "Simulasi · Lencana Anomali",
        target: "#daftar",
        judul: "2. Perhatikan Lencana 'Perlu Diperiksa'",
        isi: "Jika selisih skor penilaian rekan mencapai ≥ 3 poin, sistem otomatis menampilkan peringatan 'Perlu diperiksa' sebagai sinyal untuk klarifikasi.",
      },
    ],
    "dosen-bukti": [
      {
        badge: "Simulasi · Verifikasi Bukti",
        target: "#daftar",
        judul: "1. Buka Detail Proyek → Tab Tugas",
        isi: "Pilih proyek pada tabel ini, buka tab 'Tugas', lalu klik 'Detail' pada tugas yang ingin diperiksa buktinya.",
      },
      {
        badge: "Simulasi · Log & Screenshot",
        target: "#daftar",
        judul: "2. Periksa Catatan, Tautan & Screenshot",
        isi: "Seluruh riwayat progres, tautan kerja, dan screenshot yang diunggah mahasiswa tampil berurutan beserta waktu pengiriman.",
      },
    ],
    "dosen-ekspor": [
      {
        badge: "Simulasi · Cari Laporan",
        target: "#cari",
        judul: "1. Cari Proyek yang Akan Diekspor",
        isi: "Ketik nama proyek kelompok untuk langsung menyaring daftar laporan di bawah.",
      },
      {
        badge: "Simulasi · Unduh PDF & Excel",
        target: "#daftar",
        judul: "2. Unduh PDF, Excel, atau Lihat Skor",
        isi: "Setiap baris proyek menyediakan tombol unduh PDF, Excel (.xlsx), dan pintasan 'Lihat skor' langsung ke grafik 40/20/40 proyek tersebut.",
      },
    ],
    "admin-user": [
      {
        badge: "Simulasi · Kelola Pengguna",
        target: "#cari",
        fallbackTarget: ".toolbar",
        judul: "1. Cari & Saring Pengguna",
        isi: "Cari pengguna berdasarkan nama atau email, serta filter berdasarkan peran Mahasiswa, Dosen, atau Admin.",
      },
      {
        badge: "Simulasi · Daftar Akun",
        target: "#daftarPengguna",
        fallbackTarget: ".table-panel",
        judul: "2. Ubah Peran & Status Akun",
        isi: "Anda dapat menambahkan akun Dosen baru, mengubah peran, atau menonaktifkan akun. Sesi pengguna otomatis diputus saat status/peran berubah.",
      },
    ],
    "admin-ketua": [
      {
        badge: "Simulasi · Pengalihan Ketua",
        target: "#daftarPengguna",
        fallbackTarget: ".table-panel",
        judul: "1. Penjagaan Ketua Tunggal",
        isi: "Saat menonaktifkan atau mempromosikan mahasiswa yang menjadi satu-satunya Ketua di suatu proyek, sistem otomatis meminta pemilihan Ketua pengganti secara atomik.",
      },
      {
        badge: "Simulasi · Admin Terakhir",
        target: ".sidebar",
        judul: "2. Penjagaan Admin Terakhir",
        isi: "Sistem juga mencegah penurunan atau penonaktifan akun Admin aktif terakhir agar aplikasi tidak pernah kehilangan pengelola.",
      },
    ],
    "admin-map": [
      {
        badge: "Simulasi · Mata Kuliah",
        target: ".table-panel",
        fallbackTarget: ".panel",
        judul: "1. Kelola Daftar Mata Kuliah",
        isi: "Tambahkan mata kuliah baru, tetapkan dosen pengampu, atau nonaktifkan mata kuliah yang sudah selesai dari halaman ini.",
      },
      {
        badge: "Simulasi · Pemetaan Proyek",
        target: ".sidebar",
        judul: "2. Petakan Proyek di Daftar Proyek",
        isi: "Setelah mata kuliah aktif tersedia, buka Daftar Proyek untuk memetakan proyek mahasiswa agar masuk ke ruang pantau dosen pengampu.",
      },
    ],
    "admin-akses": [
      {
        badge: "Simulasi · Hak Akses",
        target: ".table-panel",
        fallbackTarget: ".panel",
        judul: "1. Tinjau Matriks Kewenangan Peran",
        isi: "Halaman ini merangkum batasan akses Mahasiswa, Ketua Kelompok, Dosen Pengampu, dan Admin agar pemisahan peran tetap jelas.",
      },
      {
        badge: "Simulasi · Navigasi Cepat",
        target: ".app-search",
        fallbackTarget: ".cmd-trigger",
        judul: "2. Lompat Cepat dengan Ctrl+K",
        isi: "Gunakan kotak pencarian atau tekan Ctrl+K kapan saja untuk berpindah antar menu administrasi atau mencari pengguna dan proyek secara instan.",
      },
    ],
    "akun-profil": [
      {
        badge: "Simulasi · Ganti Email",
        target: "#btnGantiEmail",
        fallbackTarget: "#formProfil",
        judul: "1. Ganti & Verifikasi Email Aktif",
        isi: "Jika email akun belum valid, klik 'Ganti email' (konfirmasi password) lalu klik 'Verifikasi email' di bagian atas agar fitur Lupa password dan notifikasi email berfungsi penuh.",
      },
      {
        badge: "Simulasi · Pengingat Harian",
        target: "#panelPengingatEmail",
        fallbackTarget: "#prefTema",
        judul: "2. Aktifkan Pengingat Email Harian",
        isi: "Nyalakan toggle ini agar sistem otomatis mengirim ringkasan tenggat proyek & tugas individu tiap pagi pukul 07.00 WITA ke email terverifikasimu.",
      },
      {
        badge: "Simulasi · Tema & Keamanan",
        target: "#prefTema",
        fallbackTarget: "#formPassword",
        judul: "3. Pilih 3 Tema, Crop Foto & Pasang PWA",
        isi: "Sesuaikan nuansa Terang, Warm Paper, atau Gelap + warna aksen di sini, ubah foto profil dengan crop melingkar, dan pasang KontribusiQ sebagai aplikasi (PWA) lewat menu akun / browser HP.",
      },
    ],
  };

  function jalankanTurLangkah(user, langkah, { modeDetail = false } = {}) {
    if (!user || !Array.isArray(langkah) || !langkah.length || aktifLayer) return;
    let idx = 0;

    const layer = document.createElement("div");
    layer.className = "tour-layer";
    layer.setAttribute("role", "dialog");
    layer.setAttribute("aria-modal", "true");
    layer.setAttribute("aria-label", "Panduan KontribusiQ");

    const backdrop = document.createElement("div");
    backdrop.className = "tour-backdrop";
    const spot = document.createElement("div");
    spot.className = "tour-spot";
    spot.hidden = true;
    const card = document.createElement("div");
    card.className = "tour-card";

    layer.append(backdrop, spot, card);
    document.body.append(layer);
    aktifLayer = layer;

    function tutup(selesaiPenuh = false) {
      if (!modeDetail) tandaiSelesai(user);
      window.removeEventListener("resize", sinkronPosisi);
      window.removeEventListener("scroll", sinkronPosisi);
      document.removeEventListener("keydown", onKey);
      if (aktifLayer) {
        aktifLayer.remove();
        aktifLayer = null;
      }
      const ui = getOptionalRuntimeApi("UI");
      if (selesaiPenuh && typeof ui?.selebrasi === "function") {
        ui.selebrasi(modeDetail ? "Simulasi panduan selesai!" : "Panduan selesai! Selamat berkontribusi di KontribusiQ.");
      }
    }

    backdrop.addEventListener("click", () => tutup(false));

    function sinkronPosisi() {
      const step = langkah[idx];
      if (!step) return;
      const target = cariTarget(step);
      if (target) {
        const rect = target.getBoundingClientRect();
        const pad = 6;
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const visLeft = Math.max(4, rect.left - pad);
        const visTop = Math.max(4, rect.top - pad);
        const visRight = Math.min(vw - 4, rect.right + pad);
        const visBottom = Math.min(vh - 4, rect.bottom + pad);
        const visWidth = Math.max(0, visRight - visLeft);
        const visHeight = Math.max(0, visBottom - visTop);
        backdrop.hidden = true;
        spot.hidden = false;
        spot.style.top = `${Math.round(visTop)}px`;
        spot.style.left = `${Math.round(visLeft)}px`;
        spot.style.width = `${Math.round(visWidth)}px`;
        spot.style.height = `${Math.round(visHeight)}px`;
        posisikanKartu(card, {
          left: visLeft,
          top: visTop,
          right: visRight,
          bottom: visBottom,
          width: visWidth,
          height: visHeight,
        });
      } else {
        spot.hidden = true;
        backdrop.hidden = false;
        posisikanKartu(card, null);
      }
    }

    function gambar() {
      try {
        const step = langkah[idx];
        const target = cariTarget(step);
        if (target) gulirTargetCerdas(target);

        const top = document.createElement("div");
        top.className = "tour-card-top";
        const pill = document.createElement("span");
        pill.className = "tour-pill";
        pill.textContent = step.badge;

        const num = document.createElement("span");
        num.className = "tour-step-num";
        num.textContent = `${idx + 1} / ${langkah.length}`;

        const btnClose = document.createElement("button");
        btnClose.type = "button";
        btnClose.className = "tour-close";
        btnClose.setAttribute("aria-label", "Tutup panduan");
        const ikon = getOptionalRuntimeApi("UI")?.ikon;
        btnClose.append(ikon ? ikon("x") : "×");
        btnClose.addEventListener("click", () => tutup(false));

        const topRight = document.createElement("div");
        topRight.className = "tour-card-right";
        topRight.append(num, btnClose);
        top.append(pill, topRight);

        const h3 = document.createElement("h3");
        h3.textContent = step.judul;
        const p = document.createElement("p");
        p.textContent = step.isi;

        const dots = document.createElement("div");
        dots.className = "tour-dots";
        dots.setAttribute("aria-hidden", "true");
        langkah.forEach((_, i) => {
          const d = document.createElement("span");
          d.className = "tour-dot" + (i === idx ? " is-active" : i < idx ? " is-done" : "");
          dots.append(d);
        });

        const btnLewati = document.createElement("button");
        btnLewati.type = "button";
        btnLewati.className = "btn btn-quiet btn-sm";
        btnLewati.textContent = modeDetail ? "Tutup" : "Lewati";
        btnLewati.addEventListener("click", () => tutup(false));

        const navBtns = document.createElement("div");
        navBtns.className = "tour-nav-btns";

        if (idx > 0) {
          const btnBalik = document.createElement("button");
          btnBalik.type = "button";
          btnBalik.className = "btn btn-secondary btn-sm";
          btnBalik.textContent = "Kembali";
          btnBalik.addEventListener("click", () => {
            idx -= 1;
            gambar();
          });
          navBtns.append(btnBalik);
        }

        const akhir = idx === langkah.length - 1;
        const btnLanjut = document.createElement("button");
        btnLanjut.type = "button";
        btnLanjut.className = "btn btn-primary btn-sm";
        btnLanjut.textContent = akhir ? (modeDetail ? "Selesai" : "Mulai Sekarang") : "Lanjut";
        btnLanjut.addEventListener("click", () => {
          if (akhir) tutup(true);
          else {
            idx += 1;
            gambar();
          }
        });
        navBtns.append(btnLanjut);

        const actions = document.createElement("div");
        actions.className = "tour-actions";
        actions.append(btnLewati, navBtns);

        const isi = [top];
        if (step.hero) {
          const mark = document.createElement("img");
          mark.className = "tour-hero-mark";
          mark.setAttribute("aria-hidden", "true");
          mark.alt = "";
          mark.width = 44;
          mark.height = 44;
          mark.src = step.hero;
          isi.push(mark);
        }
        isi.push(h3, p);
        if (Array.isArray(step.chips) && step.chips.length) {
          const chipsWrap = document.createElement("div");
          chipsWrap.className = "tour-chips";
          step.chips.forEach((c) => {
            const ch = document.createElement("span");
            ch.className = "tour-chip";
            ch.textContent = c;
            chipsWrap.append(ch);
          });
          isi.push(chipsWrap);
        }
        isi.push(dots, actions);
        if (modeDetail) {
          const linkBalik = document.createElement("a");
          linkBalik.className = "tour-detail-link";
          linkBalik.href = "/panduan.html";
          linkBalik.textContent = "← Kembali ke daftar Panduan Lengkap";
          isi.push(linkBalik);
        } else if (idx === 0 || akhir) {
          const linkDetail = document.createElement("a");
          linkDetail.className = "tour-detail-link";
          linkDetail.href = "/panduan.html";
          linkDetail.textContent = "Ingin penjelasan lengkap? Buka Panduan Lengkap →";
          linkDetail.addEventListener("click", () => tandaiSelesai(user));
          isi.push(linkDetail);
        }
        card.replaceChildren(...isi);

        requestAnimationFrame(() => {
          sinkronPosisi();
          btnLanjut.focus({ preventScroll: true });
        });
      } catch {
        tutup(false);
      }
    }

    function onKey(event) {
      if (!aktifLayer) return;
      if (event.key === "Escape") {
        event.preventDefault();
        tutup(false);
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        if (idx < langkah.length - 1) { idx += 1; gambar(); }
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        if (idx > 0) { idx -= 1; gambar(); }
      }
    }

    window.addEventListener("resize", sinkronPosisi);
    window.addEventListener("scroll", sinkronPosisi, { passive: true });
    document.addEventListener("keydown", onKey);
    gambar();
  }

  function mulai(user, { paksa = false } = {}) {
    if (!user || aktifLayer) return;
    if (!paksa && sudahSelesai(user)) return;
    jalankanTurLangkah(user, buatLangkah(user), { modeDetail: false });
  }

  function mulaiPanduan(guideId, user) {
    const langkah = PANDUAN_DETAIL[guideId];
    if (!langkah || !user) return;
    jalankanTurLangkah(user, langkah, { modeDetail: true });
  }

  function otomatis(user) {
    if (!user) return;
    const params = new URLSearchParams(location.search);
    const guideId = params.get("guide");
    if (guideId && PANDUAN_DETAIL[guideId]) {
      if (typeof history.replaceState === "function") {
        params.delete("guide");
        const qs = params.toString();
        history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
      }
      setTimeout(() => mulaiPanduan(guideId, user), 600);
      return;
    }

    const paksa = params.get("tour") === "1";
    if (!paksa && sudahSelesai(user)) return;
    if (paksa && typeof history.replaceState === "function") {
      params.delete("tour");
      const qs = params.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
    setTimeout(() => mulai(user, { paksa }), 550);
  }

  // Dipakai router SPA saat pindah halaman: tutup tur yang masih terbuka tanpa menandainya selesai.
  function lepas() {
    if (aktifLayer) {
      aktifLayer.remove();
      aktifLayer = null;
    }
  }

  registerRuntimeApi("Tour", { mulai, mulaiPanduan, otomatis, lepas });
})();
