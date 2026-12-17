// Pasca-build: satu template sumber menghasilkan HTML prerender untuk tiap rute.
import { copyFileSync, existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";
import { petaCssBerHash } from "./css-ber-hash.mjs";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const OUTLET = "<!--ssr-outlet-->";

// Peta potongan hasil build (manifest Vite) untuk modulepreload: potongan halaman yang diimpor dinamis baru
// ketahuan setelah main.js berjalan, jadi tanpa petunjuk ini jaringan lambat memuatnya berurutan.
const manifestPath = join(dist, ".vite", "manifest.json");
const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, "utf8")) : {};
const routesSource = readFileSync(join(root, "src/app/routes.js"), "utf8");

function chunkClosure(keys) {
  const files = new Set();
  const seen = new Set();
  const visit = (key) => {
    const chunk = manifest[key];
    if (!chunk || seen.has(key)) return;
    seen.add(key);
    files.add(chunk.file);
    (chunk.imports || []).forEach(visit);
  };
  keys.forEach(visit);
  return files;
}

// Sebagian chunk gabungan tidak punya kunci src di manifest (kuncinya
// "_<nama>-<hash>.js"), mis. Main detail proyek setelah tab/dialognya dimuat
// malas. Urutan dynamicImports entri index sejajar urutan import() di
// routes.js, jadi kunci chunk sebenarnya dapat dipetakan dari posisi itu.
const kunciChunkSebenarnya = new Map();
{
  const semuaImporRute = [...routesSource.matchAll(/import\("\.\.\/([^"]+)"\)/g)].map((m) => `src/${m[1]}`);
  const imporDinamisEntri = manifest["index.html"]?.dynamicImports || [];
  if (semuaImporRute.length === imporDinamisEntri.length) {
    semuaImporRute.forEach((src, i) => {
      if (!manifest[src] && manifest[imporDinamisEntri[i]]) {
        kunciChunkSebenarnya.set(src, imporDinamisEntri[i]);
      }
    });
  }
}

// Kunci manifest potongan yang dibutuhkan halaman: rute SPA (Main/Dialogs/logika) atau impor dinamis main.js halaman.
function dynamicKeysFor(pathname) {
  const escaped = pathname.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const block = routesSource.match(new RegExp(`"${escaped}": \\{([\\s\\S]*?)\\n  \\},`));
  if (block) {
    return [...block[1].matchAll(/import\("\.\.\/([^"]+)"\)/g)].map((m) => {
      const src = `src/${m[1]}`;
      return kunciChunkSebenarnya.get(src) || src;
    });
  }
  return [];
}

function preloadTags(html, pathname) {
  const files = chunkClosure(dynamicKeysFor(pathname));
  return [...files]
    .filter((file) => !html.includes(`/${file}"`))
    .map((file) => `  <link rel="modulepreload" crossorigin href="/${file}">\n`)
    .join("");
}

