const bcrypt = require("bcryptjs");
const { createUnique } = require("./store");

const [nama, emailMentah, password] = process.argv.slice(2);

if (!nama || !emailMentah || !password) {
  console.log('Cara pakai: node buat-admin.js "Nama Admin" email@contoh.com passwordmu');
  process.exit(1);
}

const email = emailMentah.trim().toLowerCase();
if (!/^\S+@\S+\.\S+$/.test(email)) {
  console.log("Format email tidak valid.");
  process.exit(1);
}
if (password.length < 8) {
  console.log("Password minimal 8 karakter.");
  process.exit(1);
}
createUnique("users", {
  nama: nama.trim(),
  email,
  password_hash: bcrypt.hashSync(password, 10),
  role: "admin",
  created_at: new Date().toISOString().replace("T", " ").slice(0, 19),
}, "email")
  .then((user) => {
    if (!user) {
      console.error("Email itu sudah terdaftar.");
      process.exitCode = 1;
      return;
    }
    console.log("Akun admin dibuat: " + email);
  })
  .catch((error) => {
    console.error("Gagal membuat akun admin:", error);
    process.exitCode = 1;
  });