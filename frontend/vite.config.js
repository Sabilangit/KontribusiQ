import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// Setiap file *.html di frontend/ adalah satu halaman (multi-page app), sama seperti struktur lama.
const pages = readdirSync(import.meta.dirname).filter((f) => f.endsWith(".html"));

// Dev server: alamat bersih halaman SPA (/dashboard) dilayani dari file .html-nya, seperti di server produksi.
// Daftar diambil dari teks routes.js (bukan di-import: file itu memuat modul .svelte yang tidak bisa dibundel config).
const routesSource = readFileSync(resolve(import.meta.dirname, "src/app/routes.js"), "utf8");
const spaPages = new Set([...routesSource.matchAll(/^ {2}"(\/[\w-]+)\.html": \{/gm)].map((m) => m[1]));
// Halaman publik non-SPA; daftar yang sama dengan PUBLIC_CLEAN_PAGES di backend/server.js.
const publicCleanPages = new Set(["/masuk", "/daftar", "/lupa-password", "/reset-password", "/demo"]);
const cleanUrlsDev = {
  name: "kq-clean-urls",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const [path, query] = (req.url || "").split("?");
      if (spaPages.has(path) || publicCleanPages.has(path)) req.url = `${path}.html${query ? `?${query}` : ""}`;
      next();
    });
  },
};

export default defineConfig({
  publicDir: "static",
  plugins: [
    cleanUrlsDev,
    svelte({
      compilerOptions: {
        // Markup halaman dimigrasi apa adanya: spasi antar-node tidak boleh berubah.
        preserveWhitespace: true,
      },
      // Peringatan a11y dari markup lama tidak diubah di tahap migrasi ini (tanpa perubahan UI).
      onwarn(warning, handler) {
        if (warning.code.startsWith("a11y_") || warning.code.startsWith("css_")) return;
        handler(warning);
      },
    }),
  ],
  build: {
    outDir: "dist",
    manifest: true, // dipakai scripts/prerender.mjs untuk modulepreload potongan halaman
    emptyOutDir: true,
    rollupOptions: {
      input: Object.fromEntries(pages.map((f) => [f.replace(/\.html$/, ""), resolve(import.meta.dirname, f)])),
    },
  },
  server: {
    port: 5173,
    proxy: { "/api": process.env.API_URL || "http://localhost:3000" },
  },
});
