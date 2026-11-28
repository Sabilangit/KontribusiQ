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
          hero: "Q",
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
          target: ".cmd-trigger",
          judul: "Pencarian Cepat & Mode Gelap",
          isi: "Tekan Ctrl+K (atau ⌘K) kapan saja untuk mencari mahasiswa atau proyek secara instan, dan gunakan ikon bulan di sampingnya untuk ganti tema.",
        },
      ];
    }

    if (peran === "admin") {
      return [
        {
          badge: "Panduan Admin",
          hero: "Q",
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
          target: ".cmd-trigger",
          judul: "Lompat Cepat dengan Ctrl+K",
          isi: "Tekan Ctrl+K kapan saja untuk berpindah halaman, mencari pengguna/proyek, atau mengganti tema Editorial Night.",
        },
      ];
    }

    const labelPeran = peran === "ketua" ? "Panduan Ketua" : "Panduan Mahasiswa";
    return [
      {
        badge: labelPeran,
        hero: "Q",
        judul: `Selamat datang, ${namaDepan}!`,
        isi: "Di KontribusiQ, setiap kerja kelompok tercatat rapi dengan bukti progres dan penilaian rekan yang anonim supaya kontribusi tiap anggota terlihat adil.",
        chips: ["40% Tugas Berbobot", "20% Ketepatan Waktu", "40% Penilaian Rekan"],
      },
      {
        badge: "Navigasi",
        target: ".sidebar",
        judul: "Menu Utama & Mini-Kalender",
        isi: "Buka Proyek Saya untuk melihat kelompokmu, atau Tugas Saya untuk melihat jadwal deadline dalam bentuk Mini-Kalender interaktif.",
      },
      {
        badge: "Ringkasan",
        target: ".kpis",
        judul: "Pantau Beban Kerjamu",
        isi: "Kartu angka ini merangkum proyek aktif, tugas yang menjadi tanggung jawabmu (PIC), tugas selesai, dan peringatan keterlambatan.",
      },
      {
        badge: "Kolaborasi",
        target: "#btnProyekBaru",
        fallbackTarget: "#daftarProyek",
        judul: "Buat Proyek atau Catat Progres",
        isi: "Klik Proyek baru untuk membentuk kelompok (kamu otomatis jadi Ketua), atau pilih proyek di tabel untuk melapor progres + bukti dan menilai rekan secara anonim.",
      },
      {
        badge: "Tips Cepat",
        target: ".cmd-trigger",
        judul: "Ctrl+K & Mode Editorial Night",
        isi: "Tekan Ctrl+K (atau ⌘K) untuk lompat cepat ke proyek/tugas mana saja, dan coba tombol bulan di sebelahnya untuk tema gelap!",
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

  function posisikanKartu(card, rect) {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    if (vw <= 639) return; // Mobile memakai bottom sheet via CSS.

    const pad = 16;
    const cw = Math.min(400, vw - pad * 2);
    const ch = Math.min(vh - pad * 2, card.offsetHeight || 260);
    const clampLeft = (x) => Math.max(pad, Math.min(vw - cw - pad, x));
    const clampTop = (y) => Math.max(pad, Math.min(vh - ch - pad, y));

    if (!rect) {
      card.style.left = `${Math.round(clampLeft((vw - cw) / 2))}px`;
      card.style.top = `${Math.round(clampTop((vh - ch) / 2))}px`;
      return;
    }

    // Pilih sisi terbaik: kanan -> bawah -> atas -> kiri -> tengah.
    let left = rect.right + 18;
    let top = rect.top;

    if (left + cw > vw - pad) {
      left = clampLeft(rect.left);
      if (rect.bottom + 18 + ch <= vh - pad) {
        top = rect.bottom + 18;
      } else if (rect.top - 18 - ch >= pad) {
        top = rect.top - 18 - ch;
      } else if (rect.left - 18 - cw >= pad) {
        left = rect.left - 18 - cw;
        top = clampTop(rect.top);
      } else {
        left = clampLeft((vw - cw) / 2);
        top = clampTop((vh - ch) / 2);
      }
    } else {
      top = clampTop(rect.top);
    }

    card.style.left = `${Math.round(clampLeft(left))}px`;
    card.style.top = `${Math.round(clampTop(top))}px`;
  }

  function mulai(user, { paksa = false } = {}) {
    if (!user || aktifLayer) return;
    if (!paksa && sudahSelesai(user)) return;

    const langkah = buatLangkah(user);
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
      tandaiSelesai(user);
      window.removeEventListener("resize", sinkronPosisi);
      window.removeEventListener("scroll", sinkronPosisi);
      document.removeEventListener("keydown", onKey);
      if (aktifLayer) {
        aktifLayer.remove();
        aktifLayer = null;
      }
      if (selesaiPenuh && typeof UI !== "undefined" && typeof UI.selebrasi === "function") {
        UI.selebrasi("Panduan selesai! Selamat berkontribusi di KontribusiQ.");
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
        backdrop.hidden = true;
        spot.hidden = false;
        spot.style.top = `${Math.max(4, rect.top - pad)}px`;
        spot.style.left = `${Math.max(4, rect.left - pad)}px`;
        spot.style.width = `${Math.min(window.innerWidth - 8, rect.width + pad * 2)}px`;
        spot.style.height = `${Math.min(window.innerHeight - 8, rect.height + pad * 2)}px`;
        posisikanKartu(card, rect);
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
        if (target && typeof target.scrollIntoView === "function") {
          target.scrollIntoView({ behavior: "auto", block: "center", inline: "nearest" });
        }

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
        btnClose.append(typeof UI !== "undefined" && UI.ikon ? UI.ikon("x") : "×");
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
        btnLewati.textContent = "Lewati";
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
        btnLanjut.textContent = akhir ? "Mulai Sekarang" : "Lanjut";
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
          const mark = document.createElement("div");
          mark.className = "tour-hero-mark";
          mark.setAttribute("aria-hidden", "true");
          mark.textContent = step.hero;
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
        if (idx === 0 || akhir) {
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

  function otomatis(user) {
    if (!user) return;
    const params = new URLSearchParams(location.search);
    const paksa = params.get("tour") === "1";
    if (!paksa && sudahSelesai(user)) return;
    if (paksa && typeof history.replaceState === "function") {
      params.delete("tour");
      const qs = params.toString();
      history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
    }
    setTimeout(() => mulai(user, { paksa }), 550);
  }

  window.Tour = { mulai, otomatis };
})();
