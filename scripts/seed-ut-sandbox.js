/* Skrip inisialisasi & reset akun Sandbox Usability Testing (@ut.kq.id).
   Aman & terisolasi: hanya memodifikasi entitas scope sandbox UTest tanpa menyentuh data produksi.
   Cara pakai:
     node scripts/seed-ut-sandbox.js
     ENV_PATH="/home/sabil/kontribusiq/config/.env" node scripts/seed-ut-sandbox.js
     node scripts/seed-ut-sandbox.js --scope=anggota
*/
const fs = require("fs");
const path = require("path");
const dotenv = require("dotenv");

const envPath = process.env.ENV_PATH
  ? path.resolve(process.env.ENV_PATH)
  : path.join(__dirname, "..", ".env");

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS && !path.isAbsolute(process.env.GOOGLE_APPLICATION_CREDENTIALS)) {
    const resolvedCred = path.resolve(path.dirname(envPath), process.env.GOOGLE_APPLICATION_CREDENTIALS);
    if (fs.existsSync(resolvedCred)) {
      process.env.GOOGLE_APPLICATION_CREDENTIALS = resolvedCred;
    }
  }
}

const {
  UT_SCOPES,
  UT_DEFAULT_PASSWORD,
  UT_LOGIN_ACCOUNTS,
  resetUtSandbox,
} = require("../lib/ut-sandbox");

function parseScopeArg(argv) {
  for (let i = 0; i < argv.length; i += 1) {
    const arg = String(argv[i] || "").trim();
    if (arg.startsWith("--scope=")) {
      return arg.slice("--scope=".length).trim().toLowerCase();
    }
    if (arg === "--scope" && argv[i + 1]) {
      return String(argv[i + 1]).trim().toLowerCase();
    }
  }
  return "all";
}

async function main() {
  const scope = parseScopeArg(process.argv.slice(2));
  if (scope !== "all" && !UT_SCOPES.includes(scope)) {
    console.error(`Scope tidak valid: "${scope}". Pilih salah satu: all, ${UT_SCOPES.join(", ")}`);
    process.exit(1);
  }

  const baseUrl = String(process.env.APP_BASE_URL || "https://kontribusiq.web.id").replace(/\/+$/, "");
  console.log(`Menjalankan reset & seed sandbox UT (scope=${scope})...`);
  const result = await resetUtSandbox({ scope });

  console.log("\n=== SANDBOX UTEST KONTRIBUSIQ SIAP ===");
  console.log(`Reset pada : ${result.resetAt}`);
  console.log(`Password   : ${UT_DEFAULT_PASSWORD}`);

  const scopesToPrint = scope === "all" ? UT_SCOPES : [scope];
  console.log("\nAkun Login Responden (Auto-reset aktif saat Keluar/Logout):");
  for (const s of scopesToPrint) {
    const acc = UT_LOGIN_ACCOUNTS[s];
    const detail = scope === "all" ? result.baseline[s] : result.baseline;
    const extras = [];
    if (detail?.inviteCode) extras.push(`kode_undangan=${detail.inviteCode}`);
    if (detail?.courseCode) extras.push(`mk=${detail.courseCode}`);
    console.log(
      `- [${s.toUpperCase()}] ${acc.email} (${acc.label}) -> ${baseUrl}/masuk?ut_role=${s}` +
        (extras.length ? ` | ${extras.join(", ")}` : "")
    );
  }
  if (scopesToPrint.includes("ketua")) {
    console.log("  * Kandidat tambah anggota untuk Ketua: ut.kandidat@ut.kq.id");
  }
  if (scopesToPrint.includes("admin")) {
    console.log("  * Akun uji target untuk Admin      : ut.target@ut.kq.id");
  }
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error("Gagal menjalankan seed sandbox UTest:", err);
    process.exit(1);
  });
