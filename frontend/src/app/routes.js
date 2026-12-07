// Tabel rute SPA. Halaman yang dijaga server (admin.html, mata-kuliah.html, hak-akses.html) sengaja tidak ada di sini
// dan tetap dimuat penuh agar pemeriksaan sesi di sisi server tetap berlaku.
export const routes = {
  "/dashboard.html": {
    name: "dashboard",
    title: "Dashboard — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/dosen.css"],
    main: () => import("../pages/dashboard/Main.svelte"),
    dialogs: () => import("../pages/dashboard/Dialogs.svelte"),
    logic: [() => import("../pages/dashboard/dashboard-dosen.js"), () => import("../pages/dashboard/dashboard-admin.js"), () => import("../lib/tour.js"), () => import("../pages/dashboard/dashboard.js")],
  },
  "/proyek-saya.html": {
    name: "proyek-saya",
    title: "Proyek Saya — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    main: () => import("../pages/proyek-saya/Main.svelte"),
    dialogs: () => import("../pages/proyek-saya/Dialogs.svelte"),
    logic: [() => import("../pages/proyek-saya/proyek-saya.js")],
  },
  "/proyek.html": {
    name: "proyek",
    title: "Detail Proyek — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/proyek.css"],
    main: () => import("../pages/proyek/Main.svelte"),
    dialogs: () => import("../pages/proyek/Dialogs.svelte"),
    logic: [() => import("../pages/proyek/proyek.js"), () => import("../pages/proyek/proyek-laporan.js")],
  },
  "/tugas-individu.html": {
    name: "tugas-individu",
    title: "Tugas Individu — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/tugas-individu.css"],
    main: () => import("../pages/tugas-individu/Main.svelte"),
    dialogs: () => import("../pages/tugas-individu/Dialogs.svelte"),
    logic: [() => import("../pages/tugas-individu/tugas-individu.js")],
  },
  "/tugas-saya.html": {
    name: "tugas-saya",
    title: "Tugas Kelompok — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    main: () => import("../pages/tugas-saya/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
    logic: [() => import("../pages/tugas-saya/tugas-saya.js")],
  },
  "/notifikasi.html": {
    name: "notifikasi",
    title: "Notifikasi — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    main: () => import("../pages/notifikasi/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
    logic: [() => import("../pages/notifikasi/notifikasi.js")],
  },
  "/laporan.html": {
    name: "laporan",
    title: "Laporan Kontribusi — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/dosen.css"],
    main: () => import("../pages/laporan/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
    logic: [() => import("../pages/laporan/laporan.js")],
  },
  "/profil.html": {
    name: "profil",
    title: "Profil Saya — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/profil.css"],
    main: () => import("../pages/profil/Main.svelte"),
    dialogs: () => import("../pages/profil/Dialogs.svelte"),
    logic: [() => import("../pages/profil/profil.js")],
  },
  "/panduan.html": {
    name: "panduan",
    title: "Panduan Lengkap — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/panduan.css"],
    main: () => import("../pages/panduan/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
    logic: [() => import("../pages/panduan/panduan.js")],
  },
  "/daftar-proyek.html": {
    name: "daftar-proyek",
    title: "Daftar Proyek — KontribusiQ",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/dosen.css"],
    main: () => import("../pages/daftar-proyek/Main.svelte"),
    dialogs: () => import("../pages/daftar-proyek/Dialogs.svelte"),
    logic: [() => import("../pages/daftar-proyek/daftar-proyek.js")],
  },
};

// Alamat halaman bisa ditulis "/dashboard.html" (bentuk lama) atau "/dashboard" (bentuk bersih); keduanya satu rute.
export function normalizePath(pathname) {
  return String(pathname || "").replace(/\.html$/, "");
}

export function routeFor(pathname) {
  return routes[`${normalizePath(pathname)}.html`] || null;
}

// Alamat yang ditampilkan di address bar: tanpa ".html".
export function cleanUrl(url) {
  const clean = new URL(url.href);
  clean.pathname = normalizePath(clean.pathname);
  return clean;
}
