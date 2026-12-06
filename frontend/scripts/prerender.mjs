// Pasca-build: sisipkan markup Svelte hasil SSR ke setiap halaman di dist/ (tampilan pertama
// sama seperti HTML statis lama) dan isi daftar precache service worker dengan aset hash offline.html.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createServer } from "vite";

const root = join(import.meta.dirname, "..");
const dist = join(root, "dist");
const OUTLET = "<!--ssr-outlet-->";

const server = await createServer({ root, appType: "custom", logLevel: "error", server: { middlewareMode: true } });
try {
  const { render } = await server.ssrLoadModule("svelte/server");
  for (const file of readdirSync(dist).filter((f) => f.endsWith(".html"))) {
    const name = file.replace(/\.html$/, "");
    const html = readFileSync(join(dist, file), "utf8");
    if (!html.includes(OUTLET)) throw new Error(`${file}: penanda ${OUTLET} tidak ditemukan`);
    const { default: Page } = await server.ssrLoadModule(`/src/pages/${name}/Page.svelte`);
    const { body } = render(Page);
    writeFileSync(join(dist, file), html.replace(OUTLET, () => body));
  }

  const offline = readFileSync(join(dist, "offline.html"), "utf8");
  const assets = [...offline.matchAll(/<(?:script|link)\b[^>]*\b(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  const swPath = join(dist, "sw.js");
  const sw = readFileSync(swPath, "utf8");
  if (!sw.includes("const BUILD_ASSETS = [];")) throw new Error("sw.js: penanda BUILD_ASSETS tidak ditemukan");
  writeFileSync(swPath, sw.replace("const BUILD_ASSETS = [];", `const BUILD_ASSETS = ${JSON.stringify([...new Set(assets)])};`));
  console.log(`prerender: ${readdirSync(dist).filter((f) => f.endsWith(".html")).length} halaman, ${assets.length} aset offline`);
} finally {
  await server.close();
}
