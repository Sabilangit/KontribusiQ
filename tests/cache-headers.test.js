const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Chunk Vite di /assets/ dan CSS di /css/ ber-hash pada namanya, jadi boleh
// di-cache immutable setahun. Kode statis tanpa hash harus tetap revalidate
// agar perubahan langsung terlihat sesudah deploy.
test("aset ber-hash di /assets/ dan /css/ immutable, kode statis tetap revalidate", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  // Cabang /assets/ charset chunk Vite; cabang /css/ hanya hash heksadesimal
  // (lihat tes deteksi di bawah: alias polos tugas-individu.css).
  assert.match(source, /rel\.startsWith\("assets\/"\) && \/-\[A-Za-z0-9_-\]\{8\}/);
  assert.match(source, /rel\.startsWith\("css\/"\) && \/-\[a-f0-9\]\{8\}\\\.css\$\//);
  assert.match(source, /public, max-age=31536000, immutable/);
  assert.match(source, /public, max-age=0, must-revalidate/);
});

// Header immutable saja tidak cukup: service worker yang mem-fetch chunk
// ber-hash dengan cache:"no-cache" memaksa revalidasi jaringan tiap kunjungan
// dan menetralkan optimasinya. SW harus cache-first untuk aset ber-hash,
// sementara kode statis tetap network-first.
test("service worker cache-first untuk aset ber-hash", () => {
  const sw = fs.readFileSync(
    path.join(__dirname, "..", "frontend", "static", "sw.js"),
    "utf8"
  );
  assert.match(sw, /HASHED_ASSET_RE = \/\^\(\\\/assets\\\//, "deteksi aset ber-hash di SW");
  assert.match(sw, /\\\/css\\\/.+\-\[a-f0-9\]\{8\}\\\.css/, "cabang /css/ SW hanya hash heksadesimal");
  const hashedBranch = sw.indexOf("if (HASHED_ASSET_RE.test(url.pathname)) {");
  const codeBranch = sw.indexOf("if (CODE_ASSET_RE.test(url.pathname)");
  assert.ok(hashedBranch >= 0, "cabang aset ber-hash ada");
  assert.ok(codeBranch > hashedBranch, "cabang ber-hash mendahului network-first statis");
  assert.doesNotMatch(
    sw.slice(hashedBranch, codeBranch),
    /no-cache/,
    "cabang ber-hash tidak boleh revalidasi jaringan"
  );
  assert.match(sw, /cache: "no-cache"/, "kode statis tetap bypass HTTP cache");
});

// Hasil build: semua CSS ber-hash isi, dan HTML/bundle JS/sw.js menunjuk nama
// ber-hash yang sama (pasangan pasca-deploy sinkron, tanpa rujukan nama polos
// dari klien baru). Salinan nama polos + theme-init.js dipertahankan satu
// release sebagai alias transisi untuk tab yang terbuka sebelum deploy:
// isinya identik dengan pasangan ber-hash-nya, tetapi tidak dirujuk HTML/
// bundle/sw.js baru, dan server/SW menyajikannya must-revalidate/network-first
// (nama polos tidak cocok deteksi hash di atas).
test("hasil build: CSS ber-hash, rujukan sinkron, alias nama polos satu release", () => {
  const crypto = require("node:crypto");
  const dist = path.join(__dirname, "..", "frontend", "dist");
  const cssFiles = fs.readdirSync(path.join(dist, "css"));
  const berHash = cssFiles.filter((nama) => /-[a-f0-9]{8}\.css$/.test(nama));
  const polos = cssFiles.filter((nama) => !/-[a-f0-9]{8}\.css$/.test(nama));
  assert.ok(berHash.length >= 10);
  assert.equal(polos.length, berHash.length, "tiap CSS ber-hash punya alias nama polos");
  for (const nama of berHash) {
    const cocok = nama.match(/^(.+)-([a-f0-9]{8})\.css$/);
    const isi = fs.readFileSync(path.join(dist, "css", nama));
    const hash = crypto.createHash("sha256").update(isi).digest("hex").slice(0, 8);
    assert.equal(cocok[2], hash, `hash ${nama} adalah hash isinya`);
    const alias = `${cocok[1]}.css`;
    assert.ok(polos.includes(alias), `alias ${alias} ada untuk tab lama`);
    assert.ok(
      fs.readFileSync(path.join(dist, "css", alias)).equals(isi),
      `alias ${alias} identik dengan ${nama}`
    );
  }
  const jalan = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? jalan(path.join(dir, e.name)) : [path.join(dir, e.name)]
    );
  for (const berkas of jalan(dist).filter((f) => /\.(html|js)$/.test(f))) {
    if (path.basename(berkas) === "theme-init.js") continue;
    const teks = fs.readFileSync(berkas, "utf8");
    for (const rujukan of teks.matchAll(/\/css\/([a-z0-9-]+\.css)/g)) {
      assert.ok(
        berHash.includes(rujukan[1]),
        `${path.relative(dist, berkas)} menunjuk nama ber-hash ${rujukan[1]} (bukan alias polos)`
      );
    }
    assert.doesNotMatch(teks, /theme-init\.js/, `${path.relative(dist, berkas)} tidak merujuk alias theme-init`);
  }
  // Alias theme-init.js ada di dist untuk tab lama, tetapi tidak di-precache SW.
  assert.ok(fs.existsSync(path.join(dist, "theme-init.js")), "alias theme-init.js tersedia satu release");
  const sw = fs.readFileSync(path.join(dist, "sw.js"), "utf8");
  assert.match(sw, /kontribusiq-static-v15/);
  assert.doesNotMatch(sw, /theme-init/);
});

// Regresi: deteksi hash charset longgar -[A-Za-z0-9_-]{8} cocok dengan
// segmen nama polos 8 karakter (tugas-individu.css -> "-individu"), sehingga
// alias polos ikut immutable di server dan cache-first di SW. Tes ini
// mengambil regex deteksi ASLI dari server.js dan sw.js lalu menerapkannya
// ke SEMUA nama berkas kode di dist: nama polos tidak boleh terdeteksi
// ber-hash (server: must-revalidate; SW: network-first), nama ber-hash
// wajib terdeteksi (immutable; cache-first).
test("deteksi hash server+SW: semua nama polos dist lolos revalidate, ber-hash immutable", () => {
  const regexDari = (sumber, pola, label) => {
    const cocok = sumber.match(pola);
    assert.ok(cocok, label);
    return new RegExp(cocok[1]);
  };
  const server = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  const reAssets = regexDari(server, /rel\.startsWith\("assets\/"\) && \/(.+?)\/\.test\(rel\)/, "regex cabang assets server");
  const reCss = regexDari(server, /rel\.startsWith\("css\/"\) && \/(.+?)\/\.test\(rel\)/, "regex cabang css server");
  const terdeteksiServer = (rel) =>
    (rel.startsWith("assets/") && reAssets.test(rel)) ||
    (rel.startsWith("css/") && reCss.test(rel));
  const sw = fs.readFileSync(path.join(__dirname, "..", "frontend", "static", "sw.js"), "utf8");
  const reSw = regexDari(sw, /HASHED_ASSET_RE = \/(.+)\/;/, "regex HASHED_ASSET_RE SW");

  const dist = path.join(__dirname, "..", "frontend", "dist");
  const jalan = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? jalan(path.join(dir, e.name)) : [path.join(dir, e.name)]
    );
  let polos = 0;
  let berHash = 0;
  for (const berkas of jalan(dist).filter((f) => /\.(css|js)$/.test(f))) {
    const rel = path.relative(dist, berkas).split(path.sep).join("/");
    // Klasifikasi menurut kontrak build: CSS ber-hash = -<8 heksadesimal>.css
    // di /css/ (css-ber-hash.mjs), chunk ber-hash = -<8 charset Vite> di
    // /assets/. Sisanya nama polos (alias CSS, theme-init.js, sw.js, dst).
    const hashBuild =
      (rel.startsWith("css/") && /-[a-f0-9]{8}\.css$/.test(rel)) ||
      (rel.startsWith("assets/") && /-[A-Za-z0-9_-]{8}\.(css|js)$/.test(rel));
    if (hashBuild) berHash += 1;
    else polos += 1;
    assert.equal(terdeteksiServer(rel), hashBuild, `server: ${rel} ${hashBuild ? "immutable" : "must-revalidate"}`);
    assert.equal(reSw.test(`/${rel}`), hashBuild, `SW: /${rel} ${hashBuild ? "cache-first" : "network-first"}`);
  }
  assert.ok(polos >= 10 && berHash >= 10, `dist terklasifikasi (polos=${polos}, ber-hash=${berHash})`);

  // Kasus regresi eksplisit + nama polos sintetis berakhiran -<8 karakter>
  // non-heksadesimal tidak boleh lolos, pasangan ber-hash-nya wajib lolos.
  for (const rel of ["css/tugas-individu.css", "css/foo-abcdefgh.css", "css/design.css", "theme-init.js"]) {
    assert.equal(terdeteksiServer(rel), false, `server must-revalidate: ${rel}`);
    assert.equal(reSw.test(`/${rel}`), false, `SW network-first: /${rel}`);
  }
  for (const rel of ["css/tugas-individu-df5df6ca.css", "assets/DialogTugas-CW0C9dbC.js"]) {
    assert.equal(terdeteksiServer(rel), true, `server immutable: ${rel}`);
    assert.equal(reSw.test(`/${rel}`), true, `SW cache-first: /${rel}`);
  }
});
