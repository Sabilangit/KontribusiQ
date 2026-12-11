// Turunkan seluruh aset ikon dan gambar pratinjau merek dari satu sumber frontend/static/logo.svg.
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = join(import.meta.dirname, "..");
const staticDir = join(root, "static");
const logoPath = join(staticDir, "logo.svg");

const BRAND_BLUE = "#2563eb";
const BRAND_MINT = "#60e9d6";
const BRAND_NAVY = "#0c1526";

function findBrowserExecutable() {
  const candidates = [
    process.env.CHROME_PATH,
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].filter(Boolean);
  const found = candidates.find((p) => existsSync(p));
  if (!found) {
    throw new Error(
      "Browser Chromium/Edge tidak ditemukan. Set environment variable CHROME_PATH untuk menjalankan generator aset."
    );
  }
  return found;
}

function extractSymbolGroup(logoSvg) {
  const match = logoSvg.match(/<g id="brand-symbol">([\s\S]*?)<\/g>/);
  if (!match) {
    throw new Error('logo.svg tidak memiliki elemen <g id="brand-symbol">.');
  }
  return match[1].trim();
}

function buildFaviconSvg(logoSvg) {
  return logoSvg.replace(
    /  <g id="brand-symbol">\r?\n([\s\S]*?)\r?\n  <\/g>/,
    (_, inner) =>
      inner
        .split(/\r?\n/)
        .map((line) => line.replace(/^ {2}/, ""))
        .join("\n")
  );
}

function buildSquareBadgeSvg(symbolInner, scale, background = BRAND_BLUE) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <rect width="512" height="512" fill="${background}"/>
  <g transform="translate(256 256) scale(${scale}) translate(-256 -256)">
    ${symbolInner}
  </g>
</svg>`;
}

function wrapSvgHtml(svgMarkup, width, height, background = "transparent") {
  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    background: ${background};
  }
  svg {
    display: block;
    width: ${width}px;
    height: ${height}px;
  }
</style>
</head>
<body>${svgMarkup}</body>
</html>`;
}

function buildOgHtml(logoSvg) {
  const inlineLogo = logoSvg
    .replace("<svg ", '<svg width="140" height="140" ')
    .replace(/\s+role="img"\s+aria-label="[^"]*"/, ' aria-hidden="true"');

  return `<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: 1200px;
    height: 630px;
    overflow: hidden;
    background: ${BRAND_NAVY};
    color: #ffffff;
    font-family: "Bricolage Grotesque", "Segoe UI", system-ui, -apple-system, sans-serif;
  }
  .canvas {
    position: relative;
    width: 1200px;
    height: 630px;
    padding: 68px 80px;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
    background:
      radial-gradient(640px circle at 16% 18%, rgba(37, 99, 235, 0.34), transparent 62%),
      radial-gradient(520px circle at 88% 84%, rgba(96, 233, 214, 0.16), transparent 60%),
      linear-gradient(140deg, #0c1526 0%, #101c34 55%, #0b1322 100%);
  }
  .grid {
    position: absolute;
    inset: 0;
    background-image:
      linear-gradient(to right, rgba(255, 255, 255, 0.045) 1px, transparent 1px),
      linear-gradient(to bottom, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
    background-size: 48px 48px;
    mask-image: linear-gradient(to bottom, rgba(0, 0, 0, 0.75), rgba(0, 0, 0, 0.15));
    pointer-events: none;
  }
  .frame {
    position: absolute;
    inset: 24px;
    border-radius: 28px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    pointer-events: none;
  }
  .top {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .pill {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    padding: 10px 18px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.07);
    border: 1px solid rgba(255, 255, 255, 0.14);
    color: #dbe7ff;
    font-size: 20px;
    font-weight: 600;
    letter-spacing: 0.01em;
  }
  .pill-dot {
    width: 10px;
    height: 10px;
    border-radius: 999px;
    background: ${BRAND_MINT};
    box-shadow: 0 0 12px rgba(96, 233, 214, 0.75);
  }
  .center {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    gap: 44px;
  }
  .logo-wrap {
    flex: none;
    width: 140px;
    height: 140px;
    border-radius: 34px;
    box-shadow:
      0 24px 48px -12px rgba(37, 99, 235, 0.55),
      0 0 0 1px rgba(255, 255, 255, 0.14);
  }
  .copy {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }
  .wordmark {
    font-size: 86px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: -0.035em;
    color: #ffffff;
  }
  .wordmark .q {
    color: ${BRAND_MINT};
  }
  .tagline {
    font-size: 32px;
    font-weight: 600;
    line-height: 1.25;
    color: #e6eefc;
    letter-spacing: -0.015em;
  }
  .bottom {
    position: relative;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding-top: 24px;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    font-size: 22px;
    font-weight: 500;
    color: #a9bad8;
  }
  .features {
    display: flex;
    align-items: center;
    gap: 16px;
  }
  .sep {
    color: ${BRAND_MINT};
    font-weight: 700;
  }
  .domain {
    padding: 8px 18px;
    border-radius: 999px;
    background: rgba(37, 99, 235, 0.24);
    border: 1px solid rgba(96, 233, 214, 0.35);
    color: #ffffff;
    font-weight: 600;
    font-size: 20px;
  }
</style>
</head>
<body>
  <div class="canvas">
    <div class="grid"></div>
    <div class="frame"></div>
    <div class="top">
      <div class="pill"><span class="pill-dot"></span><span>Ruang Kerja Akademik</span></div>
    </div>
    <div class="center">
      <div class="logo-wrap">${inlineLogo}</div>
      <div class="copy">
        <div class="wordmark">Kontribusi<span class="q">Q</span></div>
        <div class="tagline">Kerja kelompok, kontribusi terlihat.</div>
      </div>
    </div>
    <div class="bottom">
      <div class="features">
        <span>Proyek kelompok berbobot</span>
        <span class="sep">·</span>
        <span>Skor 40/20/40</span>
        <span class="sep">·</span>
        <span>Tugas individu Kanban &amp; .ics</span>
      </div>
      <div class="domain">kontribusiq.web.id</div>
    </div>
  </div>
</body>
</html>`;
}

