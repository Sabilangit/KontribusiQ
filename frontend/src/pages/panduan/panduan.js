// @kq-page-start
export default async function jalankan() {
/* Halaman Panduan Lengkap khusus per peran + tombol Simulasi Tur Spotlight per kartu */
(async () => {
  const user = await Topbar.pasang({ aktif: "panduan", konteks: ["Bantuan", "Panduan Lengkap"] });

  const PERAN_DATA = {
    mahasiswa: {
      kunci: "mahasiswa",
      label: "Mahasiswa",
      ikon: "user",
      judul: "Alur Kerja Mahasiswa (Anggota Kelompok)",
      ringkas: "Fokus pada tugas yang menjadi tanggung jawabmu (PIC), kirim progres beserta bukti, dan beri penilaian rekan secara jujur serta anonim.",
      aksiLabel: "Buka Tugas Kelompok",
      aksiHref: "/tugas-saya.html",
      langkah: [
        {
          tourUrl: "/dashboard.html?guide=mhs-kpi",
          judul: "Pantau Dashboard & Kartu KPI",
          isi: "Setiap kali masuk, Dashboard menampilkan proyek aktif, jumlah tugas kelompokmu, tugas terlambat, rata-rata progresmu, serta panel Fokus & deadline terdekat.",
          poin: [
            "Klik langsung kartu KPI untuk melompat ke daftar Proyek, Tugas Kelompok, atau tugas Terlambat.",
            "Gunakan filter Semua / Kelompok / Individu di panel Fokus & deadline terdekat lalu klik tugas untuk langsung membukanya.",
          ],
          tip: "Tip: Angka progres di Dashboard menunjukkan kemajuan pekerjaanmu, bukan skor kontribusi akhir.",
        },
        {
          tourUrl: "/tugas-saya.html?guide=mhs-kalender",
          judul: "Gunakan Mini-Kalender di Tugas Kelompok",
          isi: "Buka menu Tugas Kelompok untuk melihat seluruh tanggung jawabmu lintas proyek sekaligus kalender deadline visual.",
          poin: [
            "Titik merah menandakan tugas terlambat, kuning mepet (≤3 hari), biru terjadwal, dan hijau selesai.",
            "Klik tanggal mana saja pada kalender untuk melihat tugas yang jatuh tempo di hari tersebut.",
          ],
          tip: "Tip: Gunakan filter status (Belum dimulai, Sedang dikerjakan, Terlambat) untuk fokus menyelesaikan prioritas utama.",
        },
        {
          tourUrl: "/tugas-individu.html?guide=mhs-individu",
          judul: "Kelola Tugas Individu, Kanban & Ekspor .ics",
          isi: "Buka menu Tugas Individu untuk mencatat, menjadwalkan, dan memantau tugas akademik pribadimu di luar proyek kelompok.",
          poin: [
            "Tambahkan judul, mata kuliah (saran otomatis), deadline, prioritas, tautan referensi, checklist sub-tugas, serta pengulangan otomatis (harian, mingguan, atau bulanan).",
            "Ganti tampilan Tabel ↔ papan Kanban drag-and-drop untuk memindahkan status tugas dengan cepat, atau klik tanggal pada Mini-Kalender.",
            "Klik Ekspor .ics untuk mengimpor tenggat ke Google Calendar atau Apple Calendar, dan pantau pengingat otomatis di Dashboard serta Notifikasi.",
          ],
          tip: "Tip: Tekan Ctrl+K lalu pilih 'Tambah tugas individu' untuk mencatat tugas baru dari halaman mana saja.",
        },
        {
          tourUrl: "/proyek-saya.html?guide=mhs-gabung",
          judul: "Gabung Proyek via Kode Undangan",
          isi: "Tidak perlu menunggu ketua menambahkan emailmu satu per satu — kamu bisa langsung masuk kelompok dengan kode 6 karakter.",
          poin: [
            "Klik tombol Gabung via kode di Dashboard atau halaman Proyek Saya lalu masukkan 6 karakter kode dari ketua.",
            "Jika ketua membagikan tautan undangan, cukup klik tautan tersebut dan kotak gabung akan terisi otomatis.",
          ],
          tip: "Tip: Setelah bergabung, kamu langsung masuk daftar anggota dan bisa menerima pembagian tugas (PIC).",
        },
        {
          tourUrl: "/proyek-saya.html?guide=mhs-progres",
          judul: "Kirim Progres, Bukti & Diskusi per Tugas",
          isi: "Di dalam halaman detail proyek (tab Tugas — tersedia tampilan Tabel & Kanban), klik Detail pada tugasmu untuk memperbarui progres dan berdiskusi.",
          poin: [
            "Isi persentase 0–100% dan tulis catatan pekerjaan yang jelas.",
            "Lampirkan tautan hasil kerja (GitHub/Google Docs/Figma) atau screenshot PNG/JPG/WEBP maks. 2 MB.",
            "Gunakan kolom Diskusi Tugas di bawah detail tugas untuk bertanya, memberi catatan revisi, atau koordinasi langsung dengan anggota lain dan dosen.",
            "Saat mencapai 100%, tugas otomatis berstatus Selesai dan tercatat tepat/terlambat berdasarkan deadline.",
          ],
          tip: "Catatan: Kirim progres secara berkala agar tercatat aktif dan tidak memicu peringatan 'Perlu update'.",
        },
        {
          tourUrl: "/proyek-saya.html?guide=mhs-nilai",
          judul: "Beri Penilaian Rekan Secara Anonim",
          isi: "Buka tab Penilaian di halaman proyek untuk menilai kontribusi masing-masing teman sekelompokmu dengan skala 1–5 bintang.",
          poin: [
            "Penilaian bisa diperbarui kapan saja selama proyek berlangsung.",
            "Identitas penilai selalu dirahasiakan; pada kelompok 3 orang rata-rata disembunyikan bagi mahasiswa agar tidak bisa ditebak.",
          ],
          tip: "Tip: Beri penilaian berdasarkan keterlibatan nyata dan komunikasi tim agar rekomendasi skor akurat.",
        },
        {
          tourUrl: "/proyek-saya.html?guide=mhs-skor",
          judul: "Tinjau Ringkasan Kontribusi Saya",
          isi: "Buka tab Kontribusi di halaman proyek untuk melihat grafik Donut 40/20/40 dan rincian komponen milikmu sendiri.",
          poin: [
            "Lihat bobot Tugas (40%), Ketepatan Waktu (20%), dan Penilaian Rekan (40%).",
            "Gunakan ringkasan ini untuk mengevaluasi bagian mana yang masih perlu ditingkatkan.",
          ],
          tip: "Catatan: Anggota hanya melihat ringkasan skor pribadinya, sedangkan rincian seluruh kelompok dilihat Ketua dan Dosen.",
        },
        {
          tourUrl: "/profil.html?guide=akun-profil",
          judul: "Profil, Verifikasi Email, Pengingat Harian & PWA",
          isi: "Lengkapi identitas akademik, amankan akun dengan email asli, aktifkan pengingat harian otomatis, dan pasang KontribusiQ di HP.",
          poin: [
            "Klik Ganti email (dengan konfirmasi password) bila email akun belum sesuai, lalu klik Verifikasi email dan buka tautan di kotak masuk.",
            "Aktifkan toggle Pengingat email harian di Profil agar sistem mengirim ringkasan tenggat proyek & tugas individu tiap pagi (07.00 WITA), plus aktifkan notifikasi browser di halaman Notifikasi.",
            "Jika lupa sandi, gunakan fitur Lupa password di halaman Masuk. Di Profil kamu juga bisa crop foto profil, pilih 3 tema (Terang, Warm Paper, Gelap), dan pasang aplikasi ke layar utama HP (PWA).",
          ],
          tip: "Tip: Pengingat email harian otomatis hanya terkirim jika email akun sudah berstatus terverifikasi.",
        },
      ],
    },
    ketua: {
      kunci: "ketua",
      label: "Ketua Kelompok",
      ikon: "folder-kanban",
      judul: "Alur Kerja Ketua Kelompok",
      ringkas: "Sebagai Ketua (sekaligus mahasiswa), kamu mengatur struktur proyek, membagi tugas berbobot, memantau grafik tim, dan mengekspor laporan.",
      aksiLabel: "Buka Proyek Saya",
      aksiHref: "/proyek-saya.html?peran=ketua",
      langkah: [
        {
          tourUrl: "/dashboard.html?guide=ketua-proyek",
          judul: "Buat Proyek Baru & Pilih Mata Kuliah",
          isi: "Klik tombol Proyek baru di Dashboard. Pembuat proyek otomatis menjadi Ketua Kelompok.",
          poin: [
            "Isi nama proyek, deskripsi singkat, deadline kelompok, dan pilih mata kuliah bila tersedia.",
            "Memilih mata kuliah yang tepat membuat proyekmu otomatis terpantau oleh dosen pengampu terkait.",
          ],
          tip: "Tip: Kamu juga bisa tekan Ctrl+K lalu pilih 'Buat proyek baru' dari halaman mana saja.",
        },
        {
          tourUrl: "/proyek-saya.html?peran=ketua&guide=ketua-anggota",
          judul: "Tambahkan Anggota atau Bagikan Kode Undangan",
          isi: "Masuk ke halaman detail proyek lalu buka tab Anggota. Kamu bisa menambah anggota manual lewat email atau membuat Kode Undangan 6 karakter.",
          poin: [
            "Klik Buat kode undangan untuk mendapatkan kode 6 karakter & tautan siap salin yang bisa langsung dibagikan ke grup chat tim.",
            "Kode undangan hanya terlihat oleh Ketua dan bisa di-reset atau dinonaktifkan kapan saja demi keamanan kelompok.",
            "Kamu tetap bisa memakai tombol Tambah anggota untuk memasukkan email akun mahasiswa secara langsung (maks. 20 anggota).",
          ],
          tip: "Catatan: Hanya akun berstatus Mahasiswa aktif yang bisa bergabung ke proyek.",
        },
        {
          tourUrl: "/proyek-saya.html?peran=ketua&guide=ketua-tugas",
          judul: "Bagi Tugas Berbobot, Kanban & Diskusi Tim",
          isi: "Di tab Tugas (mendukung mode Tabel & Kanban), klik Tambah tugas untuk membagi pekerjaan secara terukur.",
          poin: [
            "Atur bobot tugas (1–10) sesuai tingkat kesulitan — bobot besar berpengaruh lebih tinggi ke komponen 40% Tugas.",
            "Tetapkan PIC dan deadline yang realistis; gunakan kolom Diskusi Tugas untuk memberi arahan langsung di bawah setiap tugas.",
            "PIC masih bisa diubah selama progres belum dikirim; setelah ada progres, PIC terkunci demi menjaga akurasi riwayat.",
          ],
          tip: "Tip: Pecah pekerjaan besar menjadi beberapa tugas agar progres tim mudah dipantau tiap minggu.",
        },
        {
          tourUrl: "/proyek-saya.html?peran=ketua&guide=ketua-grafik",
          judul: "Pantau Grafik 40/20/40 & Aktivitas Tim",
          isi: "Gunakan tab Kontribusi dan tab Aktivitas untuk melihat keseimbangan beban kerja kelompok.",
          poin: [
            "Grafik perbandingan anggota menampilkan garis rata-rata kelompok sehingga ketimpangan langsung terlihat.",
            "Tab Aktivitas mencatat seluruh pengiriman progres, perubahan tugas, dan anggota bergabung secara kronologis.",
          ],
          tip: "Tip: Jika ada anggota yang tertinggal, segera komunikasikan sebelum deadline proyek tiba.",
        },
        {
          tourUrl: "/proyek-saya.html?peran=ketua&guide=ketua-ekspor",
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
    dosen: {
      kunci: "dosen",
      label: "Dosen Pengampu",
      ikon: "file-chart",
      judul: "Alur Kerja Dosen Pengampu",
      ringkas: "Pantau progres seluruh kelompok pada mata kuliah yang diampu, tinjau bukti nyata, dan gunakan laporan 40/20/40 sebagai bahan pertimbangan nilai.",
      aksiLabel: "Buka Laporan Kontribusi",
      aksiHref: "/laporan.html",
      langkah: [
        {
          tourUrl: "/dashboard.html?guide=dosen-dash",
          judul: "Deteksi Dini dari Dashboard Dosen",
          isi: "Dashboard Dosen langsung merangkum total proyek, tugas selesai, kelompok yang perlu perhatian, dan aktivitas terbaru.",
          poin: [
            "Panel Kelompok & status proyek menyorot kelompok dengan tugas terlambat sekaligus menampilkan ringkasan proyek aktif.",
            "Klik Tinjau kelompok untuk langsung melompat ke tab Kontribusi proyek tersebut.",
          ],
          tip: "Tip: Pemantauan berkala di tengah semester membantu mencegah ketimpangan kerja di minggu terakhir.",
        },
        {
          tourUrl: "/daftar-proyek.html?guide=dosen-daftar",
          judul: "Jelajahi Daftar Proyek & Daftar Mahasiswa",
          isi: "Gunakan menu Daftar Proyek untuk memfilter kelompok (Berjalan, Ada keterlambatan, Selesai) dan Daftar Mahasiswa untuk melihat keikutsertaan tiap mahasiswa.",
          poin: [
            "Proyek yang tampil otomatis mengikuti mata kuliah yang Anda ampu.",
            "Klik nama mahasiswa untuk melihat daftar proyek tempat ia bergabung.",
          ],
          tip: "Tip: Tekan Ctrl+K untuk langsung mencari nama mahasiswa atau nama kelompok dari halaman mana saja.",
        },
        {
          tourUrl: "/daftar-proyek.html?guide=dosen-grafik",
          judul: "Tinjau Grafik 40/20/40 & Peringatan Anomali",
          isi: "Buka detail proyek lalu tab Kontribusi untuk melihat grafik Donut 40/20/40 dan perbandingan seluruh anggota.",
          poin: [
            "Garis vertikal pada grafik menunjukkan rata-rata kontribusi kelompok.",
            "Lencana 'Perlu diperiksa' muncul otomatis bila selisih skor penilaian rekan mencapai 3 poin atau lebih (indikasi konflik/ketidaksepakatan tim).",
          ],
          tip: "Catatan: Skor 40/20/40 bersifat rekomendasi; dosen memiliki kewenangan penuh atas nilai akhir.",
        },
        {
          tourUrl: "/daftar-proyek.html?guide=dosen-bukti",
          judul: "Verifikasi Bukti Progres, Diskusi & Riwayat Aktivitas",
          isi: "Di tab Tugas dan tab Aktivitas, Anda dapat memeriksa catatan progres, diskusi tim, tautan bukti, serta screenshot yang diunggah mahasiswa.",
          poin: [
            "Klik Detail pada tugas untuk melihat log progres berurutan beserta kolom Diskusi Tugas tempat Anda bisa memberi komentar/umpan balik langsung.",
            "Screenshot tersimpan aman dan hanya dapat diakses oleh anggota proyek, dosen pengampu, dan admin.",
          ],
          tip: "Tip: Gunakan bukti progres dan catatan diskusi sebagai bahan klarifikasi bila terdapat lencana 'Perlu diperiksa'.",
        },
        {
          tourUrl: "/laporan.html?guide=dosen-ekspor",
          judul: "Ekspor Laporan PDF & Excel",
          isi: "Buka menu Laporan Kontribusi untuk mengunduh laporan PDF atau Excel dari setiap proyek dalam satu halaman.",
          poin: [
            "Laporan memuat rincian skor Tugas, Ketepatan Waktu, Penilaian Rekan, dan Skor Total.",
            "Format Excel sudah diamankan dan siap diolah bersama komponen nilai kuliah lainnya.",
          ],
          tip: "Tip: Anda dapat meninjau skor langsung lewat tombol 'Lihat skor' sebelum mengunduh berkas.",
        },
        {
          tourUrl: "/profil.html?guide=akun-profil",
          judul: "Profil, Verifikasi Email, Pengingat Harian & PWA",
          isi: "Atur alamat email aktif, pengingat tenggat otomatis, preferensi tema, serta pasang KontribusiQ di HP atau desktop.",
          poin: [
            "Gunakan tombol Ganti email dan Verifikasi email di halaman Profil agar fitur Lupa password dan ringkasan email berjalan lancar.",
            "Aktifkan toggle Pengingat email harian untuk menerima ringkasan kelompok dengan tenggat mendesak tiap pagi (07.00 WITA).",
            "Anda dapat mengganti foto profil (crop melingkar), memilih tema Terang / Warm Paper / Gelap, dan memasang aplikasi sebagai PWA.",
          ],
          tip: "Tip: Ringkasan email juga bisa dikirim kapan saja secara manual dari halaman Notifikasi.",
        },
      ],
    },
    admin: {
      kunci: "admin",
      label: "Admin",
      ikon: "shield",
      judul: "Alur Kerja Administrator Sistem",
      ringkas: "Kelola akun pengguna, mata kuliah, pemetaan proyek ke dosen pengampu, dan keamanan hak akses aplikasi.",
      aksiLabel: "Buka Kelola Pengguna",
      aksiHref: "/admin.html",
      langkah: [
        {
          tourUrl: "/admin.html?guide=admin-user",
          judul: "Kelola Pengguna & Tambah Akun Dosen",
          isi: "Buka menu Kelola Pengguna untuk melihat daftar Mahasiswa, Dosen, dan Admin serta membuat akun Dosen baru.",
          poin: [
            "Gunakan pencarian berdasarkan nama atau email serta filter peran.",
            "Anda dapat mengubah peran atau menonaktifkan akun yang sudah tidak aktif.",
          ],
          tip: "Catatan: Sistem otomatis memutus sesi aktif pengguna saat status dinonaktifkan atau peran diubah.",
        },
        {
          tourUrl: "/admin.html?guide=admin-ketua",
          judul: "Aturan Aman Pengalihan Ketua & Admin Terakhir",
          isi: "KontribusiQ mencegah proyek kehilangan ketua maupun sistem kehilangan admin terakhir.",
          poin: [
            "Jika mahasiswa yang masih menjadi satu-satunya Ketua di suatu proyek akan dipromosikan atau dinonaktifkan, sistem meminta pengalihan ketua pengganti secara atomik.",
            "Admin aktif terakhir tidak dapat diturunkan atau dinonaktifkan.",
          ],
          tip: "Tip: Riwayat tugas dan kontribusi lama tetap terjaga utuh saat pengalihan ketua dilakukan.",
        },
        {
          tourUrl: "/mata-kuliah.html?guide=admin-map",
          judul: "Kelola Mata Kuliah & Pemetaan Proyek",
          isi: "Buka menu Kelola Mata Kuliah untuk menambah mata kuliah baru, menugaskan dosen pengampu, atau menonaktifkan mata kuliah lama.",
          poin: [
            "Di halaman Daftar Proyek, admin dapat memetakan proyek yang belum memiliki mata kuliah ke mata kuliah aktif.",
            "Begitu dipetakan, proyek otomatis masuk ke ruang pantau dosen pengampu mata kuliah tersebut.",
          ],
          tip: "Tip: Cek filter 'Belum dipetakan' di Daftar Proyek agar tidak ada proyek mahasiswa yang terlewat.",
        },
        {
          tourUrl: "/hak-akses.html?guide=admin-akses",
          judul: "Tinjau Ringkasan Hak Akses",
          isi: "Buka menu Kelola Hak Akses untuk meninjau matriks kewenangan masing-masing peran (Mahasiswa, Ketua, Dosen, Admin).",
          poin: [
            "Pastikan pemisahan peran tetap terjaga — dosen dan admin bersifat pemantauan/administrasi, bukan pengubah tugas mahasiswa.",
          ],
          tip: "Tip: Gunakan Ctrl+K untuk berpindah cepat antar halaman administrasi.",
        },
        {
          tourUrl: "/profil.html?guide=akun-profil",
          judul: "Keamanan Profil, Ganti Email & PWA",
          isi: "Pastikan akun admin memakai email aktif terverifikasi agar pemulihan Lupa password selalu tersedia.",
          poin: [
            "Buka Profil untuk mengganti email (konfirmasi password), memverifikasi email, mengganti sandi, atau menyesuaikan 3 tema tampilan.",
            "KontribusiQ mendukung pemasangan PWA di HP maupun desktop agar halaman administrasi cepat diakses.",
          ],
          tip: "Tip: Mengubah password di Profil otomatis mengeluarkan sesi akun di perangkat lain.",
        },
      ],
    },
  };

  // Batasi panduan sesuai peran pengguna yang sedang masuk.
  let peranTersedia;
  if (user.role === "admin") {
    peranTersedia = [PERAN_DATA.admin];
  } else if (user.role === "dosen") {
    peranTersedia = [PERAN_DATA.dosen];
  } else if (user.peranNavigasi === "ketua") {
    peranTersedia = [PERAN_DATA.ketua, PERAN_DATA.mahasiswa];
  } else {
    peranTersedia = [PERAN_DATA.mahasiswa];
  }

  let peranAktif = peranTersedia[0].kunci;
  let kataKunci = "";

  const tabsEl = document.getElementById("guideTabs");
  const bannerEl = document.getElementById("guideBanner");
  const stepsEl = document.getElementById("guideSteps");
  const cariEl = document.getElementById("cariPanduan");
  const crumbRuang = document.getElementById("crumbRuang");
  const guideTitle = document.getElementById("guideTitle");
  const guideLead = document.getElementById("guideLead");

  const labelRuang =
    user.role === "admin"
      ? "Administrasi"
      : user.role === "dosen"
        ? "Ruang dosen"
        : user.peranNavigasi === "ketua"
          ? "Ruang Ketua / Mahasiswa"
          : "Ruang mahasiswa";
  if (crumbRuang) crumbRuang.textContent = labelRuang;
  if (guideTitle) {
    guideTitle.textContent =
      user.role === "admin"
        ? "Panduan lengkap Admin."
        : user.role === "dosen"
          ? "Panduan lengkap Dosen."
          : user.peranNavigasi === "ketua"
            ? "Panduan lengkap Ketua & Mahasiswa."
            : "Panduan lengkap Mahasiswa.";
  }
  if (guideLead) {
    guideLead.textContent =
      "Pilih kartu mana saja lalu klik 'Mulai Simulasi Tur' untuk langsung dipandu dengan sorotan interaktif di halaman aslinya.";
  }

  function renderTabs() {
    if (peranTersedia.length <= 1) {
      tabsEl.replaceChildren();
      tabsEl.hidden = true;
      return;
    }
    tabsEl.hidden = false;
    tabsEl.replaceChildren(
      ...peranTersedia.map((p) => {
        const btn = el(
          "button",
          {
            type: "button",
            role: "tab",
            class: "guide-tab",
            "aria-selected": String(p.kunci === peranAktif),
          },
          UI.ikon(p.ikon),
          p.label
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
    const data = peranTersedia.find((p) => p.kunci === peranAktif) || peranTersedia[0];
    const q = kataKunci;

    bannerEl.replaceChildren(
      el(
        "div",
        { class: "guide-role-banner" },
        el("div", {}, el("h2", {}, data.judul), el("p", {}, data.ringkas)),
        el("a", { class: "btn btn-primary btn-sm", href: data.aksiHref }, data.aksiLabel, UI.ikon("arrow-right"))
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
          el("div", { class: "empty" }, UI.ikon("search"), el("p", {}, "Tidak ada topik panduan yang cocok dengan kata kunci tersebut."), resetBtn)
        )
      );
      return;
    }

    stepsEl.replaceChildren(
      ...cocok.map((s, idx) => {
        const nomor = String(idx + 1).padStart(2, "0");
        const btnSim = el(
          "a",
          { class: "btn btn-secondary btn-sm guide-sim-btn", href: s.tourUrl },
          UI.ikon("book-open"),
          "Mulai Simulasi Tur",
          UI.ikon("arrow-right")
        );
        return el(
          "article",
          { class: "guide-step" },
          el("div", { class: "guide-step-head" }, el("span", { class: "guide-num", "aria-hidden": "true" }, nomor), el("h3", {}, s.judul)),
          el("p", {}, s.isi),
          el("ul", { class: "guide-bullets" }, ...(s.poin || []).map((pt) => el("li", {}, pt))),
          el("div", { class: "guide-step-foot" }, s.tip ? el("p", { class: "guide-tip" }, s.tip) : null, btnSim)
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
}
// @kq-page-end
