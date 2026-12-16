const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

// Chunk Vite di /assets/ ber-hash pada namanya, jadi boleh di-cache immutable
// setahun. CSS/JS statis tanpa hash harus tetap revalidate agar perubahan
// langsung terlihat sesudah deploy.
test("aset ber-hash di /assets/ immutable, kode statis tetap revalidate", () => {
  const source = fs.readFileSync(path.join(__dirname, "..", "server.js"), "utf8");
  assert.match(source, /rel\.startsWith\("assets\/"\)/);
  assert.match(source, /-\[A-Za-z0-9_-\]\{8\}/, "deteksi hash pada nama berkas");
  assert.match(source, /public, max-age=31536000, immutable/);
  assert.match(source, /public, max-age=0, must-revalidate/);
});
