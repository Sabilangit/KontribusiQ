process.env.FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || "test-project";

const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const express = require("express");
const { listen } = require("./mock-store.helper");

const { FRONTEND, readFrontend } = require("./test-support/frontend-source");

// Server statis menyajikan hasil build frontend (npm run build).
const PUB = path.join(FRONTEND, "dist");

test("SEO metadata, absolute Open Graph URLs, sitemap.xml, robots.txt, and CSP-safe JSON-LD", () => {
  const indexHtml = readFrontend("index.html");
  const demoHtml = readFrontend("demo.html");
  const indexSource = fs.readFileSync(path.join(FRONTEND, "index.html"), "utf8");
  const sitemapXml = readFrontend("sitemap.xml");
  const robotsTxt = readFrontend("robots.txt");

  // Absolute canonical, og:url, og:image, twitter:image on index.html and demo.html
  for (const [name, html] of [
    ["index.html", indexHtml],
    ["demo.html", demoHtml],
  ]) {
    assert.match(html, /<link rel="canonical" href="https:\/\/[^"]+">/, `${name} needs absolute canonical`);
    assert.match(html, /<meta property="og:url" content="https:\/\/[^"]+">/, `${name} needs absolute og:url`);
    assert.match(
      html,
      /<meta property="og:image" content="https:\/\/[^"]+\/og-image\.png">/,
      `${name} needs absolute og:image`
    );
    assert.match(
      html,
      /<meta name="twitter:image" content="https:\/\/[^"]+\/og-image\.png">/,
      `${name} needs absolute twitter:image`
    );
    // Satu-satunya skrip inline yang boleh: tema awal di head, yang hash
    // sha256 isinya tercantum di CSP (lib/security.js), bukan unsafe-inline.
    const security = fs.readFileSync(path.join(__dirname, "..", "lib", "security.js"), "utf8");
    for (const cocok of html.matchAll(/<script(?![^>]*src=|[^>]*type="application\/ld\+json")[^>]*>([\s\S]*?)<\/script>/gi)) {
      const hash = crypto.createHash("sha256").update(cocok[1]).digest("base64");
      assert.ok(security.includes(`'sha256-${hash}'`), `${name} inline script hash must be in CSP`);
    }
    assert.doesNotMatch(html, /\bstyle\s*=/i, `${name} must not have inline style`);
  }

  // Landing page includes structured data rendered by Svelte.
  assert.match(indexHtml, /href="demo"/);
  assert.match(indexSource, /<script type="module" src="\/src\/app\/main\.js"><\/script>/);
  assert.deepEqual(fs.readdirSync(FRONTEND).filter((file) => file.endsWith(".html")), ["index.html"]);
  assert.doesNotMatch(fs.readFileSync(path.join(FRONTEND, "src", "app", "routes.js"), "utf8"), /pages\/index\/seo-schema\.js/);
  const structuredDataMatch = indexHtml.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(structuredDataMatch, "index.html needs prerendered JSON-LD");
  const structuredData = JSON.parse(structuredDataMatch[1]);
  assert.ok(structuredData["@graph"].some((entity) => entity["@type"] === "SoftwareApplication"));
  const faqSchema = structuredData["@graph"].find((entity) => entity["@type"] === "FAQPage");
  assert.equal(faqSchema.mainEntity.length, 7);

  // Sitemap & robots.txt
  assert.match(sitemapXml, /<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/);
  assert.match(sitemapXml, /<loc>https:\/\/[^<]+\/<\/loc>/);
  assert.match(sitemapXml, /<loc>https:\/\/[^<]+\/demo<\/loc>/);
  assert.match(robotsTxt, /Allow: \/demo/);
  // Halaman auth tidak boleh terindeks / masuk sitemap: form password terindeks di domain
  // baru memicu flag phishing Google Safe Browsing (kejadian 2026-12-12).
  assert.doesNotMatch(sitemapXml, /\/(masuk|daftar)\.html<\/loc>/);
  for (const page of ["masuk.html", "daftar.html", "lupa-password.html", "reset-password.html"]) {
    assert.match(readFrontend(page), /<meta name="robots" content="noindex, nofollow">/, `${page} must be noindex`);
  }
  for (const [name, html] of [["index.html", indexHtml], ["demo.html", demoHtml]]) {
    assert.match(html, /<meta name="robots" content="index, follow">/, `${name} stays indexable`);
  }
  assert.match(robotsTxt, /Sitemap: https:\/\/[^\s]+\/sitemap\.xml/);
});

