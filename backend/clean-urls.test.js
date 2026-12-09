process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";
process.env.SESSION_SECRET = process.env.SESSION_SECRET || "test-session-secret-minimum-32-characters";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { listen } = require("./mock-store.helper");
const { FRONTEND } = require("./test-support/frontend-source");

test("SPA clean URLs: server list matches frontend routes, /dashboard serves the page, guarded admin pages stay guarded", async (t) => {
  const app = require("./server");
  const routesSource = fs.readFileSync(path.join(FRONTEND, "src", "app", "routes.js"), "utf8");
  const frontendPages = [...routesSource.matchAll(/^ {2}"(\/[\w-]+)\.html": \{([\s\S]*?)^  \},/gm)]
    .filter((match) => /^    spa: true,/m.test(match[2]))
    .map((match) => match[1].replace(/\.html$/, ""))
    // proyek-detail.html hanyalah templat untuk alamat /proyek/{id}, bukan alamat bersih sendiri.
    .filter((page) => page !== "/proyek-detail")
    .sort();
  assert.ok(frontendPages.length >= 9);
  assert.deepEqual([...app.SPA_CLEAN_PAGES].sort(), frontendPages);

  const baseUrl = await listen(t, app);

  const clean = await fetch(`${baseUrl}/dashboard`);
  assert.equal(clean.status, 200);
  assert.match(clean.headers.get("content-type") || "", /text\/html/);
  assert.match(await clean.text(), /<title>Dashboard — KontribusiQ<\/title>/);

  const withQuery = await fetch(`${baseUrl}/proyek?status=berjalan`);
  assert.equal(withQuery.status, 200);
  assert.match(await withQuery.text(), /<title>Proyek Saya — KontribusiQ<\/title>/);

  // Detail proyek: /proyek/{id} dilayani dari templat detail; alamat lama dialihkan permanen.
  const detail = await fetch(`${baseUrl}/proyek/3?action=invite`);
  assert.equal(detail.status, 200);
  assert.match(await detail.text(), /<title>Detail Proyek — KontribusiQ<\/title>/);
  const bukanId = await fetch(`${baseUrl}/proyek/abc`, { redirect: "manual" });
  assert.notEqual(bukanId.status, 200);
  const lamaDaftar = await fetch(`${baseUrl}/proyek-saya.html?status=telat`, { redirect: "manual" });
  assert.equal(lamaDaftar.status, 301);
  assert.equal(lamaDaftar.headers.get("location"), "/proyek?status=telat");
  const lamaDetail = await fetch(`${baseUrl}/proyek.html?id=3&action=invite`, { redirect: "manual" });
  assert.equal(lamaDetail.status, 301);
  assert.equal(lamaDetail.headers.get("location"), "/proyek/3?action=invite");

  // Halaman publik non-SPA: daftar eksplisit, dan alamat bersih /masuk menyajikan hasil prerender.
  assert.deepEqual([...app.PUBLIC_CLEAN_PAGES].sort(), ["/daftar", "/demo", "/lupa-password", "/masuk", "/reset-password"]);
  const publicClean = await fetch(`${baseUrl}/masuk`);
  assert.equal(publicClean.status, 200);
  assert.match(publicClean.headers.get("content-type") || "", /text\/html/);
  assert.match(await publicClean.text(), /<title>Masuk — KontribusiQ<\/title>/);

  // Halaman admin tidak ikut daftar bersih: /admin tidak boleh menyajikan admin.html tanpa penjaga sesi.
  const adminClean = await fetch(`${baseUrl}/admin`, { headers: { accept: "text/html" } });
  assert.equal(adminClean.status, 404);
  const adminHtml = await fetch(`${baseUrl}/admin.html`, { redirect: "manual" });
  assert.equal(adminHtml.status, 302);
});
