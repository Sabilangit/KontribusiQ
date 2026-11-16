const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dataDir = path.join(__dirname, "data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir);

const db = new Database(path.join(dataDir, "kontribusiq.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS progress_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id    INTEGER NOT NULL REFERENCES tasks(id),
    user_id    INTEGER NOT NULL REFERENCES users(id),
    persen     INTEGER NOT NULL CHECK (persen BETWEEN 0 AND 100),
    catatan    TEXT NOT NULL,
    bukti_url  TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    nama          TEXT NOT NULL,
    email         TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role          TEXT NOT NULL CHECK (role IN ('mahasiswa', 'dosen', 'admin')),
    created_at    TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS projects (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    nama       TEXT NOT NULL,
    deskripsi  TEXT NOT NULL DEFAULT '',
    deadline   TEXT,
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS project_members (
    project_id   INTEGER NOT NULL REFERENCES projects(id),
    user_id      INTEGER NOT NULL REFERENCES users(id),
    peran_proyek TEXT NOT NULL CHECK (peran_proyek IN ('ketua', 'anggota')),
    joined_at    TEXT NOT NULL DEFAULT (datetime('now')),
    PRIMARY KEY (project_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    judul      TEXT NOT NULL,
    deskripsi  TEXT NOT NULL DEFAULT '',
    pic_id     INTEGER NOT NULL REFERENCES users(id),
    bobot      INTEGER NOT NULL CHECK (bobot BETWEEN 1 AND 10),
    deadline   TEXT,
    status     TEXT NOT NULL DEFAULT 'belum_dimulai'
               CHECK (status IN ('belum_dimulai', 'sedang_dikerjakan', 'selesai')),
    created_by INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS task_history (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id     INTEGER NOT NULL REFERENCES tasks(id),
    diubah_oleh INTEGER NOT NULL REFERENCES users(id),
    field       TEXT NOT NULL,
    nilai_lama  TEXT,
    nilai_baru  TEXT,
    waktu       TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

db.exec(`
  CREATE TABLE IF NOT EXISTS progress_logs (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    task_id    INTEGER NOT NULL REFERENCES tasks(id),
    user_id    INTEGER NOT NULL REFERENCES users(id),
    persen     INTEGER NOT NULL CHECK (persen BETWEEN 0 AND 100),
    catatan    TEXT NOT NULL,
    bukti_url  TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
`);

const kolomProgres = db.prepare("PRAGMA table_info(progress_logs)").all();
if (!kolomProgres.some((k) => k.name === "bukti_file")) {
  db.exec("ALTER TABLE progress_logs ADD COLUMN bukti_file TEXT");
}

db.exec(`
  CREATE TABLE IF NOT EXISTS peer_ratings (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    project_id INTEGER NOT NULL REFERENCES projects(id),
    rater_id   INTEGER NOT NULL REFERENCES users(id),
    ratee_id   INTEGER NOT NULL REFERENCES users(id),
    skor       INTEGER NOT NULL CHECK (skor BETWEEN 1 AND 5),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (project_id, rater_id, ratee_id),
    CHECK (rater_id <> ratee_id)
  );
`);

module.exports = db;