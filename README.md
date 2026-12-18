<div align="center">

<img src="frontend/static/logo.svg" alt="Logo KontribusiQ" width="76" height="76" />

# KontribusiQ

**Platform manajemen proyek kelompok mahasiswa berbasis bukti (*evidence-based contribution tracking*), penilaian rekan anonim, dan rekomendasi skor otomatis 40/20/40.**

[![Live Demo](https://img.shields.io/badge/Live%20Demo-kontribusiq.web.id-1F5EFF?style=flat-square)](https://kontribusiq.web.id)
![Node.js](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?style=flat-square&logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?style=flat-square&logo=express&logoColor=white)
![Svelte](https://img.shields.io/badge/Svelte-5%20%2B%20Vite%207-FF3E00?style=flat-square&logo=svelte&logoColor=white)
![Cloud Firestore](https://img.shields.io/badge/Cloud%20Firestore-Firebase-FFCA28?style=flat-square&logo=firebase&logoColor=0c1526)

[Live Demo](https://kontribusiq.web.id) · [Simulasi Tanpa Login](https://kontribusiq.web.id/demo) · [Instalasi Lokal](#instalasi--menjalankan-secara-lokal) · [Arsitektur](#arsitektur--tech-stack)

</div>

---

![Tampilan Dashboard Utama KontribusiQ](docs/images/hero-preview.png)

<p align="center">
  <em>Alur kerja cepat: membuat tugas berbobot dan memantau dampaknya langsung pada ringkasan kontribusi tim.</em><br />
  <img src="docs/images/demo-flow.gif" alt="Demo alur kerja KontribusiQ" width="100%" /><br />
  <sub><a href="docs/images/demo-flow.mp4">Lihat versi video MP4 (demo-flow.mp4)</a></sub>
</p>

---

## Latar Belakang & Solusi

Kerja kelompok di perkuliahan sering menghadapi tiga masalah berulang:
1. **Fenomena *free-rider* dan beban kerja tidak merata** — hasil akhir dikumpulkan sebagai satu paket sehingga kontribusi masing-masing anggota sulit terlihat.
2. **Progres tidak transparan** — laporan hanya berupa klaim lisan di grup chat tanpa jejak waktu, riwayat perubahan, atau bukti pengerjaan yang terstruktur.
3. **Evaluasi subjektif** — penilaian rekan (*peer assessment*) dilakukan terpisah tanpa aturan anonimitas dan tidak terhubung dengan data penyelesaian tugas.

**KontribusiQ** menyatukan perencanaan tugas, pelaporan progres berbukti, dan evaluasi rekan dalam satu ruang kerja akademik untuk tiga peran pengguna (**Mahasiswa/Ketua**, **Dosen**, dan **Admin**).

### Skema Skor Rekomendasi 40 / 20 / 40
Setiap anggota memiliki rekomendasi skor kontribusi objektif yang dihitung otomatis di `lib/skor.js`:

| Komponen | Bobot | Dasar Perhitungan |
| :--- | :---: | :--- |
| **Penyelesaian Tugas Berbobot** | **40%** | Rata-rata tertimbang (`bobot 1–10 × persentase`) dari seluruh tugas yang ditugaskan ke anggota. |
| **Ketepatan Waktu** | **20%** | Rasio tugas ber-deadline yang diselesaikan tepat waktu (zona waktu `APP_TIMEZONE`). |
| **Penilaian Rekan Anonim (*Peer Rating*)** | **40%** | Rata-rata rubrik 3 aspek (`1–5`) yang dikonversi ke skala `100`, dilindungi guard anonimitas (`MIN_PENILAI = 2` & `MIN_PENILAI_LAIN_KETUA = 2`). |

- **Renormalisasi otomatis:** jika suatu komponen belum tersedia (misalnya penilaian rekan belum memenuhi batas minimum), bobot otomatis disesuaikan terhadap komponen yang ada.
- **Deteksi selisih ekstrem:** perbedaan penilaian rekan `≥ 3` poin otomatis ditandai `perlu_diperiksa` bagi ketua dan dosen (selama syarat anonimitas terpenuhi).
- *Catatan:* skor bersifat **rekomendasi pendukung keputusan**; penentuan nilai akhir tetap sepenuhnya berada di tangan dosen pengampu.

---

## Fitur Utama

### Mahasiswa & Ketua Proyek
- **Manajemen Proyek & Keanggotaan:** buat/edit/arsip/hapus proyek, tautkan ke mata kuliah aktif, gabung lewat **kode undangan**, keluar proyek mandiri, dan **alih ketua atomik**.
- **Pembagian Tugas & Visualisasi:** tugas berbobot (`1–10`), checklist *subtask*, diskusi komentar dengan `@mention`, tampilan **Tabel**, papan **Kanban drag-and-drop**, dan **Roadmap** antartahap.
- **AI Task Planner (Gemini):** menghasilkan rancangan `5–15` tugas terstruktur berdasarkan deskripsi proyek, kedalaman, dan gaya pengerjaan (`tahap` atau `modul`), lengkap dengan template lokal sebagai *fallback*.
- **Pelaporan Progres & Bukti Privat:** unggah pembaruan persentase (`0–100%`), catatan, tautan `http(s)`, serta lampiran gambar (PNG/JPG/WEBP maks. 2 MB) atau PDF (maks. 5 MB) yang divalidasi *magic bytes* dan disimpan di **Cloudinary (`authenticated`)**.
- **Penilaian Rekan & Privasi Skor:** penilaian rubrik 3 aspek secara anonim; anggota hanya melihat skor kontribusi pribadinya sendiri, sedangkan ketua dapat memantau ringkasan tim.
- **Tugas Individu:** pengelola tugas kuliah pribadi dengan prioritas, *subtask* (opsional dibantu AI), tampilan Kanban, jadwal berulang, dan ekspor kalender `.ics`.

### Dosen Pengampu
- **Monitoring Berbasis Mata Kuliah:** dosen hanya melihat proyek dan daftar mahasiswa pada mata kuliah yang diampunya (`course_id` terisolasi di backend).
- **Tinjauan & Laporan:** catatan tinjauan dosen, deteksi kelompok *perlu perhatian*, pratinjau rekap per mata kuliah, serta ekspor laporan **PDF (`PDFKit`)** dan **Excel (`ExcelJS`)** ter-sanitasi dari *formula injection*.

### Admin, Autentikasi & Pengujian
- **Autentikasi & Keamanan:** registrasi, login konstan-waktu, **Login dengan Google (OAuth 2.0/OIDC *server-side* dengan PKCE S256)**, verifikasi email, lupa/reset password, sesi persisten Firestore (`HttpOnly`, `SameSite=Lax`, `session_version`), avatar profil privat, proteksi CSRF, dan *rate limiting*.
- **Panel Admin Terlindungi:** manajemen pengguna & pembuatan akun dosen, CRUD mata kuliah, pemetaan proyek, paginasi *cursor*, alih ketua transaksional, serta **audit log** aktivitas sistem.
- **Notifikasi & Pengingat Harian:** pusat notifikasi persisten dengan status baca, ringkasan lonceng *topbar*, *deep-link* `?task=`, pencarian global (`Ctrl+K`), dan pengingat email harian otomatis pukul `06:00 APP_TIMEZONE`.
- **Mode Demo & Sandbox UT:** simulasi interaktif tanpa login di `/demo` serta sandbox Usability Testing 4 peran terisolasi (`/api/ut-sandbox`) dengan *auto-reset* otomatis saat logout.

---

## Preview Aplikasi

| Manajemen Tugas (Kanban) | Statistik Kontribusi 40/20/40 |
| :---: | :---: |
| ![Papan Kanban manajemen tugas proyek](docs/images/task-management.png) | ![Grafik dan tabel skor kontribusi 40/20/40](docs/images/contribution-stats.png) |
| Papan **Kanban** per status pengerjaan lengkap dengan bobot, PIC, dan tenggat waktu. | Rekap skor **40/20/40** untuk dosen & ketua guna mendeteksi ketimpangan kontribusi. |

| Detail Progres, Bukti & Diskusi | Tampilan Mobile Responsif |
| :---: | :---: |
| ![Panel detail progres tugas dan bukti screenshot](docs/images/activity-detail.png) | ![Komposit tampilan mobile 390x844](docs/images/mobile-responsive.png) |
| Panel detail tugas memuat *checklist subtask*, riwayat progres, dan bukti privat tervalidasi. | Antarmuka adaptif (`390×844`) untuk dashboard, daftar tugas, dan skor kontribusi. |

---

## Arsitektur & Tech Stack

| Lapisan | Teknologi | Kegunaan |
| :--- | :--- | :--- |
| **Runtime & Backend** | Node.js `>=22`, Express `5` (`express-session`, `multer`) | REST API, *server-side gatekeeper*, penyaji build frontend, dan penjadwal pengingat harian. |
| **Frontend** | Svelte `5`, Vite `7`, Full SPA + Prerendering | Antarmuka responsif berbasis komponen, *clean URL* tanpa *reload*, *lazy loading*, dan dukungan PWA. |
| **Database & Sesi** | Cloud Firestore (`firebase-admin` `^14.5.1`) | Penyimpanan data aplikasi, transaksi atomik (`_meta/counter_*`, `_unique_*`), sesi (`_sessions`), dan *rate limit* (`_rate_limits`). |
| **Storage File Privat** | Cloudinary (`authenticated` + proxy backend) | Penyimpanan bukti gambar/PDF dan avatar profil tanpa mengekspos URL publik langsung. |
| **AI & Dokumen** | Gemini (`@google/genai`), `pdfkit`, `exceljs` | Perencanaan tugas otomatis dan ekspor laporan `.pdf` / `.xlsx` ter-sanitasi. |
| **Auth & Email** | `bcryptjs`, `jose` (OAuth 2.0/OIDC), `nodemailer` | Hashing password, verifikasi `id_token` Google via JWKS, serta email verifikasi/reset/pengingat. |
| **Pengujian & CI/CD** | `node --test`, Firestore Emulator, GitHub Actions, Nginx + PM2 | Pemeriksaan sintaks, cek statis, unit/integrasi test, dan deploy atomik dengan *rollback* 3 rilis. |

```mermaid
flowchart LR
    U["Browser / PWA<br/>(Svelte 5 + Vite SPA)"] -->|"HTTPS · Nginx → PM2"| S["Express 5 Server<br/>(server.js)"]
    S -->|"Session · CSRF · Rate Limit"| R["API Routes (routes/*)<br/>& Core Logic (lib/*)"]
    R -->|"Firebase Admin SDK<br/>(rules deny client)"| F["Cloud Firestore<br/>(Data, Sesi, Audit Log)"]
    R -->|"Upload & Stream Proxy<br/>(signed URL 60s)"| C["Cloudinary<br/>(Mode authenticated)"]
    R -->|"Task Planning"| G["Gemini API<br/>(+ Fallback Lokal)"]
    R -->|"OAuth 2.0 / JWKS"| O["Google Identity"]
    R -->|"SMTP / HTTP API"| M["Email Notifikasi"]
```

---

## Struktur Direktori

```text
KontribusiQ/
├── server.js                    # Entry point Express: middleware, clean URL, guard, API & static dist
├── lib/                         # Modul inti: store Firestore, skor 40/20/40, security, OAuth, AI, storage
├── routes/                      # 16 router REST API (auth, projects, tasks, progress, ratings, laporan, dll.)
├── frontend/                    # Workspace Vite 7 + Svelte 5
│   ├── src/
│   │   ├── app/                 # Shell SPA, router, daftar rute, & state global
│   │   ├── components/          # Komponen UI bersama (MenuAksi, FilterPopover, KotakCari, dll.)
│   │   ├── lib/                 # Helper klien (api, topbar, tour, animasi dialog)
│   │   └── pages/               # Halaman per rute (dashboard, proyek, laporan, admin, demo, dll.)
│   ├── scripts/                 # Prerender SSR, hash CSS immutable, generator aset brand
│   └── static/                  # Logo, ikon PWA, CSS desain, Service Worker, sitemap, speculation rules
├── scripts/                     # cek-sintaks, cek-statis, buat-admin, backfill, migrasi SQLite→Firestore
├── tests/                       # Suite unit, kontrak keamanan, performa, & integrasi Firestore Emulator
├── docs/images/                 # Aset visual dokumentasi README (screenshot & demo GIF/MP4)
├── deploy/azure-vps/            # Skrip & konfigurasi deploy produksi (Nginx, PM2, cron)
├── .github/workflows/           # Pipeline CI (test.yml) dan auto-deploy VM (deploy.yml)
├── firestore.rules              # Aturan keamanan: blokir akses Firestore langsung dari klien
└── firestore.indexes.json       # Definisi composite index & kebijakan TTL koleksi sementara
```

---

## Instalasi & Menjalankan Secara Lokal

### Prasyarat
- **Node.js `>=22`** dan **npm**
- Proyek **Firebase** dengan **Cloud Firestore** aktif (beserta service account JSON untuk development lokal)
- Akun **Cloudinary** untuk unggah bukti progres dan avatar profil
- *(Opsional)* **Gemini API Key** untuk AI Task Planner, **SMTP Gmail / Resend** untuk email, serta **Google Cloud OAuth Client** untuk Login dengan Google

### 1. Clone & Install Dependensi
```bash
git clone https://github.com/Sabilangit/KontribusiQ.git
cd KontribusiQ
npm install
```

### 2. Konfigurasi Environment Variables (`.env`)
Salin berkas `.env.example` menjadi `.env`, lalu isi nilainya sesuai lingkungan lokalmu (**jangan pernah commit `.env` atau file service account ke Git**):

```bash
cp .env.example .env
```

| Variabel | Status | Deskripsi |
| :--- | :---: | :--- |
| `FIREBASE_PROJECT_ID` | Wajib | ID proyek Firebase tempat Cloud Firestore berjalan. |
| `GOOGLE_APPLICATION_CREDENTIALS` | Wajib (lokal) | Path file JSON service account Firebase Admin (alternatif: `FIREBASE_SERVICE_ACCOUNT`). |
| `FIREBASE_SERVICE_ACCOUNT` | Opsional (VPS) | Isi JSON service account lengkap dalam satu baris untuk deployment non-ADC. |
| `SESSION_SECRET` | Wajib | Secret acak panjang untuk menandatangani cookie sesi (minimal 32 karakter di produksi). |
| `CLOUDINARY_CLOUD_NAME` | Wajib | Nama cloud Cloudinary untuk penyimpanan bukti gambar/PDF & avatar. |
| `CLOUDINARY_API_KEY` | Wajib | API key Cloudinary (hanya disimpan di server). |
| `CLOUDINARY_API_SECRET` | Wajib | API secret Cloudinary (tidak pernah diekspos ke klien). |
| `APP_BASE_URL` | Wajib (prod) | Origin publik `https://...` untuk tautan verifikasi email, reset password, dan callback OAuth. |
| `APP_TIMEZONE` | Opsional | Zona waktu perhitungan deadline & pengingat harian (contoh: `Asia/Jakarta`). |
| `PORT` | Opsional | Port server HTTP Express (default `3000`). |
| `NODE_ENV` | Opsional | Mode runtime (`development` / `production`). |
| `TRUST_PROXY` | Opsional | Jumlah hop *reverse proxy* (`1` default produksi, sesuaikan dengan topologi Nginx). |
| `COOKIE_SECURE` | Opsional | Atur `true` pada HTTPS langsung atau `false` bila hop internal belakang SSL masih HTTP. |
| `ALLOWED_ORIGINS` | Opsional | Daftar origin tambahan yang diizinkan oleh *CSRF guard* (dipisahkan koma). |
| `RATE_LIMIT_STORE` | Opsional | Pilih `memory` untuk pengujian/CI lokal tanpa Firestore rate limit. |
| `SESSION_CACHE_TTL_MS` | Opsional | Durasi cache sesi per-instance di RAM dalam milidetik (default `5000`, maks. `15000`). |
| `FRONTEND_DIST_DIR` | Opsional | Override lokasi hasil build frontend (default `frontend/dist`). |
| `SMTP_USER`, `SMTP_PASS` | Opsional | Kredensial SMTP Gmail (atau `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`) untuk email. |
| `EMAIL_FROM`, `FEEDBACK_TO_EMAIL` | Opsional | Alamat pengirim email dan tujuan formulir laporan bug/masukan. |
| `EMAIL_API_URL`, `EMAIL_API_KEY` | Opsional | Alternatif pengiriman email melalui HTTP API (misalnya Resend). |
| `CRON_SECRET` | Opsional | Token pengaman untuk pemicu eksternal `GET /api/cron/daily-reminders`. |
| `DAILY_REMINDER_SCHEDULER` | Opsional | Atur `off` untuk menonaktifkan penjadwal pengingat harian *in-process* (`06:00 APP_TIMEZONE`). |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Opsional | API key Google AI Studio dan override model AI Task Planner (default `gemini-3.5-flash-lite`). |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Opsional | Kredensial OAuth 2.0 untuk mengaktifkan tombol & endpoint Login dengan Google. |
| `UT_RESET_SECRET`, `UT_ALLOWED_ORIGIN`, `UT_SANDBOX_PASSWORD` | Opsional | Konfigurasi endpoint auto-reset dan kredensial sandbox Usability Testing (`@ut.kq.id`). |

### 3. Menjalankan Aplikasi

**Mode Development (dengan *hot reload* frontend):**
```bash
# Terminal 1 — Backend API (port 3000)
npm start

# Terminal 2 — Frontend Vite Dev Server (port 5173, proxy /api ke 3000)
npm run dev:frontend
```

**Mode Production:**
```bash
npm run build   # Membangun frontend/dist (Vite + prerender SSR + CSS ber-hash)
npm start       # Menjalankan Express server yang melayani API & frontend/dist
```

**Pengujian & Verifikasi:**
```bash
npm run verify          # check:syntax + build + check:static + node --test
npm test                # Build frontend lalu jalankan seluruh unit & contract test
npm run test:emulator   # Uji integrasi terhadap Cloud Firestore Emulator lokal
npm run lint:frontend   # ESLint pada kode Svelte/JS frontend
```

**Skrip Utilitas Tambahan:**
```bash
npm run brand:generate                # Regenerasi favicon, ikon PWA, & OG image dari logo.svg
npm run backfill:tasks -- --dry-run   # Simulasi backfill ringkasan progres pada dokumen tasks lama
npm run migrate:firebase              # Utilitas migrasi satu arah SQLite → Cloud Firestore
```

### Deployment Produksi
Aplikasi aktif berjalan di `https://kontribusiq.web.id` pada VM Linux dengan **Nginx** (HTTPS Let's Encrypt), **PM2** (menjaga proses Node.js nonstop), dan **GitHub Actions** (`.github/workflows/deploy.yml`) yang menjalankan tes, membangun frontend, merilis ke folder `releases/<N>` (menyimpan 3 rilis terakhir), dan mendukung *rollback* cepat.

---

## Konteks Akademik & Tim Pengembang

- **Jenis Proyek:** Tugas Akhir / UAS (Pameran Proyek)
- **Mata Kuliah:** Interaksi Manusia & Komputer, Rekayasa Perangkat Lunak, Pemrograman Web 1
- **Program Studi / Universitas:** Program Studi Teknologi Informasi, Fakultas Sains & Teknologi, UIN Antasari Banjarmasin

| Nama Anggota | Peran |
| :--- | :--- |
| **Naila Fauziah Hasanah** | Project Lead |
| **Ahmad Ridho Ramadhan** | Software Engineer |
| **Sabil Ahmad** | UI/UX Designer (Visual) |
| **Muhammad Raihan Suryadani** | UI/UX Designer (Interaction) |
