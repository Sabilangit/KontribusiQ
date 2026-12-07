// Pasca-build: sisipkan markup Svelte hasil SSR ke setiap halaman di dist/ (tampilan pertama
// sama seperti HTML statis lama) dan isi daftar precache service worker dengan aset hash offline.html.
import { existsSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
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

// Kunci manifest potongan yang dibutuhkan halaman: rute SPA (Main/Dialogs/logika) atau impor dinamis main.js halaman.
function dynamicKeysFor(name) {
  const block = routesSource.match(new RegExp(`"/${name}\\.html": \\{([\\s\\S]*?)\\n  \\},`));
  if (block) return [...block[1].matchAll(/import\("\.\.\/([^"]+)"\)/g)].map((m) => `src/${m[1]}`);
  return (manifest[`src/pages/${name}/main.js`]?.dynamicImports) || [];
}

function preloadTags(html, name) {
  const files = chunkClosure(dynamicKeysFor(name));
  return [...files]
    .filter((file) => !html.includes(`/${file}"`))
    .map((file) => `  <link rel="modulepreload" crossorigin href="/${file}">\n`)
    .join("");
}

const server = await createServer({ root, appType: "custom", logLevel: "error", server: { middlewareMode: true } });
try {
  const { render } = await server.ssrLoadModule("svelte/server");
  for (const file of readdirSync(dist).filter((f) => f.endsWith(".html"))) {
    const name = file.replace(/\.html$/, "");
    const html = readFileSync(join(dist, file), "utf8");
    if (!html.includes(OUTLET)) throw new Error(`${file}: penanda ${OUTLET} tidak ditemukan`);
    let body;
    if (existsSync(join(root, "src/pages", name, "Main.svelte"))) {
      // Halaman SPA: kerangka bersama (App) + isi halaman (Main/Dialogs).
      const { app } = await server.ssrLoadModule("/src/app/state.svelte.js");
      const { default: App } = await server.ssrLoadModule("/src/app/App.svelte");
      app.Main = (await server.ssrLoadModule(`/src/pages/${name}/Main.svelte`)).default;
      app.Dialogs = (
        await server.ssrLoadModule(
          existsSync(join(root, "src/pages", name, "Dialogs.svelte"))
            ? `/src/pages/${name}/Dialogs.svelte`
            : "/src/components/Empty.svelte"
        )
      ).default;
      ({ body } = render(App));
    } else {
      const { default: Page } = await server.ssrLoadModule(`/src/pages/${name}/Page.svelte`);
      ({ body } = render(Page));
    }
    const withBody = html.replace(OUTLET, () => body);
    writeFileSync(join(dist, file), withBody.replace("</head>", () => `${preloadTags(withBody, name)}</head>`));
  }

  const offline = readFileSync(join(dist, "offline.html"), "utf8");
  const assets = [...offline.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const swPath = join(dist, "sw.js");
  const sw = readFileSync(swPath, "utf8");
  if (!sw.includes("const BUILD_ASSETS = [];")) throw new Error("sw.js: penanda BUILD_ASSETS tidak ditemukan");
  writeFileSync(swPath, sw.replace("const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify([...new Set(assets)])};`));
  rmSync(join(dist, ".vite"), { recursive: true, force: true });
  console.log(`prerender: ${readdirSync(dist).filter((f) => f.endsWith(".html")).length} halaman, ${assets.length} aset offline`);
} finally {
  await server.close();
}
