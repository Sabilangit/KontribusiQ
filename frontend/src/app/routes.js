// Semua halaman dirender dari satu entry HTML dan berpindah tanpa reload (SPA),
// kecuali 404/offline yang memang halaman tujuan akhir dari server/service worker.
export const routes = {
  "/dashboard.html": {
    name: "dashboard",
    title: "Dashboard — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/dosen.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js"), () => import("../lib/tour.js")],
    main: () => import("../pages/dashboard/Main.svelte"),
    dialogs: () => import("../pages/dashboard/Dialogs.svelte"),
  },
  "/proyek.html": {
    name: "proyek",
    title: "Proyek Saya — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/proyek-saya/Main.svelte"),
    dialogs: () => import("../pages/proyek-saya/Dialogs.svelte"),
  },
  "/proyek-detail.html": {
    name: "proyek-detail",
    title: "Detail Proyek — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/proyek.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/proyek/Main.svelte"),
    dialogs: () => import("../pages/proyek/Dialogs.svelte"),
  },
  "/tugas-individu.html": {
    name: "tugas-individu",
    title: "Tugas Individu — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/tugas-individu.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/tugas-individu/Main.svelte"),
    dialogs: () => import("../pages/tugas-individu/Dialogs.svelte"),
  },
  "/tugas-saya.html": {
    name: "tugas-saya",
    title: "Tugas Kelompok — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/tugas-saya/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/notifikasi.html": {
    name: "notifikasi",
    title: "Notifikasi — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/notifikasi/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/laporan.html": {
    name: "laporan",
    title: "Laporan Kontribusi — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/dosen.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/laporan/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/profil.html": {
    name: "profil",
    title: "Profil Saya — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/profil.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/profil/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/panduan.html": {
    name: "panduan",
    title: "Panduan Lengkap — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/panduan.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/panduan/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/daftar-proyek.html": {
    name: "daftar-proyek",
    title: "Daftar Proyek — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css","/css/shell.css","/css/layout.css","/css/dash.css","/css/daftar.css","/css/dosen.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    main: () => import("../pages/daftar-proyek/Main.svelte"),
    dialogs: () => import("../components/Empty.svelte"),
  },
  "/index.html": {
    name: "index",
    title: "KontribusiQ — Ruang Kerja Akademik: Proyek Kelompok & Tugas Individu",
    spa: true,
    clean: true,
    description: "KontribusiQ menyatukan proyek kelompok berbobot, rekomendasi skor 40/20/40, dan tugas individu mahasiswa (Kanban, sub-tugas, kalender .ics) dalam satu ruang kerja akademik.",
    canonical: "https://kontribusiq.web.id/",
    css: ["/css/editorial.css", "/css/team-section.css"],
    page: () => import("../pages/index/Page.svelte"),
  },
  "/demo.html": {
    name: "demo",
    title: "Mode Demo Interaktif — KontribusiQ",
    spa: true,
    clean: true,
    description: "Coba langsung simulasi Dashboard, pembagian tugas berbobot, penilaian rekan anonim, Tugas Individu, dan perhitungan skor kontribusi 40/20/40 KontribusiQ tanpa perlu mendaftar akun.",
    canonical: "https://kontribusiq.web.id/demo",
    css: ["/css/design.css", "/css/demo.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/komponen.js")],
    page: () => import("../pages/demo/Page.svelte"),
  },
  "/masuk.html": {
    name: "masuk",
    title: "Masuk — KontribusiQ",
    spa: true,
    clean: true,
    css: ["/css/design.css", "/css/auth-page.css"],
    page: () => import("../pages/masuk/Page.svelte"),
  },
  "/daftar.html": {
    name: "daftar",
    title: "Daftar — KontribusiQ",
    spa: true,
    clean: true,
    css: ["/css/design.css", "/css/auth-page.css"],
    page: () => import("../pages/daftar/Page.svelte"),
  },
  "/lupa-password.html": {
    name: "lupa-password",
    title: "Lupa Password — KontribusiQ",
    spa: true,
    clean: true,
    css: ["/css/design.css", "/css/auth-page.css"],
    page: () => import("../pages/lupa-password/Page.svelte"),
  },
  "/reset-password.html": {
    name: "reset-password",
    title: "Atur Ulang Password — KontribusiQ",
    spa: true,
    clean: true,
    css: ["/css/design.css", "/css/auth-page.css"],
    page: () => import("../pages/reset-password/Page.svelte"),
  },
  "/admin.html": {
    name: "admin",
    title: "Kelola Pengguna — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css", "/css/shell.css", "/css/layout.css", "/css/dash.css", "/css/daftar.css", "/css/admin.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    page: () => import("../pages/admin/Page.svelte"),
  },
  "/mata-kuliah.html": {
    name: "mata-kuliah",
    title: "Mata Kuliah — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css", "/css/shell.css", "/css/layout.css", "/css/dash.css", "/css/daftar.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js"), () => import("../lib/komponen.js")],
    page: () => import("../pages/mata-kuliah/Page.svelte"),
  },
  "/hak-akses.html": {
    name: "hak-akses",
    title: "Hak Akses — KontribusiQ",
    spa: true,
    clean: true,
    bodyClass: "app-shell",
    css: ["/css/design.css", "/css/shell.css", "/css/layout.css", "/css/dash.css", "/css/daftar.css"],
    setup: [() => import("../lib/app.js"), () => import("../lib/topbar.js")],
    page: () => import("../pages/hak-akses/Page.svelte"),
  },
  "/404.html": {
    name: "404",
    title: "Halaman tidak ditemukan — KontribusiQ",
    bodyClass: "nf-body",
    css: ["/css/design.css", "/css/not-found.css"],
    page: () => import("../pages/404/Page.svelte"),
    logic: [],
  },
  "/offline.html": {
    name: "offline",
    title: "Sedang Offline — KontribusiQ",
    css: ["/css/design.css", "/css/shell.css"],
    page: () => import("../pages/offline/Page.svelte"),
    logic: [],
  },
};

// Alamat halaman bisa ditulis "/dashboard.html" (bentuk lama) atau "/dashboard" (bentuk bersih); keduanya satu rute.
export function normalizePath(pathname) {
  return String(pathname || "").replace(/\.html$/, "");
}

// Detail proyek memakai alamat /proyek/{id}; daftar proyek ada di /proyek. Halaman berkas "proyek-detail.html"
// hanya templat untuk alamat /proyek/{id}, bukan alamat yang dibuka langsung.
const DETAIL_PROYEK = /^\/proyek\/([1-9]\d*)\/?$/;
const DAFTAR_PROYEK_LAMA = new Set(["/proyek-saya", "/proyek-saya.html"]);

export function routeFor(pathname) {
  if (pathname === "/") return routes["/index.html"];
  if (DETAIL_PROYEK.test(pathname)) return routes["/proyek-detail.html"];
  if (DAFTAR_PROYEK_LAMA.has(pathname)) return routes["/proyek.html"];
  if (normalizePath(pathname) === "/proyek-detail") return null;
  return routes[`${normalizePath(pathname)}.html`] || null;
}

// Alamat yang ditampilkan di address bar: tanpa ".html", daftar proyek di /proyek, detail di /proyek/{id}.
// Bentuk lama (/proyek-saya.html, /proyek.html?id=5) diarahkan ke bentuk baru.
export function cleanUrl(url) {
  const clean = new URL(url.href);
  let path = normalizePath(clean.pathname);
  if (path === "/proyek-saya") path = "/proyek";
  const id = clean.searchParams.get("id");
  if (path === "/proyek" && id && /^[1-9]\d*$/.test(id)) {
    path = `/proyek/${id}`;
    clean.searchParams.delete("id");
  }
  clean.pathname = path;
  return clean;
}
