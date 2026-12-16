const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { FRONTEND } = require("./test-support/frontend-source");

// Sidebar tidak punya submenu sama sekali: semua menu satu baris ke
// halamannya. Kelola Pengguna dan Daftar Proyek dosen dulu bersubmenu
// padahal isinya halaman/filter yang sama.
test("sidebar tanpa submenu di semua peran", () => {
  const topbar = fs.readFileSync(path.join(FRONTEND, "src", "lib", "topbar.js"), "utf8");
  const layout = fs.readFileSync(path.join(FRONTEND, "static", "css", "layout.css"), "utf8");

  assert.doesNotMatch(topbar, /submenu/);
  assert.doesNotMatch(topbar, /side-toggle|side-chevron|side-subnav|side-sublink/);
  assert.doesNotMatch(layout, /side-chevron|side-subnav|side-sublink/);
  assert.match(topbar, /kunci: "admin", teks: "Kelola Pengguna", href: "\/admin"/);
  assert.match(topbar, /kunci: "proyek", teks: "Daftar Proyek", href: "\/daftar-proyek"/);
  assert.doesNotMatch(topbar, /Semua Pengguna|Tambah Dosen|Perlu Perhatian/);
});

// Form Buat akun dosen adalah modal beranimasi masuk dan keluar,
// bukan panel tetap di samping tabel.
test("tambah dosen lewat modal beranimasi masuk dan keluar", () => {
  const page = fs.readFileSync(path.join(FRONTEND, "src", "pages", "admin", "Page.svelte"), "utf8");
  const dialog = fs.readFileSync(path.join(FRONTEND, "src", "pages", "admin", "DialogBuatDosen.svelte"), "utf8");
  const animasi = fs.readFileSync(path.join(FRONTEND, "src", "lib", "dialog-animasi.js"), "utf8");
  const shell = fs.readFileSync(path.join(FRONTEND, "static", "css", "shell.css"), "utf8");

  assert.match(page, /<DialogBuatDosen bind:this=\{dialogDosen\}/);
  assert.match(page, /onclick=\{\(\) => dialogDosen\?\.buka\(\)\}/);
  assert.match(page, /action"\) === "add"[\s\S]*?dialogDosen\?\.buka\(\)/);
  assert.doesNotMatch(page, /admin-grid|hBuat/);
  assert.match(dialog, /pasangDialogAnimasi\(dialog, \(\) => !saving\)/);
  assert.match(dialog, /bukaDialog\(dialog\)/);
  assert.match(dialog, /tutupDialog\(dialog\)/);
  assert.match(animasi, /classList\.add\("is-closing"\)/);
  assert.match(animasi, /addEventListener\("cancel"/);
  assert.match(animasi, /event\.target === dialog/);
  assert.match(shell, /\.dialog\[open\] \{ animation: dlg-masuk/);
  assert.match(shell, /\.dialog\.is-closing \{ animation: dlg-keluar/);
  assert.match(shell, /@keyframes dlg-keluar/);
});

// Filter peran + search satu baris rapi seperti Tugas Individu:
// tombol ikon filter membuka popover pill peran berhitungan.
test("filter peran admin berupa popover di samping search", () => {
  const page = fs.readFileSync(path.join(FRONTEND, "src", "pages", "admin", "Page.svelte"), "utf8");
  const popover = fs.readFileSync(path.join(FRONTEND, "src", "components", "FilterPopover.svelte"), "utf8");

  assert.match(page, /<FilterPopover label="Filter peran"/);
  assert.match(popover, /class="project-filter"/);
  assert.match(popover, /aria-expanded=\{terbuka\}/);
  assert.match(popover, /aria-controls=\{panelId\}/);
  assert.match(popover, /class="project-filter-panel"/);
  assert.match(page, /class="pill filter-choice" aria-pressed=\{filter === item\.key\}/);
  assert.match(page, /filter-choice-count">\{userCount\(item\.key\)\}/);
  assert.doesNotMatch(page, /class="pills"/);
});
