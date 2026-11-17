import { sql } from "drizzle-orm";
import { pgTable, serial, text, integer, primaryKey, unique, check } from "drizzle-orm/pg-core";

// Timestamps are stored as UTC text ("YYYY-MM-DD HH:MM:SS"), the same format the
// app used with SQLite, so date comparisons and slicing in the code keep working.
const sekarang = sql`to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS')`;

export const users = pgTable(
  "users",
  {
    id: serial().primaryKey(),
    nama: text().notNull(),
    email: text().notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    role: text().notNull(),
    createdAt: text("created_at").notNull().default(sekarang),
  },
  (t) => [check("users_role_check", sql`${t.role} IN ('mahasiswa', 'dosen', 'admin')`)]
);

export const projects = pgTable("projects", {
  id: serial().primaryKey(),
  nama: text().notNull(),
  deskripsi: text().notNull().default(""),
  deadline: text(),
  createdBy: integer("created_by").notNull().references(() => users.id),
  createdAt: text("created_at").notNull().default(sekarang),
});

export const projectMembers = pgTable(
  "project_members",
  {
    projectId: integer("project_id").notNull().references(() => projects.id),
    userId: integer("user_id").notNull().references(() => users.id),
    peranProyek: text("peran_proyek").notNull(),
    joinedAt: text("joined_at").notNull().default(sekarang),
  },
  (t) => [
    primaryKey({ columns: [t.projectId, t.userId] }),
    check("project_members_peran_check", sql`${t.peranProyek} IN ('ketua', 'anggota')`),
  ]
);

export const tasks = pgTable(
  "tasks",
  {
    id: serial().primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id),
    judul: text().notNull(),
    deskripsi: text().notNull().default(""),
    picId: integer("pic_id").notNull().references(() => users.id),
    bobot: integer().notNull(),
    deadline: text(),
    status: text().notNull().default("belum_dimulai"),
    createdBy: integer("created_by").notNull().references(() => users.id),
    createdAt: text("created_at").notNull().default(sekarang),
  },
  (t) => [
    check("tasks_bobot_check", sql`${t.bobot} BETWEEN 1 AND 10`),
    check("tasks_status_check", sql`${t.status} IN ('belum_dimulai', 'sedang_dikerjakan', 'selesai')`),
  ]
);

export const taskHistory = pgTable("task_history", {
  id: serial().primaryKey(),
  taskId: integer("task_id").notNull().references(() => tasks.id),
  diubahOleh: integer("diubah_oleh").notNull().references(() => users.id),
  field: text().notNull(),
  nilaiLama: text("nilai_lama"),
  nilaiBaru: text("nilai_baru"),
  waktu: text().notNull().default(sekarang),
});

export const progressLogs = pgTable(
  "progress_logs",
  {
    id: serial().primaryKey(),
    taskId: integer("task_id").notNull().references(() => tasks.id),
    userId: integer("user_id").notNull().references(() => users.id),
    persen: integer().notNull(),
    catatan: text().notNull(),
    buktiUrl: text("bukti_url"),
    buktiFile: text("bukti_file"),
    createdAt: text("created_at").notNull().default(sekarang),
  },
  (t) => [check("progress_logs_persen_check", sql`${t.persen} BETWEEN 0 AND 100`)]
);

export const peerRatings = pgTable(
  "peer_ratings",
  {
    id: serial().primaryKey(),
    projectId: integer("project_id").notNull().references(() => projects.id),
    raterId: integer("rater_id").notNull().references(() => users.id),
    rateeId: integer("ratee_id").notNull().references(() => users.id),
    skor: integer().notNull(),
    createdAt: text("created_at").notNull().default(sekarang),
    updatedAt: text("updated_at").notNull().default(sekarang),
  },
  (t) => [
    unique("peer_ratings_unik").on(t.projectId, t.raterId, t.rateeId),
    check("peer_ratings_skor_check", sql`${t.skor} BETWEEN 1 AND 5`),
    check("peer_ratings_bukan_diri_check", sql`${t.raterId} <> ${t.rateeId}`),
  ]
);

// Key/value settings the server generates for itself (e.g. the session signing key).
export const appConfig = pgTable("app_config", {
  kunci: text().primaryKey(),
  nilai: text().notNull(),
});
