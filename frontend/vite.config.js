import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig } from "vite";

// Setiap file *.html di frontend/ adalah satu halaman (multi-page app), sama seperti struktur lama.
const pages = readdirSync(import.meta.dirname).filter((f) => f.endsWith(".html"));

export default defineConfig({
  publicDir: "static",
  plugins: [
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
