CREATE TABLE "app_config" (
	"kunci" text PRIMARY KEY,
	"nilai" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peer_ratings" (
	"id" serial PRIMARY KEY,
	"project_id" integer NOT NULL,
	"rater_id" integer NOT NULL,
	"ratee_id" integer NOT NULL,
	"skor" integer NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	"updated_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "peer_ratings_unik" UNIQUE("project_id","rater_id","ratee_id"),
	CONSTRAINT "peer_ratings_skor_check" CHECK ("skor" BETWEEN 1 AND 5),
	CONSTRAINT "peer_ratings_bukan_diri_check" CHECK ("rater_id" <> "ratee_id")
);
--> statement-breakpoint
CREATE TABLE "progress_logs" (
	"id" serial PRIMARY KEY,
	"task_id" integer NOT NULL,
	"user_id" integer NOT NULL,
	"persen" integer NOT NULL,
	"catatan" text NOT NULL,
	"bukti_url" text,
	"bukti_file" text,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "progress_logs_persen_check" CHECK ("persen" BETWEEN 0 AND 100)
);
--> statement-breakpoint
CREATE TABLE "project_members" (
	"project_id" integer,
	"user_id" integer,
	"peran_proyek" text NOT NULL,
	"joined_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "project_members_pkey" PRIMARY KEY("project_id","user_id"),
	CONSTRAINT "project_members_peran_check" CHECK ("peran_proyek" IN ('ketua', 'anggota'))
);
--> statement-breakpoint
CREATE TABLE "projects" (
	"id" serial PRIMARY KEY,
	"nama" text NOT NULL,
	"deskripsi" text DEFAULT '' NOT NULL,
	"deadline" text,
	"created_by" integer NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "task_history" (
	"id" serial PRIMARY KEY,
	"task_id" integer NOT NULL,
	"diubah_oleh" integer NOT NULL,
	"field" text NOT NULL,
	"nilai_lama" text,
	"nilai_baru" text,
	"waktu" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL
);
--> statement-breakpoint
CREATE TABLE "tasks" (
	"id" serial PRIMARY KEY,
	"project_id" integer NOT NULL,
	"judul" text NOT NULL,
	"deskripsi" text DEFAULT '' NOT NULL,
	"pic_id" integer NOT NULL,
	"bobot" integer NOT NULL,
	"deadline" text,
	"status" text DEFAULT 'belum_dimulai' NOT NULL,
	"created_by" integer NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "tasks_bobot_check" CHECK ("bobot" BETWEEN 1 AND 10),
	CONSTRAINT "tasks_status_check" CHECK ("status" IN ('belum_dimulai', 'sedang_dikerjakan', 'selesai'))
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY,
	"nama" text NOT NULL,
	"email" text NOT NULL UNIQUE,
	"password_hash" text NOT NULL,
	"role" text NOT NULL,
	"created_at" text DEFAULT to_char(now() at time zone 'utc', 'YYYY-MM-DD HH24:MI:SS') NOT NULL,
	CONSTRAINT "users_role_check" CHECK ("role" IN ('mahasiswa', 'dosen', 'admin'))
);
--> statement-breakpoint
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id");--> statement-breakpoint
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_rater_id_users_id_fkey" FOREIGN KEY ("rater_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "peer_ratings" ADD CONSTRAINT "peer_ratings_ratee_id_users_id_fkey" FOREIGN KEY ("ratee_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "progress_logs" ADD CONSTRAINT "progress_logs_task_id_tasks_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id");--> statement-breakpoint
ALTER TABLE "progress_logs" ADD CONSTRAINT "progress_logs_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id");--> statement-breakpoint
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "task_history" ADD CONSTRAINT "task_history_task_id_tasks_id_fkey" FOREIGN KEY ("task_id") REFERENCES "tasks"("id");--> statement-breakpoint
ALTER TABLE "task_history" ADD CONSTRAINT "task_history_diubah_oleh_users_id_fkey" FOREIGN KEY ("diubah_oleh") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_project_id_projects_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_pic_id_users_id_fkey" FOREIGN KEY ("pic_id") REFERENCES "users"("id");--> statement-breakpoint
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_users_id_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id");