function setMeta(html, attribute, value, content) {
  const tagPattern = new RegExp(`<meta\\b(?=[^>]*\\b${attribute}="${value}")[^>]*>`);
  if (content == null) return html.replace(tagPattern, "");
  return html.replace(tagPattern, (tag) => tag.replace(/content="[^"]*"/, `content="${content}"`));
}

function pageHead(html, route) {
  let output = html.replace(/<title>[^<]*<\/title>/, `<title>${route.title}</title>`);
  if (route.canonical) {
    output = output.replace(/<link rel="canonical" href="[^"]*">/, `<link rel="canonical" href="${route.canonical}">`);
    output = setMeta(output, "property", "og:url", route.canonical);
  } else {
    output = output.replace(/<link rel="canonical" href="[^"]*">/, "");
    output = setMeta(output, "property", "og:url", null);
  }
  // Hanya halaman publik ber-canonical (landing + demo) yang boleh terindeks. Halaman auth/app
  // noindex: form password di domain baru yang terindeks memicu classifier phishing Safe Browsing.
  output = setMeta(output, "name", "robots", route.canonical ? "index, follow" : "noindex, nofollow");
  output = setMeta(output, "name", "description", route.description || null);
  output = setMeta(output, "property", "og:title", route.description ? route.title : null);
  output = setMeta(output, "property", "og:description", route.description || null);
  output = setMeta(output, "name", "twitter:title", route.description ? route.title : null);
  output = setMeta(output, "name", "twitter:description", route.description || null);
  return output;
}

// CSS statis disalin ke nama ber-hash isi (css/design-<hash8>.css) agar server
// dan service worker dapat menyajikannya immutable/cache-first seperti chunk
// JS ber-hash, tanpa revalidasi jaringan tiap kunjungan. Rujukan di bundle JS
// sudah diganti ke nama ber-hash oleh plugin Vite sebelum chunk dinamai dari
// isinya (scripts/css-ber-hash.mjs) — bundle JS TIDAK ditulis ulang di sini,
// karena menulis ulang isi chunk pasca-build membatalkan hash namanya.
// Di sini hanya rujukan HTML prerender dan sw.js yang diganti ke nama
// ber-hash yang sama, sehingga pasangan HTML/CSS/JS pasca-deploy sinkron.
//
// Salinan nama polos dipertahankan satu release sebagai alias transisi: tab
// yang terbuka sebelum deploy masih menunjuk /css/<nama>.css (dan
// /theme-init.js) dari HTML lama. Server menyajikan nama polos
// must-revalidate dan SW network-first, jadi alias tidak ikut immutable/
// cache-first; klien baru tidak pernah memintanya. Hapus alias (salinan nama
// polos + static/theme-init.js) pada release berikutnya.
function hashCssAssets() {
  const cssDir = join(dist, "css");
  if (!existsSync(cssDir)) return 0;
  const peta = petaCssBerHash(cssDir);
  for (const [polos, berHash] of peta) {
    copyFileSync(join(cssDir, polos.slice("/css/".length)), join(cssDir, berHash.slice("/css/".length)));
  }
  if (!peta.size) return 0;
  const tulisUlang = (jalur) => {
    let teks = readFileSync(jalur, "utf8");
    let berubah = false;
    for (const [lama, baru] of peta) {
      if (teks.includes(lama)) {
        teks = teks.split(lama).join(baru);
        berubah = true;
      }
    }
    if (berubah) writeFileSync(jalur, teks);
  };
  for (const entri of readdirSync(dist, { withFileTypes: true })) {
    if (entri.isFile() && (entri.name.endsWith(".html") || entri.name === "sw.js")) {
      tulisUlang(join(dist, entri.name));
    }
  }
  return peta.size;
}

const server = await createServer({ root, appType: "custom", logLevel: "error", server: { middlewareMode: true } });
try {
  const { render } = await server.ssrLoadModule("svelte/server");
  const { routes } = await server.ssrLoadModule("/src/app/routes.js");
  const template = readFileSync(join(dist, "index.html"), "utf8");
  const { app } = await server.ssrLoadModule("/src/app/state.svelte.js");
  const { default: App } = await server.ssrLoadModule("/src/app/App.svelte");
  for (const [pathname, route] of Object.entries(routes)) {
    const file = pathname === "/" ? "index.html" : pathname.replace(/^\//, "");
    let html = template;
    if (!html.includes(OUTLET)) throw new Error(`${file}: penanda ${OUTLET} tidak ditemukan`);
    if (route.page) {
      app.Page = (await route.page()).default;
      app.Main = null;
      app.Dialogs = null;
    } else {
      app.Page = null;
      app.Main = (await route.main()).default;
      app.Dialogs = (await route.dialogs()).default;
    }
    let body;
    let head;
    ({ body, head } = render(App));
    html = pageHead(html, route).replace(OUTLET, () => body);
    if (head) html = html.replace("</head>", `${head}</head>`);
    if (route.bodyClass) html = html.replace("<body>", `<body class="${route.bodyClass}">`);
    const styles = (route.css || []).map((href) => `  <link rel="stylesheet" href="${href}" data-kq-css>\n`).join("");
    html = html.replace("</head>", `${styles}${preloadTags(html, pathname)}</head>`);
    writeFileSync(join(dist, file), html);
  }

  const offline = readFileSync(join(dist, "offline.html"), "utf8");
  const assets = [...offline.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const swPath = join(dist, "sw.js");
  const sw = readFileSync(swPath, "utf8");
  if (!sw.includes("const BUILD_ASSETS = [];")) throw new Error("sw.js: penanda BUILD_ASSETS tidak ditemukan");
  writeFileSync(swPath, sw.replace("const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify([...new Set(assets)])};`));
  const jumlahCss = hashCssAssets();
  rmSync(join(dist, ".vite"), { recursive: true, force: true });
  console.log(`prerender: ${Object.keys(routes).length} halaman dari satu entry, ${assets.length} aset offline, ${jumlahCss} CSS ber-hash`);
} finally {
  await server.close();
}
