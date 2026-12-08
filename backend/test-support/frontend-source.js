// Pembaca frontend untuk tes statis/vm. HTML dibaca dari hasil prerender; sumber entry tunggal ada di index.html.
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

function composeHtml(file) {
  return fs.readFileSync(path.join(FRONTEND, "dist", file), "utf8");
}

// Padanan lama `public/<file>`: html -> kepala + markup; js -> modul di src/; css -> static/css; lainnya -> static/.
function frontendPath(file) {
  if (file.endsWith(".html")) throw new Error("Gunakan readFrontend() untuk file .html");
  if (file === "sw.js") return path.join(FRONTEND, "static", file);
  if (file.endsWith(".js")) return findScript(file);
  if (file.endsWith(".css")) return path.join(FRONTEND, "static", "css", file);
  return path.join(FRONTEND, "static", file);
}

// readFrontend("x.html") -> HTML hasil prerender; readFrontend("x.js") -> modul di src/;
// readFrontend("main.js", "<halaman>") -> titik masuk lama src/pages/<halaman>/main.js saat masih ada.
function readFrontend(file, page) {
  if (page) return fs.readFileSync(path.join(FRONTEND, "src", "pages", page, file), "utf8");
  if (file.endsWith(".html")) return composeHtml(file);
  return unwrapPageLogic(fs.readFileSync(frontendPath(file), "utf8"));
}

// Logika halaman SPA dibungkus `export default async function jalankan() { ... }` agar router bisa menjalankannya
// ulang. Tes mengevaluasi kodenya sebagai skrip biasa, jadi pembungkus itu dilepas di sini.
function unwrapPageLogic(code) {
  return code
    .replace("// @kq-page-start\nexport default async function jalankan() {\n", "")
    .replace(/\n\}\n\/\/ @kq-page-end\n?$/, "\n");
}

function readFrontendBuffer(file) {
  return fs.readFileSync(frontendPath(file));
}

module.exports = { FRONTEND, frontendPath, readFrontend, readFrontendBuffer };
