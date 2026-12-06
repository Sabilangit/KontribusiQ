// Pembaca sumber frontend untuk tes statis/vm. Struktur frontend/:
//   *.html (kepala halaman) + src/pages/<halaman>/Page.svelte (markup) + src/{lib,pages}/*.js (logika halaman)
//   static/ (aset publik, termasuk static/css/*.css)
const fs = require("fs");
const path = require("path");

const FRONTEND = path.join(__dirname, "..", "..", "frontend");

function findScript(file) {
  const lib = path.join(FRONTEND, "src", "lib", file);
  if (fs.existsSync(lib)) return lib;
  const pagesDir = path.join(FRONTEND, "src", "pages");
  for (const dir of fs.readdirSync(pagesDir)) {
    const candidate = path.join(pagesDir, dir, file);
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Skrip frontend tidak ditemukan: ${file}`);
}

// Gabungkan kepala halaman (frontend/<nama>.html) dengan markup Svelte-nya menjadi HTML utuh.
function composeHtml(file) {
  const name = file.replace(/\.html$/, "");
  const entry = fs.readFileSync(path.join(FRONTEND, file), "utf8");
  let svelte = fs.readFileSync(path.join(FRONTEND, "src", "pages", name, "Page.svelte"), "utf8");
  svelte = svelte.replace(/^<script>[\s\S]*?<\/script>\s*/, "").replace(/&#123;/g, "{").replace(/&#125;/g, "}");
  const shell = svelte.match(/<AppShell>([\s\S]*)<\/AppShell>/);
  if (shell) {
    const snippet = shell[1].match(/\{#snippet dialogs\(\)\}([\s\S]*)\{\/snippet\}/);
    const main = snippet ? shell[1].slice(0, snippet.index) : shell[1];
    svelte =
      '<a class="skip-link" href="#konten">Lewati ke konten utama</a>\n<div id="topbar"></div>\n' +
      `<main class="page" id="konten">${main}</main>\n${snippet ? snippet[1] : ""}`;
  }
  const moduleScript = (entry.match(/<script type="module" src="[^"]+"><\/script>/) || [""])[0];
  return entry.replace(/<body([^>]*)>[\s\S]*<\/body>/, (_, attrs) => `<body${attrs}>\n${svelte}\n${moduleScript}\n</body>`);
}

// Padanan lama `public/<file>`: html -> kepala + markup; js -> modul di src/; css -> static/css; lainnya -> static/.
function frontendPath(file) {
  if (file.endsWith(".html")) throw new Error("Gunakan readFrontend() untuk file .html");
  if (file === "sw.js") return path.join(FRONTEND, "static", file);
  if (file.endsWith(".js")) return findScript(file);
  if (file.endsWith(".css")) return path.join(FRONTEND, "static", "css", file);
  return path.join(FRONTEND, "static", file);
}

// readFrontend("x.html") -> kepala + markup; readFrontend("x.js") -> modul di src/;
// readFrontend("main.js", "<halaman>") -> titik masuk src/pages/<halaman>/main.js.
function readFrontend(file, page) {
  if (page) return fs.readFileSync(path.join(FRONTEND, "src", "pages", page, file), "utf8");
  if (file.endsWith(".html")) return composeHtml(file);
  return fs.readFileSync(frontendPath(file), "utf8");
}

function readFrontendBuffer(file) {
  return fs.readFileSync(frontendPath(file));
}

module.exports = { FRONTEND, frontendPath, readFrontend, readFrontendBuffer };
