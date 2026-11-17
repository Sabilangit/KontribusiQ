// Sesi login disimpan di cookie bertanda tangan (bukan di memori server),
// karena server Netlify bisa dimatikan saat tidak dipakai dan dijalankan ulang.
const crypto = require("crypto");
const cookieSession = require("cookie-session");
const db = require("./db");

let kunciPromise;

// Pakai SESSION_SECRET kalau diset; kalau tidak, buat kunci acak sekali dan simpan di database.
async function ambilKunci() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  await db.run(
    "INSERT INTO app_config (kunci, nilai) VALUES ('session_secret', ?) ON CONFLICT (kunci) DO NOTHING",
    crypto.randomBytes(32).toString("hex")
  );
  const baris = await db.get("SELECT nilai FROM app_config WHERE kunci = 'session_secret'");
  return baris.nilai;
}

let middleware;
async function sesi(req, res, next) {
  if (!middleware) {
    kunciPromise = kunciPromise || ambilKunci();
    try {
      const kunci = await kunciPromise;
      middleware =
        middleware ||
        cookieSession({
          name: "kq.sid",
          keys: [kunci],
          httpOnly: true,
          sameSite: "lax",
          maxAge: 1000 * 60 * 60 * 8,
        });
    } catch (e) {
      kunciPromise = null;
      throw e;
    }
  }
  middleware(req, res, next);
}

module.exports = sesi;
