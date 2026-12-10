import globals from "globals";
import svelte from "eslint-plugin-svelte";

// Global warisan: dipasang oleh modul di src/lib (window.UI, window.K, ...) dan dipakai skrip halaman
// yang belum diimpor secara eksplisit. Hapus satu per satu saat halaman ditulis ulang secara reaktif.
const legacyGlobals = Object.fromEntries(
  ["UI", "K", "Topbar", "Tour", "api", "el", "formatTanggal", "invalidasiCacheData", "bersihkanCacheSesi"].map((n) => [n, "readonly"])
);

export default [
  { ignores: ["dist/**", "static/**", ".codemod/**", "legacy-public/**"] },
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: { ...globals.browser, ...legacyGlobals },
    },
    rules: { "no-undef": "error", "no-import-assign": "error", "no-const-assign": "error" },
  },
  {
    // File rune Svelte (*.svelte.js) memakai $state dsb. sebagai kata kunci compiler.
    files: ["src/**/*.svelte.js"],
    languageOptions: { globals: { $state: "readonly", $derived: "readonly", $effect: "readonly" } },
  },
  ...svelte.configs["flat/recommended"],
  {
    files: ["src/**/*.svelte", "src/**/*.svelte.js"],
    languageOptions: {
      globals: { ...globals.browser, ...legacyGlobals, $state: "readonly", $derived: "readonly", $effect: "readonly" },
    },
  },
];
