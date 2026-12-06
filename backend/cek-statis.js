// cek-statis.js: pemeriksaan statis frontend (tanpa dependensi).
// Jalankan dari root repo: node backend/cek-statis.js
const fs = require("fs");
const path = require("path");
const { FRONTEND } = require("./test-support/frontend-source");
const { readFrontend } = require("./test-support/frontend-source");

const SRC = path.join(FRONTEND, "src");
const STATIC = path.join(FRONTEND, "static");
let lulus = 0;
let gagal = 0;

function cek(nama, masalah) {
  if (!masalah.length) {
    lulus++;
    console.log("LULUS  " + nama);
  } else {
    gagal++;
    console.log("GAGAL  " + nama);
    masalah.slice(0, 15).forEach((m) => console.log("       - " + m));
    if (masalah.length > 15) console.log(`       ... dan ${masalah.length - 15} lainnya`);
  }
}

// Berkas JS aplikasi: src/**/*.js (kunci = path relatif terhadap src/).
const jss = fs.readdirSync(SRC, { recursive: true }).filter((f) => f.endsWith(".js")).map((f) => f.split(path.sep).join("/"));
const csss = fs.readdirSync(path.join(STATIC, "css")).filter((f) => f.endsWith(".css"));
const htmls = fs.readdirSync(FRONTEND).filter((f) => f.endsWith(".html"));
const hasil = (re, teks) => [...teks.matchAll(re)];

// Rujukan seperti "/css/x.css" -> static/, "/src/..." -> frontend/, "x.html" -> halaman.
const resolveRef = (f) => {
  const rel = f.replace(/^\//, "");
  for (const base of [FRONTEND, STATIC]) if (fs.existsSync(path.join(base, rel))) return path.join(base, rel);
  return null;
};
const ada = (f) => resolveRef(f) !== null || jss.includes(f) || csss.includes(f);
const baca = (f) => {
  if (f.endsWith(".html")) return readFrontend(f);
  if (jss.includes(f)) return fs.readFileSync(path.join(SRC, f), "utf8");
  if (csss.includes(f)) return fs.readFileSync(path.join(STATIC, "css", f), "utf8");
  return fs.readFileSync(resolveRef(f), "utf8");
};

const ikonAda = new Set(hasil(/<symbol id="([\w-]+)"/g, ada("icons.svg") ? baca("icons.svg") : "").map((m) => m[1]));

// 1. Referensi file di HTML
{
  const m = [];
  for (const h of htmls) {
    for (const r of hasil(/(?:href|src)="([^"#?]+\.(?:css|js|svg|ico|html))/g, baca(h))) {
      const ref = r[1];
      if (/^https?:/.test(ref)) continue;
      if (!ada(ref.replace(/^\//, ""))) m.push(`${h}: ${ref} tidak ditemukan`);
    }
  }
  cek("Semua file CSS/JS/gambar/halaman yang dirujuk HTML ada", m);
}

// 2. Ikon
{
  const m = [];
  for (const h of htmls) {
    for (const r of hasil(/icons\.svg#([\w-]+)/g, baca(h))) if (!ikonAda.has(r[1])) m.push(`${h}: ikon "${r[1]}" tidak ada di icons.svg`);
  }
  const pola = [/ikon\(\s*"([\w-]+)"/g, /ikon:\s*"([\w-]+)"/g, /kosong\(\s*"([\w-]+)"/g, /meta\(\s*"([\w-]+)"/g, /badge\("[^"]*",\s*"[^"]*",\s*"([\w-]+)"\)/g];
  for (const j of jss) {
    const t = baca(j);
    for (const p of pola) for (const r of hasil(p, t)) if (!ikonAda.has(r[1])) m.push(`${j}: ikon "${r[1]}" tidak ada di icons.svg`);
  }
  cek("Semua ikon yang dipakai ada di icons.svg", m);
}

// 3. ID yang dicari JS ada di HTML halaman yang memuatnya
{
  const m = [];
  for (const h of htmls) {
    const isi = baca(h);
    const ids = new Set(hasil(/\sid="([\w-]+)"/g, isi).map((r) => r[1]));
    const nama = h.replace(/\.html$/, "");
    const main = `pages/${nama}/main.js`;
    const dimuat = [main];
    if (ada(main)) {
      for (const r of hasil(/import\s*\(?\s*"([^"]+\.js)"/g, baca(main))) dimuat.push(path.posix.normalize(path.posix.join(`pages/${nama}`, r[1])));
    }
    for (const f of dimuat) {
      if (!jss.includes(f)) continue;
      const t = baca(f);
      for (const p of [/getElementById\("([\w-]+)"\)/g, /\$\("([\w-]+)"\)/g]) {
        for (const r of hasil(p, t)) if (!ids.has(r[1])) m.push(`${h} (dimuat ${f}): id "${r[1]}" tidak ada di HTML`);
      }
    }
  }
  cek("Semua id yang dicari JavaScript ada di HTML halamannya", [...new Set(m)]);
}

// 4. Struktur halaman
{
  const m = [];
  for (const h of htmls) {
    const t = baca(h);
    if (!/<html lang="id"/.test(t)) m.push(`${h}: tidak ada lang="id"`);
    if (!/<title>[^<]+<\/title>/.test(t)) m.push(`${h}: tidak ada <title>`);
    if (!/name="viewport"/.test(t)) m.push(`${h}: tidak ada meta viewport`);
    const n1 = (t.match(/<h1[\s>]/g) || []).length;
    if (n1 !== 1) m.push(`${h}: jumlah <h1> = ${n1} (harus 1)`);
    if (!/<main[\s>]/.test(t)) m.push(`${h}: tidak ada <main>`);
    const sk = t.match(/class="skip-link"\s+href="#([\w-]+)"/);
    if (!sk) m.push(`${h}: tidak ada skip-link`);
    else if (!new RegExp(`id="${sk[1]}"`).test(t)) m.push(`${h}: target skip-link #${sk[1]} tidak ada`);
    for (const r of hasil(/<img\b[^>]*>/g, t)) if (!/\balt=/.test(r[0])) m.push(`${h}: <img> tanpa alt`);
  }
  cek("Setiap halaman: lang, title, viewport, satu h1, main, skip-link, alt gambar", m);
}

// 5. CSS: tanpa gradient, variabel terdefinisi
{
  const m = [];
  const dipakai = new Set();
  const terdef = new Set();
  for (const f of csss) {
    const t = baca(f);
    if (/gradient/i.test(t)) m.push(`${f}: masih memakai gradient`);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/var\((--[\w-]+)/g, t)) dipakai.add(r[1]);
  }
  for (const v of dipakai) if (!terdef.has(v)) m.push(`variabel CSS ${v} dipakai tetapi tidak didefinisikan`);
  cek("CSS: tidak ada gradient dan semua variabel CSS terdefinisi", m);
}

// 6. File lama sudah dihapus dan tidak dirujuk lagi
{
  const lama = ["style.css", "auth.css", "app.css", "script.js", "nilai.js", "kontribusi.js", "aktivitas.js"];
  const m = lama.filter(ada).map((f) => `static/${f} masih ada (hapus)`);
  cek("File desain lama sudah dihapus", m);

  const n = [];
  for (const f of [...htmls, ...jss, ...csss]) {
    const t = baca(f);
    for (const l of lama) if (t.includes(l)) n.push(`${f} masih menyebut ${l}`);
    if (/muatTopbar/.test(t)) n.push(`${f} masih berisi muatTopbar (fungsi lama)`);
  }
  cek("Tidak ada rujukan ke file atau fungsi lama", n);
}

console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);