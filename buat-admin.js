const bcrypt = require("bcryptjs");
const db = require("./db");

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
if (db.prepare("SELECT id FROM users WHERE email = ?").get(email)) {
  console.log("Email itu sudah terdaftar.");
  process.exit(1);
}

db.prepare(
  "INSERT INTO users (nama, email, password_hash, role) VALUES (?, ?, ?, 'admin')"
).run(nama.trim(), email, bcrypt.hashSync(password, 10));

console.log("Akun admin dibuat: " + email);