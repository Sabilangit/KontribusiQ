// scripts/cek-statis.js: pemeriksaan statis hasil build frontend (frontend/dist, tanpa dependensi).
// Jalankan dari root repositori setelah `npm run build`: node scripts/cek-statis.js
const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const PUB = path.join(ROOT, "frontend", "dist");
let lulus = 0;
let gagal = 0;

if (!fs.existsSync(path.join(PUB, "index.html"))) {
  console.error("GAGAL  frontend/dist belum ada. Jalankan `npm run build` dulu.");
  process.exit(1);
}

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

function jalan(dir, awalan = "") {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entri) => {
    const rel = awalan ? `${awalan}/${entri.name}` : entri.name;
    return entri.isDirectory() ? jalan(path.join(dir, entri.name), rel) : [rel];
  });
}

const semua = jalan(PUB);
const baca = (f) => fs.readFileSync(path.join(PUB, f), "utf8");
const ada = (f) => fs.existsSync(path.join(PUB, f));
const htmlFiles = semua.filter((f) => f.endsWith(".html"));
const jss = semua.filter((f) => f.endsWith(".js"));
const csss = semua.filter((f) => f.endsWith(".css"));
const hasil = (re, teks) => [...teks.matchAll(re)];

const ikonAda = new Set(hasil(/<symbol id="([\w-]+)"/g, ada("icons.svg") ? baca("icons.svg") : "").map((m) => m[1]));

// 1. Referensi file di HTML
{
  const m = [];
  for (const h of htmlFiles) {
    for (const r of hasil(/(?:href|src)="([^"#?]+\.(?:css|js|svg|ico|html|png|jpg|jpeg|webp|webmanifest|json|mp4|mp3))/g, baca(h))) {
      const ref = r[1];
      if (/^https?:/.test(ref)) continue;
      const clean = ref.replace(/^\//, "");
      if (!ada(clean)) m.push(`${h}: ${ref} tidak ditemukan`);
    }
  }
  cek("Semua file CSS/JS/gambar/media/halaman yang dirujuk HTML ada", m);
}

// 2. Ikon yang dirujuk HTML ada di icons.svg
{
  const m = [];
  for (const h of htmlFiles) {
    for (const r of hasil(/icons\.svg#([\w-]+)/g, baca(h))) {
      if (!ikonAda.has(r[1])) m.push(`${h}: ikon "${r[1]}" tidak ada di icons.svg`);
    }
  }
  cek("Semua ikon yang dipakai HTML ada di icons.svg", m);
}

// 3. Tidak ada id ganda dalam satu halaman (kerangka ganda, dsb.)
{
  const m = [];
  for (const h of htmlFiles) {
    const terlihat = new Set();
    for (const r of hasil(/\sid="([\w-]+)"/g, baca(h))) {
      if (terlihat.has(r[1])) m.push(`${h}: id "${r[1]}" ganda`);
      terlihat.add(r[1]);
    }
  }
  cek("Tidak ada id ganda dalam satu halaman", [...new Set(m)]);
}

// 4. Struktur halaman. h1 boleh belum ada pada halaman aplikasi yang judulnya
//    baru dirender setelah data dimuat (dashboard, detail proyek), tetapi tidak
//    boleh lebih dari satu. 404/offline tidak memakai skip-link.
{
  const m = [];
  for (const h of htmlFiles) {
    const t = baca(h);
    if (!/<html lang="id"/.test(t)) m.push(`${h}: tidak ada lang="id"`);
    if (!/<title>[^<]+<\/title>/.test(t)) m.push(`${h}: tidak ada <title>`);
    if (!/name="viewport"/.test(t)) m.push(`${h}: tidak ada meta viewport`);
    const n1 = (t.match(/<h1[\s>]/g) || []).length;
    if (n1 > 1) m.push(`${h}: jumlah <h1> = ${n1} (maksimal 1)`);
    const nMain = (t.match(/<main[\s>]/g) || []).length;
    if (nMain !== 1) m.push(`${h}: jumlah <main> = ${nMain} (harus 1)`);
    if (h !== "404.html" && h !== "offline.html") {
      const sk = t.match(/class="skip-link"\s+href="#([\w-]+)"/);
      if (!sk) m.push(`${h}: tidak ada skip-link`);
      else if (!new RegExp(`id="${sk[1]}"`).test(t)) m.push(`${h}: target skip-link #${sk[1]} tidak ada`);
    }
    for (const r of hasil(/<img\b[^>]*>/g, t)) if (!/\balt=/.test(r[0])) m.push(`${h}: <img> tanpa alt`);
    if (/\bstyle\s*=/i.test(t)) m.push(`${h}: masih ada atribut style= sebaris (melanggar CSP)`);
  }
  cek("Setiap halaman: lang, title, viewport, maks. satu h1, satu main, skip-link, alt gambar, tanpa style sebaris", m);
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
  for (const h of htmlFiles) {
    const t = baca(h);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/setProperty\(\s*["'](--[\w-]+)["']/g, t)) terdef.add(r[1]);
  }
  for (const f of jss) {
    const t = baca(f);
    for (const r of hasil(/(--[\w-]+)\s*:/g, t)) terdef.add(r[1]);
    for (const r of hasil(/setProperty\(\s*["'](--[\w-]+)["']/g, t)) terdef.add(r[1]);
  }
  for (const v of dipakaiTanpaFallback) {
    if (!terdef.has(v)) m.push(`variabel CSS ${v} dipakai tanpa fallback tetapi tidak didefinisikan`);
  }
  cek("CSS: semua variabel CSS tanpa fallback terdefinisi", m);
}

// 6. File lama dan file sensitif tidak ikut ter-build. Halaman admin memang ada
//    di dist (dijaga sesi oleh Express), jadi yang dicek adalah blokir statisnya
//    di netlify.toml agar tidak terpublikasi tanpa penjaga di hosting statis.
{
  const lama = ["style.css", "auth.css", "app.css", "script.js", "nilai.js", "kontribusi.js", "aktivitas.js"];
  const m = [
    ...lama.filter((f) => ada(f) || ada(`css/${f}`)).map((f) => `${f} masih ada di hasil build (hapus)`),
    ...semua
      .filter((f) => /(^|\/)\.env|\.(?:db|sqlite|pem|key)$|firebase-adminsdk/i.test(f))
      .map((f) => `${f} file sensitif tidak boleh di hasil build`),
  ];
  const netlify = fs.existsSync(path.join(ROOT, "netlify.toml"))
    ? fs.readFileSync(path.join(ROOT, "netlify.toml"), "utf8")
    : "";
  for (const halaman of ["/admin.html", "/mata-kuliah.html", "/hak-akses.html", "/api/*"]) {
    const blokir = new RegExp(`from\\s*=\\s*"${halaman.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[\\s\\S]{0,120}?status\\s*=\\s*404[\\s\\S]{0,60}?force\\s*=\\s*true`);
    if (!blokir.test(netlify)) m.push(`netlify.toml: blokir 404 paksa untuk ${halaman} tidak ada`);
  }
  cek("File desain lama & file sensitif tidak ada; halaman admin terblokir di hosting statis", m);

  const n = [];
  const semuaTeks = [
    ...htmlFiles.map((h) => ({ name: h, text: baca(h) })),
    ...csss.map((f) => ({ name: f, text: baca(f) })),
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
