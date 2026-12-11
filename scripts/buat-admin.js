const bcrypt = require("bcryptjs");
const { createUnique, now } = require("../lib/store");
const { isValidEmail } = require("../lib/security");

const [namaMentah, emailMentah, passwordArg] = process.argv.slice(2);
const password = passwordArg || process.env.ADMIN_PASSWORD || "";

if (!namaMentah || !emailMentah || !password) {
  console.log('Cara pakai: ADMIN_PASSWORD=... node buat-admin.js "Nama Admin" email@contoh.com');
  process.exit(1);
}

const nama = namaMentah.trim();
const email = emailMentah.trim().toLowerCase();
if (!nama || nama.length > 100) {
  console.log("Nama wajib diisi dan maksimal 100 karakter.");
  process.exit(1);
}
if (!isValidEmail(email)) {
  console.log("Format email tidak valid.");
  process.exit(1);
}
if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
  console.log("Password minimal 8 karakter dan maksimal 72 byte.");
  process.exit(1);
}

(async () => {
  try {
    const password_hash = await bcrypt.hash(password, 10);
    const user = await createUnique(
      "users",
      {
        nama,
        email,
        password_hash,
        role: "admin",
        status: "aktif",
        session_version: 1,
        created_at: now(),
      },
      "email"
    );
    if (!user) {
      console.error("Email itu sudah terdaftar.");
      process.exitCode = 1;
      return;
    }
    console.log("Akun admin dibuat: " + email);
  } catch (error) {
    console.error("Gagal membuat akun admin:", error);
    process.exitCode = 1;
  }
})();