const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const { FRONTEND } = require("./test-support/frontend-source");

// Semua halaman berpindah tanpa reload (SPA). Pengecualian hanya 404/offline:
// keduanya halaman tujuan akhir dari server/service worker, bukan tujuan navigasi.
const NON_SPA = new Set(["404", "offline"]);

test("semua rute kecuali 404/offline adalah SPA dengan URL bersih", () => {
  const source = fs.readFileSync(path.join(FRONTEND, "src", "app", "routes.js"), "utf8");
  const blocks = [...source.matchAll(/^ {2}"(\/[^"]+\.html)": \{([\s\S]*?)^ {2}\},/gm)];
  assert.ok(blocks.length >= 20, `rute terbaca hanya ${blocks.length}`);

  for (const [, key, body] of blocks) {
    const name = body.match(/name: "([^"]+)"/)?.[1];
    assert.ok(name, `${key} tanpa name`);
    if (NON_SPA.has(name)) {
      assert.doesNotMatch(body, /spa: true/, `${name} sengaja bukan SPA`);
    } else {
      assert.match(body, /spa: true/, `${name} (${key}) harus spa: true`);
      assert.match(body, /clean: true/, `${name} (${key}) harus clean: true`);
    }
  }
});

// Masuk/daftar kini SPA, jadi navigasi dari landing melewati guard server
// (createAuthPageGuard). Cerminnya di klien: AuthForm mengecek /api/me saat
// mount dan mengalihkan sesi valid ke /dashboard. /api/me sendiri menolak
// sesi yang dicabut dan akun nonaktif, jadi tidak ada pantulan masuk<->dashboard.
test("halaman auth SPA tetap mengalihkan pengguna yang sudah login", () => {
  const form = fs.readFileSync(
    path.join(FRONTEND, "src", "components", "AuthForm.svelte"),
    "utf8"
  );
  assert.match(form, /fetch\("\/api\/me"\)/);
  assert.match(form, /if \(response\.ok\) location\.href = "\/dashboard";/);
});
