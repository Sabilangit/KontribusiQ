const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "..");
const read = (rel) => fs.readFileSync(path.join(root, rel), "utf8");

test("menu aksi baris bersama: kebab, animasi dua arah, aksesibilitas", () => {
  const menu = read("frontend/src/components/MenuAksi.svelte");
  assert.match(menu, /aria-haspopup="menu"/);
  assert.match(menu, /aria-expanded=\{terbuka\}/);
  assert.match(menu, /icons\.svg#more-vertical/);
  assert.match(menu, /role="menu"/);
  assert.match(menu, /role="menuitem"/);
  assert.match(menu, /is-closing/);
  assert.match(menu, /Escape/);
  assert.match(menu, /kontribusiq:menu-aksi-buka/);
  assert.match(menu, /prefers-reduced-motion/);

  const shellCss = read("frontend/static/css/shell.css");
  assert.match(shellCss, /@keyframes row-action-masuk/);
  assert.match(shellCss, /@keyframes row-action-keluar/);
  assert.match(shellCss, /\.row-action-pop \{[^}]*position: fixed/);
  // Kebab menempel di ujung kanan: kolom aksi menyusut (width: 1%) dan rata
  // kanan di semua tabel berkebab, bukan margin-left:auto yang tidak bekerja
  // pada elemen inline di dalam sel tabel.
  assert.doesNotMatch(shellCss, /td \.row-action-menu \{ margin-left: auto; \}/);
  assert.match(shellCss, /\.table td:has\(> \.row-action-menu\),\s*\.table td\.aksi-sel,\s*\.table td\.cell-aksi \{ text-align: right; vertical-align: middle; \}/);
  assert.match(shellCss, /@media \(min-width: 768px\) \{\s*\.table th\[aria-label="Aksi"\],[\s\S]*?width: 1%; white-space: nowrap; padding-right: var\(--s-2\);/);
});

test("admin, mata kuliah, daftar proyek memakai menu aksi + filter + cari bersama", () => {
  for (const rel of [
    "frontend/src/pages/admin/Page.svelte",
    "frontend/src/pages/mata-kuliah/Page.svelte",
    "frontend/src/pages/daftar-proyek/Main.svelte",
  ]) {
    const page = read(rel);
    assert.match(page, /<MenuAksi/, rel);
    assert.match(page, /<FilterPopover/, rel);
    assert.match(page, /<KotakCari/, rel);
  }

  const admin = read("frontend/src/pages/admin/Page.svelte");
  assert.doesNotMatch(admin, /aria-label=\{`Role \$\{user\.nama\}`\}/);
  assert.match(admin, /Jadikan \$\{ROLE_LABELS\[role\]\}/);

  const mataKuliah = read("frontend/src/pages/mata-kuliah/Page.svelte");
  assert.match(mataKuliah, /label: "Edit"/);
  assert.match(mataKuliah, /label: deletingId/);
  assert.doesNotMatch(mataKuliah, /dialog\.close\(\)|dialog\.showModal\(\)/);

  const daftar = read("frontend/src/pages/daftar-proyek/Main.svelte");
  assert.match(daftar, /label: "Alih ketua"/);
  assert.doesNotMatch(daftar, /leaderDialog\.close\(\)|leaderDialog\.showModal\(\)/);
});

test("modal dan pencarian beranimasi masuk dan keluar", () => {
  const helper = read("frontend/src/lib/dialog-animasi.js");
  assert.match(helper, /is-closing/);
  assert.match(helper, /prefers-reduced-motion/);
  assert.match(helper, /pasangDialogAnimasi/);

  const ui = read("frontend/src/lib/ui.js");
  assert.match(ui, /pasangDialogAnimasi\(dialog\)/);
  assert.match(ui, /tutupDialog\(dlgKonf\)/);

  const cari = read("frontend/src/components/KotakCari.svelte");
  assert.match(cari, /search-clear/);
  assert.match(cari, /is-leaving/);

  const daftarCss = read("frontend/static/css/daftar.css");
  assert.match(daftarCss, /@keyframes search-clear-masuk/);
  assert.match(daftarCss, /@keyframes search-clear-keluar/);
  assert.match(daftarCss, /\.project-filter-panel\[data-open="true"\]/);
});

test("laporan: kolom Skor hilang, klik baris ke tab Kontribusi", () => {
  const laporan = read("frontend/src/pages/laporan/Main.svelte");
  assert.doesNotMatch(laporan, /<th scope="col">Skor<\/th>/);
  assert.doesNotMatch(laporan, /data-label="Skor"/);
  assert.doesNotMatch(laporan, />\s*Lihat skor\s*</);
  assert.match(laporan, /class="row-link"/);
  assert.match(laporan, /tabindex="0"/);
  assert.match(laporan, /href=\{`\/proyek\/\$\{project\.id\}#kontribusi`\}/);
  // Elemen interaktif di dalam baris tidak ikut ter-hijack.
  assert.match(laporan, /closest\("a, button, select, input, textarea/);
  // Unduh laporan tetap ada.
  assert.match(laporan, /report\/pdf/);
  assert.match(laporan, /report\/excel/);
});

test("tirai transisi mengikuti tema dan header Aksi bersih", () => {
  const layoutCss = read("frontend/static/css/layout.css");
  const wipe = layoutCss.match(/\.bp-wipe \{([^}]*)\}/)[1];
  assert.match(wipe, /background: var\(--surface-sunken\)/);
  assert.doesNotMatch(wipe, /--ink-panel/);
  assert.match(layoutCss, /\.bp-wipe-core \{[^}]*color: var\(--text\)/);
  assert.match(layoutCss, /\.bp-wipe-label \{[^}]*color: var\(--text-2\)/);
  assert.doesNotMatch(layoutCss, /\.bp-wipe[^{]*\{[^}]*--text-on-dark/);

  for (const rel of [
    "frontend/src/pages/admin/Page.svelte",
    "frontend/src/pages/mata-kuliah/Page.svelte",
    "frontend/src/pages/daftar-proyek/Main.svelte",
  ]) {
    const page = read(rel);
    assert.doesNotMatch(page, /<th scope="col">Aksi<\/th>/, rel);
    assert.doesNotMatch(page, /data-label="Aksi"/, rel);
    assert.match(page, /<th scope="col" aria-label="Aksi"><\/th>/, rel);
  }
});

test("daftar proyek: urutan dropdown di dalam popover filter, tanpa select terpisah", () => {
  const daftar = read("frontend/src/pages/daftar-proyek/Main.svelte");
  assert.doesNotMatch(daftar, /id="urut"/);
  assert.doesNotMatch(daftar, /Urutkan: deadline/);
  assert.match(daftar, /label="Filter dan urutan proyek"/);
  // Status tetap pill berhitungan; Urutkan dropdown pola tugas individu
  // (filter-field + label + select.input), bukan pill urutan.
  assert.match(daftar, /aria-label="Filter berdasarkan status"/);
  assert.match(daftar, /<div class="filter-field">\s*<label for="urutkanProyek">Urutkan<\/label>\s*<select class="input" id="urutkanProyek" aria-label="Urutkan proyek" bind:value=\{sort\}>/);
  assert.doesNotMatch(daftar, /aria-pressed=\{sort === item\.key\}/);
  for (const key of ["deadline", "nama", "progres"]) {
    assert.match(daftar, new RegExp(`key: "${key}"`));
  }
  assert.match(daftar, /<option value=\{item\.key\}>\{item\.label\}<\/option>/);
  // Ikon filter menyala bila urutan bukan default.
  assert.match(daftar, /aktif=\{filter !== "semua" \|\| sort !== "deadline"\}/);
  assert.match(daftar, /filterAndSortProjects\(projects, filter, query, sort\)/);
});

test("admin punya lonceng pengingat dan akses halaman notifikasi", () => {
  const topbar = read("frontend/src/lib/topbar.js");
  assert.match(topbar, /function punyaPengingat\(peranNavigasi, user\)/);
  assert.match(topbar, /peranNavigasi === "admin" \|\| user\.role === "dosen" \|\| user\.role === "admin"/);
  // Dipakai di tiga tempat: halaman sah, tombol lonceng, pemuatan badge awal.
  assert.equal((topbar.match(/punyaPengingat\(peranNavigasi, user\)/g) || []).length, 4);

  const notifikasi = read("frontend/src/pages/notifikasi/Main.svelte");
  assert.match(notifikasi, /user\.role !== "mahasiswa" && user\.role !== "dosen" && user\.role !== "admin"/);
  assert.match(notifikasi, /userRole === "admin" \? "Administrasi sistem"/);

  const dashboard = read("routes/dashboard.js");
  assert.match(dashboard, /const notifDataPromise = loadUserNotificationData\(user\.id, deps\);/);
  // Logika notifikasi kini penyusun bersama di routes/notifications.js
  // (dashboard + endpoint ringkasan topbar); kesetaraan hasilnya dikunci
  // tes perilaku perf-notifikasi-ringkasan.
  const notifRoute = read("routes/notifications.js");
  assert.match(notifRoute, /user\.role === "dosen" \|\| user\.role === "admin"/);
  assert.match(notifRoute, /user\.role !== "dosen" && user\.role !== "admin" && !milik/);
});

test("daftar proyek: tanpa menu Detail, klik baris ke detail, kebab hanya admin", () => {
  const daftar = read("frontend/src/pages/daftar-proyek/Main.svelte");
  // Menu berisi Detail saja dihapus; klik baris yang menavigasi (pola laporan).
  assert.doesNotMatch(daftar, /label: "Detail"/);
  assert.match(daftar, /class="row-link"/);
  assert.match(daftar, /tabindex="0"/);
  assert.match(daftar, /class="row-main-link" href=\{projectHref\(project\.id\)\}/);
  assert.match(daftar, /closest\("a, button, select, input, textarea/);
  assert.match(daftar, /window\.getSelection\(\)\?\.toString\(\)/);
  assert.match(daftar, /event\.metaKey \|\| event\.ctrlKey/);
  // Kebab + kolom aksi hanya untuk admin (Alih ketua).
  assert.match(daftar, /\{#if isAdmin\}<th scope="col" aria-label="Aksi"><\/th>\{\/if\}/);
  assert.match(daftar, /\{#if isAdmin\}\s*<td>\s*<MenuAksi/);
});

test("tugas individu: radius wadah tabel utuh, aksen terpotong radius", () => {
  const css = read("frontend/static/css/tugas-individu.css");
  // Panel overflow visible (dropdown kebab absolute), radius dijaga sendiri.
  assert.match(css, /\.individual-task-panel \{ overflow: visible; \}/);
  assert.match(css, /\.individual-task-panel \.table \{ border-collapse: separate; border-spacing: 0; \}/);
  assert.match(css, /thead th:first-child \{ border-top-left-radius: calc\(var\(--r-panel\) - 1px\); \}/);
  assert.match(css, /thead th:last-child \{ border-top-right-radius: calc\(var\(--r-panel\) - 1px\); \}/);
  assert.match(css, /tbody tr:last-child > :first-child \{ border-bottom-left-radius: calc\(var\(--r-panel\) - 1px\); \}/);
  assert.match(css, /tbody tr:last-child > :last-child \{ border-bottom-right-radius: calc\(var\(--r-panel\) - 1px\); \}/);
  // Aksen kiri pada sel pertama (terpotong radius), bukan bayangan kotak pada tr.
  assert.match(css, /tr\.row-late > :first-child \{\s*box-shadow: inset 3px 0 0 var\(--error\);/);
  assert.doesNotMatch(css, /\.table tbody tr\.row-late \{\s*box-shadow: inset 3px 0 0 var\(--error\);\s*\}\n\.table tbody tr\.row-soon/);
});

test("semua kebab tabel: paling kanan dan rata tengah vertikal", () => {
  const shellCss = read("frontend/static/css/shell.css");
  assert.match(shellCss, /\.table td:has\(> \.row-action-menu\),\s*\.table td\.aksi-sel,\s*\.table td\.cell-aksi \{ text-align: right; vertical-align: middle; \}/);
  // Sel aksi tugas proyek tidak lagi flex di desktop (membatalkan
  // vertical-align dan lebar kolom); flex hanya mobile.
  const proyekCss = read("frontend/static/css/proyek.css");
  assert.doesNotMatch(proyekCss, /^\.aksi-sel \{ display: flex/m);
  assert.match(proyekCss, /@media \(max-width: 767px\) \{\s*\.aksi-sel \{ display: flex; justify-content: flex-end;/);
  // Kolom aksi tugas individu menyusut selebar tombol seperti tabel lain.
  const individuCss = read("frontend/static/css/tugas-individu.css");
  assert.doesNotMatch(individuCss, /td\.cell-aksi \{ min-width:/);
});

test("keputusan debounce pencarian admin: hapus 2 ke 1 karakter memuat ulang", async () => {
  const { pathToFileURL } = require("node:url");
  const { shouldReloadSearch } = await import(
    pathToFileURL(path.join(root, "frontend/src/pages/admin/admin-utils.js")).href
  );
  // 1 karakter dari kosong/1 karakter: cukup filter lokal, tanpa load.
  assert.equal(shouldReloadSearch("", "a"), false);
  assert.equal(shouldReloadSearch("a", "b"), false);
  assert.equal(shouldReloadSearch(" a ", "B"), false);
  // Turun dari pencarian server (>= 2) ke 1 karakter wajib load ulang,
  // kalau tidak tabel hanya subset hasil kata kunci lama.
  assert.equal(shouldReloadSearch("ab", "a"), true);
  assert.equal(shouldReloadSearch("abc", "a"), true);
  // Naik ke >= 2, berubah di >= 2, dan dikosongkan: load.
  assert.equal(shouldReloadSearch("a", "ab"), true);
  assert.equal(shouldReloadSearch("ab", "abc"), true);
  assert.equal(shouldReloadSearch("a", ""), true);
  assert.equal(shouldReloadSearch("ab", ""), true);
});

test("dialog: buka di tengah animasi keluar menyelesaikan promise tutup", async () => {
  const { pathToFileURL } = require("node:url");
  const { bukaDialog, tutupDialog } = await import(
    pathToFileURL(path.join(root, "frontend/src/lib/dialog-animasi.js")).href
  );
  const classes = new Set();
  const dialog = {
    open: false,
    inert: false,
    classList: {
      add: (name) => classes.add(name),
      remove: (name) => classes.delete(name),
      contains: (name) => classes.has(name),
    },
    showModal() { this.open = true; },
    close() { this.open = false; },
  };

  bukaDialog(dialog);
  assert.equal(dialog.open, true);
  const tertunda = tutupDialog(dialog);
  assert.equal(classes.has("is-closing"), true);
  assert.equal(dialog.inert, true, "dialog yang menutup tidak interaktif");
  // Panggilan tutup kedua menunggu penutupan yang sama, bukan selesai dini.
  assert.equal(tutupDialog(dialog), tertunda);

  // Konfirmasi kedua membuka lagi sebelum animasi keluar selesai:
  // promise pertama harus resolve, bukan menggantung.
  bukaDialog(dialog);
  const hasil = await Promise.race([
    tertunda.then(() => "resolve"),
    new Promise((resolve) => setTimeout(() => resolve("menggantung"), 1000)),
  ]);
  assert.equal(hasil, "resolve");
  assert.equal(dialog.open, true);
  assert.equal(dialog.inert, false);
  assert.equal(classes.has("is-closing"), false);
});