async function launchBrowserCdp(browserPath, userDataDir) {
  const proc = spawn(
    browserPath,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-extensions",
      "--hide-scrollbars",
      "--mute-audio",
      "--remote-debugging-port=0",
      `--user-data-dir=${userDataDir}`,
      "about:blank",
    ],
    { stdio: ["ignore", "pipe", "pipe"] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let logs = "";
    const timer = setTimeout(() => {
      reject(new Error(`Timeout menunggu CDP browser:\n${logs}`));
    }, 15000);

    const onChunk = (chunk) => {
      logs += chunk.toString("utf8");
      const m = logs.match(/DevTools listening on (ws:\/\/[^\s\r\n]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    };
    proc.stderr.on("data", onChunk);
    proc.stdout.on("data", onChunk);
    proc.once("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser keluar lebih awal (code ${code}):\n${logs}`));
    });
  });

  const ws = new WebSocket(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", (err) => reject(err.error || new Error("WebSocket CDP gagal")), { once: true });
  });

  let nextId = 1;
  const pending = new Map();
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(`${msg.error.message} (${msg.error.code})`));
      else resolve(msg.result);
    }
  });

  function send(method, params = {}, sessionId = undefined) {
    const id = nextId++;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      pending.set(id, { resolve, reject });
      ws.send(JSON.stringify(payload));
    });
  }

  return {
    send,
    async close() {
      try {
        ws.close();
      } catch {
        // Abaikan saat penutupan.
      }
      if (!proc.killed) {
        proc.kill();
        await new Promise((r) => proc.once("exit", r));
      }
    },
  };
}

function readPngDimensions(buffer) {
  const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  if (!buffer.subarray(0, 8).equals(PNG_SIG)) {
    throw new Error("Hasil screenshot bukan berkas PNG yang valid.");
  }
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

async function renderPng(cdp, sessionId, frameId, { html, width, height, transparent }) {
  await cdp.send(
    "Emulation.setDeviceMetricsOverride",
    { width, height, deviceScaleFactor: 1, mobile: false },
    sessionId
  );
  await cdp.send(
    "Emulation.setDefaultBackgroundColorOverride",
    { color: transparent ? { r: 0, g: 0, b: 0, a: 0 } : { r: 12, g: 21, b: 38, a: 255 } },
    sessionId
  );
  await cdp.send("Page.setDocumentContent", { frameId, html }, sessionId);
  await cdp.send(
    "Runtime.evaluate",
    {
      expression: "new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))",
      awaitPromise: true,
    },
    sessionId
  );
  const { data } = await cdp.send(
    "Page.captureScreenshot",
    { format: "png", fromSurface: true, captureBeyondViewport: false },
    sessionId
  );
  const buffer = Buffer.from(data, "base64");
  const actual = readPngDimensions(buffer);
  if (actual.width !== width || actual.height !== height) {
    throw new Error(`Dimensi PNG tidak sesuai: diharapkan ${width}x${height}, didapat ${actual.width}x${actual.height}`);
  }
  return buffer;
}

async function main() {
  if (!existsSync(logoPath)) {
    throw new Error(`Sumber logo tidak ditemukan: ${logoPath}`);
  }
  const logoSvg = readFileSync(logoPath, "utf8");
  const symbolInner = extractSymbolGroup(logoSvg);

  const faviconSvg = buildFaviconSvg(logoSvg);
  writeFileSync(join(staticDir, "favicon.svg"), faviconSvg, "utf8");

  const browserPath = findBrowserExecutable();
  const userDataDir = mkdtempSync(join(tmpdir(), "kontribusiq-brand-"));
  const cdp = await launchBrowserCdp(browserPath, userDataDir);

  try {
    const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
    const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
    await cdp.send("Page.enable", {}, sessionId);
    const { frameTree } = await cdp.send("Page.getFrameTree", {}, sessionId);
    const frameId = frameTree.frame.id;

    const jobs = [
      {
        file: "icon-192.png",
        width: 192,
        height: 192,
        transparent: true,
        html: wrapSvgHtml(logoSvg, 192, 192),
      },
      {
        file: "icon-512.png",
        width: 512,
        height: 512,
        transparent: true,
        html: wrapSvgHtml(logoSvg, 512, 512),
      },
      {
        file: "icon-maskable-512.png",
        width: 512,
        height: 512,
        transparent: false,
        html: wrapSvgHtml(buildSquareBadgeSvg(symbolInner, 0.72), 512, 512, BRAND_BLUE),
      },
      {
        file: "apple-touch-icon.png",
        width: 180,
        height: 180,
        transparent: false,
        html: wrapSvgHtml(buildSquareBadgeSvg(symbolInner, 0.86), 180, 180, BRAND_BLUE),
      },
      {
        file: "og-image.png",
        width: 1200,
        height: 630,
        transparent: false,
        html: buildOgHtml(logoSvg),
      },
    ];

    console.log("Generated favicon.svg from logo.svg");
    for (const job of jobs) {
      const png = await renderPng(cdp, sessionId, frameId, job);
      writeFileSync(join(staticDir, job.file), png);
      console.log(`Generated ${job.file} (${job.width}x${job.height}, ${png.length} bytes)`);
    }
  } finally {
    await cdp.close();
    rmSync(userDataDir, { recursive: true, force: true });
  }
}

await main();
