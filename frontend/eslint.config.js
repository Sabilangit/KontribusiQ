import globals from "globals";
import svelte from "eslint-plugin-svelte";

export default [
  { ignores: ["dist/**", "static/**", ".codemod/**", "legacy-public/**"] },
  {
    files: ["src/**/*.js"],
    languageOptions: {
      ecmaVersion: 2024,
      sourceType: "module",
      globals: { ...globals.browser },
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
      globals: { ...globals.browser, $state: "readonly", $derived: "readonly", $effect: "readonly" },
    },
  },
];
