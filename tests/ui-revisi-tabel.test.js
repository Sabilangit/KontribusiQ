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
  assert.match(daftar, /label: "Detail"/);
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

test("daftar proyek: urutan di dalam popover filter, tanpa select terpisah", () => {
  const daftar = read("frontend/src/pages/daftar-proyek/Main.svelte");
  assert.doesNotMatch(daftar, /id="urut"/);
  assert.doesNotMatch(daftar, /Urutkan: deadline/);
  assert.match(daftar, /label="Filter dan urutan proyek"/);
  assert.match(daftar, /aria-label="Urutkan proyek"/);
  for (const key of ["deadline", "nama", "progres"]) {
    assert.match(daftar, new RegExp(`key: "${key}"`));
  }
  assert.match(daftar, /aria-pressed=\{sort === item\.key\}/);
  assert.match(daftar, /filterAndSortProjects\(projects, filter, query, sort\)/);
});
