/* Shell aplikasi: sidebar + header.
   Dipakai: const user = await Topbar.pasang({ aktif: "dashboard", konteks: ["Semua proyek", "Mahasiswa"] }); */
(() => {
  const LABEL_PERAN = { mahasiswa: "Mahasiswa", dosen: "Dosen", ketua: "Ketua", admin: "Admin" };
  const LABEL_RUANG = {
    mahasiswa: "Ruang mahasiswa",
    ketua: "Ruang Ketua / Mahasiswa · Ketua proyek",
    dosen: "Dosen pengampu",
    admin: "Administrasi sistem",
  };
  const KONTEKS_AWAL = {
    mahasiswa: ["Semua proyek", "Mahasiswa"],
    ketua: ["Proyek yang dikelola", "Ketua proyek"],
    dosen: ["Semua proyek", "Akses pemantauan"],
    admin: ["Administrasi sistem", "Data pengguna"],
  };
  const DASH = { kunci: "dashboard", href: "/dashboard.html", ikon: "layout-dashboard" };
  const PROFIL = {
    kunci: "profil",
    teks: "Profil Saya",
    href: "/profil.html",
    ikon: "user",
    submenu: [
      { teks: "Informasi Profil", href: "/profil.html" },
      { teks: "Pengaturan Akun", href: "/profil.html#password" },
    ],
  };
  const PROFIL_ADMIN = {
    ...PROFIL,
    teks: "Profil Admin",
  };
  const tujuanProyek = (mode, tab, action, filter) => {
    const params = new URLSearchParams();
    if (mode === "ketua") params.set("peran", "ketua");
    if (tab) params.set("focus", tab);
    if (action) params.set("action", action);
    if (filter) params.set("filter", filter);
    return "/proyek-saya.html?" + params.toString();
  };
  const tujuanDosen = (tab, action, filter, status) => {
    const params = new URLSearchParams();
    if (status) params.set("status", status);
    if (tab) params.set("focus", tab);
    if (action) params.set("action", action);
    if (filter) params.set("filter", filter);
    return "/daftar-proyek.html?" + params.toString();
  };
  const LOG_PROGRESS = {
    kunci: "log-progress", teks: "Log Progress", href: tujuanProyek("mahasiswa", "tugas", "progress"), ikon: "file-text",
    submenu: [
      { teks: "Tambah Log Progress", href: tujuanProyek("mahasiswa", "tugas", "progress"), query: ["action", "progress"] },
      { teks: "Riwayat Log", href: tujuanProyek("mahasiswa", "tugas", "logs"), query: ["action", "logs"] },
      { teks: "Bukti Progress", href: tujuanProyek("mahasiswa", "tugas", "resources"), query: ["action", "resources"] },
    ],
  };
  const PEER_RATING = {
    kunci: "peer-rating", teks: "Peer Rating", href: tujuanProyek("mahasiswa", "penilaian"), ikon: "star",
    submenu: [
      { teks: "Beri Penilaian", href: tujuanProyek("mahasiswa", "penilaian") },
      { teks: "Riwayat Penilaian", href: tujuanProyek("mahasiswa", "penilaian") },
    ],
  };
  const CONTRIBUTION = {
    kunci: "kontribusi", teks: "Kontribusi Saya", href: tujuanProyek("mahasiswa", "kontribusi"), ikon: "bar-chart-2",
    submenu: [
      { teks: "Ringkasan Kontribusi", href: tujuanProyek("mahasiswa", "kontribusi") },
      { teks: "Detail Skor", href: tujuanProyek("mahasiswa", "kontribusi") },
    ],
  };
  const MENU = {
    mahasiswa: [
      { ...DASH, teks: "Dashboard" },
      {
        kunci: "proyek", teks: "Proyek Saya", href: "/proyek-saya.html", ikon: "folder-kanban",
        submenu: [
          { teks: "Semua Proyek", href: "/proyek-saya.html" },
          { teks: "Proyek Aktif", href: "/proyek-saya.html?status=berjalan", query: ["status", "berjalan"] },
          { teks: "Anggota Kelompok", href: tujuanProyek("mahasiswa", "anggota"), query: ["focus", "anggota"] },
          { teks: "Resource Proyek", tersedia: false, alasan: "Penyimpanan dokumen bersama belum tersedia; file bukti hanya melekat pada log progress." },
        ],
      },
      {
        kunci: "tugas", teks: "Tugas Saya", href: "/tugas-saya.html", ikon: "clipboard-check",
        submenu: [
          { teks: "Semua Tugas", href: "/tugas-saya.html" },
          { teks: "Tugas Belum Dikerjakan", href: "/tugas-saya.html?filter=belum_dimulai", query: ["filter", "belum_dimulai"] },
          { teks: "Sedang Dikerjakan", href: "/tugas-saya.html?filter=sedang_dikerjakan", query: ["filter", "sedang_dikerjakan"] },
          { teks: "Tugas Selesai", href: "/tugas-saya.html?filter=selesai", query: ["filter", "selesai"] },
          { teks: "Tugas Terlambat", href: "/tugas-saya.html?filter=terlambat", query: ["filter", "terlambat"] },
          { teks: "Menunggu Verifikasi", tersedia: false, alasan: "Status verifikasi belum ada pada model tugas. Tugas selesai saat progres mencapai 100%." },
        ],
      },
      LOG_PROGRESS,
      PEER_RATING,
      CONTRIBUTION,
      { kunci: "notifikasi", teks: "Notifikasi", href: "/notifikasi.html", ikon: "bell" },
      PROFIL,
    ],
    ketua: [
      { ...DASH, teks: "Dashboard" },
      {
        kunci: "proyek", teks: "Proyek Saya", href: "/proyek-saya.html", ikon: "folder-kanban",
        submenu: [
          { teks: "Semua Proyek", href: "/proyek-saya.html" },
          { teks: "Proyek yang Dikelola", href: "/proyek-saya.html?peran=ketua", query: ["peran", "ketua"] },
          { teks: "Detail Proyek", href: tujuanProyek("ketua", "tugas"), query: ["focus", "tugas"] },
        ],
      },
      {
        kunci: "kelompok", teks: "Kelola Kelompok", href: tujuanProyek("ketua", "anggota"), ikon: "users",
        submenu: [
          { teks: "Daftar Anggota", href: tujuanProyek("ketua", "anggota"), query: ["focus", "anggota"] },
          { teks: "Undang Anggota", href: tujuanProyek("ketua", "anggota", "invite"), query: ["action", "invite"] },
          { teks: "Pembagian PIC", href: tujuanProyek("ketua", "tugas"), query: ["focus", "tugas"] },
          { teks: "Tanggung Jawab Anggota", href: tujuanProyek("ketua", "tugas"), query: ["focus", "tugas"] },
        ],
      },
      {
        kunci: "manajemen-tugas", teks: "Manajemen Tugas", href: tujuanProyek("ketua", "tugas"), ikon: "clipboard-list",
        submenu: [
          { teks: "Semua Tugas", href: tujuanProyek("ketua", "tugas"), query: ["focus", "tugas"] },
          { teks: "Buat Tugas", href: tujuanProyek("ketua", "tugas", "add-task"), query: ["action", "add-task"] },
          { teks: "Tugas Berjalan", href: tujuanProyek("ketua", "tugas", null, "sedang_dikerjakan"), query: ["filter", "sedang_dikerjakan"] },
          { teks: "Tugas Selesai", href: tujuanProyek("ketua", "tugas", null, "selesai"), query: ["filter", "selesai"] },
          { teks: "Tugas Terlambat", href: tujuanProyek("ketua", "tugas", null, "terlambat"), query: ["filter", "terlambat"] },
        ],
      },
      {
        kunci: "monitoring", teks: "Monitoring", href: tujuanProyek("ketua", "tugas"), ikon: "bar-chart-2",
        submenu: [
          { teks: "Ringkasan Progress", href: tujuanProyek("ketua", "tugas"), query: ["focus", "tugas"] },
          { teks: "Progress Anggota", href: tujuanProyek("ketua", "kontribusi"), query: ["focus", "kontribusi"] },
          { teks: "Tugas Perlu Perhatian", href: tujuanProyek("ketua", "tugas", null, "terlambat"), query: ["filter", "terlambat"] },
        ],
      },
      {
        kunci: "riwayat", teks: "Riwayat Perubahan", href: tujuanProyek("ketua", "tugas", "history"), ikon: "history",
        submenu: [
          { teks: "Riwayat Tugas", href: tujuanProyek("ketua", "tugas", "history"), query: ["action", "history"] },
          { teks: "Perubahan PIC", href: tujuanProyek("ketua", "tugas", "history"), query: ["action", "history"] },
          { teks: "Aktivitas Kelompok", href: tujuanProyek("ketua", "aktivitas"), query: ["focus", "aktivitas"] },
        ],
      },
      {
        kunci: "tugas", teks: "Tugas Saya", href: "/tugas-saya.html", ikon: "clipboard-check",
        submenu: [
          { teks: "Semua Tugas", href: "/tugas-saya.html" },
          { teks: "Tugas Aktif", href: "/tugas-saya.html?filter=sedang_dikerjakan", query: ["filter", "sedang_dikerjakan"] },
          { teks: "Tugas Selesai", href: "/tugas-saya.html?filter=selesai", query: ["filter", "selesai"] },
        ],
      },
      LOG_PROGRESS,
      PEER_RATING,
      CONTRIBUTION,
      {
        kunci: "laporan", teks: "Laporan Kontribusi", href: tujuanProyek("ketua", "kontribusi"), ikon: "file-chart",
        submenu: [
          { teks: "Ringkasan Laporan", href: tujuanProyek("ketua", "kontribusi"), query: ["focus", "kontribusi"] },
          { teks: "Detail Kontribusi Anggota", href: tujuanProyek("ketua", "kontribusi"), query: ["focus", "kontribusi"] },
        ],
      },
      { kunci: "notifikasi", teks: "Notifikasi", href: "/notifikasi.html", ikon: "bell" },
      PROFIL,
    ],
    dosen: [
      { ...DASH, teks: "Dashboard" },
      {
        kunci: "proyek", teks: "Daftar Proyek", href: "/daftar-proyek.html", ikon: "folder-kanban",
        submenu: [
          { teks: "Semua Proyek", href: "/daftar-proyek.html" },
          { teks: "Proyek Aktif", href: "/daftar-proyek.html?status=berjalan", query: ["status", "berjalan"] },
          { teks: "Detail Proyek", href: tujuanDosen("tugas"), query: ["focus", "tugas"] },
        ],
      },
      {
        kunci: "mahasiswa", teks: "Daftar Mahasiswa", href: "/daftar-proyek.html", ikon: "users",
        submenu: [
          { teks: "Semua Mahasiswa", href: "/daftar-proyek.html?view=mahasiswa", query: ["view", "mahasiswa"] },
          { teks: "Detail Mahasiswa", href: "/daftar-proyek.html?view=mahasiswa", query: ["view", "mahasiswa"] },
          { teks: "Daftar Kelompok", href: "/daftar-proyek.html" },
        ],
      },
      {
        kunci: "monitoring", teks: "Monitoring", href: "/daftar-proyek.html?status=telat", ikon: "bar-chart-2",
        submenu: [
          { teks: "Ringkasan Monitoring", href: "/dashboard.html" },
          { teks: "Progress Proyek", href: tujuanDosen("tugas") },
          { teks: "Progress Kelompok", href: tujuanDosen("anggota") },
          { teks: "Mahasiswa Perlu Perhatian", href: tujuanDosen("tugas", null, "terlambat", "telat"), query: ["filter", "terlambat"] },
          { teks: "Tugas Terlambat", href: tujuanDosen("tugas", null, "terlambat", "telat"), query: ["filter", "terlambat"] },
        ],
      },
      {
        kunci: "log-progress", teks: "Log Progress", href: tujuanDosen("tugas", "logs"), ikon: "file-text",
        submenu: [
          { teks: "Semua Log", href: tujuanDosen("tugas", "logs"), query: ["action", "logs"] },
          { teks: "Detail Log", href: tujuanDosen("tugas", "logs"), query: ["action", "logs"] },
          { teks: "Riwayat Progress", href: tujuanDosen("aktivitas"), query: ["focus", "aktivitas"] },
        ],
      },
      {
        kunci: "riwayat", teks: "Riwayat Perubahan", href: tujuanDosen("tugas", "history"), ikon: "history",
        submenu: [
          { teks: "Riwayat Tugas", href: tujuanDosen("tugas", "history"), query: ["action", "history"] },
          { teks: "Perubahan PIC", href: tujuanDosen("tugas", "history"), query: ["action", "history"] },
          { teks: "Aktivitas Proyek", href: tujuanDosen("aktivitas"), query: ["focus", "aktivitas"] },
        ],
      },
      {
        kunci: "kontribusi", teks: "Skor Kontribusi", href: "/laporan.html", ikon: "bar-chart-2",
        submenu: [
          { teks: "Ringkasan Skor", href: "/laporan.html" },
          { teks: "Detail Perhitungan", href: tujuanDosen("kontribusi") },
          { teks: "Komponen Penilaian", href: tujuanDosen("kontribusi") },
        ],
      },
      {
        kunci: "laporan", teks: "Laporan Kontribusi", href: "/laporan.html", ikon: "file-chart",
        submenu: [
          { teks: "Semua Laporan", href: "/laporan.html" },
          { teks: "Laporan Per Proyek", href: "/laporan.html" },
          { teks: "Laporan Per Mahasiswa", href: tujuanDosen("kontribusi") },
        ],
      },
      {
        kunci: "ekspor", teks: "Ekspor Laporan", href: "/laporan.html", ikon: "download",
        submenu: [
          { teks: "Ekspor PDF", href: "/laporan.html" },
          { teks: "Ekspor Excel", href: "/laporan.html" },
        ],
      },
      { kunci: "notifikasi", teks: "Notifikasi", href: "/notifikasi.html", ikon: "bell" },
      PROFIL,
    ],
    admin: [
      { ...DASH, teks: "Dashboard Admin" },
      {
        kunci: "admin", teks: "Kelola Pengguna", href: "/admin.html", ikon: "users",
        submenu: [
          { teks: "Semua Pengguna", href: "/admin.html" },
          { teks: "Tambah Dosen", href: "/admin.html?action=add", query: ["action", "add"] },
          { teks: "Data Mahasiswa", href: "/admin.html?role=mahasiswa", query: ["role", "mahasiswa"] },
          { teks: "Data Dosen", href: "/admin.html?role=dosen", query: ["role", "dosen"] },
          { teks: "Data Admin", href: "/admin.html?role=admin", query: ["role", "admin"] },
          { teks: "Detail Pengguna", href: "/admin.html" },
        ],
      },
      {
        kunci: "mata-kuliah", teks: "Kelola Mata Kuliah", href: "/mata-kuliah.html", ikon: "book-open",
        submenu: [
          { teks: "Daftar Mata Kuliah", href: "/mata-kuliah.html" },
          { teks: "Tambah Mata Kuliah", href: "/mata-kuliah.html?action=add", query: ["action", "add"] },
          { teks: "Edit Mata Kuliah", href: "/mata-kuliah.html" },
        ],
      },
      {
        kunci: "hak-akses", teks: "Kelola Hak Akses", href: "/hak-akses.html", ikon: "shield",
        submenu: [
          { teks: "Daftar Role", href: "/hak-akses.html#roles" },
          { teks: "Pengaturan Hak Akses", href: "/hak-akses.html#permissions" },
          { teks: "Permission", href: "/hak-akses.html#permissions" },
        ],
      },
      PROFIL_ADMIN,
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
        if (res.status === 403 && data.error === "Akun ini tidak aktif.") {
          location.href = "/masuk.html?nonaktif=1";
          return new Promise(() => {});
        }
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

  function buat(user, aktif, konteks, peranNavigasi) {
    const brand = h("a", { class: "brand", href: "/dashboard.html", "aria-label": "KontribusiQ, ke dashboard" },
      h("span", { class: "brand-mark", "aria-hidden": "true" }, "Q"),
      h("span", { class: "brand-text" }, "Kontribusi", h("span", { class: "brand-q" }, "Q")));

    const navigasi = MENU[peranNavigasi] || MENU[user.role] || MENU.mahasiswa;
    const route = new URL(location.href);
    const cocokRoute = (item) => {
      if (!item.href) return false;
      const target = new URL(item.href, location.origin);
      if (
        route.pathname === "/proyek.html" &&
        ["/proyek-saya.html", "/daftar-proyek.html"].includes(target.pathname) &&
        (target.searchParams.has("focus") || target.searchParams.has("action"))
      ) {
        const focus = target.searchParams.get("focus");
        if (focus && route.hash.slice(1) !== focus) return false;
        for (const key of ["action", "filter"]) {
          const value = target.searchParams.get(key);
          if ((value || route.searchParams.has(key)) && route.searchParams.get(key) !== value) return false;
        }
        return true;
      }
      if (target.pathname !== route.pathname) return false;
      if (item.query) {
        const conditions = Array.isArray(item.query[0]) ? item.query : [item.query];
        const valuesMatch = ["status", "peran", "focus", "action", "filter"]
          .every((key) => route.searchParams.get(key) === target.searchParams.get(key));
        return valuesMatch && conditions.every(([key, value]) => route.searchParams.get(key) === value) &&
          [...target.searchParams].every(([key, value]) => route.searchParams.get(key) === value);
      }
      if (target.hash) return route.hash === target.hash;
      return !route.search && !route.hash;
    };
    const labelSubmenu = (button, label) =>
      `${button.getAttribute("aria-expanded") === "true" ? "Tutup" : "Buka"} submenu ${label}`;
    const navItems = navigasi.map((item) => {
      const currentChild = (item.submenu || []).find(cocokRoute);
      const selected = item.kunci === aktif || Boolean(currentChild) ||
        (!item.submenu && item.href && new URL(item.href, location.origin).pathname === route.pathname);
      const entry = h("div", { class: "side-entry" });
      const link = h("a", { class: "side-link", href: item.href, title: item.teks },
        UI.ikon(item.ikon), h("span", { class: "side-link-text" }, item.teks));
      if (selected) link.setAttribute("aria-current", "page");
      entry.append(link);

      if (item.submenu) {
        const groupId = "submenu-" + item.kunci;
        const toggle = h("button", {
          class: "side-toggle",
          type: "button",
          "aria-label": `${selected || currentChild ? "Tutup" : "Buka"} submenu ${item.teks}`,
          "aria-expanded": String(Boolean(selected || currentChild)),
          "aria-controls": groupId,
          title: `${selected || currentChild ? "Tutup" : "Buka"} submenu ${item.teks}`,
        }, UI.ikon("chevron-down"));
        const children = h("div", { class: "side-subnav", id: groupId, role: "group", "aria-label": item.teks });
        children.hidden = !(selected || currentChild);
        for (const child of item.submenu) {
          if (child.href) {
            const childLink = h("a", { class: "side-sublink", href: child.href, title: child.teks }, child.teks);
            if (cocokRoute(child)) childLink.setAttribute("aria-current", "page");
            children.append(childLink);
          } else {
            children.append(h("span", {
              class: "side-sublink is-disabled",
              title: child.alasan || "Fitur tidak tersedia",
              "aria-disabled": "true",
            }, child.teks));
          }
        }
        toggle.addEventListener("click", () => {
          if (document.body.classList.contains("sidebar-collapsed")) {
            document.body.classList.remove("sidebar-collapsed");
            localStorage.setItem("kontribusiq-sidebar-collapsed", "false");
          }
          const buka = toggle.getAttribute("aria-expanded") !== "true";
          toggle.setAttribute("aria-expanded", String(buka));
          toggle.setAttribute("aria-label", labelSubmenu(toggle, item.teks));
          toggle.title = labelSubmenu(toggle, item.teks);
          children.hidden = !buka;
        });
        entry.append(toggle, children);
      }
      return entry;
    });
    const tautanAktif = navigasi.find((item) => item.kunci === aktif) ||
      navigasi.find((item) => (item.submenu || []).some(cocokRoute)) ||
      navigasi.find((item) => item.href && new URL(item.href, location.origin).pathname === route.pathname);
    const childAktif = tautanAktif && (tautanAktif.submenu || []).find(cocokRoute);
    const namaKonteks = childAktif ? childAktif.teks : tautanAktif ? tautanAktif.teks : "";
    const tombolCollapse = h("button", {
      class: "icon-btn sidebar-collapse",
      type: "button",
      "aria-label": "Perkecil sidebar",
      title: "Perkecil sidebar",
    }, UI.ikon("chevron-left"));
    function aturCollapse(ringkas) {
      document.body.classList.toggle("sidebar-collapsed", ringkas);
      tombolCollapse.setAttribute("aria-label", ringkas ? "Perlebar sidebar" : "Perkecil sidebar");
      tombolCollapse.title = ringkas ? "Perlebar sidebar" : "Perkecil sidebar";
      tombolCollapse.replaceChildren(UI.ikon(ringkas ? "chevron-right" : "chevron-left"));
      localStorage.setItem("kontribusiq-sidebar-collapsed", String(ringkas));
    }
    aturCollapse(localStorage.getItem("kontribusiq-sidebar-collapsed") === "true");
    tombolCollapse.addEventListener("click", () => {
      aturCollapse(!document.body.classList.contains("sidebar-collapsed"));
    });
    const tutup = h("button", { class: "icon-btn side-close", type: "button", "aria-label": "Tutup menu" }, UI.ikon("x"));
    const keluarSide = h("button", { class: "side-link side-logout", type: "button", title: "Keluar" },
      UI.ikon("log-out"), h("span", { class: "side-link-text" }, "Keluar"));

    const sidebar = h("aside", { class: "sidebar", id: "sidebar", "aria-label": "Menu utama" },
      h("div", { class: "sidebar-top" }, brand, h("div", { class: "sidebar-top-actions" }, tombolCollapse, tutup)),
      h("p", { class: "sidebar-label" }, LABEL_RUANG[peranNavigasi] || LABEL_RUANG[user.role] || ""),
      h("nav", { class: "side-nav", "aria-label": "Navigasi utama" }, ...navItems),
      h("div", { class: "sidebar-bottom" },
        keluarSide,
        h("a", { class: "side-user", href: "/profil.html", title: user.nama },
          h("span", { class: "avatar", "aria-hidden": "true" }, inisial(user.nama)),
          h("div", {}, h("strong", {}, user.nama),
            h("span", { class: "peran" },
              peranNavigasi === "ketua" ? "Mahasiswa · Ketua Proyek" : LABEL_PERAN[user.role] || user.role)))));

    // Header
    const [kj, ks] = konteks || [LABEL_RUANG[peranNavigasi] || LABEL_RUANG[user.role], namaKonteks || (KONTEKS_AWAL[peranNavigasi] || KONTEKS_AWAL[user.role] || ["", ""])[1]];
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
      UI.ikon("search"),
      h("input", { class: "app-search-input", id: "pencarianGlobal", type: "search", placeholder: "Cari...", autocomplete: "off" }),
      h("div", { class: "app-search-results", id: "hasilPencarian", hidden: "" }));
    const inputCari = pencarian.querySelector("input");
    const hasilCari = pencarian.querySelector(".app-search-results");
    let timerCari = null;
    async function cariGlobal() {
      const q = inputCari.value.trim();
      if (q.length < 2) {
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
          hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, data.notice || "Tidak ada hasil."));
          return;
        }
        const nodes = data.results.map((item) =>
          h("a", { class: "app-search-result", href: item.href },
            h("span", { class: "app-search-type" }, item.type),
            h("strong", {}, item.label),
            h("small", {}, item.detail)));
        if (data.truncated && data.notice) {
          nodes.push(h("p", { class: "app-search-empty" }, data.notice));
        }
        hasilCari.replaceChildren(...nodes);
      } catch (error) {
        hasilCari.hidden = false;
        hasilCari.replaceChildren(h("p", { class: "app-search-empty" }, error.message));
      }
    }
    inputCari.addEventListener("input", () => {
      clearTimeout(timerCari);
      timerCari = setTimeout(cariGlobal, 350);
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
    if (peranNavigasi === "mahasiswa" || peranNavigasi === "ketua") {
      hitungEl = h("span", { class: "count", hidden: "" }, "0");
      belEl = h("a", { class: "icon-link", href: "/notifikasi.html", "aria-label": "Pengingat" }, UI.ikon("bell"), hitungEl);
      aksi.append(belEl);
    }

    // Menu akun (pola disclosure)
    const tombolAkun = h("button", {
      class: "user-btn", type: "button", "aria-expanded": "false", "aria-controls": "menuPengguna",
    },
      h("span", { class: "avatar", "aria-hidden": "true" }, inisial(user.nama)),
      h("span", { class: "user-name" }, user.nama),
      UI.ikon("chevron-down"));
    const keluarMenu = h("button", { class: "menu-item", type: "button" }, UI.ikon("log-out"), "Keluar");
    const profilMenu = h("a", { class: "menu-item", href: "/profil.html" }, UI.ikon("user"), "Profil Saya");
    const passwordMenu = h("a", { class: "menu-item", href: "/profil.html#password" }, UI.ikon("settings"), "Pengaturan Akun");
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
    if (res.status === 403) {
      location.href = "/masuk.html?nonaktif=1";
      return new Promise(() => {});
    }
    if (!res.ok) throw new Error("Gagal memuat akun.");
    const { user } = await res.json();

    let peranNavigasi = user.role;
    if (user.role === "mahasiswa") {
      try {
        const data = await dashboard();
        if (data.proyek.some((project) => project.peran_proyek === "ketua")) peranNavigasi = "ketua";
      } catch (error) {
        console.error("Navigasi Ketua gagal dimuat.", error);
      }
    }

    document.body.classList.add("app-shell");
    const { sidebar, appbar, scrim } = buat(user, aktif, konteks, peranNavigasi);
    wadah.replaceWith(sidebar, appbar, scrim);

    if (peranNavigasi === "mahasiswa" || peranNavigasi === "ketua") {
      dashboard().then((d) => setPengingat(d.notifikasi.length)).catch((error) => {
        console.error("Pengingat gagal dimuat.", error);
      });
    }
    return { ...user, peranNavigasi };
  }

  window.Topbar = { pasang, setKonteks, setPengingat, dashboard };
})();