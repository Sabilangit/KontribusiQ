/* Halaman Panduan Lengkap berbasis peran */
(async () => {
  const user = await Topbar.pasang({ aktif: "panduan", konteks: ["Bantuan", "Panduan Lengkap"] });

  const PERAN_LIST = [
    {
      kunci: "mahasiswa",
      label: "Mahasiswa",
      ikon: "user",
      judul: "Alur Kerja Mahasiswa (Anggota Kelompok)",
      ringkas: "Fokus pada tugas yang menjadi tanggung jawabmu (PIC), kirim progres beserta bukti, dan beri penilaian rekan secara jujur serta anonim.",
      aksiLabel: "Buka Tugas Saya",
      aksiHref: "/tugas-saya.html",
      langkah: [
        {
          judul: "Pantau Dashboard & Kartu KPI",
          isi: "Setiap kali masuk, Dashboard menampilkan proyek aktif, jumlah tugasmu, tingkat penyelesaian, dan daftar tugas dengan deadline terdekat.",
          poin: [
            "Cek kartu Perlu Perhatian untuk melihat tugas yang mepet atau terlambat.",
            "Klik langsung nama tugas di Prioritas Tugas untuk membuka detail proyeknya.",
          ],
          tip: "Tip: Angka progres di Dashboard menunjukkan kemajuan pekerjaanmu, bukan skor kontribusi akhir.",
        },
        {
          judul: "Gunakan Mini-Kalender di Tugas Saya",
          isi: "Buka menu Tugas Saya untuk melihat seluruh tanggung jawabmu lintas proyek sekaligus kalender deadline visual.",
          poin: [
            "Titik merah menandakan tugas terlambat, kuning mepet (≤3 hari), biru terjadwal, dan hijau selesai.",
            "Klik tanggal mana saja pada kalender untuk melihat tugas yang jatuh tempo di hari tersebut.",
          ],
          tip: "Tip: Gunakan filter status (Belum dimulai, Sedang dikerjakan, Terlambat) untuk fokus menyelesaikan prioritas utama.",
        },
        {
          judul: "Kirim Progres & Bukti Pekerjaan",
          isi: "Di dalam halaman detail proyek (tab Tugas), klik Detail pada tugas yang PIC-nya adalah kamu untuk memperbarui progres.",
          poin: [
            "Isi persentase 0–100% dan tulis catatan pekerjaan yang jelas.",
            "Lampirkan tautan hasil kerja (GitHub/Google Docs/Figma) atau screenshot PNG/JPG/WEBP maks. 2 MB.",
            "Saat mencapai 100%, tugas otomatis berstatus Selesai dan tercatat tepat/terlambat berdasarkan deadline.",
          ],
          tip: "Catatan: Kirim progres secara berkala agar tercatat aktif dan tidak memicu peringatan 'Perlu update'.",
        },
        {
          judul: "Beri Penilaian Rekan Secara Anonim",
          isi: "Buka tab Penilaian di halaman proyek untuk menilai kontribusi masing-masing teman sekelompokmu dengan skala 1–5 bintang.",
          poin: [
            "Penilaian bisa diperbarui kapan saja selama proyek berlangsung.",
            "Identitas penilai selalu dirahasiakan; pada kelompok 3 orang rata-rata disembunyikan bagi mahasiswa agar tidak bisa ditebak.",
          ],
          tip: "Tip: Beri penilaian berdasarkan keterlibatan nyata dan komunikasi tim agar rekomendasi skor akurat.",
        },
        {
          judul: "Tinjau Ringkasan Kontribusi Saya",
          isi: "Buka tab Kontribusi di halaman proyek untuk melihat grafik Donut 40/20/40 dan rincian komponen milikmu sendiri.",
          poin: [
            "Lihat bobot Tugas (40%), Ketepatan Waktu (20%), dan Penilaian Rekan (40%).",
            "Gunakan ringkasan ini untuk mengevaluasi bagian mana yang masih perlu ditingkatkan.",
          ],
          tip: "Catatan: Anggota hanya melihat ringkasan skor pribadinya, sedangkan rincian seluruh kelompok dilihat Ketua dan Dosen.",
        },
      ],
    },
    {
      kunci: "ketua",
      label: "Ketua Kelompok",
      ikon: "folder-kanban",
      judul: "Alur Kerja Ketua Kelompok",
      ringkas: "Sebagai Ketua (sekaligus mahasiswa), kamu mengatur struktur proyek, membagi tugas berbobot, memantau grafik tim, dan mengekspor laporan.",
      aksiLabel: "Buka Proyek Saya",
      aksiHref: "/proyek-saya.html?peran=ketua",
      langkah: [
        {
          judul: "Buat Proyek Baru & Pilih Mata Kuliah",
          isi: "Klik tombol Proyek baru di Dashboard. Pembuat proyek otomatis menjadi Ketua Kelompok.",
          poin: [
            "Isi nama proyek, deskripsi singkat, deadline kelompok, dan pilih mata kuliah bila tersedia.",
            "Memilih mata kuliah yang tepat membuat proyekmu otomatis terpantau oleh dosen pengampu terkait.",
          ],
          tip: "Tip: Kamu juga bisa tekan Ctrl+K lalu pilih 'Buat proyek baru' dari halaman mana saja.",
        },
        {
          judul: "Tambahkan Anggota Kelompok",
          isi: "Masuk ke halaman detail proyek lalu buka tab Anggota dan klik Tambah anggota.",
          poin: [
            "Masukkan email akun mahasiswa yang sudah terdaftar di KontribusiQ.",
            "Pastikan semua anggota sudah bergabung sebelum mulai membagi tugas agar nama mereka muncul di pilihan PIC.",
          ],
          tip: "Catatan: Hanya akun berstatus Mahasiswa aktif yang bisa ditambahkan ke proyek.",
        },
        {
          judul: "Bagi Tugas Berbobot & Tetapkan PIC",
          isi: "Di tab Tugas, klik Tambah tugas untuk membagi pekerjaan secara terukur.",
          poin: [
            "Atur bobot tugas (1–10) sesuai tingkat kesulitan — bobot besar berpengaruh lebih tinggi ke komponen 40% Tugas.",
            "Tetapkan PIC dan deadline yang realistis untuk setiap tugas.",
            "PIC masih bisa diubah selama progres belum dikirim; setelah ada progres, PIC terkunci demi menjaga akurasi riwayat.",
          ],
          tip: "Tip: Pecah pekerjaan besar menjadi beberapa subtugas agar progres tim mudah dipantau tiap minggu.",
        },
        {
          judul: "Pantau Grafik 40/20/40 & Aktivitas Tim",
          isi: "Gunakan tab Kontribusi dan tab Aktivitas untuk melihat keseimbangan beban kerja kelompok.",
          poin: [
            "Grafik perbandingan anggota menampilkan garis rata-rata kelompok sehingga ketimpangan langsung terlihat.",
            "Tab Aktivitas mencatat seluruh pengiriman progres, perubahan tugas, dan anggota bergabung secara kronologis.",
          ],
          tip: "Tip: Jika ada anggota yang tertinggal, segera komunikasikan sebelum deadline proyek tiba.",
        },
        {
          judul: "Unduh Laporan PDF & Excel",
          isi: "Di tab Kontribusi atau tab Aktivitas, kamu bisa mengunduh ringkasan kontribusi kelompok.",
          poin: [
            "Format PDF cocok untuk lampiran laporan akhir atau presentasi.",
            "Format Excel (.xlsx) memudahkan rekapitulasi angka komponen per anggota.",
          ],
          tip: "Catatan: Penilaian rekan tetap dijaga anonimitasnya di dalam laporan yang diunduh.",
        },
      ],
    },
    {
      kunci: "dosen",
      label: "Dosen Pengampu",
      ikon: "file-chart",
      judul: "Alur Kerja Dosen Pengampu",
      ringkas: "Pantau progres seluruh kelompok pada mata kuliah yang diampu, tinjau bukti nyata, dan gunakan laporan 40/20/40 sebagai bahan pertimbangan nilai.",
      aksiLabel: "Buka Laporan Kontribusi",
      aksiHref: "/laporan.html",
      langkah: [
        {
          judul: "Deteksi Dini dari Dashboard Dosen",
          isi: "Dashboard Dosen langsung merangkum total proyek, tugas selesai, kelompok yang perlu perhatian, dan aktivitas terbaru.",
          poin: [
            "Kartu Kelompok yang perlu perhatian menyorot proyek dengan tugas melewati deadline.",
            "Klik Tinjau kelompok untuk langsung melompat ke tab Kontribusi proyek tersebut.",
          ],
          tip: "Tip: Pemantauan berkala di tengah semester membantu mencegah ketimpangan kerja di minggu terakhir.",
        },
        {
          judul: "Jelajahi Daftar Proyek & Daftar Mahasiswa",
          isi: "Gunakan menu Daftar Proyek untuk memfilter kelompok (Berjalan, Ada keterlambatan, Selesai) dan Daftar Mahasiswa untuk melihat keikutsertaan tiap mahasiswa.",
          poin: [
            "Proyek yang tampil otomatis mengikuti mata kuliah yang Anda ampu.",
            "Klik nama mahasiswa untuk melihat daftar proyek tempat ia bergabung.",
          ],
          tip: "Tip: Tekan Ctrl+K untuk langsung mencari nama mahasiswa atau nama kelompok dari halaman mana saja.",
        },
        {
          judul: "Tinjau Grafik 40/20/40 & Peringatan Anomali",
          isi: "Buka detail proyek lalu tab Kontribusi untuk melihat grafik Donut 40/20/40 dan perbandingan seluruh anggota.",
          poin: [
            "Garis vertikal pada grafik menunjukkan rata-rata kontribusi kelompok.",
            "Lencana 'Perlu diperiksa' muncul otomatis bila selisih skor penilaian rekan mencapai 3 poin atau lebih (indikasi konflik/ketidaksepakatan tim).",
          ],
          tip: "Catatan: Skor 40/20/40 bersifat rekomendasi; dosen memiliki kewenangan penuh atas nilai akhir.",
        },
        {
          judul: "Verifikasi Bukti Progres & Riwayat Aktivitas",
          isi: "Di tab Tugas dan tab Aktivitas, Anda dapat memeriksa catatan progres, tautan bukti, serta screenshot yang diunggah mahasiswa.",
          poin: [
            "Klik Detail pada tugas untuk melihat log progres berurutan beserta waktu pengiriman.",
            "Screenshot tersimpan aman dan hanya dapat diakses oleh anggota proyek, dosen pengampu, dan admin.",
          ],
          tip: "Tip: Gunakan bukti progres sebagai bahan klarifikasi bila terdapat lencana 'Perlu diperiksa'.",
        },
        {
          judul: "Ekspor Laporan PDF & Excel",
          isi: "Buka menu Laporan Kontribusi untuk mengunduh laporan PDF atau Excel dari setiap proyek dalam satu halaman.",
          poin: [
            "Laporan memuat rincian skor Tugas, Ketepatan Waktu, Penilaian Rekan, dan Skor Total.",
            "Format Excel sudah diamankan dan siap diolah bersama komponen nilai kuliah lainnya.",
          ],
          tip: "Tip: Anda dapat meninjau skor langsung lewat tombol 'Lihat skor' sebelum mengunduh berkas.",
        },
      ],
    },
    {
      kunci: "admin",
      label: "Admin",
      ikon: "shield",
      judul: "Alur Kerja Administrator Sistem",
      ringkas: "Kelola akun pengguna, mata kuliah, pemetaan proyek ke dosen pengampu, dan keamanan hak akses aplikasi.",
      aksiLabel: "Buka Kelola Pengguna",
      aksiHref: "/admin.html",
      langkah: [
        {
          judul: "Kelola Pengguna & Tambah Akun Dosen",
          isi: "Buka menu Kelola Pengguna untuk melihat daftar Mahasiswa, Dosen, dan Admin serta membuat akun Dosen baru.",
          poin: [
            "Gunakan pencarian berdasarkan nama atau email serta filter peran.",
            "Anda dapat mengubah peran atau menonaktifkan akun yang sudah tidak aktif.",
          ],
          tip: "Catatan: Sistem otomatis memutus sesi aktif pengguna saat status dinonaktifkan atau peran diubah.",
        },
        {
          judul: "Aturan Aman Pengalihan Ketua & Admin Terakhir",
          isi: "KontribusiQ mencegah proyek kehilangan ketua maupun sistem kehilangan admin terakhir.",
          poin: [
            "Jika mahasiswa yang masih menjadi satu-satunya Ketua di suatu proyek akan dipromosikan atau dinonaktifkan, sistem meminta pengalihan ketua pengganti secara atomik.",
            "Admin aktif terakhir tidak dapat diturunkan atau dinonaktifkan.",
          ],
          tip: "Tip: Riwayat tugas dan kontribusi lama tetap terjaga utuh saat pengalihan ketua dilakukan.",
        },
        {
          judul: "Kelola Mata Kuliah & Pemetaan Proyek",
          isi: "Buka menu Kelola Mata Kuliah untuk menambah mata kuliah baru, menugaskan dosen pengampu, atau menonaktifkan mata kuliah lama.",
          poin: [
            "Di halaman Daftar Proyek, admin dapat memetakan proyek yang belum memiliki mata kuliah ke mata kuliah aktif.",
            "Begitu dipetakan, proyek otomatis masuk ke ruang pantau dosen pengampu mata kuliah tersebut.",
          ],
          tip: "Tip: Cek filter 'Belum dipetakan' di Daftar Proyek agar tidak ada proyek mahasiswa yang terlewat.",
        },
        {
          judul: "Tinjau Ringkasan Hak Akses",
          isi: "Buka menu Kelola Hak Akses untuk meninjau matriks kewenangan masing-masing peran (Mahasiswa, Ketua, Dosen, Admin).",
          poin: [
            "Pastikan pemisahan peran tetap terjaga — dosen dan admin bersifat pemantauan/administrasi, bukan pengubah tugas mahasiswa.",
          ],
          tip: "Tip: Gunakan Ctrl+K untuk berpindah cepat antar halaman administrasi.",
        },
      ],
    },
  ];

  const peranAwal =
    user.role === "dosen"
      ? "dosen"
      : user.role === "admin"
        ? "admin"
        : user.peranNavigasi === "ketua"
          ? "ketua"
          : "mahasiswa";

  const qs = new URLSearchParams(location.search);
  const dariUrl = qs.get("peran");
  let peranAktif = PERAN_LIST.some((p) => p.kunci === dariUrl) ? dariUrl : peranAwal;
  let kataKunci = "";

  const tabsEl = document.getElementById("guideTabs");
  const bannerEl = document.getElementById("guideBanner");
  const stepsEl = document.getElementById("guideSteps");
  const cariEl = document.getElementById("cariPanduan");
  const crumbRuang = document.getElementById("crumbRuang");
  if (crumbRuang) {
    crumbRuang.textContent =
      user.role === "admin"
        ? "Administrasi"
        : user.role === "dosen"
          ? "Ruang dosen"
          : user.peranNavigasi === "ketua"
            ? "Ruang Ketua / Mahasiswa"
            : "Ruang mahasiswa";
  }

  function renderTabs() {
    tabsEl.replaceChildren(
      ...PERAN_LIST.map((p) => {
        const btn = el(
          "button",
          {
            type: "button",
            role: "tab",
            class: "guide-tab",
            "aria-selected": String(p.kunci === peranAktif),
          },
          UI.ikon(p.ikon),
          p.label,
          p.kunci === peranAwal ? el("span", { class: "badge badge-primary" }, "Peranmu") : null
        );
        btn.addEventListener("click", () => {
          peranAktif = p.kunci;
          renderTabs();
          renderKonten();
        });
        return btn;
      })
    );
  }

  function renderKonten() {
    const data = PERAN_LIST.find((p) => p.kunci === peranAktif) || PERAN_LIST[0];
    const q = kataKunci;

    const aksiBoleh =
      (data.kunci === "admin" && user.role === "admin") ||
      (data.kunci === "dosen" && (user.role === "dosen" || user.role === "admin")) ||
      ((data.kunci === "mahasiswa" || data.kunci === "ketua") && user.role === "mahasiswa");

    bannerEl.replaceChildren(
      el(
        "div",
        { class: "guide-role-banner" },
        el("div", {}, el("h2", {}, data.judul), el("p", {}, data.ringkas)),
        aksiBoleh
          ? el("a", { class: "btn btn-primary btn-sm", href: data.aksiHref }, data.aksiLabel, UI.ikon("arrow-right"))
          : null
      )
    );

    const cocok = data.langkah.filter((s) => {
      if (!q) return true;
      const gabungan = [s.judul, s.isi, s.tip, ...(s.poin || [])].join(" ").toLowerCase();
      return gabungan.includes(q);
    });

    if (!cocok.length) {
      const resetBtn = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Reset pencarian");
      resetBtn.addEventListener("click", () => {
        kataKunci = "";
        cariEl.value = "";
        renderKonten();
      });
      stepsEl.replaceChildren(
        el(
          "div",
          { class: "panel guide-empty" },
          el("div", { class: "empty" }, UI.ikon("search"), el("p", {}, "Tidak ada topik panduan yang cocok pada peran ini. Coba kata kunci lain atau pilih tab peran lain."), resetBtn)
        )
      );
      return;
    }

    stepsEl.replaceChildren(
      ...cocok.map((s, idx) => {
        const nomor = String(idx + 1).padStart(2, "0");
        return el(
          "article",
          { class: "guide-step" },
          el("div", { class: "guide-step-head" }, el("span", { class: "guide-num", "aria-hidden": "true" }, nomor), el("h3", {}, s.judul)),
          el("p", {}, s.isi),
          el("ul", { class: "guide-bullets" }, ...(s.poin || []).map((pt) => el("li", {}, pt))),
          s.tip ? el("p", { class: "guide-tip" }, s.tip) : null
        );
      })
    );
  }

  cariEl.addEventListener("input", (e) => {
    kataKunci = e.target.value.trim().toLowerCase();
    renderKonten();
  });

  renderTabs();
  renderKonten();
})();
