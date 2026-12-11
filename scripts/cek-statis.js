// scripts/cek-statis.js: pemeriksaan statis folder public dan private-pages (tanpa dependensi).
// Jalankan dari root repositori: node scripts/cek-statis.js
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PUB = path.join(ROOT, "public");
const PRIV = path.join(ROOT, "private-pages");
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

const bacaPub = (f) => fs.readFileSync(path.join(PUB, f), "utf8");
const adaPub = (f) => fs.existsSync(path.join(PUB, f));
const adaPriv = (f) => fs.existsSync(path.join(PRIV, f));
const semua = fs.readdirSync(PUB);
const privFiles = fs.existsSync(PRIV) ? fs.readdirSync(PRIV).filter((f) => f.endsWith(".html")) : [];
const htmlEntries = [
  ...semua.filter((f) => f.endsWith(".html")).map((name) => ({ name, dir: PUB })),
  ...privFiles.map((name) => ({ name, dir: PRIV })),
];
const bacaHtml = (entry) => fs.readFileSync(path.join(entry.dir, entry.name), "utf8");
const jss = semua.filter((f) => f.endsWith(".js"));
const csss = semua.filter((f) => f.endsWith(".css"));
const hasil = (re, teks) => [...teks.matchAll(re)];

const ikonAda = new Set(hasil(/<symbol id="([\w-]+)"/g, adaPub("icons.svg") ? bacaPub("icons.svg") : "").map((m) => m[1]));

