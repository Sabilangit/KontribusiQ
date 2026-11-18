const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const Database = require("better-sqlite3");
const { firestore } = require("./firebase");
const cloudinaryStorage = require("./cloudinary-storage");

const root = __dirname;
const sqlitePath = path.join(root, "data", "kontribusiq.db");
const uploadDir = path.join(root, "data", "uploads");
const replace = process.argv.includes("--replace");
const tables = [
  "users",
  "projects",
  "project_members",
  "tasks",
  "task_history",
  "progress_logs",
  "peer_ratings",
];
const compoundKey = {
  project_members: (row) => `${row.project_id}_${row.user_id}`,
  peer_ratings: (row) => `${row.project_id}_${row.rater_id}_${row.ratee_id}`,
};

function documentId(table, row) {
  return compoundKey[table] ? compoundKey[table](row) : String(row.id);
}

async function assertEmpty() {
  if (replace) return;
  for (const table of tables) {
    const snapshot = await firestore.collection(table).limit(1).get();
    if (!snapshot.empty) {
      throw new Error(
        `Koleksi ${table} sudah berisi data. Jalankan pada Firestore kosong atau gunakan --replace untuk menimpa dokumen dengan ID yang sama.`
      );
    }
  }
}

async function uploadProgressFiles(rows, { upload = cloudinaryStorage.upload, fsImpl = fs } = {}) {
  if (!rows.some((row) => row.bukti_file)) return;
  const uploaded = new Map();
  for (const row of rows) {
    if (!row.bukti_file) continue;
    const filename = path.basename(row.bukti_file);
    const localPath = path.join(uploadDir, filename);
    if (!fsImpl.existsSync(localPath)) {
      throw new Error(`File bukti lokal tidak ditemukan: ${localPath}`);
    }
    const format = path.extname(filename).slice(1).toLowerCase();
    if (!["png", "jpg", "jpeg", "webp"].includes(format)) {
      throw new Error(`Format screenshot lokal tidak didukung: ${filename}`);
    }
    const buffer = fsImpl.readFileSync(localPath);
    const contentId = crypto.createHash("sha256").update(buffer).digest("hex");
    let asset = uploaded.get(contentId);
    if (!asset) {
      const publicId = `progress/legacy_${contentId}`;
      asset = await upload(buffer, { publicId, format: format === "jpeg" ? "jpg" : format, overwrite: true });
      uploaded.set(contentId, asset);
    }
    row.bukti_file = asset.publicId;
    row.bukti_format = asset.format || (format === "jpeg" ? "jpg" : format);
  }
}

async function writeRows(table, rows, database = firestore) {
  for (let offset = 0; offset < rows.length; offset += 400) {
    const batch = database.batch();
    for (const row of rows.slice(offset, offset + 400)) {
      const id = documentId(table, row);
      batch.set(database.collection(table).doc(id), row);
    }
    await batch.commit();
  }
}

async function main() {
  if (!fs.existsSync(sqlitePath)) {
    throw new Error(`Database SQLite tidak ditemukan: ${sqlitePath}`);
  }
  await assertEmpty();

  const sqlite = new Database(sqlitePath, { readonly: true, fileMustExist: true });
  try {
    const data = Object.fromEntries(tables.map((table) => [table, sqlite.prepare(`SELECT * FROM ${table}`).all()]));
    await uploadProgressFiles(data.progress_logs);

    for (const table of tables) {
      await writeRows(table, data[table]);
      console.log(`${table}: ${data[table].length} dokumen`);
    }

    const meta = firestore.collection("_meta");
    const uniqueUsers = firestore.collection("_unique_users");
    const writes = [];
    for (const table of tables) {
      if (compoundKey[table]) continue;
      const maxId = data[table].reduce((max, row) => Math.max(max, row.id || 0), 0);
      writes.push({ ref: meta.doc(`counter_${table}`), value: { value: maxId } });
    }
    for (const user of data.users) {
      writes.push({
        ref: uniqueUsers.doc(Buffer.from(user.email).toString("base64url")),
        value: { id: user.id },
      });
    }
    for (let offset = 0; offset < writes.length; offset += 400) {
      const batch = firestore.batch();
      for (const write of writes.slice(offset, offset + 400)) {
        batch.set(write.ref, write.value);
      }
      await batch.commit();
    }
  } finally {
    sqlite.close();
  }
  console.log("Migrasi selesai. Database SQLite asli tidak diubah.");
}

if (require.main === module) {
  main().catch((error) => {
    console.error("Migrasi gagal:", error.message);
    process.exitCode = 1;
  });
}

module.exports = { documentId, uploadProgressFiles, writeRows };
