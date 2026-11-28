/* Halaman Panduan Lengkap khusus per peran + Simulasi Interaktif per kartu */
(async () => {
  const user = await Topbar.pasang({ aktif: "panduan", konteks: ["Bantuan", "Panduan Lengkap"] });

  const PERAN_DATA = {
    mahasiswa: {
      kunci: "mahasiswa",
      label: "Mahasiswa",
      ikon: "user",
      judul: "Alur Kerja Mahasiswa (Anggota Kelompok)",
      ringkas: "Fokus pada tugas yang menjadi tanggung jawabmu (PIC), kirim progres beserta bukti, dan beri penilaian rekan secara jujur serta anonim.",
      aksiLabel: "Buka Tugas Saya",
      aksiHref: "/tugas-saya.html",
      langkah: [
        {
          sim: "kpi",
          judul: "Pantau Dashboard & Kartu KPI",
          isi: "Setiap kali masuk, Dashboard menampilkan proyek aktif, jumlah tugasmu, tingkat penyelesaian, dan daftar tugas dengan deadline terdekat.",
          poin: [
            "Cek kartu Perlu Perhatian untuk melihat tugas yang mepet atau terlambat.",
            "Klik langsung nama tugas di Prioritas Tugas untuk membuka detail proyeknya.",
          ],
          tip: "Tip: Angka progres di Dashboard menunjukkan kemajuan pekerjaanmu, bukan skor kontribusi akhir.",
        },
        {
          sim: "kalender",
          judul: "Gunakan Mini-Kalender di Tugas Saya",
          isi: "Buka menu Tugas Saya untuk melihat seluruh tanggung jawabmu lintas proyek sekaligus kalender deadline visual.",
          poin: [
            "Titik merah menandakan tugas terlambat, kuning mepet (≤3 hari), biru terjadwal, dan hijau selesai.",
            "Klik tanggal mana saja pada kalender untuk melihat tugas yang jatuh tempo di hari tersebut.",
          ],
          tip: "Tip: Gunakan filter status (Belum dimulai, Sedang dikerjakan, Terlambat) untuk fokus menyelesaikan prioritas utama.",
        },
        {
          sim: "progres",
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
          sim: "nilai",
          judul: "Beri Penilaian Rekan Secara Anonim",
          isi: "Buka tab Penilaian di halaman proyek untuk menilai kontribusi masing-masing teman sekelompokmu dengan skala 1–5 bintang.",
          poin: [
            "Penilaian bisa diperbarui kapan saja selama proyek berlangsung.",
            "Identitas penilai selalu dirahasiakan; pada kelompok 3 orang rata-rata disembunyikan bagi mahasiswa agar tidak bisa ditebak.",
          ],
          tip: "Tip: Beri penilaian berdasarkan keterlibatan nyata dan komunikasi tim agar rekomendasi skor akurat.",
        },
        {
          sim: "skor",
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
          sim: "proyek",
          judul: "Buat Proyek Baru & Pilih Mata Kuliah",
          isi: "Klik tombol Proyek baru di Dashboard. Pembuat proyek otomatis menjadi Ketua Kelompok.",
          poin: [
            "Isi nama proyek, deskripsi singkat, deadline kelompok, dan pilih mata kuliah bila tersedia.",
            "Memilih mata kuliah yang tepat membuat proyekmu otomatis terpantau oleh dosen pengampu terkait.",
          ],
          tip: "Tip: Kamu juga bisa tekan Ctrl+K lalu pilih 'Buat proyek baru' dari halaman mana saja.",
        },
        {
          sim: "anggota",
          judul: "Tambahkan Anggota Kelompok",
          isi: "Masuk ke halaman detail proyek lalu buka tab Anggota dan klik Tambah anggota.",
          poin: [
            "Masukkan email akun mahasiswa yang sudah terdaftar di KontribusiQ.",
            "Pastikan semua anggota sudah bergabung sebelum mulai membagi tugas agar nama mereka muncul di pilihan PIC.",
          ],
          tip: "Catatan: Hanya akun berstatus Mahasiswa aktif yang bisa ditambahkan ke proyek.",
        },
        {
          sim: "tugas",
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
          sim: "grafik",
          judul: "Pantau Grafik 40/20/40 & Aktivitas Tim",
          isi: "Gunakan tab Kontribusi dan tab Aktivitas untuk melihat keseimbangan beban kerja kelompok.",
          poin: [
            "Grafik perbandingan anggota menampilkan garis rata-rata kelompok sehingga ketimpangan langsung terlihat.",
            "Tab Aktivitas mencatat seluruh pengiriman progres, perubahan tugas, dan anggota bergabung secara kronologis.",
          ],
          tip: "Tip: Jika ada anggota yang tertinggal, segera komunikasikan sebelum deadline proyek tiba.",
        },
        {
          sim: "ekspor",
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
          sim: "kpi",
          judul: "Deteksi Dini dari Dashboard Dosen",
          isi: "Dashboard Dosen langsung merangkum total proyek, tugas selesai, kelompok yang perlu perhatian, dan aktivitas terbaru.",
          poin: [
            "Kartu Kelompok yang perlu perhatian menyorot proyek dengan tugas melewati deadline.",
            "Klik Tinjau kelompok untuk langsung melompat ke tab Kontribusi proyek tersebut.",
          ],
          tip: "Tip: Pemantauan berkala di tengah semester membantu mencegah ketimpangan kerja di minggu terakhir.",
        },
        {
          sim: "kalender",
          judul: "Jelajahi Daftar Proyek & Daftar Mahasiswa",
          isi: "Gunakan menu Daftar Proyek untuk memfilter kelompok (Berjalan, Ada keterlambatan, Selesai) dan Daftar Mahasiswa untuk melihat keikutsertaan tiap mahasiswa.",
          poin: [
            "Proyek yang tampil otomatis mengikuti mata kuliah yang Anda ampu.",
            "Klik nama mahasiswa untuk melihat daftar proyek tempat ia bergabung.",
          ],
          tip: "Tip: Tekan Ctrl+K untuk langsung mencari nama mahasiswa atau nama kelompok dari halaman mana saja.",
        },
        {
          sim: "grafik",
          judul: "Tinjau Grafik 40/20/40 & Peringatan Anomali",
          isi: "Buka detail proyek lalu tab Kontribusi untuk melihat grafik Donut 40/20/40 dan perbandingan seluruh anggota.",
          poin: [
            "Garis vertikal pada grafik menunjukkan rata-rata kontribusi kelompok.",
            "Lencana 'Perlu diperiksa' muncul otomatis bila selisih skor penilaian rekan mencapai 3 poin atau lebih (indikasi konflik/ketidaksepakatan tim).",
          ],
          tip: "Catatan: Skor 40/20/40 bersifat rekomendasi; dosen memiliki kewenangan penuh atas nilai akhir.",
        },
        {
          sim: "progres",
          judul: "Verifikasi Bukti Progres & Riwayat Aktivitas",
          isi: "Di tab Tugas dan tab Aktivitas, Anda dapat memeriksa catatan progres, tautan bukti, serta screenshot yang diunggah mahasiswa.",
          poin: [
            "Klik Detail pada tugas untuk melihat log progres berurutan beserta waktu pengiriman.",
            "Screenshot tersimpan aman dan hanya dapat diakses oleh anggota proyek, dosen pengampu, dan admin.",
          ],
          tip: "Tip: Gunakan bukti progres sebagai bahan klarifikasi bila terdapat lencana 'Perlu diperiksa'.",
        },
        {
          sim: "ekspor",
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
          sim: "admin-user",
          judul: "Kelola Pengguna & Tambah Akun Dosen",
          isi: "Buka menu Kelola Pengguna untuk melihat daftar Mahasiswa, Dosen, dan Admin serta membuat akun Dosen baru.",
          poin: [
            "Gunakan pencarian berdasarkan nama atau email serta filter peran.",
            "Anda dapat mengubah peran atau menonaktifkan akun yang sudah tidak aktif.",
          ],
          tip: "Catatan: Sistem otomatis memutus sesi aktif pengguna saat status dinonaktifkan atau peran diubah.",
        },
        {
          sim: "admin-ketua",
          judul: "Aturan Aman Pengalihan Ketua & Admin Terakhir",
          isi: "KontribusiQ mencegah proyek kehilangan ketua maupun sistem kehilangan admin terakhir.",
          poin: [
            "Jika mahasiswa yang masih menjadi satu-satunya Ketua di suatu proyek akan dipromosikan atau dinonaktifkan, sistem meminta pengalihan ketua pengganti secara atomik.",
            "Admin aktif terakhir tidak dapat diturunkan atau dinonaktifkan.",
          ],
          tip: "Tip: Riwayat tugas dan kontribusi lama tetap terjaga utuh saat pengalihan ketua dilakukan.",
        },
        {
          sim: "admin-map",
          judul: "Kelola Mata Kuliah & Pemetaan Proyek",
          isi: "Buka menu Kelola Mata Kuliah untuk menambah mata kuliah baru, menugaskan dosen pengampu, atau menonaktifkan mata kuliah lama.",
          poin: [
            "Di halaman Daftar Proyek, admin dapat memetakan proyek yang belum memiliki mata kuliah ke mata kuliah aktif.",
            "Begitu dipetakan, proyek otomatis masuk ke ruang pantau dosen pengampu mata kuliah tersebut.",
          ],
          tip: "Tip: Cek filter 'Belum dipetakan' di Daftar Proyek agar tidak ada proyek mahasiswa yang terlewat.",
        },
        {
          sim: "admin-akses",
          judul: "Tinjau Ringkasan Hak Akses",
          isi: "Buka menu Kelola Hak Akses untuk meninjau matriks kewenangan masing-masing peran (Mahasiswa, Ketua, Dosen, Admin).",
          poin: [
            "Pastikan pemisahan peran tetap terjaga — dosen dan admin bersifat pemantauan/administrasi, bukan pengubah tugas mahasiswa.",
          ],
          tip: "Tip: Gunakan Ctrl+K untuk berpindah cepat antar halaman administrasi.",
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
      "Pelajari setiap langkah khusus untuk peranmu, lalu klik tombol Coba Simulasi pada kartu mana saja untuk langsung berlatih dengan data contoh.";
  }

  // ---------- Modal Simulasi Interaktif ----------
  const simTitle = el("h2", {});
  const simBody = el("div", { class: "sim-body" });
  const simCloseTop = el("button", { type: "button", class: "icon-btn", "aria-label": "Tutup simulasi" }, UI.ikon("x"));
  const simCloseFoot = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Tutup simulasi");
  const simDialog = el(
    "dialog",
    { class: "sim-dialog", "aria-label": "Simulasi Interaktif Panduan" },
    el(
      "div",
      { class: "sim-head" },
      el("div", {}, el("span", { class: "sim-sandbox-tag" }, "Mode Simulasi · Data Latihan"), simTitle),
      simCloseTop
    ),
    simBody,
    el("div", { class: "sim-foot" }, el("span", {}, "Aman dicoba — tidak mengubah data asli akunmu."), simCloseFoot)
  );
  document.body.append(simDialog);
  simCloseTop.addEventListener("click", () => simDialog.close());
  simCloseFoot.addEventListener("click", () => simDialog.close());
  simDialog.addEventListener("click", (e) => {
    if (e.target === simDialog) simDialog.close();
  });

  function bangunSimulasi(jenis) {
    if (jenis === "kpi") {
      let selesai = 2;
      const total = 4;
      let telat = 1;
      const valTotal = el("strong", {}, String(total));
      const valSelesai = el("strong", {}, String(selesai));
      const valTelat = el("strong", {}, String(telat));
      const fb = el("div", { class: "sim-feedback" }, "Klik tombol di bawah untuk mensimulasikan saat 1 tugas terlambat berhasil diselesaikan.");
      const btn = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("check"), "Selesaikan 1 tugas terlambat");
      const reset = el("button", { type: "button", class: "btn btn-quiet btn-sm" }, "Reset");
      btn.addEventListener("click", () => {
        if (selesai >= total) return;
        selesai += 1;
        if (telat > 0) telat -= 1;
        valSelesai.textContent = String(selesai);
        valTelat.textContent = String(telat);
        fb.textContent =
          telat === 0
            ? "Bagus! Kartu Terlambat turun ke 0 dan peringatan pada Dashboard langsung menghilang."
            : `Progres meningkat: ${selesai} dari ${total} tugas selesai.`;
        if (selesai === total) btn.disabled = true;
      });
      reset.addEventListener("click", () => {
        selesai = 2;
        telat = 1;
        valSelesai.textContent = "2";
        valTelat.textContent = "1";
        btn.disabled = false;
        fb.textContent = "Simulasi direset ke kondisi awal.";
      });
      return el(
        "div",
        { class: "sim-stage" },
        el(
          "div",
          { class: "sim-kpis" },
          el("div", { class: "sim-kpi" }, el("small", {}, "Total Tugas"), valTotal),
          el("div", { class: "sim-kpi" }, el("small", {}, "Selesai"), valSelesai),
          el("div", { class: "sim-kpi" }, el("small", {}, "Terlambat"), valTelat)
        ),
        fb,
        el("div", { class: "sim-row" }, btn, reset)
      );
    }

    if (jenis === "kalender") {
      const hari = [
        { tgl: "12", label: "Sen", st: "late", teks: "Rancangan ERD — Terlambat 1 hari (progres 70%)." },
        { tgl: "13", label: "Sel", st: "soon", teks: "Integrasi API Login — Jatuh tempo besok (progres 85%)." },
        { tgl: "14", label: "Rab", st: "ok", teks: "Tidak ada deadline tugas di tanggal ini." },
        { tgl: "15", label: "Kam", st: "done", teks: "Setup Repository — Selesai 100% tepat waktu." },
        { tgl: "16", label: "Jum", st: "ok", teks: "Dokumentasi Endpoint — Terjadwal 4 hari lagi." },
        { tgl: "17", label: "Sab", st: "ok", teks: "Tidak ada deadline tugas di tanggal ini." },
        { tgl: "18", label: "Min", st: "ok", teks: "Review Presentasi Kelompok — Terjadwal 6 hari lagi." },
      ];
      let dipilih = 0;
      const detail = el("div", { class: "sim-feedback" }, hari[0].teks);
      const strip = el("div", { class: "sim-cal-strip" });
      function gambarStrip() {
        strip.replaceChildren(
          ...hari.map((h, i) => {
            const b = el(
              "button",
              { type: "button", class: "sim-cal-btn", "aria-pressed": String(i === dipilih) },
              el("small", {}, h.label),
              el("span", {}, h.tgl),
              el("span", { class: "sim-dot sim-dot-" + h.st, "aria-hidden": "true" })
            );
            b.addEventListener("click", () => {
              dipilih = i;
              detail.textContent = h.teks;
              gambarStrip();
            });
            return b;
          })
        );
      }
      gambarStrip();
      return el("div", { class: "sim-stage" }, strip, detail);
    }

    if (jenis === "progres") {
      const slider = el("input", { type: "range", min: "0", max: "100", step: "5", value: "60", "aria-label": "Persentase progres" });
      const labelPersen = el("strong", { class: "tnum" }, "60%");
      const catatan = el("input", { class: "input", type: "text", value: "Menyelesaikan endpoint API dan unit test" });
      let adaBukti = true;
      const btnBukti = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Lampiran: bukti-demo.png (Terpasang)");
      const fb = el("div", { class: "sim-feedback" }, "Geser persentase ke 100% lalu klik Kirim Progres untuk melihat efek selebrasi selesai!");
      const kirim = el("button", { type: "button", class: "btn btn-primary btn-sm" }, "Kirim Progres (Simulasi)");
      slider.addEventListener("input", () => {
        labelPersen.textContent = slider.value + "%";
      });
      btnBukti.addEventListener("click", () => {
        adaBukti = !adaBukti;
        btnBukti.textContent = adaBukti ? "Lampiran: bukti-demo.png (Terpasang)" : "Lampirkan screenshot contoh";
      });
      kirim.addEventListener("click", () => {
        const p = Number(slider.value);
        const note = catatan.value.trim() || "(tanpa catatan)";
        if (p === 100) {
          fb.textContent = `Tercatat 100% selesai dengan catatan "${note}"${adaBukti ? " + bukti gambar" : ""}. Status otomatis berubah menjadi Selesai!`;
          if (typeof UI.selebrasi === "function") UI.selebrasi("Simulasi: Tugas selesai 100%!");
        } else {
          fb.textContent = `Progres ${p}% tersimpan (${note})${adaBukti ? " + bukti gambar" : ""}. Status: Sedang dikerjakan.`;
          UI.toast(`Simulasi progres ${p}% tersimpan.`, "success");
        }
      });
      return el(
        "div",
        { class: "sim-stage" },
        el("div", { class: "sim-slider-wrap" }, el("div", { class: "sim-row" }, el("span", {}, "Persentase progres"), labelPersen), slider),
        catatan,
        el("div", { class: "sim-row" }, btnBukti, kirim),
        fb
      );
    }

    if (jenis === "nilai") {
      let skor = 4;
      let grup3 = true;
      const info = el("div", { class: "sim-feedback" });
      const bintangWrap = el("div", { class: "sim-stars", role: "group", "aria-label": "Simulasi bintang penilaian" });
      const toggleGrup = el("button", { type: "button", class: "btn btn-secondary btn-sm" });
      function gambarBintang() {
        bintangWrap.replaceChildren();
        for (let n = 1; n <= 5; n++) {
          const b = el("button", { type: "button", class: "sim-star" + (n <= skor ? " aktif" : ""), "aria-label": `Bintang ${n}` }, UI.ikon("star"));
          b.addEventListener("click", () => {
            skor = n;
            gambarBintang();
          });
          bintangWrap.append(b);
        }
        toggleGrup.textContent = grup3 ? "Mode: Kelompok 3 orang (Anonim ketat)" : "Mode: Kelompok 4+ orang";
        info.textContent = grup3
          ? `Kamu memberi ${skor}/5 untuk Raka (tersimpan anonim). Karena kelompok hanya 3 orang, rata-rata rekan disembunyikan bagi mahasiswa agar tidak bisa ditebak.`
          : `Kamu memberi ${skor}/5 untuk Raka (tersimpan anonim). Setelah minimal 2 penilai masuk, rata-rata tampil tanpa mengungkap nama penilai.`;
      }
      toggleGrup.addEventListener("click", () => {
        grup3 = !grup3;
        gambarBintang();
      });
      gambarBintang();
      return el(
        "div",
        { class: "sim-stage" },
        el("div", { class: "sim-row" }, el("strong", {}, "Nilai untuk Raka (Contoh)"), bintangWrap),
        toggleGrup,
        info
      );
    }

    if (jenis === "skor") {
      const sT = el("input", { type: "range", min: "0", max: "100", value: "90" });
      const sW = el("input", { type: "range", min: "0", max: "100", value: "80" });
      const sN = el("input", { type: "range", min: "0", max: "100", value: "85" });
      const vT = el("strong", { class: "tnum" }, "90");
      const vW = el("strong", { class: "tnum" }, "80");
      const vN = el("strong", { class: "tnum" }, "85");
      const totalEl = el("strong", { class: "tnum" }, "86");
      const barT = el("span", { class: "sim-bar-fill sim-bar-blue" });
      const barW = el("span", { class: "sim-bar-fill sim-bar-green" });
      const barN = el("span", { class: "sim-bar-fill sim-bar-amber" });
      function hitung() {
        const t = Number(sT.value);
        const w = Number(sW.value);
        const n = Number(sN.value);
        vT.textContent = String(t);
        vW.textContent = String(w);
        vN.textContent = String(n);
        const pT = t * 0.4;
        const pW = w * 0.2;
        const pN = n * 0.4;
        const tot = Math.round((pT + pW + pN) * 10) / 10;
        totalEl.textContent = `${tot} / 100`;
        barT.style.width = pT + "%";
        barW.style.width = pW + "%";
        barN.style.width = pN + "%";
      }
      sT.addEventListener("input", hitung);
      sW.addEventListener("input", hitung);
      sN.addEventListener("input", hitung);
      hitung();
      return el(
        "div",
        { class: "sim-stage" },
        el("div", { class: "sim-slider-wrap" }, el("div", { class: "sim-row" }, el("span", {}, "Tugas berbobot (40%)"), vT), sT),
        el("div", { class: "sim-slider-wrap" }, el("div", { class: "sim-row" }, el("span", {}, "Ketepatan waktu (20%)"), vW), sW),
        el("div", { class: "sim-slider-wrap" }, el("div", { class: "sim-row" }, el("span", {}, "Penilaian rekan (40%)"), vN), sN),
        el("div", { class: "sim-row" }, el("strong", {}, "Total Skor Rekomendasi"), totalEl),
        el("div", { class: "sim-bar-track" }, barT, barW, barN)
      );
    }

    if (jenis === "proyek" || jenis === "anggota") {
      const isAnggota = jenis === "anggota";
      const inp = el("input", {
        class: "input",
        type: isAnggota ? "email" : "text",
        placeholder: isAnggota ? "contoh: dina@kampus.ac.id" : "contoh: Sistem Antrean Klinik",
        value: isAnggota ? "dina@kampus.ac.id" : "Aplikasi Inventaris Lab",
      });
      const btn = el("button", { type: "button", class: "btn btn-primary btn-sm" }, isAnggota ? "Simulasikan Tambah Anggota" : "Simulasikan Buat Proyek");
      const fb = el("div", { class: "sim-feedback" }, "Ubah teks di atas lalu klik tombol untuk melihat hasil simulasi.");
      btn.addEventListener("click", () => {
        const val = inp.value.trim();
        if (!val) {
          fb.textContent = isAnggota ? "Email anggota wajib diisi." : "Nama proyek wajib diisi.";
          return;
        }
        fb.textContent = isAnggota
          ? `Simulasi berhasil: ${val} bergabung sebagai Anggota dan langsung muncul di daftar pilihan PIC tugas.`
          : `Simulasi berhasil: Proyek "${val}" dibuat! Kamu otomatis ditetapkan sebagai Ketua Kelompok.`;
      });
      return el("div", { class: "sim-stage" }, inp, btn, fb);
    }

    if (jenis === "tugas") {
      let progresMasuk = false;
      const pic = el("select", { class: "input", "aria-label": "Pilih PIC simulasi" },
        el("option", { value: "Raka" }, "PIC: Raka (Mahasiswa)"),
        el("option", { value: "Dina" }, "PIC: Dina (Mahasiswa)"),
        el("option", { value: "Budi" }, "PIC: Budi (Mahasiswa)"));
      const toggle = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Simulasikan PIC sudah kirim progres");
      const fb = el("div", { class: "sim-feedback" }, "Belum ada progres: Ketua masih bebas mengganti PIC tugas ini.");
      toggle.addEventListener("click", () => {
        progresMasuk = !progresMasuk;
        pic.disabled = progresMasuk;
        toggle.textContent = progresMasuk ? "Reset (belum ada progres)" : "Simulasikan PIC sudah kirim progres";
        fb.textContent = progresMasuk
          ? `PIC (${pic.value}) sekarang TERKUNCI karena progres sudah tercatat — mencegah riwayat kontribusi tertukar.`
          : "Belum ada progres: Ketua masih bebas mengganti PIC tugas ini.";
      });
      return el("div", { class: "sim-stage" }, pic, toggle, fb);
    }

    if (jenis === "grafik") {
      let anomali = false;
      const b1 = el("span", { class: "sim-bar-fill sim-bar-blue" });
      const b2 = el("span", { class: "sim-bar-fill sim-bar-amber" });
      b1.style.width = "88%";
      b2.style.width = "62%";
      const badgeWarn = el("span", { class: "badge badge-warning", hidden: "" }, "Perlu diperiksa");
      const btn = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, "Simulasikan selisih penilaian ≥ 3");
      const fb = el("div", { class: "sim-feedback" }, "Kondisi normal: tidak ada selisih ekstrem pada penilaian rekan.");
      btn.addEventListener("click", () => {
        anomali = !anomali;
        badgeWarn.hidden = !anomali;
        btn.textContent = anomali ? "Kembalikan ke kondisi normal" : "Simulasikan selisih penilaian ≥ 3";
        fb.textContent = anomali
          ? "Lencana 'Perlu diperiksa' muncul otomatis karena salah satu rekan memberi bintang 1 dan rekan lain memberi bintang 5 (selisih ≥ 3)."
          : "Kondisi normal: tidak ada selisih ekstrem pada penilaian rekan.";
      });
      return el(
        "div",
        { class: "sim-stage" },
        el("div", { class: "sim-row" }, el("strong", {}, "Raka (Ketua)"), el("span", { class: "tnum" }, "88")),
        el("div", { class: "sim-bar-track" }, b1),
        el("div", { class: "sim-row" }, el("span", {}, el("strong", {}, "Dina "), badgeWarn), el("span", { class: "tnum" }, "62")),
        el("div", { class: "sim-bar-track" }, b2),
        btn,
        fb
      );
    }

    if (jenis === "ekspor") {
      const fb = el("div", { class: "sim-feedback" }, "Pilih format untuk mensimulasikan unduhan laporan kontribusi.");
      const pdf = el("button", { type: "button", class: "btn btn-primary btn-sm" }, UI.ikon("download"), "Simulasi Unduh PDF");
      const xls = el("button", { type: "button", class: "btn btn-secondary btn-sm" }, UI.ikon("download"), "Simulasi Unduh Excel");
      pdf.addEventListener("click", () => {
        fb.textContent = "PDF siap: berisi ringkasan proyek, skor 40/20/40 per anggota, daftar tugas, dan catatan anonimitas.";
        UI.toast("Simulasi unduh laporan-kontribusi.pdf berhasil.", "success");
      });
      xls.addEventListener("click", () => {
        fb.textContent = "Excel (.xlsx) siap: berisi lembar Ringkasan, Kontribusi, Tugas, dan Aktivitas yang aman dari formula injection.";
        UI.toast("Simulasi unduh laporan-kontribusi.xlsx berhasil.", "success");
      });
      return el("div", { class: "sim-stage" }, el("div", { class: "sim-row" }, pdf, xls), fb);
    }

    if (jenis === "admin-user" || jenis === "admin-ketua") {
      let pilihPengganti = false;
      const pengganti = el("select", { class: "input", hidden: "" },
        el("option", { value: "Dina" }, "Pengganti Ketua: Dina (Mahasiswa aktif)"),
        el("option", { value: "Budi" }, "Pengganti Ketua: Budi (Mahasiswa aktif)"));
      const btn = el("button", { type: "button", class: "btn btn-primary btn-sm" }, "Simulasikan Promosi / Nonaktif Ketua");
      const fb = el("div", { class: "sim-feedback" }, "Raka saat ini adalah satu-satunya Ketua di Proyek RPL-04. Klik tombol untuk melihat penjagaan sistem.");
      btn.addEventListener("click", () => {
        if (!pilihPengganti) {
          pilihPengganti = true;
          pengganti.hidden = false;
          btn.textContent = "Konfirmasi Pengalihan Ketua Atomik";
          fb.textContent = "Sistem memblokir perubahan langsung (409) dan meminta kamu memilih mahasiswa pengganti Ketua terlebih dahulu.";
        } else {
          pilihPengganti = false;
          pengganti.hidden = true;
          btn.textContent = "Simulasikan Promosi / Nonaktif Ketua";
          fb.textContent = `Berhasil! ${pengganti.value} kini menjadi Ketua Proyek RPL-04, sesi lama Raka diputus otomatis, dan riwayat tugas tetap utuh.`;
        }
      });
      return el("div", { class: "sim-stage" }, pengganti, btn, fb);
    }

    // admin-map / admin-akses
    const sel = el("select", { class: "input" },
      el("option", { value: "" }, "Belum dipetakan (semua dosen)"),
      el("option", { value: "IF301 — Rekayasa Perangkat Lunak (Dr. Andi)" }, "IF301 — Rekayasa Perangkat Lunak (Dr. Andi)"),
      el("option", { value: "IF305 — Basis Data Lanjut (Bu Sari)" }, "IF305 — Basis Data Lanjut (Bu Sari)"));
    const fb = el("div", { class: "sim-feedback" }, "Pilih mata kuliah di atas untuk mensimulasikan pemetaan proyek ke ruang pantau dosen pengampu.");
    sel.addEventListener("change", () => {
      fb.textContent = sel.value
        ? `Proyek terpetakan ke ${sel.value}. Hanya dosen pengampu terkait (dan admin) yang kini memantau proyek ini.`
        : "Proyek kembali ke status Belum dipetakan.";
    });
    return el("div", { class: "sim-stage" }, sel, fb);
  }

  function bukaSimulasi(step) {
    simTitle.textContent = step.judul;
    simBody.replaceChildren(el("p", { class: "sim-desc" }, step.isi), bangunSimulasi(step.sim));
    if (typeof simDialog.showModal === "function" && !simDialog.open) {
      simDialog.showModal();
    }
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
          "button",
          { type: "button", class: "btn btn-secondary btn-sm guide-sim-btn" },
          UI.ikon("eye"),
          "Coba Simulasi"
        );
        btnSim.addEventListener("click", () => bukaSimulasi(s));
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
