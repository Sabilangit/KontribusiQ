// cek-sintaks.js: validasi sintaks seluruh berkas JavaScript root dan public/ (tanpa dependensi).
// Jalankan dari root repositori: node cek-sintaks.js
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const dirs = [
  { label: "", dir: __dirname },
  { label: "public/", dir: path.join(__dirname, "public") },
];

const files = [];
for (const entry of dirs) {
  if (!fs.existsSync(entry.dir)) continue;
  const names = fs
    .readdirSync(entry.dir, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.endsWith(".js"))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));
  for (const name of names) {
    files.push({
      label: entry.label + name,
      fullPath: path.join(entry.dir, name),
    });
  }
}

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
