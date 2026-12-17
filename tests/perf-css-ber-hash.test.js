const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");

const FRONTEND = path.join(__dirname, "..", "frontend");

// Regresi: rujukan CSS ber-hash harus masuk bundle sebelum Vite menamai chunk
// dari isinya. Bila rujukan baru ditulis ulang pasca-build, deploy yang hanya
// mengubah CSS menghasilkan nama chunk sama dengan isi berbeda — disajikan
// immutable + SW cache-first, klien lama menunjuk CSS lama yang sudah hilang.
// Tes ini membangun dua kali (CSS asli vs satu CSS diubah) dan membuktikan
// nama chunk yang memuat rujukan CSS ikut berubah.
test("ubah satu CSS saja: nama chunk perujuknya berubah dan rujukannya nama baru", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kq-css-hash-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const cssUbah = path.join(tmp, "css-ubah");
  fs.cpSync(path.join(FRONTEND, "static", "css"), cssUbah, { recursive: true });
  const designUbah = Buffer.concat([
    fs.readFileSync(path.join(cssUbah, "design.css")),
    Buffer.from("\n/* regresi hash chunk */\n"),
  ]);
  fs.writeFileSync(path.join(cssUbah, "design.css"), designUbah);
  const hashUbah = crypto.createHash("sha256").update(designUbah).digest("hex").slice(0, 8);

  const { build } = await import("vite");
  const { svelte } = await import("@sveltejs/vite-plugin-svelte");
  const { pluginCssBerHash } = await import("../frontend/scripts/css-ber-hash.mjs");

  async function bangun(cssDir, outDir) {
    await build({
      configFile: false,
      root: FRONTEND,
      logLevel: "silent",
      publicDir: false,
      cacheDir: path.join(tmp, `cache-${path.basename(outDir)}`),
      plugins: [
        pluginCssBerHash({ cssDir }),
        svelte({ compilerOptions: { preserveWhitespace: true } }),
      ],
      build: {
        outDir,
        emptyOutDir: true,
        manifest: false,
        rollupOptions: { input: path.join(FRONTEND, "index.html") },
      },
    });
    const assets = path.join(outDir, "assets");
    for (const nama of fs.readdirSync(assets)) {
      if (!nama.endsWith(".js")) continue;
      const teks = fs.readFileSync(path.join(assets, nama), "utf8");
      const rujukan = teks.match(/\/css\/design-([a-f0-9]{8})\.css/);
      if (rujukan) return { chunk: nama, hashRujukan: rujukan[1] };
    }
    throw new Error(`chunk perujuk /css/design-*.css tidak ditemukan di ${outDir}`);
  }

  const asli = await bangun(path.join(FRONTEND, "static", "css"), path.join(tmp, "dist-asli"));
  const ubah = await bangun(cssUbah, path.join(tmp, "dist-ubah"));

  assert.equal(ubah.hashRujukan, hashUbah, "rujukan di bundle adalah hash isi CSS baru");
  assert.notEqual(ubah.hashRujukan, asli.hashRujukan);
  assert.notEqual(
    ubah.chunk,
    asli.chunk,
    `nama chunk harus berubah saat CSS saja berubah (${asli.chunk} vs ${ubah.chunk})`
  );
});

test("vite.config memasang plugin CSS ber-hash; prerender tidak menulis ulang bundle JS", () => {
  const config = fs.readFileSync(path.join(FRONTEND, "vite.config.js"), "utf8");
  assert.match(config, /pluginCssBerHash\(\{ cssDir:/);
  const prerender = fs.readFileSync(path.join(FRONTEND, "scripts", "prerender.mjs"), "utf8");
  assert.doesNotMatch(prerender, /renameSync/, "CSS disalin ke nama ber-hash, alias polos dipertahankan");
  assert.match(prerender, /copyFileSync/);
});
