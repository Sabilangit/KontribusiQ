// scripts/cek-sintaks.js: validasi sintaks seluruh berkas JavaScript repositori (tanpa dependensi).
// Jalankan dari root repositori: node scripts/cek-sintaks.js
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const ROOT = path.resolve(__dirname, "..");
// Seluruh JS repositori secara rekursif (backend di root: server.js, routes/,
// lib/, scripts/, tests/; frontend di frontend/src + frontend/scripts).
// Hasil build dan dependensi dilewati; berkas .svelte dicek eslint-plugin-svelte.
const LEWATI = new Set(["node_modules", "dist", ".git"]);

const files = [];
function jalan(dir) {
  for (const entri of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (entri.isDirectory()) {
      if (!LEWATI.has(entri.name)) jalan(path.join(dir, entri.name));
    } else if (/\.(?:js|mjs|cjs)$/.test(entri.name)) {
      const fullPath = path.join(dir, entri.name);
      files.push({ label: path.relative(ROOT, fullPath), fullPath });
    }
  }
}
jalan(ROOT);

if (!files.length) {
  console.error("GAGAL  Tidak ada berkas .js yang ditemukan.");
  process.exit(1);
}

const failures = [];
for (const file of files) {
  const res = spawnSync(process.execPath, ["--check", file.fullPath], {
    encoding: "utf8",
  });
  if (res.status !== 0) {
    const detail = (res.stderr || res.stdout || "Error sintaks tidak diketahui").trim();
    failures.push(`${file.label}: ${detail}`);
  }
}

if (failures.length) {
  console.error(`GAGAL  Sintaks JS bermasalah (${failures.length} dari ${files.length} berkas):`);
  for (const msg of failures) console.error("       - " + msg);
  process.exit(1);
}

console.log(`LULUS  Sintaks JS valid (${files.length} berkas)`);
