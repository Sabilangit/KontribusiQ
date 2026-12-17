const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

const { FRONTEND } = require("./test-support/frontend-source");

// Tema harus terpasang sebelum paint pertama: HTML prerender tidak membawa
// data-theme, jadi tanpa skrip awal halaman tampil terang sesaat (kedip putih)
// bagi pengguna tema gelap sampai JS modul berjalan. Skrip kini inline di head
// (tanpa request theme-init.js) dan diizinkan CSP lewat hash sha256 persis
// isinya — bukan unsafe-inline.
function skripTemaInline(html) {
  const cocok = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(cocok, "skrip inline tema ada di head");
  return cocok[1];
}

test("tema awal inline di head, hash CSP cocok, dan perilakunya benar", () => {
  const html = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  assert.doesNotMatch(html, /theme-init\.js/);
  const isi = skripTemaInline(html);
  assert.ok(html.indexOf(isi) < html.indexOf("</head>"), "skrip di dalam head");
  assert.match(isi, /kontribusiq-theme/);
  assert.match(isi, /data-theme/);
  assert.match(isi, /prefers-color-scheme: dark/);

  const hash = crypto.createHash("sha256").update(isi).digest("base64");
  const security = fs.readFileSync(path.join(__dirname, "..", "lib", "security.js"), "utf8");
  assert.ok(security.includes(`'sha256-${hash}'`), "CSP memuat hash skrip tema inline");
  assert.doesNotMatch(security, /script-src[^"]*unsafe-inline/);

  // Perilaku: tema tersimpan dipakai; tanpa simpanan mengikuti preferensi sistem.
  function jalankan(simpanan, gelapSistem) {
    const atribut = {};
    const konteks = {
      localStorage: { getItem: (k) => (k in simpanan ? simpanan[k] : null) },
      window: { matchMedia: () => ({ matches: gelapSistem }) },
      document: { documentElement: { setAttribute: (k, v) => { atribut[k] = v; } } },
    };
    vm.runInNewContext(isi, konteks);
    return atribut;
  }
  assert.deepEqual(jalankan({ "kontribusiq-theme": "warm", "kontribusiq-accent": "teal" }, true),
    { "data-theme": "warm", "data-accent": "teal" });
  assert.deepEqual(jalankan({}, true), { "data-theme": "dark" });
  assert.deepEqual(jalankan({}, false), { "data-theme": "light" });
  assert.deepEqual(jalankan({ "kontribusiq-theme": "aneh", "kontribusiq-accent": "aneh" }, false),
    { "data-theme": "light" });

  // Hasil prerender membawa skrip yang sama (hash tetap sah di semua halaman).
  const dist = fs.readFileSync(path.join(FRONTEND, "dist", "dashboard.html"), "utf8");
  assert.equal(skripTemaInline(dist), isi);
});

test("loading detail proyek memakai skeleton, bukan teks saja", () => {
  const main = fs.readFileSync(
    path.join(FRONTEND, "src", "pages", "proyek", "Main.svelte"),
    "utf8"
  );
  assert.match(main, /status === "memuat"[\s\S]*?skeleton-list/);
  assert.doesNotMatch(main, /<p class="panel-sub">Memuat detail proyek/);
});
