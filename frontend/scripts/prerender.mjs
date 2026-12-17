// Pasca-build: satu template sumber menghasilkan HTML prerender untuk tiap rute.
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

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

// CSS statis diberi hash isi pada namanya (css/design-<hash8>.css) agar server
// dan service worker dapat menyajikannya immutable/cache-first seperti chunk
// JS ber-hash, tanpa revalidasi jaringan tiap kunjungan. Sumber routes.js dan
// sw.js tetap memakai nama polos (dev server); hanya hasil build yang ditulis
// ulang: berkas CSS diganti namanya dan semua rujukan "/css/<nama>.css" di
// HTML, bundle JS, dan sw.js diganti ke nama ber-hash yang sama, sehingga
// pasangan HTML/CSS/JS pasca-deploy selalu sinkron.
function hashCssAssets() {
  const cssDir = join(dist, "css");
  if (!existsSync(cssDir)) return 0;
  const peta = new Map();
  for (const nama of readdirSync(cssDir)) {
    if (!nama.endsWith(".css")) continue;
    const isi = readFileSync(join(cssDir, nama));
    const hash = createHash("sha256").update(isi).digest("hex").slice(0, 8);
    const baru = nama.replace(/\.css$/, `-${hash}.css`);
    renameSync(join(cssDir, nama), join(cssDir, baru));
    peta.set(`/css/${nama}`, `/css/${baru}`);
  }
  if (!peta.size) return 0;
  const tulisUlang = (dir) => {
    for (const entri of readdirSync(dir, { withFileTypes: true })) {
      const jalur = join(dir, entri.name);
      if (entri.isDirectory()) {
        if (entri.name !== "css") tulisUlang(jalur);
      } else if (/\.(html|js|json|webmanifest)$/.test(entri.name)) {
        let teks = readFileSync(jalur, "utf8");
        let berubah = false;
        for (const [lama, baru] of peta) {
          if (teks.includes(lama)) {
            teks = teks.split(lama).join(baru);
            berubah = true;
          }
        }
        if (berubah) writeFileSync(jalur, teks);
      }
    }
  };
  tulisUlang(dist);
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
