// Netlify Database (Postgres). Tables are created by the migrations in
// netlify/database/migrations, generated from db/schema.ts.
const { getDatabase } = require("@netlify/database");

let pool;
function ambilPool() {
  if (!pool) pool = getDatabase().pool;
  return pool;
}

// Ubah placeholder "?" menjadi $1, $2, ... untuk Postgres.
function siapkan(teks) {
  let n = 0;
  return teks.replace(/\?/g, () => "$" + ++n);
}

function buatKlien(jalankan) {
  const query = (teks, params = []) => jalankan(siapkan(teks), params);
  return {
    all: async (teks, ...params) => (await query(teks, params)).rows,
    get: async (teks, ...params) => (await query(teks, params)).rows[0],
    run: (teks, ...params) => query(teks, params),
  };
}

const db = buatKlien((teks, params) => ambilPool().query(teks, params));

// Jalankan beberapa query dalam satu transaksi.
db.transaction = async (kerja) => {
  const klien = await ambilPool().connect();
  try {
    await klien.query("BEGIN");
    const hasil = await kerja(buatKlien((teks, params) => klien.query(teks, params)));
    await klien.query("COMMIT");
    return hasil;
  } catch (e) {
    await klien.query("ROLLBACK").catch(() => {});
    throw e;
  } finally {
    klien.release();
  }
};

// Tanggal hari ini (UTC) dalam format YYYY-MM-DD.
db.hariIni = () => new Date().toISOString().slice(0, 10);

// Ambil proyek + peran user di proyek itu. Dosen/admin boleh melihat semua proyek.
db.ambilAkses = async (projectId, user) => {
  if (!Number.isInteger(projectId)) return null;
  const project = await db.get("SELECT * FROM projects WHERE id = ?", projectId);
  if (!project) return null;
  const anggota = await db.get(
    "SELECT peran_proyek FROM project_members WHERE project_id = ? AND user_id = ?",
    projectId,
    user.id
  );
  const bolehLihat = anggota || user.role === "dosen" || user.role === "admin";
  if (!bolehLihat) return null;
  return { project, peranProyek: anggota ? anggota.peran_proyek : null };
};

module.exports = db;
