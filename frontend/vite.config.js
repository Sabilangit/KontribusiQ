import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// Dev server: semua rute menggunakan satu entry HTML, seperti hasil build.
const routesSource = readFileSync(resolve(import.meta.dirname, "src/app/routes.js"), "utf8");
const pagePaths = new Set(
  [...routesSource.matchAll(/^ {2}"(\/[\w-]+\.html)": \{/gm)].flatMap((m) => [m[1], m[1].replace(/\.html$/, "")])
);
const cleanUrlsDev = {
  name: "kq-clean-urls",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      const [path, query] = (req.url || "").split("?");
      if (pagePaths.has(path) || /^\/proyek\/[1-9]\d*\/?$/.test(path)) req.url = `/index.html${query ? `?${query}` : ""}`;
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
      input: resolve(import.meta.dirname, "index.html"),
    },
  },
  server: {
    port: 5173,
    proxy: { "/api": process.env.API_URL || "http://localhost:3000" },
  },
});
