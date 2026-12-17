const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const zlib = require("node:zlib");

const DIST = path.join(__dirname, "..", "frontend", "dist");

// Detail proyek: tab selain Tugas, dialog, detail tugas, Kanban, dan Roadmap
// adalah chunk malas — tidak boleh ikut preload muatan awal, tetapi chunk
// Main halaman tetap harus ter-preload (tanpa waterfall).
test("muatan awal detail proyek tidak memuat chunk tab/dialog/Kanban/Roadmap malas", (t) => {
  const html = fs.readFileSync(path.join(DIST, "proyek-detail.html"), "utf8");
  const refs = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+\.js)"/g)].map((m) => m[1]))];
  assert.ok(refs.length > 0);

  const malas = /Tab(Penilaian|Kontribusi|Aktivitas|Anggota|Pengaturan)-|KanbanTugas-|RoadmapTugas-|Dialog(Tugas|AiTugas|TambahAnggota|KeluarkanAnggota|AlihKetua|HapusProyek)-|DetailTugas-/;
  for (const ref of refs) {
    assert.doesNotMatch(ref, malas, `${ref} harus dimuat malas, bukan muatan awal`);
  }

  // Chunk Main detail proyek (berisi markup header proyek) tetap ter-preload.
  const mainChunk = fs
    .readdirSync(path.join(DIST, "assets"))
    .find((nama) => nama.endsWith(".js") && fs.readFileSync(path.join(DIST, "assets", nama), "utf8").includes("proj-head"));
  assert.ok(mainChunk, "chunk Main detail proyek ditemukan");
  assert.ok(refs.includes(`/assets/${mainChunk}`), "chunk Main ter-preload di proyek-detail.html");

  // Chunk malas benar-benar ada sebagai berkas terpisah hasil build.
  const semua = fs.readdirSync(path.join(DIST, "assets"));
  for (const awalan of ["TabPenilaian-", "TabAnggota-", "TabPengaturan-", "KanbanTugas-", "RoadmapTugas-", "DialogTugas-", "DialogAiTugas-", "DetailTugas-"]) {
    assert.ok(semua.some((nama) => nama.startsWith(awalan)), `chunk malas ${awalan}* ada`);
  }

  let raw = 0;
  let gz = 0;
  for (const ref of refs) {
    const buf = fs.readFileSync(path.join(DIST, ref));
    raw += buf.length;
    gz += zlib.gzipSync(buf).length;
  }
  t.diagnostic(`muatan awal JS detail proyek: ${refs.length} chunk, ${(raw / 1024).toFixed(1)} KB mentah, ${(gz / 1024).toFixed(1)} KB gzip`);
  // Sebelum lazy-load: 339,7 KB mentah / 116,8 KB gzip (chunk Main 128,3 KB).
  assert.ok(gz < 85 * 1024, `gzip muatan awal ${(gz / 1024).toFixed(1)} KB di bawah 85 KB`);
});

test("sumber detail proyek memuat malas tab/dialog/detail dan Kanban/Roadmap", () => {
  const baca = (rel) => fs.readFileSync(path.join(__dirname, "..", "frontend", "src", rel), "utf8");
  const main = baca("pages/proyek/Main.svelte");
  for (const impor of [
    'import("./laporan/TabPenilaian.svelte")',
    'import("./anggota/TabAnggota.svelte")',
    'import("./pengaturan/TabPengaturan.svelte")',
    'import("./tugas/DetailTugas.svelte")',
  ]) {
    assert.ok(main.includes(impor), `Main memuat malas ${impor}`);
  }
  assert.doesNotMatch(main, /^ {2}import Tab(Penilaian|Anggota|Pengaturan) from/m);
  const dialogs = baca("pages/proyek/Dialogs.svelte");
  assert.ok(dialogs.includes('import("./tugas/DialogTugas.svelte")'));
  assert.ok(dialogs.includes('import("./tugas/DialogAiTugas.svelte")'));
  const tabTugas = baca("pages/proyek/tugas/TabTugas.svelte");
  assert.ok(tabTugas.includes('import("./KanbanTugas.svelte")'));
  assert.ok(tabTugas.includes('import("./RoadmapTugas.svelte")'));
});