// 1. Referensi file di HTML
{
  const m = [];
  for (const h of htmlEntries) {
    for (const r of hasil(/(?:href|src)="([^"#?]+\.(?:css|js|svg|ico|html|png|jpg|jpeg|webp|webmanifest|json|mp4|mp3))/g, bacaHtml(h))) {
      const ref = r[1];
      if (/^https?:/.test(ref)) continue;
      const clean = ref.replace(/^\//, "");
      if (!adaPub(clean) && !adaPriv(clean)) m.push(`${h.name}: ${ref} tidak ditemukan`);
    }
  }
  cek("Semua file CSS/JS/gambar/media/halaman yang dirujuk HTML ada", m);
}

// 2. Ikon
{
  const m = [];
  for (const h of htmlEntries) {
    for (const r of hasil(/icons\.svg#([\w-]+)/g, bacaHtml(h))) if (!ikonAda.has(r[1])) m.push(`${h.name}: ikon "${r[1]}" tidak ada di icons.svg`);
  }
  const pola = [/ikon\(\s*"([\w-]+)"/g, /ikon:\s*"([\w-]+)"/g, /kosong\(\s*"([\w-]+)"/g, /meta\(\s*"([\w-]+)"/g, /badge\("[^"]*",\s*"[^"]*",\s*"([\w-]+)"\)/g];
  for (const j of jss) {
    const t = bacaPub(j);
    for (const p of pola) for (const r of hasil(p, t)) if (!ikonAda.has(r[1])) m.push(`${j}: ikon "${r[1]}" tidak ada di icons.svg`);
  }
  cek("Semua ikon yang dipakai ada di icons.svg", m);
}

// 3. ID yang dicari JS ada di HTML halaman yang memuatnya
{
  const m = [];
  for (const h of htmlEntries) {
    const isi = bacaHtml(h);
    const ids = new Set(hasil(/\sid="([\w-]+)"/g, isi).map((r) => r[1]));
    for (const s of hasil(/<script[^>]+src="([^"]+)"/g, isi)) {
      const f = s[1].replace(/^\//, "");
      if (!adaPub(f)) continue;
      const t = bacaPub(f);
      for (const p of [/getElementById\("([\w-]+)"\)/g, /\$\("([\w-]+)"\)/g]) {
        for (const r of hasil(p, t)) if (!ids.has(r[1])) m.push(`${h.name} (dimuat ${f}): id "${r[1]}" tidak ada di HTML`);
      }
    }
  }
  cek("Semua id yang dicari JavaScript ada di HTML halamannya", [...new Set(m)]);
}

// 4. Struktur halaman
{
  const m = [];
  for (const h of htmlEntries) {
    const t = bacaHtml(h);
    if (!/<html lang="id"/.test(t)) m.push(`${h.name}: tidak ada lang="id"`);
    if (!/<title>[^<]+<\/title>/.test(t)) m.push(`${h.name}: tidak ada <title>`);
    if (!/name="viewport"/.test(t)) m.push(`${h.name}: tidak ada meta viewport`);
    const n1 = (t.match(/<h1[\s>]/g) || []).length;
    if (n1 !== 1) m.push(`${h.name}: jumlah <h1> = ${n1} (harus 1)`);
    if (!/<main[\s>]/.test(t)) m.push(`${h.name}: tidak ada <main>`);
    const sk = t.match(/class="skip-link"\s+href="#([\w-]+)"/);
    if (!sk) m.push(`${h.name}: tidak ada skip-link`);
    else if (!new RegExp(`id="${sk[1]}"`).test(t)) m.push(`${h.name}: target skip-link #${sk[1]} tidak ada`);
    for (const r of hasil(/<img\b[^>]*>/g, t)) if (!/\balt=/.test(r[0])) m.push(`${h.name}: <img> tanpa alt`);
  }
  cek("Setiap halaman: lang, title, viewport, satu h1, main, skip-link, alt gambar", m);
}

// 5. CSS: semua variabel CSS tanpa fallback terdefinisi (di CSS, HTML, atau JS)
{
  const m = [];
  const dipakaiTanpaFallback = new Set();
  const terdef = new Set();
  for (const f of csss) {
    const t = bacaPub(f);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/var\(\s*(--[\w-]+)\s*\)/g, t)) dipakaiTanpaFallback.add(r[1]);
  }
  for (const h of htmlEntries) {
    const t = bacaHtml(h);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/setProperty\(\s*["'](--[\w-]+)["']/g, t)) terdef.add(r[1]);
  }
  for (const f of jss) {
    const t = bacaPub(f);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/setProperty\(\s*["'](--[\w-]+)["']/g, t)) terdef.add(r[1]);
  }
  for (const v of dipakaiTanpaFallback) {
    if (!terdef.has(v)) m.push(`variabel CSS ${v} dipakai tanpa fallback tetapi tidak didefinisikan`);
  }
  cek("CSS: semua variabel CSS tanpa fallback terdefinisi", m);
}

// 6. File lama dan file terlarang tidak ada di public/
{
  const lama = ["style.css", "auth.css", "app.css", "script.js", "nilai.js", "kontribusi.js", "aktivitas.js"];
  const terlarangPub = ["admin.html", "mata-kuliah.html", "hak-akses.html", "namafile.txt", "masuk.htm", "README.md", "readme.md"];
  const m = [
    ...lama.filter(adaPub).map((f) => `public\\${f} masih ada (hapus)`),
    ...terlarangPub.filter(adaPub).map((f) => `public\\${f} tidak boleh berada di public/`),
    ...semua
      .filter((f) => /^\.env|\.(?:db|sqlite|pem|key)$|firebase-adminsdk/i.test(f))
      .map((f) => `public\\${f} file sensitif tidak boleh di public/`),
  ];
  cek("File desain lama & file terlarang tidak ada di public/", m);

  const n = [];
  const semuaTeks = [
    ...htmlEntries.map((h) => ({ name: h.name, text: bacaHtml(h) })),
    ...jss.map((f) => ({ name: f, text: bacaPub(f) })),
    ...csss.map((f) => ({ name: f, text: bacaPub(f) })),
  ];
  for (const item of semuaTeks) {
    for (const l of lama) {
      const esc = l.replace(/\./g, "\\.");
      const re = new RegExp(`(?:^|["'\\/\\s(])${esc}(?=["'?#\\s)]|$)`);
      if (re.test(item.text)) n.push(`${item.name} masih menyebut ${l}`);
    }
    if (/muatTopbar/.test(item.text)) n.push(`${item.name} masih berisi muatTopbar (fungsi lama)`);
  }
  cek("Tidak ada rujukan ke file atau fungsi lama", n);
}

console.log(`\nSelesai: ${lulus} lulus, ${gagal} gagal.`);
if (gagal > 0) process.exit(1);