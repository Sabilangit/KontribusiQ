const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { FRONTEND } = require("./test-support/frontend-source");

// Submenu sidebar menyatu dengan baris menunya (chevron di dalam link yang
// sama), bukan tombol toggle terpisah di samping teks.
test("submenu sidebar tidak memakai tombol toggle terpisah", () => {
  const topbar = fs.readFileSync(path.join(FRONTEND, "src", "lib", "topbar.js"), "utf8");
  const layout = fs.readFileSync(path.join(FRONTEND, "static", "css", "layout.css"), "utf8");

  assert.doesNotMatch(topbar, /side-toggle/);
  assert.doesNotMatch(layout, /side-toggle/);
  assert.match(topbar, /link\.append\(h\("span", \{ class: "side-chevron"/);
  assert.match(topbar, /link\.setAttribute\("aria-expanded"/);
  assert.match(topbar, /link\.setAttribute\("aria-controls", groupId\)/);
});

// Daftar Proyek dosen adalah menu biasa: submenunya dulu hanya beda filter,
// dan filter itu sudah tersedia sebagai pill di dalam halamannya.
test("menu Daftar Proyek dosen tanpa submenu", () => {
  const topbar = fs.readFileSync(path.join(FRONTEND, "src", "lib", "topbar.js"), "utf8");
  const menu = topbar.slice(topbar.indexOf("const MENU = {"));
  const dosen = menu.match(/dosen: \[([\s\S]*?)\n    \],/)[1];

  assert.match(dosen, /teks: "Daftar Proyek", href: "\/daftar-proyek"/);
  assert.doesNotMatch(dosen, /submenu/);
  assert.doesNotMatch(topbar, /Perlu Perhatian/);
});
