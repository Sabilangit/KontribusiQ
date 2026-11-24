/* Shell aplikasi: sidebar + header.
   Dipakai: const user = await Topbar.pasang({ aktif: "dashboard", konteks: ["Semua proyek", "Mahasiswa"] }); */
(() => {
  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", ketua: "Ketua", admin: "Admin" };
  const LABEL_RUANG = { mahasiswa: "Ruang mahasiswa", dosen: "Dosen pengampu", admin: "Administrasi" };
  const KONTEKS_AWAL = {
    mahasiswa: ["Semua proyek", "Mahasiswa"],
    dosen: ["Semua proyek", "Akses pemantauan"],
    admin: ["Administrasi sistem", "Data pengguna"],
  };
  const DASH = { kunci: "dashboard", href: "/dashboard.html", ikon: "layout-dashboard" };
  const MENU = {
    mahasiswa: [
      { ...DASH, teks: "Dashboard" },
      { kunci: "proyek", teks: "Proyek Saya", href: "/proyek-saya.html", ikon: "folder" },
      { kunci: "tugas", teks: "Tugas Saya", href: "/tugas-saya.html", ikon: "check-square" },
      { kunci: "profil", teks: "Profil Saya", href: "/profil.html", ikon: "user" },
      { kunci: "notifikasi", teks: "Notifikasi", href: "/notifikasi.html", ikon: "bell" },
    ],
    dosen: [
      { ...DASH, teks: "Dashboard" },
      { kunci: "proyek", teks: "Daftar Proyek", href: "/daftar-proyek.html", ikon: "folder" },
      { kunci: "laporan", teks: "Laporan Kontribusi", href: "/laporan.html", ikon: "file-text" },
      { kunci: "profil", teks: "Profil Saya", href: "/profil.html", ikon: "user" },
    ],
    admin: [
      { ...DASH, teks: "Dashboard Admin" },
      { kunci: "admin", teks: "Kelola Pengguna", href: "/admin.html", ikon: "users" },
      { kunci: "mata-kuliah", teks: "Mata Kuliah", href: "/mata-kuliah.html", ikon: "book-open" },
      { kunci: "hak-akses", teks: "Hak Akses", href: "/hak-akses.html", ikon: "shield" },
      { kunci: "proyek", teks: "Daftar Proyek", href: "/daftar-proyek.html", ikon: "folder" },
      { kunci: "profil", teks: "Profil Admin", href: "/profil.html", ikon: "user" },
    ],
  };

  let judulEl = null;
  let subEl = null;
  let hitungEl = null;
  let belEl = null;
  let cacheDash = null;

  function h(tag, attrs = {}, ...anak) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (k === "class") e.className = v;
      else e.setAttribute(k, v);
    }
    for (const a of anak) if (a) e.append(a);
    return e;
  }

  function inisial(nama) {
    const b = nama.trim().split(/\s+/).filter(Boolean);
    return ((b[0] || "?").charAt(0) + (b[1] || "").charAt(0)).toUpperCase();
  }

  // Data dashboard dipakai bersama (lencana lonceng dan halaman dashboard), jadi cukup satu permintaan.
  function dashboard(paksa = false) {
    if (!cacheDash || paksa) {
      cacheDash = fetch("/api/dashboard").then(async (res) => {
        if (res.status === 401) {
          location.href = "/masuk.html?lanjut=1";
          return new Promise(() => {});
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || "Dashboard gagal dimuat.");
        return data;
      });
    }
    return cacheDash;
  }

  function setPengingat(n) {
    if (!belEl || !hitungEl) return;
    hitungEl.textContent = n > 99 ? "99+" : String(n);
    hitungEl.hidden = n <= 0;
    belEl.setAttribute("aria-label", n > 0 ? `Pengingat, ${n} perlu perhatian` : "Pengingat");
  }

  function setKonteks(a, b) {
    if (judulEl) judulEl.textContent = a;
    if (subEl) subEl.textContent = b;
  }

  function buat(user, aktif, konteks) {
    const brand = h("a", { class: "brand", href: "/dashboard.html", "aria-label": "KontribusiQ, ke dashboard" },
      h("span", { class: "brand-mark", "aria-hidden": "true" }, "Q"),
      h("span", { class: "brand-text" }, "Kontribusi", h("span", { class: "brand-q" }, "Q")));

    const links = MENU[user.role].map((m) => {
      const a = h("a", { class: "side-link", href: m.href }, UI.ikon(m.ikon), m.teks);
      if (m.kunci === aktif) a.setAttribute("aria-current", "page");
      return a;
    });
    const tutup = h("button", { class: "icon-btn side-close", type: "button", "aria-label": "Tutup menu" }, UI.ikon("x"));
    const keluarSide = h("button", { class: "side-link side-logout", type: "button" }, UI.ikon("log-out"), "Keluar");

    const sidebar = h("aside", { class: "sidebar", id: "sidebar", "aria-label": "Menu utama" },
      h("div", { class: "sidebar-top" }, brand, tutup),
      h("p", { class: "sidebar-label" }, LABEL_RUANG[user.role] || ""),
      h("nav", { class: "side-nav", "aria-label": "Navigasi utama" }, ...links),
      h("div", { class: "sidebar-bottom" },
        keluarSide,
        h("div", { class: "side-user" },
          h("span", { class: "avatar", "aria-hidden": "true" }, inisial(user.nama)),
          h("div", {}, h("strong", {}, user.nama), h("span", { class: "peran" }, LABEL_PERAN[user.role] || user.role)))));

    // Header
    const [kj, ks] = konteks || KONTEKS_AWAL[user.role] || ["", ""];
    judulEl = h("strong", {}, kj);
    subEl = h("span", {}, ks);
    const menuBtn = h("button", {
      class: "icon-link menu-btn", type: "button", "aria-label": "Buka menu",
      "aria-controls": "sidebar", "aria-expanded": "false",
    }, UI.ikon("menu"));
    const kiri = h("div", { class: "appbar-kiri" },
      menuBtn,
      h("div", { class: "appbar-konteks" }, judulEl, h("span", { "aria-hidden": "true" }, "/"), subEl));

    const aksi = h("div", { class: "appbar-aksi" });
    const pencarian = h("div", { class: "app-search" },
      h("label", { class: "sr-only", for: "pencarianGlobal" }, "Cari dalam aplikasi"),
      h("input", { class: "app-search-input", id: "pencarianGlobal", type: "search", placeholder: "Cari...", autocomplete: "off" }),
      h("div", { class: "app-search-results", id: "hasilPencarian", hidden: "" }));
    const inputCari = pencarian.querySelector("input");
    const hasilCari = pencarian.querySelector(".app-search-results");
    let timerCari = null;
    async function cariGlobal() {
      const q = inputCari.value.trim();
      if (!q) {
        hasilCari.hidden = true;
        hasilCari.replaceChildren();
        return;
      }
      try {
        const data = await fetch(`/api/search?q=${encodeURIComponent(q)}`).then(async (res) => {
          const body = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(body.error || "Pencarian gagal.");
          return body;
        });
        hasilCari.hidden = false;
        if (!data.results.length) {
          hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, "Tidak ada hasil."));
          return;
        }
        hasilCari.replaceChildren(...data.results.map((item) =>
          h("a", { class: "app-search-result", href: item.href },
            h("span", { class: "app-search-type" }, item.type),
            h("strong", {}, item.label),
            h("small", {}, item.detail))));
      } catch (error) {
        hasilCari.hidden = false;
        hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, error.message));
      }
    }
    inputCari.addEventListener("input", () => {
      clearTimeout(timerCari);
      timerCari = setTimeout(cariGlobal, 250);
    });
    inputCari.addEventListener("keydown", (event) => {
      if (event.key === "Escape") {
        inputCari.value = "";
        hasilCari.hidden = true;
        inputCari.blur();
      }
    });
    document.addEventListener("click", (event) => {
      if (!event.target.closest(".app-search")) hasilCari.hidden = true;
    });
    aksi.append(pencarian);
    hitungEl = null;
    belEl = null;
    if (user.role === "mahasiswa") {
      hitungEl = h("span", { class: "count", hidden: "" }, "0");
      belEl = h("a", { class: "icon-link", href: "/notifikasi.html", "aria-label": "Pengingat" }, UI.ikon("bell"), hitungEl);
      aksi.append(belEl);
    }

    // Menu akun (pola disclosure)
    const tombolAkun = h("button", {
      class: "user-btn", type: "button", "aria-expanded": "false", "aria-controls": "menuPengguna",
    },
      h("span", { class: "avatar", "aria-hidden": "true" }, inisial(user.nama)),
      h("span", { class: "user-name" }, "Akun saya"),
      UI.ikon("chevron-down"));
    const keluarMenu = h("button", { class: "menu-item", type: "button" }, UI.ikon("log-out"), "Keluar");
    const profilMenu = h("a", { class: "menu-item", href: "/profil.html" }, UI.ikon("user"), "Profil Saya");
    const passwordMenu = h("a", { class: "menu-item", href: "/profil.html#password" }, UI.ikon("lock"), "Ubah Password");
    const panelAkun = h("div", { class: "menu", id: "menuPengguna", hidden: "" },
      h("div", { class: "menu-info" },
        h("strong", {}, user.nama),
        h("span", {}, (LABEL_PERAN[user.role] || user.role) + " · " + user.email)),
      profilMenu,
      passwordMenu,
      keluarMenu);
    aksi.append(h("div", { class: "user-menu" }, tombolAkun, panelAkun));

    const appbar = h("header", { class: "appbar" }, kiri, aksi);
    const scrim = h("div", { class: "scrim", hidden: "" });

    // Perilaku laci (HP/tablet) dan menu akun
    const mq = window.matchMedia("(min-width: 1024px)");
    let buka = false;
    function sinkron() {
      if (mq.matches) {
        buka = false;
        sidebar.removeAttribute("data-open");
        sidebar.inert = false;
        scrim.hidden = true;
        document.body.classList.remove("no-scroll");
      } else {
        sidebar.setAttribute("data-open", String(buka));
        sidebar.inert = !buka;
        scrim.hidden = !buka;
        document.body.classList.toggle("no-scroll", buka);
      }
      menuBtn.setAttribute("aria-expanded", String(buka));
    }
    function atur(b, kembaliFokus) {
      buka = b;
      sinkron();
      if (b) tutup.focus();
      else if (kembaliFokus) menuBtn.focus();
    }
    menuBtn.addEventListener("click", () => atur(!buka, true));
    tutup.addEventListener("click", () => atur(false, true));
    scrim.addEventListener("click", () => atur(false, true));
    sidebar.addEventListener("click", (e) => {
      if (e.target.closest("a") && !mq.matches) atur(false, false);
    });
    mq.addEventListener("change", sinkron);

    const akunTerbuka = () => tombolAkun.getAttribute("aria-expanded") === "true";
    function aturAkun(b) {
      tombolAkun.setAttribute("aria-expanded", String(b));
      panelAkun.hidden = !b;
    }
    tombolAkun.addEventListener("click", () => aturAkun(!akunTerbuka()));
    document.addEventListener("click", (e) => {
      if (akunTerbuka() && !e.target.closest(".user-menu")) aturAkun(false);
    });
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (akunTerbuka()) {
        aturAkun(false);
        tombolAkun.focus();
      } else if (buka) {
        atur(false, true);
      }
    });

    async function keluar(tombol) {
      UI.sibuk(tombol, true);
      try {
        await fetch("/api/logout", { method: "POST" });
      } finally {
        location.href = "/";
      }
    }
    keluarSide.addEventListener("click", () => keluar(keluarSide));
    keluarMenu.addEventListener("click", () => keluar(keluarMenu));

    sinkron();
    return { sidebar, appbar, scrim };
  }

  async function pasang({ aktif, konteks } = {}) {
    const wadah = document.getElementById("topbar");
    const res = await fetch("/api/me");
    if (res.status === 401) {
      location.href = "/masuk.html?lanjut=1";
      return new Promise(() => {});
    }
    if (!res.ok) throw new Error("Gagal memuat akun.");
    const { user } = await res.json();

    document.body.classList.add("app-shell");
    const { sidebar, appbar, scrim } = buat(user, aktif, konteks);
    wadah.replaceWith(sidebar, appbar, scrim);

    if (user.role === "mahasiswa") {
      dashboard().then((d) => setPengingat(d.notifikasi.length)).catch(() => {});
    }
    return user;
  }

  window.Topbar = { pasang, setKonteks, setPengingat, dashboard };
})();