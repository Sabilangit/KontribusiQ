const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { FRONTEND } = require("./test-support/frontend-source");

// Tema harus terpasang sebelum paint pertama: HTML prerender tidak membawa
// data-theme, jadi tanpa skrip awal halaman tampil terang sesaat (kedip putih)
// bagi pengguna tema gelap sampai JS modul berjalan.
test("theme-init dimuat klasik di head sebelum CSS halaman", () => {
  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.match(html, /<script src="\/theme-init\.js"><\/script>/);
  assert.doesNotMatch(html, /<script[^>]*theme-init[^>]*(?:defer|async|type="module")/);

  const init = fs.readFileSync(path.join(FRONTEND, "static", "theme-init.js"), "utf8");
  assert.match(init, /kontribusiq-theme/);
  assert.match(init, /data-theme/);
  assert.match(init, /prefers-color-scheme: dark/);
});

test("loading detail proyek memakai skeleton, bukan teks saja", () => {
  const main = fs.readFileSync(
    path.join(FRONTEND, "src", "pages", "proyek", "Main.svelte"),
    "utf8"
  );
  assert.match(main, /status === "memuat"[\s\S]*?skeleton-list/);
  assert.doesNotMatch(main, /<p class="panel-sub">Memuat detail proyek/);
});
