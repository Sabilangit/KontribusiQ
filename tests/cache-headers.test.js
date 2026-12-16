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

// Header immutable saja tidak cukup: service worker yang mem-fetch chunk
// ber-hash dengan cache:"no-cache" memaksa revalidasi jaringan tiap kunjungan
// dan menetralkan optimasinya. SW harus cache-first untuk aset ber-hash,
// sementara kode statis tetap network-first.
test("service worker cache-first untuk aset ber-hash", () => {
  const sw = fs.readFileSync(
    path.join(__dirname, "..", "frontend", "static", "sw.js"),
    "utf8"
  );
  assert.match(sw, /HASHED_ASSET_RE = \/\^\\\/assets\\\//, "deteksi aset ber-hash di SW");
  const hashedBranch = sw.indexOf("if (HASHED_ASSET_RE.test(url.pathname)) {");
  const codeBranch = sw.indexOf("if (CODE_ASSET_RE.test(url.pathname)");
  assert.ok(hashedBranch >= 0, "cabang aset ber-hash ada");
  assert.ok(codeBranch > hashedBranch, "cabang ber-hash mendahului network-first statis");
  assert.doesNotMatch(
    sw.slice(hashedBranch, codeBranch),
    /no-cache/,
    "cabang ber-hash tidak boleh revalidasi jaringan"
  );
  assert.match(sw, /cache: "no-cache"/, "kode statis tetap bypass HTTP cache");
});
