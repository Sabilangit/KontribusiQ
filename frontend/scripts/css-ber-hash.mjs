// CSS statis diberi hash isi pada namanya (css/design-<hash8>.css) agar server
// dan service worker dapat menyajikannya immutable/cache-first seperti chunk
// JS ber-hash. Nama ber-hash harus sudah masuk ke bundle SEBELUM Vite/Rollup
// menamai chunk dari isinya: bila rujukan "/css/<nama>.css" di routes.js baru
// ditulis ulang pasca-build (prerender), deploy yang hanya mengubah CSS
// menghasilkan nama chunk JS yang sama dengan isi berbeda, lalu klien lama
// yang memegang JS basi (immutable + SW cache-first) menunjuk CSS lama yang
// sudah tidak ada. Plugin ini mentransformasi routes.js saat build, jadi
// perubahan CSS saja mengubah hash chunk yang memuat rujukannya.
//
// Sumber routes.js tetap memakai nama polos (dev server menyajikan berkas
// static apa adanya); plugin hanya aktif pada build. Prerender memakai peta
// yang sama untuk menyalin berkas CSS ke nama ber-hash dan menulis ulang
// rujukan di HTML/sw.js (bukan bundle JS — bundle sudah ber-hash dari sini).
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Map "/css/<nama>.css" -> "/css/<nama>-<hash8>.css" dari isi berkas di cssDir.
export function petaCssBerHash(cssDir) {
  const peta = new Map();
  if (!existsSync(cssDir)) return peta;
  for (const nama of readdirSync(cssDir)) {
    if (!nama.endsWith(".css") || /-[a-f0-9]{8}\.css$/.test(nama)) continue;
    const hash = createHash("sha256").update(readFileSync(join(cssDir, nama))).digest("hex").slice(0, 8);
    peta.set(`/css/${nama}`, `/css/${nama.replace(/\.css$/, `-${hash}.css`)}`);
  }
  return peta;
}

export function pluginCssBerHash({ cssDir }) {
  const peta = petaCssBerHash(cssDir);
  return {
    name: "kq-css-ber-hash",
    apply: "build",
    transform(code, id) {
      if (!id.endsWith("/src/app/routes.js")) return null;
      let hasil = code;
      for (const [polos, berHash] of peta) {
        hasil = hasil.split(`"${polos}"`).join(`"${berHash}"`);
      }
      return hasil === code ? null : { code: hasil, map: null };
    },
  };
}
