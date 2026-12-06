// cek-statis.js: pemeriksaan statis folder public (tanpa dependensi).
// Jalankan dari folder kontribusiq: node cek-statis.js
const fs = require("fs");
const path = require("path");

const PUB = path.join(__dirname, "public");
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

const baca = (f) => fs.readFileSync(path.join(PUB, f), "utf8");
const ada = (f) => fs.existsSync(path.join(PUB, f));
const semua = fs.readdirSync(PUB);
const htmls = semua.filter((f) => f.endsWith(".html"));
const jss = semua.filter((f) => f.endsWith(".js"));
const csss = semua.filter((f) => f.endsWith(".css"));
const hasil = (re, teks) => [...teks.matchAll(re)];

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
    for (const s of hasil(/<script[^>]+src="([^"]+)"/g, isi)) {
      const f = s[1].replace(/^\//, "");
      if (!ada(f)) continue;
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

// 5. CSS: semua variabel CSS tanpa fallback terdefinisi (di CSS, HTML, atau JS)
{
  const m = [];
  const dipakaiTanpaFallback = new Set();
  const terdef = new Set();
  for (const f of csss) {
    const t = baca(f);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/var\(\s*(--[\w-]+)\s*\)/g, t)) dipakaiTanpaFallback.add(r[1]);
  }
  for (const f of [...htmls, ...jss]) {
    const t = baca(f);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/setProperty\(\s*["'](--[\w-]+)["']/g, t)) terdef.add(r[1]);
  }
  for (const v of dipakaiTanpaFallback) {
    if (!terdef.has(v)) m.push(`variabel CSS ${v} dipakai tanpa fallback tetapi tidak didefinisikan`);
  }
  cek("CSS: semua variabel CSS tanpa fallback terdefinisi", m);
}

// 6. File lama sudah dihapus dan tidak dirujuk lagi
{
  const lama = ["style.css", "auth.css", "app.css", "script.js", "nilai.js", "kontribusi.js", "aktivitas.js"];
  const m = lama.filter(ada).map((f) => `public\\${f} masih ada (hapus)`);
  cek("File desain lama sudah dihapus", m);

  const n = [];
  for (const f of [...htmls, ...jss, ...csss]) {
    const t = baca(f);
    for (const l of lama) {
      const esc = l.replace(/\./g, "\\.");
      const re = new RegExp(`(?:^|["'\\/\\s(])${esc}(?=["'?#\\s)]|$)`);
      if (re.test(t)) n.push(`${f} masih menyebut ${l}`);
    }
    if (/muatTopbar/.test(t)) n.push(`${f} masih berisi muatTopbar (fungsi lama)`);
  }
  cek("Tidak ada rujukan ke file atau fungsi lama", n);
}

console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
if (gagal > 0) process.exit(1);