test("Interactive Demo page is self-contained, accessible, CSP-safe, and uses valid icons", () => {
  const demoHtml = readFrontend("demo.html");
  // Migrasi Svelte: logika demo kini di Page.svelte + demo-utils.js + demo-data.js
  // (bukan demo.js). Ikon kini via <use href="/icons.svg#nama">, bukan ikon("nama").
  const demoJs = [
    readFrontend("Page.svelte", "demo"),
    readFrontend("demo-utils.js", "demo"),
    readFrontend("demo-data.js", "demo"),
  ].join("\n");
  const demoCss = readFrontend("demo.css");
  const iconsSvg = readFrontend("icons.svg");

  // Accessibility structure
  assert.match(demoHtml, /<html lang="id">/);
  assert.match(demoHtml, /class="skip-link"\s+href="#konten"/);
  assert.match(demoHtml, /<main id="konten"/);
  assert.equal((demoHtml.match(/<h1[\s>]/g) || []).length, 1);
  assert.match(demoHtml, /role="tablist"/);
  assert.match(demoHtml, /role="tabpanel"/);

  // Zero backend API calls or innerHTML in demo.js
  assert.doesNotMatch(demoJs, /\/api\//, "demo.js must stay 100% client-side without /api/ calls");
  assert.doesNotMatch(demoJs, /innerHTML|outerHTML|insertAdjacentHTML/, "demo.js must not use innerHTML");
  // Direktif Svelte `style:` mengatur gaya via CSSOM (aman CSP), bukan atribut style inline;
  // yang dicek di sini adalah atribut style="..." (ditolak CSP tanpa 'unsafe-inline').
  assert.doesNotMatch(demoJs, /\bstyle\s*=/, "demo.js must not set inline style attribute");
  assert.doesNotMatch(demoCss, /gradient/i, "demo.css follows clean flat token aesthetic");

  // Every icon used by demo.js exists in icons.svg
  const validIcons = new Set([...iconsSvg.matchAll(/<symbol id="([\w-]+)"/g)].map((m) => m[1]));
  const usedIcons = new Set([
    ...demoJs.matchAll(/icons\.svg#([\w-]+)/g),
    ...demoJs.matchAll(/"(sun|moon)"/g),
  ].map((m) => m[1]));
  for (const name of usedIcons) {
    assert.ok(validIcons.has(name), `demo.js references unknown icon: ${name}`);
  }
});

test("Public static server serves /demo.html, /sitemap.xml, and /robots.txt without auth", async (t) => {
  const app = express();
  app.use(
    express.static(PUB, {
      setHeaders(res, filePath) {
        if (path.basename(filePath).toLowerCase() === "sitemap.xml") {
          res.setHeader("Content-Type", "application/xml; charset=utf-8");
        }
      },
    })
  );
  const baseUrl = await listen(t, app);

  const demoRes = await fetch(`${baseUrl}/demo.html`);
  assert.equal(demoRes.status, 200);
  assert.match(await demoRes.text(), /Mode Demo Interaktif/);

  const sitemapRes = await fetch(`${baseUrl}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  assert.match(sitemapRes.headers.get("content-type") || "", /application\/xml/);

  const robotsRes = await fetch(`${baseUrl}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  assert.match(await robotsRes.text(), /Sitemap:/);
});
